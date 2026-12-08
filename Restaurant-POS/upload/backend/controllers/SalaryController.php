<?php
/**
 * Salary records — generate monthly payroll from attendance, adjust, pay.
 * Paying a salary books an expense under "Staff Salaries" automatically.
 */
class SalaryController
{
    public function index(Request $req): void
    {
        $month = $req->query('month') ?: date('Y-m');
        $rows = DB::all(
            'SELECT sp.*, u.name, u.role, u.designation, u.salary_type
             FROM salary_payments sp JOIN users u ON u.id = sp.user_id
             WHERE sp.month = ? ORDER BY u.name',
            [$month]
        );
        $totals = ['net' => 0, 'paid' => 0, 'pending' => 0];
        foreach ($rows as $r) {
            $totals['net'] += (float) $r['net_amount'];
            if ($r['status'] === 'paid') $totals['paid'] += (float) $r['net_amount'];
            else $totals['pending'] += (float) $r['net_amount'];
        }
        $missing = (int) DB::val(
            'SELECT COUNT(*) FROM users u WHERE u.is_active = 1 AND u.base_salary > 0
             AND NOT EXISTS (SELECT 1 FROM salary_payments sp WHERE sp.user_id = u.id AND sp.month = ?)',
            [$month]
        );
        Response::ok(['month' => $month, 'rows' => $rows, 'totals' => array_map(fn($v) => round($v, 2), $totals), 'missing' => $missing]);
    }

    /** Create pending salary rows for every active staff member that has none for the month. */
    public function generate(Request $req): void
    {
        $month = $req->str('month') ?: date('Y-m');
        if (!preg_match('/^\d{4}-\d{2}$/', $month)) Response::error('Invalid month.', 422);
        $daysInMonth = (int) date('t', strtotime("$month-01"));
        $staff = DB::all(
            'SELECT * FROM users u WHERE u.is_active = 1 AND u.base_salary > 0
             AND NOT EXISTS (SELECT 1 FROM salary_payments sp WHERE sp.user_id = u.id AND sp.month = ?)',
            [$month]
        );
        $created = DB::tx(function () use ($staff, $month, $daysInMonth) {
            $n = 0;
            foreach ($staff as $u) {
                $counts = [];
                foreach (DB::all('SELECT status, COUNT(*) AS c FROM attendance WHERE user_id = ? AND att_date LIKE ? GROUP BY status', [$u['id'], "$month%"]) as $r) {
                    $counts[$r['status']] = (int) $r['c'];
                }
                $absent = ($counts['absent'] ?? 0) + 0.5 * ($counts['half_day'] ?? 0);
                $present = ($counts['present'] ?? 0) + 0.5 * ($counts['half_day'] ?? 0);
                $base = (float) $u['base_salary'];
                if ($u['salary_type'] === 'daily') {
                    $gross = round($base * $present, 2);
                    $deduct = 0;
                } else {
                    $gross = $base;
                    $deduct = round($base / $daysInMonth * $absent, 2);
                }
                DB::insert('salary_payments', [
                    'user_id' => $u['id'], 'month' => $month,
                    'working_days' => $daysInMonth, 'present_days' => $present, 'absent_days' => $absent,
                    'base_amount' => $gross, 'bonus' => 0, 'deductions' => $deduct, 'advance' => 0,
                    'net_amount' => max(0, round($gross - $deduct, 2)), 'status' => 'pending',
                    'created_at' => Helper::now(), 'updated_at' => Helper::now(),
                ]);
                $n++;
            }
            return $n;
        });
        Helper::log('payroll_generated', 'Salary', null, "$month · $created staff");
        Response::ok(['created' => $created], $created ? "Salary sheet created for $created staff." : 'All staff already have a salary record for this month.');
    }

    public function update(Request $req, string $id): void
    {
        $row = DB::row('SELECT * FROM salary_payments WHERE id = ?', [(int) $id]);
        if (!$row) Response::notFound('Salary record');
        if ($row['status'] === 'paid') Response::error('This salary is already paid and cannot be edited.', 422);
        $d = Validator::clean($req->all(), [
            'base_amount' => 'money|min:0', 'bonus' => 'money|min:0',
            'deductions' => 'money|min:0', 'advance' => 'money|min:0', 'note' => 'text|max:300',
        ], true);
        $m = array_merge($row, $d);
        $d['net_amount'] = max(0, round((float) $m['base_amount'] + (float) $m['bonus'] - (float) $m['deductions'] - (float) $m['advance'], 2));
        $d['updated_at'] = Helper::now();
        DB::update('salary_payments', $d, 'id = ?', [(int) $id]);
        Response::ok(DB::row('SELECT * FROM salary_payments WHERE id = ?', [(int) $id]), 'Salary updated.');
    }

    public function pay(Request $req, string $id): void
    {
        $row = DB::row('SELECT sp.*, u.name FROM salary_payments sp JOIN users u ON u.id = sp.user_id WHERE sp.id = ?', [(int) $id]);
        if (!$row) Response::notFound('Salary record');
        if ($row['status'] === 'paid') Response::error('Already paid.', 422);
        $mode = $req->str('payment_mode') ?: 'cash';
        if (!in_array($mode, ['cash', 'upi', 'bank', 'card', 'other'], true)) $mode = 'cash';
        $paidOn = $req->str('paid_on') ?: Helper::today();

        DB::tx(function () use ($row, $mode, $paidOn) {
            $catId = self::categoryId('Staff Salaries');
            $expenseId = DB::insert('expenses', [
                'category_id' => $catId,
                'title' => 'Salary · ' . $row['name'] . ' · ' . date('M Y', strtotime($row['month'] . '-01')),
                'amount' => $row['net_amount'], 'expense_date' => $paidOn, 'payment_mode' => $mode,
                'paid_to' => $row['name'], 'source' => 'salary', 'source_id' => $row['id'],
                'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]);
            DB::update('salary_payments', [
                'status' => 'paid', 'paid_on' => $paidOn, 'payment_mode' => $mode,
                'expense_id' => $expenseId, 'updated_at' => Helper::now(),
            ], 'id = ?', [$row['id']]);
        });
        Helper::log('salary_paid', 'Salary', (int) $id, $row['name'] . ' ₹' . $row['net_amount']);
        Response::ok(null, 'Salary marked as paid and added to expenses.');
    }

    public function destroy(Request $req, string $id): void
    {
        $row = DB::row('SELECT * FROM salary_payments WHERE id = ?', [(int) $id]);
        if (!$row) Response::notFound('Salary record');
        if ($row['status'] === 'paid') Response::error('A paid salary cannot be deleted.', 422);
        DB::delete('salary_payments', 'id = ?', [(int) $id]);
        Response::ok(null, 'Salary record removed.');
    }

    /** Find or create an expense category by name. */
    public static function categoryId(string $name): int
    {
        $id = DB::val('SELECT id FROM expense_categories WHERE name = ?', [$name]);
        if ($id) return (int) $id;
        return DB::insert('expense_categories', ['name' => $name, 'is_active' => 1, 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
    }
}
