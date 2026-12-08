<?php
/**
 * Hotel dashboard and reports.
 * Revenue (accrual) = finalised invoices by invoice date. Cash flow = payments by payment date.
 * Occupancy = room-nights sold ÷ room-nights available (active rooms).
 */
class ReportController
{
    private function r(string $a, string $b): array { return ["$a 00:00:00", "$b 23:59:59"]; }

    private function totalRooms(): int
    {
        return (int) DB::val('SELECT COUNT(*) FROM rooms WHERE is_active = 1');
    }

    /** Occupied room-nights per date within [from, to]. */
    private function nightsMap(string $from, string $to): array
    {
        $rows = DB::all(
            "SELECT check_in_date, check_out_date, rate_per_night, extra_adults, extra_adult_rate, extra_children, extra_child_rate, discount_amount
             FROM bookings WHERE room_id IS NOT NULL AND status IN ('checked_in','checked_out') AND check_in_date <= ? AND check_out_date > ?",
            [$to, $from]
        );
        $map = [];
        foreach ($rows as $b) {
            $n = Helper::nights($b['check_in_date'], $b['check_out_date']);
            $nightly = ((float) $b['rate_per_night'] + (int) $b['extra_adults'] * (float) $b['extra_adult_rate'] + (int) $b['extra_children'] * (float) $b['extra_child_rate']) - (float) $b['discount_amount'] / max(1, $n);
            for ($d = max($b['check_in_date'], $from); $d < $b['check_out_date'] && $d <= $to; $d = date('Y-m-d', strtotime("$d +1 day"))) {
                $map[$d] ??= ['nights' => 0, 'revenue' => 0.0];
                $map[$d]['nights']++;
                $map[$d]['revenue'] += $nightly;
            }
        }
        return $map;
    }

