<?php
/**
 * Order domain logic shared by POS, QR ordering, kitchen and billing.
 *
 * Order status flow:
 *   pending (QR, awaiting approval) → new (KOT sent) → preparing → ready → served → completed (billed)
 *   any → cancelled
 * KOT (kitchen ticket) status: pending → new → preparing → ready → served | cancelled
 */
class OrderService
{
    public const OPEN = ['pending', 'new', 'preparing', 'ready', 'served'];

    public static function find(int $id): array
    {
        $o = DB::row(
            'SELECT o.*, t.name AS table_name, t.area AS table_area, w.name AS waiter_name, c.loyalty_points AS customer_points
             FROM orders o LEFT JOIN dining_tables t ON t.id = o.table_id
             LEFT JOIN users w ON w.id = o.waiter_id LEFT JOIN customers c ON c.id = o.customer_id
             WHERE o.id = ?',
            [$id]
        );
        if (!$o) Response::notFound('Order');
        return $o;
    }

    public static function full(int $id): array
    {
        $o = self::find($id);
        $o['items'] = DB::all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [$id]);
        foreach ($o['items'] as &$it) $it['addons'] = $it['addons'] ? json_decode($it['addons'], true) : [];
        unset($it);
        $o['kots'] = DB::all('SELECT * FROM kots WHERE order_id = ? ORDER BY kot_no', [$id]);
        $o['bill'] = DB::row('SELECT * FROM bills WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$id]);
        return $o;
    }

    public static function assertOpen(array $o): void
    {
        if (!in_array($o['status'], self::OPEN, true)) {
            Response::error('This order is already ' . $o['status'] . ' and cannot be changed.', 422);
        }
    }

    /**
     * Validate & price incoming cart lines against the live menu.
     * Line: { item_id, variant_id?, addon_ids?: [], qty, note? }
     */
    public static function priceLines(array $lines, bool $public = false): array
    {
        $out = [];
        foreach ($lines as $l) {
            $itemId = (int) ($l['item_id'] ?? 0);
            $qty = round((float) ($l['qty'] ?? 1), 2);
            if ($qty <= 0 || $qty > 999) Response::error('Invalid quantity.', 422);
            $item = DB::row(
                'SELECT i.*, c.name AS category_name FROM menu_items i JOIN menu_categories c ON c.id = i.category_id WHERE i.id = ? AND i.is_active = 1',
                [$itemId]
            );
            if (!$item) Response::error('An item in the order is no longer on the menu.', 422);
            if (!(int) $item['is_available']) Response::error("\"{$item['name']}\" is currently out of stock.", 422);

            $price = (float) $item['price'];
            $variantName = null;
            $variantId = Helper::intOrNull($l['variant_id'] ?? null);
            if ($variantId) {
                $v = DB::row('SELECT * FROM item_variants WHERE id = ? AND item_id = ?', [$variantId, $itemId]);
                if (!$v) Response::error("Invalid size/variant for {$item['name']}.", 422);
                $price = (float) $v['price'];
                $variantName = $v['name'];
            } elseif (DB::val('SELECT COUNT(*) FROM item_variants WHERE item_id = ?', [$itemId])) {
                Response::error("Choose a size/variant for {$item['name']}.", 422);
            }

            $addons = [];
            $addonIds = array_filter(array_map('intval', (array) ($l['addon_ids'] ?? [])));
            if ($addonIds) {
                $rows = DB::all('SELECT id, name, price FROM item_addons WHERE item_id = ? AND id IN ' . DB::in($addonIds), array_merge([$itemId], $addonIds));
                foreach ($rows as $a) {
                    $addons[] = ['id' => (int) $a['id'], 'name' => $a['name'], 'price' => (float) $a['price']];
                    $price += (float) $a['price'];
                }
            }
            // Staff may override price on POS (e.g. open item) only if sent explicitly and not public
            if (!$public && isset($l['unit_price']) && is_numeric($l['unit_price']) && (float) $l['unit_price'] >= 0 && Auth::can('discount')) {
                $price = round((float) $l['unit_price'], 2);
            }
            $out[] = [
                'item_id' => $itemId, 'name' => $item['name'], 'variant_id' => $variantId, 'variant_name' => $variantName,
                'addons' => $addons ? json_encode($addons, JSON_UNESCAPED_UNICODE) : null,
                'category_name' => $item['category_name'], 'food_type' => $item['food_type'],
                'unit_price' => round($price, 2), 'qty' => $qty, 'line_total' => round($price * $qty, 2),
                'note' => mb_substr(trim((string) ($l['note'] ?? '')), 0, 200) ?: null,
            ];
        }
        return $out;
    }

