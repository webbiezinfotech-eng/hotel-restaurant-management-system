<?php
/**
 * Dashboard + all reports. Revenue = active bills (cancelled bills excluded), refunds subtracted.
 * "Net sales" = amount collected from customers incl. GST; "Sales ex-GST" excludes tax.
 */
class ReportController
{
    /** Ex-tax revenue of a bill after proportional refund. */
    private const EX_TAX = "(b.taxable_amount - CASE WHEN b.grand_total > 0 THEN b.refund_amount * 1.0 * b.taxable_amount / b.grand_total ELSE 0 END)";

    private function dayRange(string $from, string $to): array
    {
        return ["$from 00:00:00", "$to 23:59:59"];
    }

    private function salesBetween(string $from, string $to): array
    {
        return DB::row(
            'SELECT COUNT(*) AS bills, COALESCE(SUM(b.grand_total - b.refund_amount),0) AS net, COALESCE(SUM(' . self::EX_TAX . '),0) AS ex_tax,
                    COALESCE(SUM(b.tax_total),0) AS tax, COALESCE(SUM(b.discount_amount),0) AS discount, COALESCE(SUM(b.due_amount),0) AS due
             FROM bills b WHERE b.status = \'active\' AND b.created_at >= ? AND b.created_at <= ?',
            $this->dayRange($from, $to)
        );
    }

    private function expensesBetween(string $from, string $to): float
    {
        return (float) DB::val('SELECT COALESCE(SUM(amount),0) FROM expenses WHERE expense_date >= ? AND expense_date <= ?', [$from, $to]);
    }

    /** Daily totals map for a date span: ['Y-m-d' => ['sales'=>, 'orders'=>]] */
    private function dailyMap(string $from, string $to): array
    {
        $rows = DB::all(
            "SELECT SUBSTR(b.created_at,1,10) AS d, COUNT(*) AS bills, COALESCE(SUM(b.grand_total - b.refund_amount),0) AS sales
             FROM bills b WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ? GROUP BY SUBSTR(b.created_at,1,10)",
            $this->dayRange($from, $to)
        );
        $exp = DB::all('SELECT expense_date AS d, COALESCE(SUM(amount),0) AS amt FROM expenses WHERE expense_date >= ? AND expense_date <= ? GROUP BY expense_date', [$from, $to]);
        $m = [];
        foreach ($rows as $r) $m[$r['d']] = ['sales' => (float) $r['sales'], 'bills' => (int) $r['bills'], 'expenses' => 0.0];
        foreach ($exp as $e) { $m[$e['d']] ??= ['sales' => 0.0, 'bills' => 0, 'expenses' => 0.0]; $m[$e['d']]['expenses'] = (float) $e['amt']; }
        return $m;
    }

    private function trend(string $mode): array
    {
        $out = [];
        if ($mode === 'monthly') {
            $start = date('Y-m-01', strtotime('-11 months', strtotime(date('Y-m-01'))));
            $m = $this->dailyMap($start, Helper::today());
            for ($i = 11; $i >= 0; $i--) {
                $ym = date('Y-m', strtotime("-$i months", strtotime(date('Y-m-01'))));
                $s = $e = 0;
                foreach ($m as $d => $v) if (str_starts_with($d, $ym)) { $s += $v['sales']; $e += $v['expenses']; }
                $out[] = ['label' => date('M', strtotime("$ym-01")), 'tip' => date('F Y', strtotime("$ym-01")), 'value' => round($s, 2), 'value2' => round($e, 2)];
            }
        } elseif ($mode === 'weekly') {
            $monday = strtotime('monday this week');
            $start = date('Y-m-d', strtotime('-11 weeks', $monday));
            $m = $this->dailyMap($start, Helper::today());
            for ($i = 11; $i >= 0; $i--) {
                $ws = strtotime("-$i weeks", $monday);
                $s = $e = 0;
                for ($k = 0; $k < 7; $k++) { $d = date('Y-m-d', strtotime("+$k days", $ws)); $s += $m[$d]['sales'] ?? 0; $e += $m[$d]['expenses'] ?? 0; }
                $out[] = ['label' => date('d M', $ws), 'tip' => 'Week of ' . date('d M Y', $ws), 'value' => round($s, 2), 'value2' => round($e, 2)];
            }
        } else {
            $start = date('Y-m-d', strtotime('-13 days'));
            $m = $this->dailyMap($start, Helper::today());
            for ($i = 13; $i >= 0; $i--) {
                $d = date('Y-m-d', strtotime("-$i days"));
                $out[] = ['label' => date('d', strtotime($d)), 'tip' => date('D, d M', strtotime($d)), 'value' => round($m[$d]['sales'] ?? 0, 2), 'value2' => round($m[$d]['expenses'] ?? 0, 2)];
            }
        }
        return $out;
    }