    public function dashboard(Request $req): void
    {
        $today = Helper::today();
        $total = $this->totalRooms();
        $rooms = DB::row("SELECT COALESCE(SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END),0) AS maintenance, COALESCE(SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END),0) AS blocked, COALESCE(SUM(CASE WHEN hk_status = 'dirty' THEN 1 ELSE 0 END),0) AS dirty FROM rooms WHERE is_active = 1");
        $occupied = (int) DB::val("SELECT COUNT(DISTINCT room_id) FROM bookings WHERE status = 'checked_in' AND room_id IS NOT NULL");
        $reservedToday = (int) DB::val("SELECT COUNT(*) FROM bookings WHERE status IN ('confirmed','tentative') AND check_in_date <= ? AND check_out_date > ?", [$today, $today]);
        $available = max(0, $total - $occupied - (int) $rooms['maintenance'] - (int) $rooms['blocked']);
        $checkinsDone = (int) DB::val('SELECT COUNT(*) FROM bookings WHERE actual_check_in >= ? AND actual_check_in <= ?', $this->r($today, $today));
        $checkoutsDone = (int) DB::val('SELECT COUNT(*) FROM bookings WHERE actual_check_out >= ? AND actual_check_out <= ?', $this->r($today, $today));
        $departuresDue = (int) DB::val("SELECT COUNT(*) FROM bookings WHERE status = 'checked_in' AND check_out_date <= ?", [$today]);
        $pay = DB::row("SELECT COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE -amount END),0) AS net FROM payments WHERE paid_at >= ? AND paid_at <= ?", $this->r($today, $today));
        $yPay = (float) DB::val("SELECT COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE -amount END),0) FROM payments WHERE paid_at >= ? AND paid_at <= ?", $this->r(date('Y-m-d', strtotime('-1 day')), date('Y-m-d', strtotime('-1 day'))));
        $invToday = (float) DB::val("SELECT COALESCE(SUM(grand_total),0) FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at <= ?", $this->r($today, $today));
        $pending = BookingService::pendingTotal();
        $upcoming = DB::all("SELECT b.id, b.booking_no, b.check_in_date, b.check_out_date, b.source, b.adults, b.children, b.status, g.name AS guest_name, g.is_vip, r.room_no, t.name AS room_type
                             FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN room_types t ON t.id = b.room_type_id
                             WHERE b.status IN ('confirmed','tentative') AND b.check_in_date >= ? ORDER BY b.check_in_date, b.id LIMIT 8", [$today]);
        $upcomingCount = (int) DB::val("SELECT COUNT(*) FROM bookings WHERE status IN ('confirmed','tentative') AND check_in_date > ? AND check_in_date <= ?", [$today, date('Y-m-d', strtotime('+7 days'))]);

        // Monthly revenue (last 12 months) — invoices + payments
        $start = date('Y-m-01', strtotime('-11 months', strtotime(date('Y-m-01'))));
        $inv = []; $cash = [];
        foreach (DB::all("SELECT SUBSTR(created_at,1,7) AS m, COALESCE(SUM(grand_total),0) AS t FROM invoices WHERE status = 'final' AND created_at >= ? GROUP BY SUBSTR(created_at,1,7)", [$start]) as $x) $inv[$x['m']] = (float) $x['t'];
        foreach (DB::all("SELECT SUBSTR(expense_date,1,7) AS m, COALESCE(SUM(amount),0) AS t FROM expenses WHERE expense_date >= ? GROUP BY SUBSTR(expense_date,1,7)", [$start]) as $x) $cash[$x['m']] = (float) $x['t'];
        $monthly = [];
        for ($i = 11; $i >= 0; $i--) {
            $m = date('Y-m', strtotime("-$i months", strtotime(date('Y-m-01'))));
            $monthly[] = ['label' => date('M', strtotime("$m-01")), 'tip' => date('F Y', strtotime("$m-01")), 'value' => round($inv[$m] ?? 0, 2), 'value2' => round($cash[$m] ?? 0, 2)];
        }
        // Occupancy last 14 days
        $from14 = date('Y-m-d', strtotime('-13 days'));
        $nm = $this->nightsMap($from14, $today);
        $occTrend = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i days"));
            $occTrend[] = ['label' => date('d', strtotime($d)), 'tip' => date('D, d M', strtotime($d)), 'value' => $total ? round(($nm[$d]['nights'] ?? 0) * 100 / $total, 1) : 0];
        }
        $sources = DB::all("SELECT source, COUNT(*) AS c FROM bookings WHERE created_at >= ? AND status <> 'cancelled' GROUP BY source ORDER BY c DESC", [date('Y-m-01')]);
        $hk = DB::row("SELECT COUNT(*) AS open FROM housekeeping_tasks WHERE status IN ('pending','in_progress')");
        $maint = (int) DB::val("SELECT COUNT(*) FROM maintenance_requests WHERE status <> 'resolved'");

        Response::ok([
            'rooms' => ['total' => $total, 'occupied' => $occupied, 'available' => $available, 'reserved_today' => $reservedToday, 'maintenance' => (int) $rooms['maintenance'], 'blocked' => (int) $rooms['blocked'], 'dirty' => (int) $rooms['dirty']],
            'occupancy' => $total ? round($occupied * 100 / $total, 1) : 0,
            'today' => [
                'arrivals_pending' => $reservedToday, 'checkins_done' => $checkinsDone, 'departures_pending' => $departuresDue, 'checkouts_done' => $checkoutsDone,
                'revenue' => round((float) $pay['net'], 2), 'yesterday_revenue' => round($yPay, 2), 'invoiced' => round($invToday, 2),
            ],
            'pending_payments' => $pending,
            'upcoming' => $upcoming, 'upcoming_week' => $upcomingCount,
            'monthly' => $monthly, 'occupancy_trend' => $occTrend, 'sources' => $sources,
            'housekeeping_open' => (int) $hk['open'], 'maintenance_open' => $maint,
            'in_house_guests' => (int) DB::val("SELECT COALESCE(SUM(adults + children),0) FROM bookings WHERE status = 'checked_in'"),
        ]);
    }