    /** Insert priced lines as a new KOT. Returns kot id. */
    public static function addKot(int $orderId, array $priced, string $kotStatus = 'new', ?string $note = null): int
    {
        if (!$priced) Response::error('Add at least one item.', 422);
        $kotNo = (int) DB::val('SELECT COALESCE(MAX(kot_no),0) FROM kots WHERE order_id = ?', [$orderId]) + 1;
        $uid = Auth::tryId();
        $kotId = DB::insert('kots', [
            'order_id' => $orderId, 'kot_no' => $kotNo, 'status' => $kotStatus, 'note' => $note,
            'created_by' => $uid, 'created_at' => Helper::now(),
        ]);
        foreach ($priced as $p) {
            DB::insert('order_items', $p + ['order_id' => $orderId, 'kot_id' => $kotId, 'status' => 'active', 'created_at' => Helper::now()]);
        }
        self::recalc($orderId);
        self::syncStatus($orderId);
        return $kotId;
    }

    public static function recalc(int $orderId): float
    {
        $sub = (float) DB::val("SELECT COALESCE(SUM(line_total),0) FROM order_items WHERE order_id = ? AND status = 'active'", [$orderId]);
        DB::update('orders', ['subtotal' => round($sub, 2), 'updated_at' => Helper::now()], 'id = ?', [$orderId]);
        return $sub;
    }

    /** Derive order status from its kitchen tickets. */
    public static function syncStatus(int $orderId): string
    {
        $o = DB::row('SELECT status FROM orders WHERE id = ?', [$orderId]);
        if (!$o || !in_array($o['status'], self::OPEN, true)) return $o['status'] ?? '';
        $st = array_column(DB::all("SELECT status FROM kots WHERE order_id = ? AND status <> 'cancelled'", [$orderId]), 'status');
        $status = 'new';
        if (!$st) $status = $o['status'] === 'pending' ? 'pending' : 'new';
        elseif (count(array_filter($st, fn($s) => $s === 'pending')) === count($st)) $status = 'pending';
        elseif (in_array('new', $st, true) && !in_array('preparing', $st, true) && !in_array('ready', $st, true) && !in_array('served', $st, true)) $status = 'new';
        elseif (in_array('new', $st, true) || in_array('preparing', $st, true)) $status = 'preparing';
        elseif (in_array('ready', $st, true)) $status = 'ready';
        else $status = 'served';
        if ($status !== $o['status']) DB::update('orders', ['status' => $status, 'updated_at' => Helper::now()], 'id = ?', [$orderId]);
        return $status;
    }

    public static function refreshTable(?int $tableId): void
    {
        if (!$tableId) return;
        $open = (int) DB::val('SELECT COUNT(*) FROM orders WHERE table_id = ? AND status IN ' . DB::in(self::OPEN), array_merge([$tableId], self::OPEN));
        $cur = DB::val('SELECT status FROM dining_tables WHERE id = ?', [$tableId]);
        if ($open && $cur !== 'occupied') DB::update('dining_tables', ['status' => 'occupied', 'updated_at' => Helper::now()], 'id = ?', [$tableId]);
        if (!$open && $cur === 'occupied') DB::update('dining_tables', ['status' => 'available', 'updated_at' => Helper::now()], 'id = ?', [$tableId]);
    }

    public static function openOrderForTable(int $tableId): ?array
    {
        return DB::row('SELECT * FROM orders WHERE table_id = ? AND status IN ' . DB::in(self::OPEN) . ' ORDER BY id DESC LIMIT 1', array_merge([$tableId], self::OPEN));
    }