    public function dashboard(Request $req): void
    {
        $today = Helper::today();
        $yday = date('Y-m-d', strtotime('-1 day'));
        $t = $this->salesBetween($today, $today);
        $y = $this->salesBetween($yday, $yday);
        $exp = $this->expensesBetween($today, $today);
        [$a, $b] = $this->dayRange($today, $today);

        $orders = DB::row(
            "SELECT COUNT(*) AS total,
                    COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END),0) AS completed,
                    COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END),0) AS cancelled
             FROM orders WHERE created_at >= ? AND created_at <= ?", [$a, $b]
        );
        $orders['pending'] = (int) DB::val('SELECT COUNT(*) FROM orders WHERE status IN ' . DB::in(OrderService::OPEN), OrderService::OPEN);
        $orders['qr_pending'] = (int) DB::val("SELECT COUNT(DISTINCT order_id) FROM kots WHERE status = 'pending'");

        $period = $req->query('period', 'today');
        [$pf, $pt] = match ($period) { 'week' => [date('Y-m-d', strtotime('-6 days')), $today], 'month' => [date('Y-m-01'), $today], default => [$today, $today] };
        $best = DB::all(
            "SELECT oi.name, SUM(oi.qty) AS qty, SUM(oi.line_total) AS revenue
             FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN bills b ON b.order_id = o.id AND b.status = 'active'
             WHERE oi.status = 'active' AND b.created_at >= ? AND b.created_at <= ?
             GROUP BY oi.name ORDER BY qty DESC LIMIT 6",
            $this->dayRange($pf, $pt)
        );
        $types = DB::all("SELECT order_type, COUNT(*) AS c, COALESCE(SUM(grand_total - refund_amount),0) AS amount FROM bills WHERE status = 'active' AND created_at >= ? AND created_at <= ? GROUP BY order_type", [$a, $b]);
        $modes = DB::all(
            "SELECT p.mode, COALESCE(SUM(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END),0) AS amount
             FROM bill_payments p JOIN bills b ON b.id = p.bill_id WHERE b.status = 'active' AND p.created_at >= ? AND p.created_at <= ? GROUP BY p.mode", [$a, $b]
        );
        $tables = DB::row("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'occupied' THEN 1 ELSE 0 END),0) AS occupied FROM dining_tables WHERE is_active = 1");
        $recent = DB::all("SELECT b.id, b.bill_no, b.grand_total, b.payment_status, b.order_type, b.created_at, t.name AS table_name, c.name AS customer_name
                           FROM bills b JOIN orders o ON o.id = b.order_id LEFT JOIN dining_tables t ON t.id = o.table_id LEFT JOIN customers c ON c.id = b.customer_id
                           WHERE b.status = 'active' ORDER BY b.id DESC LIMIT 6");
        $reservations = DB::all("SELECT r.*, t.name AS table_name FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id WHERE r.reserved_for >= ? AND r.reserved_for <= ? AND r.status IN ('booked','seated') ORDER BY r.reserved_for", [$a, $b]);
        $low = (int) DB::val('SELECT COUNT(*) FROM ingredients WHERE is_active = 1 AND current_stock <= min_stock');

        Response::ok([
            'today' => [
                'sales' => round((float) $t['net'], 2), 'sales_ex_tax' => round((float) $t['ex_tax'], 2), 'bills' => (int) $t['bills'],
                'tax' => round((float) $t['tax'], 2), 'discount' => round((float) $t['discount'], 2), 'due' => round((float) $t['due'], 2),
                'expenses' => round($exp, 2), 'profit' => round((float) $t['ex_tax'] - $exp, 2),
                'avg_bill' => (int) $t['bills'] ? round((float) $t['net'] / (int) $t['bills'], 2) : 0,
                'yesterday_sales' => round((float) $y['net'], 2),
            ],
            'orders' => array_map('intval', $orders),
            'best_sellers' => $best,
            'order_types' => $types,
            'payment_modes' => $modes,
            'trend' => $this->trend($req->query('trend', 'daily')),
            'tables' => $tables,
            'recent_bills' => $recent,
            'reservations' => $reservations,
            'low_stock' => $low,
        ]);
    }

    // ---------------- Reports ----------------

    public function sales(Request $req): void
    {
        [$from, $to] = $req->range();
        $group = $req->query('group', 'day') === 'month' ? 7 : 10;
        $rows = DB::all(
            "SELECT SUBSTR(b.created_at,1,$group) AS period, COUNT(*) AS bills,
                    COALESCE(SUM(b.subtotal),0) AS gross, COALESCE(SUM(b.discount_amount),0) AS discount,
                    COALESCE(SUM(b.service_charge + b.packaging_charge + b.delivery_charge),0) AS charges,
                    COALESCE(SUM(b.tax_total),0) AS tax, COALESCE(SUM(b.round_off),0) AS round_off,
                    COALESCE(SUM(b.grand_total),0) AS total, COALESCE(SUM(b.refund_amount),0) AS refunds,
                    COALESCE(SUM(b.grand_total - b.refund_amount),0) AS net, COALESCE(SUM(b.due_amount),0) AS due
             FROM bills b WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ?
             GROUP BY SUBSTR(b.created_at,1,$group) ORDER BY period",
            $this->dayRange($from, $to)
        );
        $tot = [];
        foreach (['bills', 'gross', 'discount', 'charges', 'tax', 'round_off', 'total', 'refunds', 'net', 'due'] as $k) $tot[$k] = round(array_sum(array_map(fn($r) => (float) $r[$k], $rows)), 2);
        $tot['avg_bill'] = $tot['bills'] ? round($tot['net'] / $tot['bills'], 2) : 0;
        $tot['cancelled'] = DB::row("SELECT COUNT(*) AS count, COALESCE(SUM(grand_total),0) AS amount FROM bills WHERE status = 'cancelled' AND created_at >= ? AND created_at <= ?", $this->dayRange($from, $to));
        Response::ok(['rows' => $rows, 'totals' => $tot]);
    }

    public function items(Request $req): void
    {
        [$from, $to] = $req->range();
        $p = $this->dayRange($from, $to);
        $extra = '';
        if ($c = $req->query('category')) { $extra = ' AND oi.category_name = ?'; $p[] = $c; }
        $rows = DB::all(
            "SELECT oi.name, oi.category_name, oi.food_type, SUM(oi.qty) AS qty, SUM(oi.line_total) AS revenue, COUNT(DISTINCT oi.order_id) AS orders
             FROM order_items oi JOIN bills b ON b.order_id = oi.order_id AND b.status = 'active'
             WHERE oi.status = 'active' AND b.created_at >= ? AND b.created_at <= ? $extra
             GROUP BY oi.name, oi.category_name, oi.food_type ORDER BY revenue DESC",
            $p
        );
        $total = array_sum(array_map(fn($r) => (float) $r['revenue'], $rows));
        foreach ($rows as &$r) $r['share'] = $total > 0 ? round((float) $r['revenue'] * 100 / $total, 1) : 0;
        Response::ok(['rows' => $rows, 'total' => round($total, 2)]);
    }

    public function categories(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all(
            "SELECT COALESCE(oi.category_name, 'Other') AS category, SUM(oi.qty) AS qty, SUM(oi.line_total) AS revenue, COUNT(DISTINCT oi.name) AS items
             FROM order_items oi JOIN bills b ON b.order_id = oi.order_id AND b.status = 'active'
             WHERE oi.status = 'active' AND b.created_at >= ? AND b.created_at <= ?
             GROUP BY COALESCE(oi.category_name, 'Other') ORDER BY revenue DESC",
            $this->dayRange($from, $to)
        );
        $total = array_sum(array_map(fn($r) => (float) $r['revenue'], $rows));
        foreach ($rows as &$r) $r['share'] = $total > 0 ? round((float) $r['revenue'] * 100 / $total, 1) : 0;
        Response::ok(['rows' => $rows, 'total' => round($total, 2)]);
    }

    public function payments(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all(
            "SELECT p.mode, COUNT(*) AS count,
                    COALESCE(SUM(CASE WHEN p.kind = 'payment' THEN p.amount ELSE 0 END),0) AS received,
                    COALESCE(SUM(CASE WHEN p.kind = 'refund' THEN p.amount ELSE 0 END),0) AS refunded
             FROM bill_payments p JOIN bills b ON b.id = p.bill_id
             WHERE b.status = 'active' AND p.created_at >= ? AND p.created_at <= ? GROUP BY p.mode ORDER BY received DESC",
            $this->dayRange($from, $to)
        );
        foreach ($rows as &$r) $r['net'] = round((float) $r['received'] - (float) $r['refunded'], 2);
        unset($r);
        $due = DB::row("SELECT COUNT(*) AS bills, COALESCE(SUM(due_amount),0) AS amount FROM bills WHERE status = 'active' AND due_amount > 0");
        Response::ok(['rows' => $rows, 'outstanding' => $due]);
    }

    public function gst(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all(
            "SELECT SUBSTR(b.created_at,1,10) AS date, b.tax_rate, COUNT(*) AS bills, COALESCE(SUM(b.taxable_amount),0) AS taxable,
                    COALESCE(SUM(b.cgst),0) AS cgst, COALESCE(SUM(b.sgst),0) AS sgst, COALESCE(SUM(b.tax_total),0) AS tax, COALESCE(SUM(b.grand_total),0) AS total
             FROM bills b WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ?
             GROUP BY SUBSTR(b.created_at,1,10), b.tax_rate ORDER BY date",
            $this->dayRange($from, $to)
        );
        $tot = [];
        foreach (['bills', 'taxable', 'cgst', 'sgst', 'tax', 'total'] as $k) $tot[$k] = round(array_sum(array_map(fn($r) => (float) $r[$k], $rows)), 2);
        $bills = DB::all("SELECT b.bill_no, b.created_at, b.taxable_amount, b.tax_rate, b.cgst, b.sgst, b.grand_total, c.name AS customer_name FROM bills b LEFT JOIN customers c ON c.id = b.customer_id WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ? ORDER BY b.id", $this->dayRange($from, $to));
        Response::ok(['rows' => $rows, 'totals' => $tot, 'bills' => $bills, 'gstin' => Helper::setting('gstin')]);
    }

    public function expenses(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all(
            'SELECT c.name AS category, COUNT(*) AS count, COALESCE(SUM(e.amount),0) AS amount FROM expenses e JOIN expense_categories c ON c.id = e.category_id
             WHERE e.expense_date >= ? AND e.expense_date <= ? GROUP BY c.name ORDER BY amount DESC',
            [$from, $to]
        );
        $list = DB::all('SELECT e.*, c.name AS category_name FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.expense_date >= ? AND e.expense_date <= ? ORDER BY e.expense_date, e.id', [$from, $to]);
        Response::ok(['rows' => $rows, 'list' => $list, 'total' => round(array_sum(array_map(fn($r) => (float) $r['amount'], $rows)), 2)]);
    }

    public function pnl(Request $req): void
    {
        [$from, $to] = $req->range();
        $s = $this->salesBetween($from, $to);
        $cats = DB::all(
            'SELECT c.name AS category, COALESCE(SUM(e.amount),0) AS amount FROM expenses e JOIN expense_categories c ON c.id = e.category_id
             WHERE e.expense_date >= ? AND e.expense_date <= ? GROUP BY c.name ORDER BY amount DESC',
            [$from, $to]
        );
        $totalExp = array_sum(array_map(fn($r) => (float) $r['amount'], $cats));
        $cogs = 0.0;
        foreach ($cats as $c) if ($c['category'] === 'Raw Material Purchase') $cogs = (float) $c['amount'];
        $revenue = round((float) $s['ex_tax'], 2);
        $wastage = (float) DB::val("SELECT COALESCE(SUM(-qty * unit_cost),0) FROM stock_movements WHERE type = 'wastage' AND created_at >= ? AND created_at <= ?", $this->dayRange($from, $to));
        $months = [];
        foreach (DB::all("SELECT SUBSTR(b.created_at,1,7) AS m, COALESCE(SUM(" . self::EX_TAX . "),0) AS rev FROM bills b WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ? GROUP BY SUBSTR(b.created_at,1,7)", $this->dayRange($from, $to)) as $r) $months[$r['m']]['revenue'] = (float) $r['rev'];
        foreach (DB::all('SELECT SUBSTR(expense_date,1,7) AS m, COALESCE(SUM(amount),0) AS amt FROM expenses WHERE expense_date >= ? AND expense_date <= ? GROUP BY SUBSTR(expense_date,1,7)', [$from, $to]) as $r) $months[$r['m']]['expenses'] = (float) $r['amt'];
        ksort($months);
        $monthly = [];
        foreach ($months as $m => $v) $monthly[] = ['month' => $m, 'revenue' => round($v['revenue'] ?? 0, 2), 'expenses' => round($v['expenses'] ?? 0, 2), 'profit' => round(($v['revenue'] ?? 0) - ($v['expenses'] ?? 0), 2)];
        Response::ok([
            'revenue' => $revenue, 'gst_collected' => round((float) $s['tax'], 2), 'gross_collected' => round((float) $s['net'], 2),
            'discounts' => round((float) $s['discount'], 2), 'bills' => (int) $s['bills'],
            'cogs' => round($cogs, 2), 'gross_profit' => round($revenue - $cogs, 2),
            'expenses' => $cats, 'total_expenses' => round($totalExp, 2), 'operating_expenses' => round($totalExp - $cogs, 2),
            'net_profit' => round($revenue - $totalExp, 2), 'margin' => $revenue > 0 ? round(($revenue - $totalExp) * 100 / $revenue, 1) : 0,
            'wastage' => round($wastage, 2), 'monthly' => $monthly,
            'receivables' => round((float) DB::val("SELECT COALESCE(SUM(due_amount),0) FROM bills WHERE status = 'active'"), 2),
            'payables' => round((float) DB::val('SELECT COALESCE(SUM(due_amount),0) FROM purchases'), 2),
        ]);
    }

    public function staff(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all(
            "SELECT u.id, u.name, u.role, COUNT(b.id) AS bills, COALESCE(SUM(b.grand_total - b.refund_amount),0) AS sales, COALESCE(SUM(o.guests),0) AS guests
             FROM bills b JOIN orders o ON o.id = b.order_id JOIN users u ON u.id = o.waiter_id
             WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ? GROUP BY u.id, u.name, u.role ORDER BY sales DESC",
            $this->dayRange($from, $to)
        );
        foreach ($rows as &$r) $r['avg_bill'] = (int) $r['bills'] ? round((float) $r['sales'] / (int) $r['bills'], 2) : 0;
        Response::ok(['rows' => $rows]);
    }

    public function hourly(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all("SELECT SUBSTR(b.created_at,12,2) AS h, COUNT(*) AS bills, COALESCE(SUM(b.grand_total - b.refund_amount),0) AS sales FROM bills b WHERE b.status = 'active' AND b.created_at >= ? AND b.created_at <= ? GROUP BY SUBSTR(b.created_at,12,2) ORDER BY h", $this->dayRange($from, $to));
        $m = [];
        foreach ($rows as $r) $m[(int) $r['h']] = $r;
        $out = [];
        for ($h = 0; $h < 24; $h++) $out[] = ['hour' => $h, 'bills' => (int) ($m[$h]['bills'] ?? 0), 'sales' => round((float) ($m[$h]['sales'] ?? 0), 2)];
        $types = DB::all("SELECT order_type, COUNT(*) AS bills, COALESCE(SUM(grand_total - refund_amount),0) AS sales FROM bills WHERE status = 'active' AND created_at >= ? AND created_at <= ? GROUP BY order_type", $this->dayRange($from, $to));
        Response::ok(['hours' => $out, 'types' => $types]);
    }

    public function cancellations(Request $req): void
    {
        [$from, $to] = $req->range();
        $r = $this->dayRange($from, $to);
        $bills = DB::all("SELECT b.bill_no, b.grand_total, b.cancel_reason, b.cancelled_at, u.name AS by_name FROM bills b LEFT JOIN users u ON u.id = b.cancelled_by WHERE b.status = 'cancelled' AND b.cancelled_at >= ? AND b.cancelled_at <= ? ORDER BY b.id DESC", $r);
        $orders = DB::all("SELECT o.order_no, o.subtotal, o.cancel_reason, o.updated_at, o.order_type FROM orders o WHERE o.status = 'cancelled' AND o.updated_at >= ? AND o.updated_at <= ? AND (o.cancel_reason IS NULL OR o.cancel_reason NOT LIKE 'Merged%') ORDER BY o.id DESC", $r);
        $items = DB::all("SELECT oi.name, oi.qty, oi.line_total, oi.cancel_reason, o.order_no, oi.created_at FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.status = 'cancelled' AND oi.created_at >= ? AND oi.created_at <= ? ORDER BY oi.id DESC", $r);
        $refunds = DB::all("SELECT b.bill_no, p.amount, p.mode, p.reference AS reason, p.created_at FROM bill_payments p JOIN bills b ON b.id = p.bill_id WHERE p.kind = 'refund' AND p.created_at >= ? AND p.created_at <= ? ORDER BY p.id DESC", $r);
        Response::ok(['bills' => $bills, 'orders' => $orders, 'items' => $items, 'refunds' => $refunds]);
    }
}
