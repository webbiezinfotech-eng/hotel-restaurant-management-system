<?php
class AttendanceController
{
    private const STATUSES = ['present', 'absent', 'half_day', 'leave', 'off'];

    /** All active staff with their attendance for one date. */
    public function day(Request $req): void
    {
        $date = $req->query('date') ?: Helper::today();
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) Response::error('Invalid date.', 422);
        $rows = DB::all(
            "SELECT u.id AS user_id, u.name, u.role, u.designation, s.name AS shift_name, s.start_time, s.end_time,
                    a.id AS attendance_id, a.status, a.check_in, a.check_out, a.note
             FROM users u
             LEFT JOIN shifts s ON s.id = u.shift_id
             LEFT JOIN attendance a ON a.user_id = u.id AND a.att_date = ?
             WHERE u.is_active = 1
             ORDER BY u.name",
            [$date]
        );
        $summary = array_fill_keys(self::STATUSES, 0);
        $summary['unmarked'] = 0;
        foreach ($rows as $r) {
            if ($r['status']) $summary[$r['status']]++;
            else $summary['unmarked']++;
        }
        Response::ok(['date' => $date, 'rows' => $rows, 'summary' => $summary]);
    }

    /** Bulk save: { date, records: [{user_id, status, check_in, check_out, note}] } */
    public function save(Request $req): void
    {
        $date = $req->str('date') ?: Helper::today();
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) Response::error('Invalid date.', 422);
        if ($date > Helper::today()) Response::error('Attendance cannot be marked for a future date.', 422);
        $records = $req->input('records', []);
        if (!is_array($records) || !$records) Response::error('Nothing to save.', 422);

        $count = DB::tx(function () use ($records, $date) {
            $n = 0;
            foreach ($records as $r) {
                $uid = (int) ($r['user_id'] ?? 0);
                $status = (string) ($r['status'] ?? '');
                if (!$uid || !in_array($status, self::STATUSES, true)) continue;
                $data = [
                    'status'    => $status,
                    'check_in'  => $this->time($r['check_in'] ?? null),
                    'check_out' => $this->time($r['check_out'] ?? null),
                    'note'      => mb_substr((string) ($r['note'] ?? ''), 0, 200),
                    'marked_by' => Auth::id(),
                    'updated_at'=> Helper::now(),
                ];
                $id = DB::val('SELECT id FROM attendance WHERE user_id = ? AND att_date = ?', [$uid, $date]);
                if ($id) DB::update('attendance', $data, 'id = ?', [$id]);
                else DB::insert('attendance', $data + ['user_id' => $uid, 'att_date' => $date, 'created_at' => Helper::now()]);
                $n++;
            }
            return $n;
        });
        Helper::log('attendance_saved', 'Attendance', null, "$date · $count staff");
        Response::ok(['saved' => $count], "Attendance saved for $count staff.");
    }

    /** Self clock-in / clock-out for the logged-in user. */
    public function clock(Request $req): void
    {
        $uid = Auth::id();
        $today = Helper::today();
        $time = date('H:i:s');
        $row = DB::row('SELECT * FROM attendance WHERE user_id = ? AND att_date = ?', [$uid, $today]);
        if ($req->str('action') === 'out') {
            if (!$row || !$row['check_in']) Response::error('You have not clocked in today.', 422);
            DB::update('attendance', ['check_out' => $time, 'updated_at' => Helper::now()], 'id = ?', [$row['id']]);
            Response::ok(null, 'Clocked out at ' . date('h:i A'));
        }
        if ($row && $row['check_in']) Response::error('Already clocked in today.', 422);
        if ($row) DB::update('attendance', ['check_in' => $time, 'status' => 'present', 'updated_at' => Helper::now()], 'id = ?', [$row['id']]);
        else DB::insert('attendance', ['user_id' => $uid, 'att_date' => $today, 'status' => 'present', 'check_in' => $time, 'marked_by' => $uid, 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
        Response::ok(null, 'Clocked in at ' . date('h:i A'));
    }

    public function myToday(Request $req): void
    {
        Response::ok(DB::row('SELECT * FROM attendance WHERE user_id = ? AND att_date = ?', [Auth::id(), Helper::today()]));
    }

    /** Monthly register: per staff counts + day-wise grid. */
    public function month(Request $req): void
    {
        $month = $req->query('month') ?: date('Y-m');
        if (!preg_match('/^\d{4}-\d{2}$/', $month)) Response::error('Invalid month.', 422);
        $staff = DB::all('SELECT id, name, role, designation FROM users WHERE is_active = 1 ORDER BY name');
        $records = DB::all('SELECT user_id, att_date, status FROM attendance WHERE att_date LIKE ?', ["$month%"]);
        $grid = [];
        foreach ($records as $r) $grid[$r['user_id']][(int) substr($r['att_date'], 8, 2)] = $r['status'];
        foreach ($staff as &$s) {
            $days = $grid[$s['id']] ?? [];
            $s['days'] = $days;
            $s['counts'] = array_count_values(array_values($days));
        }
        Response::ok(['month' => $month, 'days_in_month' => (int) date('t', strtotime("$month-01")), 'staff' => $staff]);
    }

    private function time(mixed $v): ?string
    {
        if (!is_string($v) || !preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $v)) return null;
        return strlen($v) === 5 ? "$v:00" : $v;
    }
}
