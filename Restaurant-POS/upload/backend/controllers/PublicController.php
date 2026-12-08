<?php
/**
 * QR table ordering — public endpoints (no login). Identified by the table's secret QR token.
 * The menu is read live from the database, so price / availability changes show instantly.
 */
class PublicController
{
    private function table(string $token): array
    {
        if (!preg_match('/^[a-f0-9]{8,40}$/', $token)) Response::notFound('Table');
        $t = DB::row('SELECT id, name, area, capacity FROM dining_tables WHERE qr_token = ? AND is_active = 1', [$token]);
        if (!$t) Response::error('This QR code is no longer valid. Please ask the staff for help.', 404);
        return $t;
    }

    public function menu(Request $req, string $token): void
    {
        $t = $this->table($token);
        $s = Helper::settings();
        $cats = DB::all('SELECT id, name, description FROM menu_categories WHERE is_active = 1 ORDER BY sort_order, name');
        $items = DB::all(
            'SELECT i.id, i.category_id, i.name, i.description, i.price, i.food_type, i.image, i.is_available, i.is_featured, i.spice_level, i.prep_minutes
             FROM menu_items i JOIN menu_categories c ON c.id = i.category_id
             WHERE i.is_active = 1 AND c.is_active = 1 ORDER BY i.sort_order, i.name'
        );
        if ($items) {
            $ids = array_column($items, 'id');
            $V = $A = [];
            foreach (DB::all('SELECT id, item_id, name, price FROM item_variants WHERE item_id IN ' . DB::in($ids) . ' ORDER BY sort_order, id', $ids) as $v) $V[$v['item_id']][] = $v;
            foreach (DB::all('SELECT id, item_id, name, price FROM item_addons WHERE item_id IN ' . DB::in($ids) . ' ORDER BY sort_order, id', $ids) as $a) $A[$a['item_id']][] = $a;
            foreach ($items as &$i) { $i['variants'] = $V[$i['id']] ?? []; $i['addons'] = $A[$i['id']] ?? []; }
            unset($i);
        }
        Response::ok([
            'table' => $t,
            'business' => [
                'name' => $s['business_name'] ?? '', 'logo' => $s['logo'] ?? null, 'brand_color' => $s['brand_color'] ?? null,
                'currency_symbol' => $s['currency_symbol'] ?? '₹', 'welcome' => $s['qr_welcome_text'] ?? '',
                'phone' => $s['phone'] ?? '', 'address' => $s['address'] ?? '',
                'gst_rate' => ($s['gst_enabled'] ?? '1') === '1' ? (float) ($s['gst_rate'] ?? 0) : 0,
                'prices_include_tax' => ($s['prices_include_tax'] ?? '0') === '1',
            ],
            'ordering_enabled' => ($s['qr_ordering_enabled'] ?? '1') === '1',
            'categories' => $cats,
            'items' => $items,
            'updated_at' => DB::val('SELECT MAX(updated_at) FROM menu_items'),
        ]);
    }

    public function currentOrder(Request $req, string $token): void
    {
        $t = $this->table($token);
        $o = OrderService::openOrderForTable((int) $t['id']);
        if (!$o) Response::ok(null);
        $items = DB::all(
            "SELECT oi.name, oi.variant_name, oi.qty, oi.line_total, oi.status, k.status AS kot_status
             FROM order_items oi LEFT JOIN kots k ON k.id = oi.kot_id WHERE oi.order_id = ? AND oi.status = 'active' ORDER BY oi.id",
            [$o['id']]
        );
        Response::ok(['order_no' => $o['order_no'], 'status' => $o['status'], 'subtotal' => (float) $o['subtotal'], 'items' => $items, 'created_at' => $o['created_at']]);
    }

    public function placeOrder(Request $req, string $token): void
    {
        $t = $this->table($token);
        if (Helper::setting('qr_ordering_enabled', '1') !== '1') Response::error('Ordering from the table is turned off. Please call a waiter.', 403);
        $recent = (int) DB::val(
            "SELECT COUNT(*) FROM kots k JOIN orders o ON o.id = k.order_id WHERE o.table_id = ? AND k.created_by IS NULL AND k.created_at >= ?",
            [$t['id'], date('Y-m-d H:i:s', time() - 120)]
        );
        if ($recent >= 3) Response::error('Too many orders in a short time. Please wait a minute or call a waiter.', 429);
        $lines = (array) $req->input('items', []);
        if (!$lines || count($lines) > 40) Response::error('Your cart is empty.', 422);
        $priced = OrderService::priceLines($lines, true);
        $needApproval = Helper::setting('qr_require_approval', '1') === '1';
        $kotStatus = $needApproval ? 'pending' : 'new';
        $name = mb_substr($req->str('name'), 0, 100);
        $phone = CustomerService::normalizePhone($req->str('phone'));
        $note = mb_substr($req->str('note'), 0, 200) ?: null;

        $orderId = DB::tx(function () use ($t, $priced, $kotStatus, $name, $phone, $note) {
            $o = OrderService::openOrderForTable((int) $t['id']);
            if ($o) {
                OrderService::addKot((int) $o['id'], $priced, $kotStatus, $note ? "Guest: $note" : 'From QR menu');
                if ($phone && !$o['customer_phone']) DB::update('orders', ['customer_phone' => $phone, 'customer_name' => $name ?: $o['customer_name'], 'customer_id' => CustomerService::findOrCreate($name, $phone)], 'id = ?', [$o['id']]);
                return (int) $o['id'];
            }
            $id = DB::insert('orders', [
                'order_no' => Helper::nextNumber('order', Helper::setting('order_prefix', 'ORD')),
                'order_type' => 'dine_in', 'source' => 'qr', 'table_id' => $t['id'],
                'customer_id' => $phone ? CustomerService::findOrCreate($name, $phone) : null,
                'customer_name' => $name ?: null, 'customer_phone' => $phone, 'guests' => 1,
                'status' => $kotStatus === 'pending' ? 'pending' : 'new', 'note' => $note,
                'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]);
            OrderService::addKot($id, $priced, $kotStatus, 'From QR menu');
            OrderService::refreshTable((int) $t['id']);
            return $id;
        });
        Helper::log('qr_order', 'Order', $orderId, "Table {$t['name']} · " . count($priced) . ' items');
        Response::created(['order_id' => $orderId, 'needs_approval' => $needApproval],
            $needApproval ? 'Order sent! Our staff will confirm it shortly.' : 'Order placed! The kitchen has received it.');
    }

    public function feedback(Request $req, string $token): void
    {
        $t = $this->table($token);
        $d = Validator::clean($req->all(), [
            'name' => 'string|max:100', 'phone' => 'string|max:20', 'rating' => 'int|required|min:1|max:5',
            'food_rating' => 'int|nullable|min:1|max:5', 'service_rating' => 'int|nullable|min:1|max:5',
            'ambience_rating' => 'int|nullable|min:1|max:5', 'comment' => 'text|max:1000',
        ]);
        $o = OrderService::openOrderForTable((int) $t['id']) ?: DB::row("SELECT id FROM orders WHERE table_id = ? AND status = 'completed' ORDER BY id DESC LIMIT 1", [$t['id']]);
        $d['order_id'] = $o['id'] ?? null;
        $d['customer_id'] = !empty($d['phone']) ? CustomerService::findOrCreate((string) ($d['name'] ?? ''), $d['phone']) : null;
        $d['source'] = 'qr';
        $d['created_at'] = Helper::now();
        DB::insert('feedback', $d);
        Response::created(null, 'Thank you for your feedback!');
    }
}