    /**
     * Compute bill totals for an order.
     * $o: discount_type (percent|flat|null), discount_value, coupon_code, packaging_charge, delivery_charge, apply_service_charge
     */
    public static function totals(array $order, array $o = []): array
    {
        $sub = (float) DB::val("SELECT COALESCE(SUM(line_total),0) FROM order_items WHERE order_id = ? AND status = 'active'", [$order['id']]);
        $s = Helper::settings();

        $discount = 0.0;
        $dType = $o['discount_type'] ?? null;
        $dVal = max(0, (float) ($o['discount_value'] ?? 0));
        if ($dType === 'percent') $discount = $sub * min($dVal, 100) / 100;
        elseif ($dType === 'flat') $discount = min($dVal, $sub);

        $coupon = null;
        $couponDiscount = 0.0;
        if (!empty($o['coupon_code'])) {
            $coupon = self::validateCoupon((string) $o['coupon_code'], $sub);
            $couponDiscount = $coupon['type'] === 'percent' ? $sub * $coupon['value'] / 100 : $coupon['value'];
            if ($coupon['max_discount'] > 0) $couponDiscount = min($couponDiscount, $coupon['max_discount']);
        }
        $discount = round(min($sub, $discount + $couponDiscount), 2);

        $afterDiscount = $sub - $discount;
        $svcRate = (float) ($s['service_charge_rate'] ?? 0);
        $applySvc = $order['order_type'] === 'dine_in' && ($o['apply_service_charge'] ?? true);
        $service = $applySvc ? round($afterDiscount * $svcRate / 100, 2) : 0.0;
        $packaging = round(max(0, (float) ($o['packaging_charge'] ?? 0)), 2);
        $delivery = round(max(0, (float) ($o['delivery_charge'] ?? 0)), 2);

        $base = $afterDiscount + $service + $packaging + $delivery;
        $rate = ($s['gst_enabled'] ?? '1') === '1' ? (float) ($s['gst_rate'] ?? 5) : 0.0;
        if (($s['prices_include_tax'] ?? '0') === '1' && $rate > 0) {
            $taxable = round($base / (1 + $rate / 100), 2);
            $tax = round($base - $taxable, 2);
            $gross = $base;
        } else {
            $taxable = round($base, 2);
            $tax = round($taxable * $rate / 100, 2);
            $gross = $taxable + $tax;
        }
        [$cgst, $sgst] = Helper::splitTax($tax);
        $grand = ($s['round_off'] ?? '1') === '1' ? round($gross) : round($gross, 2);

        return [
            'subtotal' => round($sub, 2), 'discount_type' => $dType ?: ($coupon ? 'coupon' : null), 'discount_value' => $dVal,
            'discount_amount' => $discount, 'coupon_code' => $coupon['code'] ?? null,
            'service_charge' => $service, 'packaging_charge' => $packaging, 'delivery_charge' => $delivery,
            'taxable_amount' => $taxable, 'tax_rate' => $rate, 'cgst' => $cgst, 'sgst' => $sgst, 'tax_total' => $tax,
            'round_off' => round($grand - $gross, 2), 'grand_total' => round($grand, 2),
        ];
    }

    public static function validateCoupon(string $code, float $subtotal): array
    {
        $c = DB::row('SELECT * FROM coupons WHERE code = ? AND is_active = 1', [strtoupper(trim($code))]);
        if (!$c) Response::error('Coupon code is not valid.', 422);
        $today = Helper::today();
        if ($c['valid_from'] && $today < $c['valid_from']) Response::error('This coupon is not active yet.', 422);
        if ($c['valid_to'] && $today > $c['valid_to']) Response::error('This coupon has expired.', 422);
        if ((int) $c['usage_limit'] > 0 && (int) $c['used_count'] >= (int) $c['usage_limit']) Response::error('This coupon has reached its usage limit.', 422);
        if ($subtotal < (float) $c['min_order']) Response::error('Minimum order for this coupon is ₹' . number_format((float) $c['min_order'], 0), 422);
        return ['id' => (int) $c['id'], 'code' => $c['code'], 'type' => $c['discount_type'], 'value' => (float) $c['value'], 'max_discount' => (float) $c['max_discount']];
    }

    /** Deduct (or restore with $sign = -1) recipe ingredients for a billed order. */
    public static function consumeStock(int $orderId, int $billId, int $sign = 1): void
    {
        $rows = DB::all(
            "SELECT r.ingredient_id, SUM(r.qty * oi.qty * COALESCE(v.recipe_factor, 1)) AS used
             FROM order_items oi
             JOIN recipes r ON r.item_id = oi.item_id
             LEFT JOIN item_variants v ON v.id = oi.variant_id
             WHERE oi.order_id = ? AND oi.status = 'active'
             GROUP BY r.ingredient_id",
            [$orderId]
        );
        foreach ($rows as $r) {
            $q = round((float) $r['used'], 3) * $sign;
            if ($q == 0) continue;
            DB::run('UPDATE ingredients SET current_stock = current_stock - ? WHERE id = ?', [$q, $r['ingredient_id']]);
            $bal = (float) DB::val('SELECT current_stock FROM ingredients WHERE id = ?', [$r['ingredient_id']]);
            DB::insert('stock_movements', [
                'ingredient_id' => $r['ingredient_id'], 'type' => $sign > 0 ? 'consumption' : 'return',
                'qty' => -$q, 'balance_after' => $bal, 'ref_type' => 'bill', 'ref_id' => $billId,
                'reason' => $sign > 0 ? 'Used in billed order' : 'Bill cancelled — stock restored',
                'created_by' => Auth::tryId(), 'created_at' => Helper::now(),
            ]);
        }
    }
}
