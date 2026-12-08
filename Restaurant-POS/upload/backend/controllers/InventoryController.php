<?php
/**
 * Stock (raw materials), movements, wastage, purchases and supplier payments.
 */
class InventoryController
{
    public function summary(Request $req): void
    {
        $s = DB::row('SELECT COUNT(*) AS items, COALESCE(SUM(current_stock * cost_per_unit),0) AS value,
                             COALESCE(SUM(CASE WHEN current_stock <= min_stock THEN 1 ELSE 0 END),0) AS low
                      FROM ingredients WHERE is_active = 1');
        $since = date('Y-m-01');
        $s['wastage_month'] = (float) DB::val("SELECT COALESCE(SUM(-qty * unit_cost),0) FROM stock_movements WHERE type = 'wastage' AND created_at >= ?", [$since]);
        $s['purchases_month'] = (float) DB::val('SELECT COALESCE(SUM(total),0) FROM purchases WHERE purchase_date >= ?', [$since]);
        $s['supplier_due'] = (float) DB::val('SELECT COALESCE(SUM(due_amount),0) FROM purchases');
        $s['expiring'] = count($this->expiringRows(7));
        Response::ok($s);
    }

    /** Latest batch of each in-stock item that expires soon (older batches are assumed used first — FIFO). */
    private function expiringRows(int $days): array
    {
        return DB::all(
            'SELECT pi.id, pi.qty, pi.expiry_date, g.id AS ingredient_id, g.name, g.unit, g.current_stock, p.purchase_no, p.purchase_date
             FROM purchase_items pi JOIN ingredients g ON g.id = pi.ingredient_id JOIN purchases p ON p.id = pi.purchase_id
             WHERE pi.expiry_date IS NOT NULL AND pi.expiry_date <= ? AND pi.expiry_date >= ? AND g.current_stock > 0 AND g.is_active = 1
               AND pi.id = (SELECT MAX(x.id) FROM purchase_items x WHERE x.ingredient_id = pi.ingredient_id)
             ORDER BY pi.expiry_date',
            [date('Y-m-d', strtotime("+$days days")), date('Y-m-d', strtotime('-30 days'))]
        );
    }

    public function alerts(Request $req): void
    {
        $low = DB::all('SELECT i.*, s.name AS supplier_name, s.phone AS supplier_phone FROM ingredients i LEFT JOIN suppliers s ON s.id = i.supplier_id
                        WHERE i.is_active = 1 AND i.current_stock <= i.min_stock ORDER BY (i.current_stock / CASE WHEN i.min_stock > 0 THEN i.min_stock ELSE 1 END), i.name');
        Response::ok(['low_stock' => $low, 'expiring' => $this->expiringRows(max(1, $req->int('days', 7)))]);
    }

    /** Stock in / out / wastage / physical count for one item. */
    public function adjust(Request $req, string $id): void
    {
        $g = DB::row('SELECT * FROM ingredients WHERE id = ? AND is_active = 1', [(int) $id]);
        if (!$g) Response::notFound('Stock item');
        $type = $req->str('type');
        if (!in_array($type, ['in', 'out', 'wastage', 'count'], true)) Response::error('Invalid adjustment type.', 422);
        $qty = round((float) $req->input('qty', 0), 3);
        if ($type !== 'count' && $qty <= 0) Response::error('Quantity must be more than zero.', 422);
        if ($type === 'count' && $qty < 0) Response::error('Counted stock cannot be negative.', 422);
        $reason = $req->str('reason');
        if ($type === 'wastage' && $reason === '') Response::error('Please give a reason for the wastage.', 422);
        $cur = (float) $g['current_stock'];
        $delta = match ($type) { 'in' => $qty, 'out', 'wastage' => -$qty, 'count' => round($qty - $cur, 3) };
        if ($type !== 'count' && $cur + $delta < -0.0001) Response::error("Only {$cur} {$g['unit']} in stock.", 422);
        DB::tx(function () use ($g, $delta, $type, $reason) {
            DB::run('UPDATE ingredients SET current_stock = current_stock + ?, updated_at = ? WHERE id = ?', [$delta, Helper::now(), $g['id']]);
            $bal = (float) DB::val('SELECT current_stock FROM ingredients WHERE id = ?', [$g['id']]);
            DB::insert('stock_movements', [
                'ingredient_id' => $g['id'], 'type' => $type === 'count' ? 'adjust' : $type, 'qty' => $delta, 'balance_after' => $bal,
                'unit_cost' => $g['cost_per_unit'], 'ref_type' => 'manual', 'reason' => mb_substr($reason ?: ucfirst($type), 0, 200),
                'created_by' => Auth::id(), 'created_at' => Helper::now(),
            ]);
        });
        Helper::log('stock_' . $type, 'Stock', (int) $g['id'], "{$g['name']} " . ($delta >= 0 ? '+' : '') . "$delta {$g['unit']}");
        Response::ok(DB::row('SELECT * FROM ingredients WHERE id = ?', [$g['id']]), 'Stock updated.');
    }

    public function movements(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($i = $req->query('ingredient_id')) { $where[] = 'm.ingredient_id = ?'; $p[] = (int) $i; }
        if ($t = $req->query('type')) { $where[] = 'm.type = ?'; $p[] = $t; }
        if ($req->query('from') || $req->query('to')) { [$from, $to] = $req->range(); $where[] = 'm.created_at >= ? AND m.created_at <= ?'; array_push($p, "$from 00:00:00", "$to 23:59:59"); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM stock_movements m WHERE $w", $p);
        $rows = DB::all("SELECT m.*, g.name, g.unit, u.name AS user_name FROM stock_movements m JOIN ingredients g ON g.id = m.ingredient_id LEFT JOIN users u ON u.id = m.created_by WHERE $w ORDER BY m.id DESC LIMIT $per OFFSET $off", $p);
        $sum = DB::row("SELECT COALESCE(SUM(-m.qty * m.unit_cost),0) AS value FROM stock_movements m WHERE $w AND m.type = 'wastage'", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'wastage_value' => (float) $sum['value']]);
    }

    // ---------------- Purchases ----------------

    public function purchases(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($s = $req->query('supplier_id')) { $where[] = 'p.supplier_id = ?'; $p[] = (int) $s; }
        if ($st = $req->query('payment_status')) { $where[] = 'p.payment_status = ?'; $p[] = $st; }
        if ($q = $req->query('q')) { $where[] = '(p.purchase_no LIKE ? OR p.invoice_no LIKE ? OR s.name LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%"); }
        if ($req->query('from') || $req->query('to')) { [$from, $to] = $req->range(); $where[] = 'p.purchase_date >= ? AND p.purchase_date <= ?'; array_push($p, $from, $to); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE $w", $p);
        $sum = DB::row("SELECT COALESCE(SUM(p.total),0) AS total, COALESCE(SUM(p.due_amount),0) AS due FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE $w", $p);
        $rows = DB::all(
            "SELECT p.*, s.name AS supplier_name, (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count
             FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE $w ORDER BY p.purchase_date DESC, p.id DESC LIMIT $per OFFSET $off",
            $p
        );
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => $sum]);
    }

    public function purchase(Request $req, string $id): void
    {
        $p = DB::row('SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, s.gstin AS supplier_gstin, u.name AS created_by_name FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?', [(int) $id]);
        if (!$p) Response::notFound('Purchase');
        $p['items'] = DB::all('SELECT pi.*, g.name, g.unit FROM purchase_items pi JOIN ingredients g ON g.id = pi.ingredient_id WHERE pi.purchase_id = ? ORDER BY pi.id', [$p['id']]);
        $p['payments'] = DB::all('SELECT * FROM supplier_payments WHERE purchase_id = ? ORDER BY id', [$p['id']]);
        Response::ok($p);
    }

    public function createPurchase(Request $req): void
    {
        $supplierId = Helper::intOrNull($req->input('supplier_id'));
        if (!$supplierId || !DB::val('SELECT COUNT(*) FROM suppliers WHERE id = ?', [$supplierId])) Response::error('Choose a supplier.', 422);
        $date = $req->str('purchase_date') ?: Helper::today();
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) Response::error('Invalid purchase date.', 422);
        $lines = [];
        foreach ((array) $req->input('items', []) as $l) {
            $ing = (int) ($l['ingredient_id'] ?? 0);
            $qty = round((float) ($l['qty'] ?? 0), 3);
            $rate = round((float) ($l['rate'] ?? 0), 2);
            if (!$ing || $qty <= 0) continue;
            if (!DB::val('SELECT COUNT(*) FROM ingredients WHERE id = ?', [$ing])) Response::error('Unknown stock item in the list.', 422);
            $exp = (string) ($l['expiry_date'] ?? '');
            $lines[] = ['ingredient_id' => $ing, 'qty' => $qty, 'rate' => $rate, 'amount' => round($qty * $rate, 2), 'expiry_date' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $exp) ? $exp : null];
        }
        if (!$lines) Response::error('Add at least one item with quantity.', 422);
        $sub = round(array_sum(array_column($lines, 'amount')), 2);
        $tax = max(0, $req->num('tax_amount'));
        $total = round($sub + $tax, 2);
        $paid = min($total, max(0, $req->num('paid_amount')));
        $mode = $req->str('payment_mode') ?: 'cash';

        $id = DB::tx(function () use ($supplierId, $date, $req, $lines, $sub, $tax, $total, $paid, $mode) {
            $id = DB::insert('purchases', [
                'purchase_no' => Helper::nextNumber('purchase', Helper::setting('purchase_prefix', 'PUR')),
                'supplier_id' => $supplierId, 'purchase_date' => $date, 'invoice_no' => $req->str('invoice_no') ?: null,
                'subtotal' => $sub, 'tax_amount' => $tax, 'total' => $total, 'paid_amount' => 0, 'due_amount' => $total,
                'payment_status' => 'unpaid', 'note' => $req->str('note') ?: null,
                'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]);
            foreach ($lines as $l) {
                DB::insert('purchase_items', $l + ['purchase_id' => $id]);
                DB::run('UPDATE ingredients SET current_stock = current_stock + ?, cost_per_unit = CASE WHEN ? > 0 THEN ? ELSE cost_per_unit END, updated_at = ? WHERE id = ?', [$l['qty'], $l['rate'], $l['rate'], Helper::now(), $l['ingredient_id']]);
                $bal = (float) DB::val('SELECT current_stock FROM ingredients WHERE id = ?', [$l['ingredient_id']]);
                DB::insert('stock_movements', [
                    'ingredient_id' => $l['ingredient_id'], 'type' => 'purchase', 'qty' => $l['qty'], 'balance_after' => $bal,
                    'unit_cost' => $l['rate'], 'ref_type' => 'purchase', 'ref_id' => $id, 'reason' => 'Purchase',
                    'created_by' => Auth::id(), 'created_at' => Helper::now(),
                ]);
            }
            if ($paid > 0) self::recordPayment($id, $paid, $mode, $date, 'Paid at purchase');
            return $id;
        });
        Helper::log('purchase_created', 'Purchase', $id, '₹' . number_format($total, 2));
        $this->purchase($req, (string) $id);
    }

    public function payPurchase(Request $req, string $id): void
    {
        $p = DB::row('SELECT * FROM purchases WHERE id = ?', [(int) $id]);
        if (!$p) Response::notFound('Purchase');
        $amt = $req->num('amount');
        if ($amt <= 0) Response::error('Enter an amount.', 422);
        if ($amt > (float) $p['due_amount'] + 0.009) Response::error('Amount is more than the balance due.', 422);
        DB::tx(fn() => self::recordPayment((int) $p['id'], $amt, $req->str('payment_mode') ?: 'cash', $req->str('paid_on') ?: Helper::today(), $req->str('note')));
        Helper::log('supplier_paid', 'Purchase', (int) $p['id'], "₹$amt");
        $this->purchase($req, $id);
    }

    /** Supplier payment + matching expense entry (cash-basis accounting). */
    private static function recordPayment(int $purchaseId, float $amt, string $mode, string $date, string $note = ''): void
    {
        if (!in_array($mode, ['cash', 'upi', 'card', 'bank', 'other'], true)) $mode = 'cash';
        $p = DB::row('SELECT p.*, s.name AS supplier_name FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ?', [$purchaseId]);
        $expenseId = DB::insert('expenses', [
            'category_id' => SalaryController::categoryId('Raw Material Purchase'),
            'title' => 'Purchase ' . $p['purchase_no'] . ' · ' . $p['supplier_name'], 'amount' => $amt, 'expense_date' => $date,
            'payment_mode' => $mode, 'paid_to' => $p['supplier_name'], 'reference' => $p['invoice_no'],
            'source' => 'purchase', 'source_id' => $purchaseId, 'created_by' => Auth::id(),
            'created_at' => Helper::now(), 'updated_at' => Helper::now(),
        ]);
        DB::insert('supplier_payments', [
            'supplier_id' => $p['supplier_id'], 'purchase_id' => $purchaseId, 'amount' => $amt, 'payment_mode' => $mode,
            'paid_on' => $date, 'note' => $note ?: null, 'expense_id' => $expenseId, 'created_by' => Auth::id(), 'created_at' => Helper::now(),
        ]);
        $paid = round((float) $p['paid_amount'] + $amt, 2);
        $due = round((float) $p['total'] - $paid, 2);
        DB::update('purchases', ['paid_amount' => $paid, 'due_amount' => max(0, $due), 'payment_status' => $due <= 0.009 ? 'paid' : 'partial', 'updated_at' => Helper::now()], 'id = ?', [$purchaseId]);
    }
}
