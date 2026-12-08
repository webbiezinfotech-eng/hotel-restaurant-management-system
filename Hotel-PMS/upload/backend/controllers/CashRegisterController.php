<?php
/**
 * Cash register (cash drawer) sessions — open with float, track pay-in / pay-out,
 * close with counted cash; the system computes expected cash and the difference.
 */
class CashRegisterController
{
    private function compute(array $reg): array
    {
        $from = $reg['opened_at'];
        $to = $reg['closed_at'] ?: Helper::now();
        $cashSales = AppMeta::cashCollected($from, $to);
        $payIn = (float) DB::val("SELECT COALESCE(SUM(amount),0) FROM cash_movements WHERE register_id = ? AND type = 'in'", [$reg['id']]);
        $payOut = (float) DB::val("SELECT COALESCE(SUM(amount),0) FROM cash_movements WHERE register_id = ? AND type = 'out'", [$reg['id']]);
        $cashExp = (float) DB::val("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE payment_mode = 'cash' AND created_at >= ? AND created_at <= ?", [$from, $to]);
        $expected = round((float) $reg['opening_cash'] + $cashSales + $payIn - $payOut - $cashExp, 2);
        $reg['cash_sales'] = round($cashSales, 2);
        $reg['pay_in'] = round($payIn, 2);
        $reg['pay_out'] = round($payOut, 2);
        $reg['cash_expenses'] = round($cashExp, 2);
        $reg['expected_cash'] = $expected;
        return $reg;
    }

    public function current(Request $req): void
    {
        $reg = DB::row("SELECT r.*, u.name AS opened_by_name FROM cash_registers r LEFT JOIN users u ON u.id = r.opened_by WHERE r.status = 'open' ORDER BY r.id DESC LIMIT 1");
        if (!$reg) Response::ok(null);
        $reg = $this->compute($reg);
        $reg['movements'] = DB::all('SELECT m.*, u.name AS user_name FROM cash_movements m LEFT JOIN users u ON u.id = m.created_by WHERE register_id = ? ORDER BY m.id DESC', [$reg['id']]);
        Response::ok($reg);
    }

    public function open(Request $req): void
    {
        if (DB::val("SELECT COUNT(*) FROM cash_registers WHERE status = 'open'")) Response::error('A register session is already open. Close it first.', 422);
        $opening = $req->num('opening_cash');
        if ($opening < 0) Response::error('Opening cash cannot be negative.', 422);
        $id = DB::insert('cash_registers', [
            'opened_by' => Auth::id(), 'opened_at' => Helper::now(), 'opening_cash' => $opening,
            'status' => 'open', 'note' => $req->str('note'),
        ]);
        Helper::log('register_opened', 'Cash Register', $id, "Opening ₹$opening");
        Response::ok(['id' => $id], 'Cash register opened.');
    }

    public function movement(Request $req): void
    {
        $reg = DB::row("SELECT * FROM cash_registers WHERE status = 'open' ORDER BY id DESC LIMIT 1");
        if (!$reg) Response::error('Open the cash register first.', 422);
        $type = $req->str('type') === 'out' ? 'out' : 'in';
        $amount = $req->num('amount');
        if ($amount <= 0) Response::error('Amount must be greater than zero.', 422);
        $reason = $req->str('reason');
        if ($reason === '') Response::error('Please enter a reason.', 422);
        DB::insert('cash_movements', [
            'register_id' => $reg['id'], 'type' => $type, 'amount' => $amount,
            'reason' => mb_substr($reason, 0, 200), 'created_by' => Auth::id(), 'created_at' => Helper::now(),
        ]);
        Response::ok(null, $type === 'in' ? 'Cash added to drawer.' : 'Cash removed from drawer.');
    }

    public function close(Request $req): void
    {
        $reg = DB::row("SELECT * FROM cash_registers WHERE status = 'open' ORDER BY id DESC LIMIT 1");
        if (!$reg) Response::error('No open register session.', 422);
        if (!is_numeric($req->input('counted_cash'))) Response::error('Enter the counted cash amount.', 422);
        $counted = $req->num('counted_cash');
        $reg['closed_at'] = Helper::now();
        $c = $this->compute($reg);
        DB::update('cash_registers', [
            'closed_by' => Auth::id(), 'closed_at' => $reg['closed_at'],
            'cash_sales' => $c['cash_sales'], 'pay_in' => $c['pay_in'], 'pay_out' => $c['pay_out'],
            'cash_expenses' => $c['cash_expenses'], 'expected_cash' => $c['expected_cash'],
            'counted_cash' => $counted, 'difference' => round($counted - $c['expected_cash'], 2),
            'status' => 'closed', 'note' => trim(($reg['note'] ?? '') . ' ' . $req->str('note')),
        ], 'id = ?', [$reg['id']]);
        Helper::log('register_closed', 'Cash Register', (int) $reg['id'], "Counted ₹$counted, expected ₹{$c['expected_cash']}");
        Response::ok(null, 'Register closed. Difference: ₹' . number_format($counted - $c['expected_cash'], 2));
    }

    public function history(Request $req): void
    {
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM cash_registers WHERE status = 'closed'");
        $rows = DB::all(
            "SELECT r.*, a.name AS opened_by_name, b.name AS closed_by_name
             FROM cash_registers r LEFT JOIN users a ON a.id = r.opened_by LEFT JOIN users b ON b.id = r.closed_by
             WHERE r.status = 'closed' ORDER BY r.id DESC LIMIT $per OFFSET $off"
        );
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per]);
    }
}
