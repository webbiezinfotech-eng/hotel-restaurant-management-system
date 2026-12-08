<?php
/**
 * Vendor bills (electricity, laundry, maintenance contractors, suppliers) and payments.
 * Each payment is booked as an expense automatically.
 */
class VendorController
{
    public function bills(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($v = $req->query('vendor_id')) { $where[] = 'vb.vendor_id = ?'; $p[] = (int) $v; }
        if ($s = $req->query('status')) { $where[] = 'vb.status = ?'; $p[] = $s; }
        if ($q = $req->query('q')) { $where[] = '(v.name LIKE ? OR vb.bill_no LIKE ? OR vb.description LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%"); }
        if ($req->query('from') || $req->query('to')) { [$f, $t] = $req->range(); $where[] = 'vb.bill_date >= ? AND vb.bill_date <= ?'; array_push($p, $f, $t); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $base = "FROM vendor_bills vb JOIN vendors v ON v.id = vb.vendor_id LEFT JOIN expense_categories c ON c.id = vb.category_id WHERE $w";
        $total = (int) DB::val("SELECT COUNT(*) $base", $p);
        $sum = DB::row("SELECT COALESCE(SUM(vb.amount),0) AS amount, COALESCE(SUM(vb.due_amount),0) AS due, COALESCE(SUM(CASE WHEN vb.due_amount > 0 AND vb.due_date IS NOT NULL AND vb.due_date < ? THEN vb.due_amount ELSE 0 END),0) AS overdue $base", array_merge([Helper::today()], $p));
        $rows = DB::all("SELECT vb.*, v.name AS vendor_name, v.category AS vendor_category, c.name AS category_name $base ORDER BY vb.bill_date DESC, vb.id DESC LIMIT $per OFFSET $off", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => $sum]);
    }

    public function createBill(Request $req): void
    {
        $d = Validator::clean($req->all(), [
            'vendor_id' => 'int|required', 'bill_no' => 'string|max:60', 'bill_date' => 'date|required', 'due_date' => 'date',
            'category_id' => 'int|nullable', 'description' => 'string|max:300', 'amount' => 'money|required|min:0.01',
        ]);
        if (!DB::val('SELECT COUNT(*) FROM vendors WHERE id = ?', [$d['vendor_id']])) Response::error('Choose a vendor.', 422);
        $d += ['paid_amount' => 0, 'due_amount' => $d['amount'], 'status' => 'unpaid', 'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now()];
        $id = DB::tx(function () use ($d, $req) {
            $id = DB::insert('vendor_bills', $d);
            $paid = min($d['amount'], max(0, $req->num('paid_amount')));
            if ($paid > 0) self::pay($id, $paid, $req->str('mode') ?: 'bank', $d['bill_date'], $req->str('reference'));
            return $id;
        });
        Helper::log('vendor_bill_added', 'Vendor bill', $id, '₹' . $d['amount']);
        Response::created(['id' => $id], 'Vendor bill saved.');
    }

    public function payBill(Request $req, string $id): void
    {
        $b = DB::row('SELECT * FROM vendor_bills WHERE id = ?', [(int) $id]);
        if (!$b) Response::notFound('Bill');
        $amt = $req->num('amount');
        if ($amt <= 0) Response::error('Enter an amount.', 422);
        if ($amt > (float) $b['due_amount'] + 0.009) Response::error('Amount is more than the balance due.', 422);
        DB::tx(fn() => self::pay((int) $b['id'], $amt, $req->str('mode') ?: 'bank', $req->str('paid_on') ?: Helper::today(), $req->str('reference')));
        Helper::log('vendor_paid', 'Vendor bill', (int) $b['id'], "₹$amt");
        Response::ok(null, 'Payment recorded and added to expenses.');
    }

    private static function pay(int $billId, float $amt, string $mode, string $date, string $ref = ''): void
    {
        if (!in_array($mode, ['cash', 'upi', 'card', 'bank', 'other'], true)) $mode = 'bank';
        $b = DB::row('SELECT vb.*, v.name AS vendor_name FROM vendor_bills vb JOIN vendors v ON v.id = vb.vendor_id WHERE vb.id = ?', [$billId]);
        $cat = $b['category_id'] ?: SalaryController::categoryId('Miscellaneous');
        $eid = DB::insert('expenses', [
            'category_id' => $cat, 'title' => $b['vendor_name'] . ($b['description'] ? ' · ' . $b['description'] : '') . ($b['bill_no'] ? ' (' . $b['bill_no'] . ')' : ''),
            'amount' => $amt, 'expense_date' => $date, 'payment_mode' => $mode, 'paid_to' => $b['vendor_name'], 'reference' => $ref ?: $b['bill_no'],
            'source' => 'vendor', 'source_id' => $billId, 'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now(),
        ]);
        DB::insert('vendor_payments', ['vendor_id' => $b['vendor_id'], 'bill_id' => $billId, 'amount' => $amt, 'mode' => $mode, 'paid_on' => $date, 'reference' => $ref ?: null, 'expense_id' => $eid, 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
        $paid = round((float) $b['paid_amount'] + $amt, 2);
        $due = round((float) $b['amount'] - $paid, 2);
        DB::update('vendor_bills', ['paid_amount' => $paid, 'due_amount' => max(0, $due), 'status' => $due <= 0.009 ? 'paid' : 'partial', 'updated_at' => Helper::now()], 'id = ?', [$billId]);
    }
}
