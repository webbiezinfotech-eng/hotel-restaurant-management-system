<?php
class BillingController
{
    private const MODES = ['cash', 'upi', 'card', 'wallet', 'other'];

    private function opts(Request $req, array $order): array
    {
        $dType = $req->str('discount_type') ?: null;
        if ($dType && !in_array($dType, ['percent', 'flat'], true)) $dType = null;
        $dVal = (float) $req->input('discount_value', 0);
        if (($dType && $dVal > 0) || $req->str('coupon_code') !== '') Auth::require('discount');
        $s = Helper::settings();
        return [
            'discount_type' => $dType, 'discount_value' => $dVal,
            'coupon_code' => $req->str('coupon_code') ?: null,
            'packaging_charge' => $req->has('packaging_charge') ? (float) $req->input('packaging_charge') : ($order['order_type'] !== 'dine_in' ? (float) ($s['packaging_charge'] ?? 0) : 0),
            'delivery_charge' => $req->has('delivery_charge') ? (float) $req->input('delivery_charge') : ($order['order_type'] === 'delivery' ? (float) ($s['delivery_charge'] ?? 0) : 0),
            'apply_service_charge' => (bool) $req->input('apply_service_charge', true),
        ];
    }

    public function preview(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        $t = OrderService::totals($o, $this->opts($req, $o));
        $t['customer_points'] = (int) ($o['customer_points'] ?? 0);
        $t['point_value'] = (float) Helper::setting('loyalty_point_value', 1);
        $t['min_redeem'] = (int) Helper::setting('loyalty_min_redeem', 50);
        $t['loyalty_enabled'] = Helper::setting('loyalty_enabled', '1') === '1';
        Response::ok($t);
    }