    public function revenue(Request $req): void
    {
        [$from, $to] = $req->range();
        $g = $req->query('group', 'day') === 'month' ? 7 : 10;
        $rows = DB::all(
            "SELECT SUBSTR(created_at,1,$g) AS period, COUNT(*) AS invoices, COALESCE(SUM(nights),0) AS nights,
                    COALESCE(SUM(room_charges + extra_person_charges - discount),0) AS room_revenue, COALESCE(SUM(service_charges),0) AS service_revenue,
                    COALESCE(SUM(total_tax),0) AS tax, COALESCE(SUM(grand_total),0) AS total, COALESCE(SUM(balance),0) AS balance
             FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at <= ? GROUP BY SUBSTR(created_at,1,$g) ORDER BY period",
            $this->r($from, $to)
        );
        $tot = [];
        foreach (['invoices', 'nights', 'room_revenue', 'service_revenue', 'tax', 'total', 'balance'] as $k) $tot[$k] = round(array_sum(array_map(fn($r) => (float) $r[$k], $rows)), 2);
        $byCat = DB::all("SELECT c.category, COALESCE(SUM(c.amount),0) AS amount FROM folio_charges c JOIN invoices i ON i.booking_id = c.booking_id AND i.status = 'final' WHERE c.is_void = 0 AND i.created_at >= ? AND i.created_at <= ? GROUP BY c.category ORDER BY amount DESC", $this->r($from, $to));
        Response::ok(['rows' => $rows, 'totals' => $tot, 'services' => $byCat]);
    }

    public function occupancy(Request $req): void
    {
        [$from, $to] = $req->range();
        $total = $this->totalRooms();
        $nm = $this->nightsMap($from, $to);
        $rows = [];
        $sumN = 0; $sumR = 0.0; $days = 0;
        for ($d = $from; $d <= $to; $d = date('Y-m-d', strtotime("$d +1 day"))) {
            $n = $nm[$d]['nights'] ?? 0; $rev = $nm[$d]['revenue'] ?? 0;
            $rows[] = ['date' => $d, 'rooms' => $total, 'sold' => $n, 'occupancy' => $total ? round($n * 100 / $total, 1) : 0, 'adr' => $n ? round($rev / $n, 2) : 0, 'revpar' => $total ? round($rev / $total, 2) : 0, 'room_revenue' => round($rev, 2)];
            $sumN += $n; $sumR += $rev; $days++;
        }
        $byType = DB::all(
            "SELECT t.name AS room_type, COUNT(DISTINCT r.id) AS rooms FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.is_active = 1 GROUP BY t.name ORDER BY t.name"
        );
        $soldByType = DB::all(
            "SELECT t.name AS room_type, b.check_in_date, b.check_out_date FROM bookings b JOIN rooms r ON r.id = b.room_id JOIN room_types t ON t.id = r.room_type_id
             WHERE b.status IN ('checked_in','checked_out') AND b.check_in_date <= ? AND b.check_out_date > ?", [$to, $from]
        );
        $nightsByType = [];
        foreach ($soldByType as $s) {
            $a = max($s['check_in_date'], $from); $z = min($s['check_out_date'], date('Y-m-d', strtotime("$to +1 day")));
            $nightsByType[$s['room_type']] = ($nightsByType[$s['room_type']] ?? 0) + max(0, (int) ((strtotime($z) - strtotime($a)) / 86400));
        }
        foreach ($byType as &$t) { $t['sold'] = $nightsByType[$t['room_type']] ?? 0; $t['occupancy'] = $t['rooms'] && $days ? round($t['sold'] * 100 / ($t['rooms'] * $days), 1) : 0; }
        Response::ok(['rows' => $rows, 'by_type' => $byType, 'totals' => [
            'room_nights_available' => $total * $days, 'room_nights_sold' => $sumN,
            'occupancy' => $total && $days ? round($sumN * 100 / ($total * $days), 1) : 0,
            'adr' => $sumN ? round($sumR / $sumN, 2) : 0, 'revpar' => $total && $days ? round($sumR / ($total * $days), 2) : 0, 'room_revenue' => round($sumR, 2),
        ]]);
    }

