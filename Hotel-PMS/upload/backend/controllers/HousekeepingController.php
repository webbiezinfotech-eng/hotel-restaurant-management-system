<?php
/**
 * Room cleaning status, cleaning tasks, inspections, maintenance and linen.
 */
class HousekeepingController
{
    public function board(Request $req): void
    {
        $rooms = DB::all(
            "SELECT r.id, r.room_no, r.floor, r.status, r.hk_status, t.name AS room_type,
                    (SELECT COUNT(*) FROM bookings b WHERE b.room_id = r.id AND b.status = 'checked_in') AS occupied,
                    (SELECT COUNT(*) FROM bookings b WHERE b.room_id = r.id AND b.status IN ('confirmed','tentative') AND b.check_in_date <= ? AND b.check_out_date > ?) AS arrival_today,
                    (SELECT COUNT(*) FROM bookings b WHERE b.room_id = r.id AND b.status = 'checked_in' AND b.check_out_date <= ?) AS departure_today
             FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.is_active = 1 ORDER BY r.sort_order, r.room_no",
            [Helper::today(), Helper::today(), Helper::today()]
        );
        $tasks = DB::all("SELECT h.*, u.name AS staff_name FROM housekeeping_tasks h LEFT JOIN users u ON u.id = h.assigned_to WHERE h.status IN ('pending','in_progress','done')");
        $T = [];
        foreach ($tasks as $t) $T[$t['room_id']][] = $t;
        foreach ($rooms as &$r) $r['tasks'] = $T[$r['id']] ?? [];
        unset($r);
        $c = array_count_values(array_column($rooms, 'hk_status'));
        Response::ok(['rooms' => $rooms, 'counts' => $c, 'open_maintenance' => (int) DB::val("SELECT COUNT(*) FROM maintenance_requests WHERE status <> 'resolved'")]);
    }

    public function setRoomStatus(Request $req, string $id): void
    {
        $st = $req->str('hk_status');
        if (!in_array($st, ['clean', 'dirty', 'in_progress', 'inspected'], true)) Response::error('Invalid cleaning status.', 422);
        $r = DB::row('SELECT * FROM rooms WHERE id = ?', [(int) $id]);
        if (!$r) Response::notFound('Room');
        DB::update('rooms', ['hk_status' => $st, 'updated_at' => Helper::now()], 'id = ?', [$r['id']]);
        if (in_array($st, ['clean', 'inspected'], true)) {
            DB::run("UPDATE housekeeping_tasks SET status = ?, completed_at = COALESCE(completed_at, ?), verified_by = CASE WHEN ? = 'verified' THEN ? ELSE verified_by END, verified_at = CASE WHEN ? = 'verified' THEN ? ELSE verified_at END WHERE room_id = ? AND task_type IN ('cleaning','deep_clean','turndown','linen_change') AND status IN ('pending','in_progress','done')",
                [$st === 'inspected' ? 'verified' : 'done', Helper::now(), $st === 'inspected' ? 'verified' : 'done', Auth::id(), $st === 'inspected' ? 'verified' : 'done', Helper::now(), $r['id']]);
        }
        Helper::log('room_' . $st, 'Housekeeping', (int) $r['id'], $r['room_no']);
        Response::ok(null, "Room {$r['room_no']} marked " . str_replace('_', ' ', $st) . '.');
    }