    public function settle(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        if ($o['status'] === 'pending') Response::error('Accept the QR order before billing.', 422);
        if (!DB::val("SELECT COUNT(*) FROM order_items WHERE order_id = ? AND status = 'active'", [$o['id']])) Response::error('This order has no items.', 422);

        // Attach / update customer from the billing screen
        $phone = CustomerService::normalizePhone($req->str('customer_phone') ?: $o['customer_phone']);
        $name = $req->str('customer_name') ?: (string) $o['customer_name'];
        $customerId = $phone ? CustomerService::findOrCreate($name, $phone) : ($o['customer_id'] ? (int) $o['customer_id'] : null);

        $opts = $this->opts($req, $o);
        $t = OrderService::totals($o, $opts);
        $grand = $t['grand_total'];

        // Loyalty redemption
        $redeem = max(0, $req->int('redeem_points'));
        $loyaltyAmount = 0.0;
        if ($redeem > 0) {
            if (!$customerId) Response::error('Attach a customer to redeem points.', 422);
            if (Helper::setting('loyalty_enabled', '1') !== '1') Response::error('Loyalty is turned off.', 422);
            $have = (int) DB::val('SELECT loyalty_points FROM customers WHERE id = ?', [$customerId]);
            if ($redeem > $have) Response::error("Customer has only $have points.", 422);
            if ($redeem < (int) Helper::setting('loyalty_min_redeem', 50)) Response::error('Minimum ' . Helper::setting('loyalty_min_redeem', 50) . ' points needed to redeem.', 422);
            $loyaltyAmount = min($grand, round($redeem * (float) Helper::setting('loyalty_point_value', 1), 2));
            $redeem = (int) ceil($loyaltyAmount / max(0.01, (float) Helper::setting('loyalty_point_value', 1)));
        }

        // Payments
        $payments = [];
        $sum = 0.0;
        foreach ((array) $req->input('payments', []) as $p) {
            $mode = (string) ($p['mode'] ?? 'cash');
            $amt = round((float) ($p['amount'] ?? 0), 2);
            if ($amt <= 0) continue;
            if (!in_array($mode, self::MODES, true)) Response::error('Invalid payment mode.', 422);
            $payments[] = ['mode' => $mode, 'amount' => $amt, 'reference' => mb_substr((string) ($p['reference'] ?? ''), 0, 80) ?: null];
            $sum += $amt;
        }
        $payable = round($grand - $loyaltyAmount, 2);
        if ($sum > $payable + 0.009) {
            // Give change back from cash
            $excess = round($sum - $payable, 2);
            foreach ($payments as &$p) {
                if ($p['mode'] === 'cash' && $excess > 0) { $cut = min($excess, $p['amount']); $p['amount'] = round($p['amount'] - $cut, 2); $excess = round($excess - $cut, 2); }
            }
            unset($p);
            if ($excess > 0.009) Response::error('Payment is more than the bill amount. Only cash can return change.', 422);
            $payments = array_values(array_filter($payments, fn($p) => $p['amount'] > 0));
            $sum = $payable;
        }
        $due = round($payable - $sum, 2);
        if ($due > 0.009 && !$req->input('allow_due')) Response::error('Payment is short by ₹' . number_format($due, 2) . '. Collect the full amount or mark the balance as due.', 422);
        if ($due > 0.009 && !$customerId) Response::error('Add the customer name & phone to keep a balance due.', 422);

        $billId = DB::tx(function () use ($o, $t, $payments, $customerId, $loyaltyAmount, $redeem, $due, $grand, $phone, $name) {
            $paid = round($grand - $due, 2);
            $earn = 0;
            if ($customerId && Helper::setting('loyalty_enabled', '1') === '1') {
                $earn = (int) floor(($grand - $loyaltyAmount) / 100 * (float) Helper::setting('loyalty_points_per_100', 5));
            }
            $billId = DB::insert('bills', array_merge($t, [
                'bill_no' => Helper::nextNumber('bill', Helper::setting('bill_prefix', 'INV')),
                'order_id' => $o['id'], 'customer_id' => $customerId, 'order_type' => $o['order_type'],
                'paid_amount' => $paid, 'due_amount' => max(0, $due), 'refund_amount' => 0,
                'payment_status' => $due > 0.009 ? ($paid > 0 ? 'partial' : 'unpaid') : 'paid',
                'status' => 'active', 'points_earned' => $earn, 'points_redeemed' => $redeem,
                'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]));
            foreach ($payments as $p) {
                DB::insert('bill_payments', $p + ['bill_id' => $billId, 'kind' => 'payment', 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            }
            if ($loyaltyAmount > 0) {
                DB::insert('bill_payments', ['bill_id' => $billId, 'mode' => 'loyalty', 'amount' => $loyaltyAmount, 'kind' => 'payment', 'reference' => "$redeem pts", 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
                CustomerService::addPoints($customerId, -$redeem, 'redeem', $billId, 'Redeemed on bill');
            }
            if ($earn > 0) CustomerService::addPoints($customerId, $earn, 'earn', $billId, 'Earned on bill');
            if ($customerId) {
                DB::run('UPDATE customers SET total_spent = total_spent + ?, visits = visits + 1, last_visit_at = ?, updated_at = ? WHERE id = ?', [$grand, Helper::now(), Helper::now(), $customerId]);
            }
            if ($t['coupon_code']) DB::run('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [$t['coupon_code']]);

            DB::update('orders', [
                'status' => 'completed', 'completed_at' => Helper::now(), 'updated_at' => Helper::now(),
                'customer_id' => $customerId, 'customer_phone' => $phone ?: $o['customer_phone'], 'customer_name' => $name ?: $o['customer_name'],
            ], 'id = ?', [$o['id']]);
            DB::run("UPDATE kots SET status = 'served', served_at = ? WHERE order_id = ? AND status IN ('new','preparing','ready')", [Helper::now(), $o['id']]);
            OrderService::refreshTable($o['table_id'] ? (int) $o['table_id'] : null);
            OrderService::consumeStock((int) $o['id'], $billId);
            return $billId;
        });
        Helper::log('bill_created', 'Bill', $billId, '₹' . number_format($grand, 2));
        $this->show($req, (string) $billId);
    }

    public function index(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        [$from, $to] = $req->range(Helper::today(), Helper::today());
        if ($req->query('all_dates') !== '1') { $where[] = 'b.created_at >= ? AND b.created_at <= ?'; array_push($p, "$from 00:00:00", "$to 23:59:59"); }
        if ($s = $req->query('status')) { $where[] = 'b.status = ?'; $p[] = $s; }
        if ($ps = $req->query('payment_status')) {
            if ($ps === 'due') $where[] = "b.due_amount > 0 AND b.status = 'active'";
            else { $where[] = 'b.payment_status = ?'; $p[] = $ps; }
        }
        if ($t = $req->query('type')) { $where[] = 'b.order_type = ?'; $p[] = $t; }
        if ($m = $req->query('mode')) { $where[] = 'EXISTS (SELECT 1 FROM bill_payments bp WHERE bp.bill_id = b.id AND bp.mode = ?)'; $p[] = $m; }
        if ($q = $req->query('q')) { $where[] = '(b.bill_no LIKE ? OR o.order_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR o.customer_name LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%", "%$q%"); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $base = "FROM bills b JOIN orders o ON o.id = b.order_id LEFT JOIN customers c ON c.id = b.customer_id LEFT JOIN dining_tables t ON t.id = o.table_id LEFT JOIN users u ON u.id = b.created_by WHERE $w";
        $total = (int) DB::val("SELECT COUNT(*) $base", $p);
        $sum = DB::row("SELECT COALESCE(SUM(CASE WHEN b.status='active' THEN b.grand_total - b.refund_amount ELSE 0 END),0) AS net, COALESCE(SUM(CASE WHEN b.status='active' THEN b.due_amount ELSE 0 END),0) AS due, COUNT(*) AS count $base", $p);
        $rows = DB::all(
            "SELECT b.*, o.order_no, o.customer_name AS order_customer, t.name AS table_name, c.name AS customer_name, c.phone AS customer_phone, u.name AS cashier,
                    (SELECT GROUP_CONCAT(DISTINCT bp.mode) FROM bill_payments bp WHERE bp.bill_id = b.id AND bp.kind = 'payment') AS modes
             $base ORDER BY b.id DESC LIMIT $per OFFSET $off",
            $p
        );
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => $sum]);
    }

    public function show(Request $req, string $id): void
    {
        $b = DB::row(
            'SELECT b.*, o.order_no, o.order_type, o.guests, o.note AS order_note, o.delivery_address, o.customer_name AS order_customer, o.customer_phone AS order_phone,
                    t.name AS table_name, c.name AS customer_name, c.phone AS customer_phone, c.loyalty_points AS customer_points,
                    u.name AS cashier, w.name AS waiter_name, x.name AS cancelled_by_name
             FROM bills b JOIN orders o ON o.id = b.order_id LEFT JOIN dining_tables t ON t.id = o.table_id
             LEFT JOIN customers c ON c.id = b.customer_id LEFT JOIN users u ON u.id = b.created_by
             LEFT JOIN users w ON w.id = o.waiter_id LEFT JOIN users x ON x.id = b.cancelled_by
             WHERE b.id = ?',
            [(int) $id]
        );
        if (!$b) Response::notFound('Bill');
        $b['items'] = DB::all("SELECT * FROM order_items WHERE order_id = ? AND status = 'active' ORDER BY id", [$b['order_id']]);
        foreach ($b['items'] as &$it) $it['addons'] = $it['addons'] ? json_decode($it['addons'], true) : [];
        unset($it);
        $b['payments'] = DB::all('SELECT p.*, u.name AS user_name FROM bill_payments p LEFT JOIN users u ON u.id = p.created_by WHERE p.bill_id = ? ORDER BY p.id', [$b['id']]);
        Response::ok($b);
    }

    public function addPayment(Request $req, string $id): void
    {
        $b = DB::row('SELECT * FROM bills WHERE id = ?', [(int) $id]);
        if (!$b || $b['status'] !== 'active') Response::notFound('Bill');
        $amt = $req->num('amount');
        $mode = $req->str('mode') ?: 'cash';
        if (!in_array($mode, self::MODES, true)) Response::error('Invalid payment mode.', 422);
        if ($amt <= 0) Response::error('Enter an amount.', 422);
        if ($amt > (float) $b['due_amount'] + 0.009) Response::error('Amount is more than the balance due (₹' . number_format((float) $b['due_amount'], 2) . ').', 422);
        DB::tx(function () use ($b, $amt, $mode, $req) {
            DB::insert('bill_payments', ['bill_id' => $b['id'], 'mode' => $mode, 'amount' => $amt, 'kind' => 'payment', 'reference' => $req->str('reference') ?: null, 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            $due = round((float) $b['due_amount'] - $amt, 2);
            DB::update('bills', ['paid_amount' => round((float) $b['paid_amount'] + $amt, 2), 'due_amount' => max(0, $due), 'payment_status' => $due <= 0.009 ? 'paid' : 'partial', 'updated_at' => Helper::now()], 'id = ?', [$b['id']]);
        });
        Helper::log('payment_collected', 'Bill', (int) $b['id'], "₹$amt via $mode");
        $this->show($req, $id);
    }

    public function cancel(Request $req, string $id): void
    {
        $b = DB::row('SELECT * FROM bills WHERE id = ?', [(int) $id]);
        if (!$b) Response::notFound('Bill');
        if ($b['status'] !== 'active') Response::error('Bill is already ' . $b['status'] . '.', 422);
        $reason = $req->str('reason');
        if ($reason === '') Response::error('A reason is required to cancel a bill.', 422);
        DB::tx(function () use ($b, $reason) {
            DB::update('bills', ['status' => 'cancelled', 'payment_status' => 'cancelled', 'cancel_reason' => mb_substr($reason, 0, 200), 'cancelled_by' => Auth::id(), 'cancelled_at' => Helper::now(), 'updated_at' => Helper::now()], 'id = ?', [$b['id']]);
            DB::update('orders', ['status' => 'cancelled', 'cancel_reason' => 'Bill cancelled: ' . mb_substr($reason, 0, 150)], 'id = ?', [$b['order_id']]);
            OrderService::consumeStock((int) $b['order_id'], (int) $b['id'], -1);
            if ($b['customer_id']) {
                if ((int) $b['points_earned']) CustomerService::addPoints((int) $b['customer_id'], -(int) $b['points_earned'], 'reverse', (int) $b['id'], 'Bill cancelled');
                if ((int) $b['points_redeemed']) CustomerService::addPoints((int) $b['customer_id'], (int) $b['points_redeemed'], 'reverse', (int) $b['id'], 'Redeemed points returned');
                DB::run('UPDATE customers SET total_spent = total_spent - ?, visits = CASE WHEN visits > 0 THEN visits - 1 ELSE 0 END WHERE id = ?', [$b['grand_total'], $b['customer_id']]);
            }
            if ($b['coupon_code']) DB::run('UPDATE coupons SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = ?', [$b['coupon_code']]);
        });
        Helper::log('bill_cancelled', 'Bill', (int) $b['id'], "{$b['bill_no']} — $reason");
        Response::ok(null, 'Bill cancelled. Stock and loyalty points were reversed.');
    }

    public function refund(Request $req, string $id): void
    {
        $b = DB::row('SELECT * FROM bills WHERE id = ?', [(int) $id]);
        if (!$b || $b['status'] !== 'active') Response::notFound('Bill');
        $amt = $req->num('amount');
        $mode = $req->str('mode') ?: 'cash';
        $reason = $req->str('reason');
        $max = round((float) $b['paid_amount'] - (float) $b['refund_amount'], 2);
        if ($amt <= 0) Response::error('Enter the refund amount.', 422);
        if ($amt > $max + 0.009) Response::error('Refund cannot exceed ₹' . number_format($max, 2) . '.', 422);
        if ($reason === '') Response::error('Please give a reason for the refund.', 422);
        if (!in_array($mode, self::MODES, true)) Response::error('Invalid refund mode.', 422);
        DB::tx(function () use ($b, $amt, $mode, $reason) {
            DB::insert('bill_payments', ['bill_id' => $b['id'], 'mode' => $mode, 'amount' => $amt, 'kind' => 'refund', 'reference' => mb_substr($reason, 0, 80), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            $ref = round((float) $b['refund_amount'] + $amt, 2);
            DB::update('bills', ['refund_amount' => $ref, 'payment_status' => $ref >= (float) $b['paid_amount'] - 0.009 ? 'refunded' : $b['payment_status'], 'updated_at' => Helper::now()], 'id = ?', [$b['id']]);
            if ($b['customer_id']) DB::run('UPDATE customers SET total_spent = total_spent - ? WHERE id = ?', [$amt, $b['customer_id']]);
        });
        Helper::log('bill_refunded', 'Bill', (int) $b['id'], "₹$amt via $mode — $reason");
        $this->show($req, $id);
    }

    public function checkCoupon(Request $req): void
    {
        $c = OrderService::validateCoupon($req->str('code'), $req->num('subtotal'));
        Response::ok($c, 'Coupon applied.');
    }
}