    public function bookings(Request $req): void
    {
        [$from, $to] = $req->range();
        $p = $this->r($from, $to);
        $bySource = DB::all("SELECT source, COUNT(*) AS bookings, COALESCE(SUM(adults + children),0) AS guests FROM bookings WHERE created_at >= ? AND created_at <= ? GROUP BY source ORDER BY bookings DESC", $p);
        $byStatus = DB::all("SELECT status, COUNT(*) AS bookings FROM bookings WHERE created_at >= ? AND created_at <= ? GROUP BY status", $p);
        $list = DB::all("SELECT b.booking_no, b.created_at, b.check_in_date, b.check_out_date, b.source, b.status, b.adults, b.children, b.rate_per_night, g.name AS guest_name, g.phone AS guest_phone, r.room_no
                         FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id WHERE b.created_at >= ? AND b.created_at <= ? ORDER BY b.created_at", $p);
        $leadTimes = array_map(fn($b) => max(0, (strtotime($b['check_in_date']) - strtotime(substr($b['created_at'], 0, 10))) / 86400), $list);
        Response::ok(['by_source' => $bySource, 'by_status' => $byStatus, 'list' => $list, 'avg_lead_days' => $leadTimes ? round(array_sum($leadTimes) / count($leadTimes), 1) : 0, 'avg_stay' => $list ? round(array_sum(array_map(fn($b) => Helper::nights($b['check_in_date'], $b['check_out_date']), $list)) / count($list), 1) : 0]);
    }

    public function movements(Request $req): void
    {
        [$from, $to] = $req->range();
        $p = $this->r($from, $to);
        $sel = 'SELECT b.booking_no, b.actual_check_in, b.actual_check_out, b.check_in_date, b.check_out_date, b.adults, b.children, b.source, g.name AS guest_name, g.phone AS guest_phone, g.nationality, g.id_type, g.id_number, g.city, r.room_no, u.name AS by_name FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id';
        $in = DB::all("$sel LEFT JOIN users u ON u.id = b.checked_in_by WHERE b.actual_check_in >= ? AND b.actual_check_in <= ? ORDER BY b.actual_check_in", $p);
        $out = DB::all("$sel LEFT JOIN users u ON u.id = b.checked_out_by WHERE b.actual_check_out >= ? AND b.actual_check_out <= ? ORDER BY b.actual_check_out", $p);
        Response::ok(['check_ins' => $in, 'check_outs' => $out]);
    }

    public function cancellations(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all("SELECT b.booking_no, b.status, b.cancelled_at, b.cancel_reason, b.cancellation_charge, b.check_in_date, b.check_out_date, b.source, b.rate_per_night, g.name AS guest_name, r.room_no
                         FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id
                         WHERE b.status IN ('cancelled','no_show') AND b.cancelled_at >= ? AND b.cancelled_at <= ? ORDER BY b.cancelled_at DESC", $this->r($from, $to));
        foreach ($rows as &$r) $r['lost_revenue'] = round(Helper::nights($r['check_in_date'], $r['check_out_date']) * (float) $r['rate_per_night'] - (float) $r['cancellation_charge'], 2);
        Response::ok(['rows' => $rows, 'charges' => round(array_sum(array_map(fn($r) => (float) $r['cancellation_charge'], $rows)), 2), 'lost' => round(array_sum(array_column($rows, 'lost_revenue')), 2)]);
    }

    public function payments(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all("SELECT mode, COUNT(*) AS count, COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE 0 END),0) AS received, COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount ELSE 0 END),0) AS refunded FROM payments WHERE paid_at >= ? AND paid_at <= ? GROUP BY mode ORDER BY received DESC", $this->r($from, $to));
        foreach ($rows as &$r) $r['net'] = round((float) $r['received'] - (float) $r['refunded'], 2);
        unset($r);
        $kinds = DB::all("SELECT kind, COUNT(*) AS count, COALESCE(SUM(amount),0) AS amount FROM payments WHERE paid_at >= ? AND paid_at <= ? GROUP BY kind", $this->r($from, $to));
        Response::ok(['rows' => $rows, 'kinds' => $kinds, 'outstanding' => BookingService::pendingTotal()]);
    }

    public function guests(Request $req): void
    {
        [$from, $to] = $req->range();
        $top = DB::all('SELECT id, name, phone, city, nationality, total_stays, total_nights, total_spent, last_stay_at FROM guests WHERE total_stays > 0 ORDER BY total_spent DESC LIMIT 25');
        $byCity = DB::all("SELECT COALESCE(NULLIF(g.city,''),'Unknown') AS city, COUNT(*) AS stays FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.status IN ('checked_in','checked_out') AND b.check_in_date >= ? AND b.check_in_date <= ? GROUP BY COALESCE(NULLIF(g.city,''),'Unknown') ORDER BY stays DESC LIMIT 10", [$from, $to]);
        $byNat = DB::all("SELECT COALESCE(NULLIF(g.nationality,''),'Unknown') AS nationality, COUNT(*) AS stays FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.status IN ('checked_in','checked_out') AND b.check_in_date >= ? AND b.check_in_date <= ? GROUP BY COALESCE(NULLIF(g.nationality,''),'Unknown') ORDER BY stays DESC", [$from, $to]);
        $new = (int) DB::val('SELECT COUNT(*) FROM guests WHERE created_at >= ? AND created_at <= ?', $this->r($from, $to));
        $repeat = (int) DB::val("SELECT COUNT(DISTINCT b.guest_id) FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE g.total_stays >= 2 AND b.check_in_date >= ? AND b.check_in_date <= ?", [$from, $to]);
        Response::ok(['top' => $top, 'by_city' => $byCity, 'by_nationality' => $byNat, 'new_guests' => $new, 'repeat_guests' => $repeat]);
    }

    public function gst(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all("SELECT i.invoice_no, i.created_at, i.nights, i.room_charges + i.extra_person_charges - i.discount AS room_value, i.room_tax_rate, i.room_tax, i.service_charges, i.service_tax, i.cgst, i.sgst, i.total_tax, i.grand_total, g.name AS guest_name, g.gstin AS guest_gstin
                         FROM invoices i JOIN guests g ON g.id = i.guest_id WHERE i.status = 'final' AND i.created_at >= ? AND i.created_at <= ? ORDER BY i.id", $this->r($from, $to));
        $tot = [];
        foreach (['room_value', 'room_tax', 'service_charges', 'service_tax', 'cgst', 'sgst', 'total_tax', 'grand_total'] as $k) $tot[$k] = round(array_sum(array_map(fn($r) => (float) $r[$k], $rows)), 2);
        $bySlab = [];
        foreach ($rows as $r) { $k = (string) (float) $r['room_tax_rate']; $bySlab[$k] ??= ['rate' => (float) $r['room_tax_rate'], 'taxable' => 0, 'tax' => 0, 'invoices' => 0]; $bySlab[$k]['taxable'] += (float) $r['room_value']; $bySlab[$k]['tax'] += (float) $r['room_tax']; $bySlab[$k]['invoices']++; }
        Response::ok(['rows' => $rows, 'totals' => $tot, 'slabs' => array_values($bySlab), 'gstin' => Helper::setting('gstin'), 'sac' => Helper::setting('sac_code', '996311')]);
    }

    public function expenses(Request $req): void
    {
        [$from, $to] = $req->range();
        $rows = DB::all('SELECT c.name AS category, COUNT(*) AS count, COALESCE(SUM(e.amount),0) AS amount FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.expense_date >= ? AND e.expense_date <= ? GROUP BY c.name ORDER BY amount DESC', [$from, $to]);
        $list = DB::all('SELECT e.*, c.name AS category_name FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.expense_date >= ? AND e.expense_date <= ? ORDER BY e.expense_date, e.id', [$from, $to]);
        Response::ok(['rows' => $rows, 'list' => $list, 'total' => round(array_sum(array_map(fn($r) => (float) $r['amount'], $rows)), 2)]);
    }

    public function pnl(Request $req): void
    {
        [$from, $to] = $req->range();
        $inv = DB::row("SELECT COALESCE(SUM(room_charges + extra_person_charges - discount),0) AS room, COALESCE(SUM(service_charges),0) AS services, COALESCE(SUM(total_tax),0) AS tax, COUNT(*) AS invoices FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at <= ?", $this->r($from, $to));
        $cancel = (float) DB::val("SELECT COALESCE(SUM(cancellation_charge),0) FROM bookings WHERE status IN ('cancelled','no_show') AND cancelled_at >= ? AND cancelled_at <= ?", $this->r($from, $to));
        $cats = DB::all('SELECT c.name AS category, COALESCE(SUM(e.amount),0) AS amount FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.expense_date >= ? AND e.expense_date <= ? GROUP BY c.name ORDER BY amount DESC', [$from, $to]);
        $revenue = round((float) $inv['room'] + (float) $inv['services'] + $cancel, 2);
        $exp = round(array_sum(array_map(fn($r) => (float) $r['amount'], $cats)), 2);
        // cash flow
        $in = (float) DB::val("SELECT COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE -amount END),0) FROM payments WHERE paid_at >= ? AND paid_at <= ?", $this->r($from, $to));
        $months = [];
        foreach (DB::all("SELECT SUBSTR(created_at,1,7) AS m, COALESCE(SUM(room_charges + extra_person_charges - discount + service_charges),0) AS v FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at <= ? GROUP BY SUBSTR(created_at,1,7)", $this->r($from, $to)) as $x) $months[$x['m']]['revenue'] = (float) $x['v'];
        foreach (DB::all('SELECT SUBSTR(expense_date,1,7) AS m, COALESCE(SUM(amount),0) AS v FROM expenses WHERE expense_date >= ? AND expense_date <= ? GROUP BY SUBSTR(expense_date,1,7)', [$from, $to]) as $x) $months[$x['m']]['expenses'] = (float) $x['v'];
        foreach (DB::all("SELECT SUBSTR(paid_at,1,7) AS m, COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE -amount END),0) AS v FROM payments WHERE paid_at >= ? AND paid_at <= ? GROUP BY SUBSTR(paid_at,1,7)", $this->r($from, $to)) as $x) $months[$x['m']]['cash_in'] = (float) $x['v'];
        ksort($months);
        $monthly = [];
        foreach ($months as $m => $v) $monthly[] = ['month' => $m, 'revenue' => round($v['revenue'] ?? 0, 2), 'expenses' => round($v['expenses'] ?? 0, 2), 'cash_in' => round($v['cash_in'] ?? 0, 2), 'profit' => round(($v['revenue'] ?? 0) - ($v['expenses'] ?? 0), 2), 'net_cash' => round(($v['cash_in'] ?? 0) - ($v['expenses'] ?? 0), 2)];
        Response::ok([
            'room_revenue' => round((float) $inv['room'], 2), 'service_revenue' => round((float) $inv['services'], 2), 'cancellation_income' => round($cancel, 2),
            'revenue' => $revenue, 'gst_collected' => round((float) $inv['tax'], 2), 'invoices' => (int) $inv['invoices'],
            'expenses' => $cats, 'total_expenses' => $exp, 'net_profit' => round($revenue - $exp, 2),
            'margin' => $revenue > 0 ? round(($revenue - $exp) * 100 / $revenue, 1) : 0,
            'cash_in' => round($in, 2), 'cash_out' => $exp, 'net_cash_flow' => round($in - $exp, 2), 'monthly' => $monthly,
            'receivables' => BookingService::pendingTotal()['amount'],
            'payables' => round((float) DB::val('SELECT COALESCE(SUM(due_amount),0) FROM vendor_bills'), 2),
        ]);
    }

    public function staff(Request $req): void
    {
        [$from, $to] = $req->range();
        $p = $this->r($from, $to);
        $rows = DB::all("SELECT u.id, u.name, u.role,
                (SELECT COUNT(*) FROM bookings b WHERE b.created_by = u.id AND b.created_at >= ? AND b.created_at <= ?) AS bookings,
                (SELECT COUNT(*) FROM bookings b WHERE b.checked_in_by = u.id AND b.actual_check_in >= ? AND b.actual_check_in <= ?) AS checkins,
                (SELECT COUNT(*) FROM bookings b WHERE b.checked_out_by = u.id AND b.actual_check_out >= ? AND b.actual_check_out <= ?) AS checkouts,
                (SELECT COUNT(*) FROM housekeeping_tasks h WHERE h.assigned_to = u.id AND h.status IN ('done','verified') AND h.completed_at >= ? AND h.completed_at <= ?) AS rooms_cleaned,
                (SELECT COUNT(*) FROM attendance a WHERE a.user_id = u.id AND a.status = 'present' AND a.att_date >= ? AND a.att_date <= ?) AS days_present
             FROM users u WHERE u.is_active = 1 ORDER BY u.name", array_merge($p, $p, $p, $p, [$from, $to]));
        Response::ok(['rows' => $rows]);
    }
}