    public function tasks(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        $st = $req->query('status', 'open');
        if ($st === 'open') $where[] = "h.status IN ('pending','in_progress')";
        elseif ($st && $st !== 'all') { $where[] = 'h.status = ?'; $p[] = $st; }
        if ($u = $req->query('assigned_to')) { $where[] = 'h.assigned_to = ?'; $p[] = (int) $u; }
        if ($req->query('mine') === '1') { $where[] = 'h.assigned_to = ?'; $p[] = Auth::id(); }
        if ($req->query('from') || $req->query('to')) { [$f, $t] = $req->range(); $where[] = 'h.created_at >= ? AND h.created_at <= ?'; array_push($p, "$f 00:00:00", "$t 23:59:59"); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM housekeeping_tasks h WHERE $w", $p);
        $rows = DB::all("SELECT h.*, r.room_no, r.floor, u.name AS staff_name, c.name AS created_by_name, v.name AS verified_by_name
                         FROM housekeeping_tasks h JOIN rooms r ON r.id = h.room_id LEFT JOIN users u ON u.id = h.assigned_to
                         LEFT JOIN users c ON c.id = h.created_by LEFT JOIN users v ON v.id = h.verified_by
                         WHERE $w ORDER BY CASE h.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, h.id DESC LIMIT $per OFFSET $off", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per]);
    }

    public function createTask(Request $req): void
    {
        $d = Validator::clean($req->all(), [
            'room_id' => 'int|required', 'task_type' => 'enum:cleaning,deep_clean,turndown,inspection,linen_change',
            'priority' => 'enum:normal,high,low', 'assigned_to' => 'int|nullable', 'notes' => 'text|max:300',
        ]);
        if (!DB::val('SELECT COUNT(*) FROM rooms WHERE id = ?', [$d['room_id']])) Response::error('Choose a room.', 422);
        $d['status'] = 'pending';
        $d['created_by'] = Auth::id();
        $d['created_at'] = Helper::now();
        $id = DB::insert('housekeeping_tasks', $d);
        if (in_array($d['task_type'], ['cleaning', 'deep_clean'], true)) DB::update('rooms', ['hk_status' => 'dirty'], "id = ? AND hk_status <> 'in_progress'", [$d['room_id']]);
        Response::created(['id' => $id], 'Task assigned.');
    }

    /** Move a task: start → done → verified (inspection). Updates room cleaning status too. */
    public function taskStatus(Request $req, string $id): void
    {
        $t = DB::row('SELECT * FROM housekeeping_tasks WHERE id = ?', [(int) $id]);
        if (!$t) Response::notFound('Task');
        $st = $req->str('status');
        if (!in_array($st, ['pending', 'in_progress', 'done', 'verified'], true)) Response::error('Invalid status.', 422);
        $upd = ['status' => $st];
        if ($req->has('assigned_to')) $upd['assigned_to'] = Helper::intOrNull($req->input('assigned_to'));
        if ($st === 'in_progress') { $upd['started_at'] = Helper::now(); if (!$t['assigned_to'] && !$req->has('assigned_to')) $upd['assigned_to'] = Auth::id(); }
        if ($st === 'done') { $upd['completed_at'] = Helper::now(); $upd['started_at'] = $t['started_at'] ?: Helper::now(); }
        if ($st === 'verified') { $upd['verified_by'] = Auth::id(); $upd['verified_at'] = Helper::now(); $upd['completed_at'] = $t['completed_at'] ?: Helper::now(); }
        if ($req->has('notes')) $upd['notes'] = mb_substr($req->str('notes'), 0, 300);
        DB::update('housekeeping_tasks', $upd, 'id = ?', [$t['id']]);
        $cleaning = in_array($t['task_type'], ['cleaning', 'deep_clean', 'turndown', 'linen_change'], true);
        $hk = match ($st) { 'in_progress' => $cleaning ? 'in_progress' : null, 'done' => $cleaning ? 'clean' : null, 'verified' => 'inspected', default => null };
        if ($hk) DB::update('rooms', ['hk_status' => $hk, 'updated_at' => Helper::now()], 'id = ?', [$t['room_id']]);
        Response::ok(null, 'Task updated.');
    }

    public function deleteTask(Request $req, string $id): void
    {
        DB::delete('housekeeping_tasks', "id = ? AND status = 'pending'", [(int) $id]);
        Response::ok(null, 'Task removed.');
    }

    public function linenSummary(Request $req): void
    {
        $rows = DB::all("SELECT item,
                COALESCE(SUM(CASE WHEN direction = 'sent' THEN qty ELSE 0 END),0) AS sent,
                COALESCE(SUM(CASE WHEN direction = 'received' THEN qty ELSE 0 END),0) AS received,
                COALESCE(SUM(CASE WHEN direction = 'damaged' THEN qty ELSE 0 END),0) AS damaged,
                COALESCE(SUM(CASE WHEN direction = 'purchased' THEN qty ELSE 0 END),0) AS purchased
             FROM linen_logs GROUP BY item ORDER BY item");
        foreach ($rows as &$r) $r['at_laundry'] = max(0, (int) $r['sent'] - (int) $r['received']);
        Response::ok($rows);
    }

    public function resolveMaintenance(Request $req, string $id): void
    {
        $m = DB::row('SELECT * FROM maintenance_requests WHERE id = ?', [(int) $id]);
        if (!$m) Response::notFound('Request');
        $st = $req->str('status') ?: 'resolved';
        if (!in_array($st, ['open', 'in_progress', 'resolved'], true)) Response::error('Invalid status.', 422);
        $upd = ['status' => $st, 'updated_at' => Helper::now()];
        if ($req->has('assigned_to')) $upd['assigned_to'] = Helper::intOrNull($req->input('assigned_to'));
        if ($st === 'resolved') {
            $upd['resolved_at'] = Helper::now();
            $upd['resolution'] = mb_substr($req->str('resolution'), 0, 300) ?: null;
            $upd['cost'] = max(0, $req->num('cost'));
        }
        DB::tx(function () use ($m, $upd, $st, $req) {
            DB::update('maintenance_requests', $upd, 'id = ?', [$m['id']]);
            if ($st === 'resolved' && $m['room_id'] && (int) $m['block_room']) {
                $other = DB::val("SELECT COUNT(*) FROM maintenance_requests WHERE room_id = ? AND block_room = 1 AND status <> 'resolved' AND id <> ?", [$m['room_id'], $m['id']]);
                if (!$other) DB::update('rooms', ['status' => 'available', 'hk_status' => 'dirty', 'updated_at' => Helper::now()], "id = ? AND status = 'maintenance'", [$m['room_id']]);
            }
            if ($st === 'resolved' && ($upd['cost'] ?? 0) > 0 && $req->input('add_expense')) {
                DB::insert('expenses', ['category_id' => SalaryController::categoryId('Maintenance & Repairs'), 'title' => 'Repair · ' . $m['title'], 'amount' => $upd['cost'], 'expense_date' => Helper::today(), 'payment_mode' => 'cash', 'source' => 'manual', 'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
            }
        });
        Helper::log('maintenance_' . $st, 'Maintenance', (int) $m['id'], $m['title']);
        Response::ok(null, $st === 'resolved' ? 'Marked resolved.' : 'Updated.');
    }
}
