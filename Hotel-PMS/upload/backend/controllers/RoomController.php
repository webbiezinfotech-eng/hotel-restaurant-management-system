<?php
class RoomController
{
    private function rules(): array
    {
        return [
            'room_no' => 'string|required|max:20', 'floor' => 'string|max:20', 'room_type_id' => 'int|required',
            'rate' => 'money|nullable|min:0', 'max_occupancy' => 'int|min:1|max:20', 'is_ac' => 'bool',
            'amenities' => 'string|max:500', 'notes' => 'string|max:300', 'sort_order' => 'int|zero',
            'images' => 'json',
        ];
    }

    private function present(array $r): array
    {
        $r['images'] = $r['images'] ? (json_decode($r['images'], true) ?: []) : [];
        $r['effective_rate'] = $r['rate'] !== null && $r['rate'] !== '' ? (float) $r['rate'] : (float) ($r['base_rate'] ?? 0);
        return $r;
    }

    public function index(Request $req): void
    {
        $where = ['r.is_active = 1'];
        $p = [];
        if ($t = $req->query('room_type_id')) { $where[] = 'r.room_type_id = ?'; $p[] = (int) $t; }
        if ($f = $req->query('floor')) { $where[] = 'r.floor = ?'; $p[] = $f; }
        $rows = DB::all('SELECT r.*, t.name AS room_type, t.base_rate FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE ' . implode(' AND ', $where) . ' ORDER BY r.sort_order, r.room_no', $p);
        Response::ok(array_map(fn($r) => $this->present($r), $rows));
    }

    /** Live room board: every room with its in-house guest, today's arrival and housekeeping status. */
    public function board(Request $req): void
    {
        $today = Helper::today();
        $rooms = DB::all('SELECT r.*, t.name AS room_type, t.base_rate FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.is_active = 1 ORDER BY r.sort_order, r.room_no');
        $inHouse = DB::all("SELECT b.id, b.booking_no, b.room_id, b.check_in_date, b.check_out_date, b.adults, b.children, g.name AS guest_name, g.phone AS guest_phone, g.is_vip
                            FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.status = 'checked_in'");
        $arrivals = DB::all("SELECT b.id, b.booking_no, b.room_id, b.expected_arrival, b.adults, b.children, g.name AS guest_name, g.phone AS guest_phone
                             FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.status IN ('confirmed','tentative') AND b.check_in_date <= ? AND b.check_out_date > ? AND b.room_id IS NOT NULL", [$today, $today]);
        $tasks = DB::all("SELECT room_id, COUNT(*) AS c FROM housekeeping_tasks WHERE status IN ('pending','in_progress') GROUP BY room_id");
        $H = $A = $T = [];
        foreach ($inHouse as $b) $H[$b['room_id']] = $b;
        foreach ($arrivals as $b) $A[$b['room_id']] ??= $b;
        foreach ($tasks as $t) $T[$t['room_id']] = (int) $t['c'];
        $counts = ['available' => 0, 'occupied' => 0, 'reserved' => 0, 'maintenance' => 0, 'blocked' => 0, 'dirty' => 0];
        foreach ($rooms as &$r) {
            $r = $this->present($r);
            $r['stay'] = $H[$r['id']] ?? null;
            $r['arrival'] = $A[$r['id']] ?? null;
            $r['open_tasks'] = $T[$r['id']] ?? 0;
            if ($r['stay']) { $r['status'] = 'occupied'; $r['stay']['due_out'] = $r['stay']['check_out_date'] <= $today; }
            elseif ($r['status'] === 'occupied') $r['status'] = 'available';
            $r['display_status'] = $r['status'] === 'available' && $r['arrival'] ? 'reserved' : $r['status'];
            $counts[$r['display_status']]++;
            if ($r['hk_status'] === 'dirty') $counts['dirty']++;
        }
        unset($r);
        $floors = array_values(array_unique(array_column($rooms, 'floor')));
        Response::ok(['rooms' => $rooms, 'floors' => $floors, 'counts' => $counts]);
    }

    public function show(Request $req, string $id): void
    {
        $r = DB::row('SELECT r.*, t.name AS room_type, t.base_rate FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.id = ?', [(int) $id]);
        if (!$r) Response::notFound('Room');
        $r = $this->present($r);
        $r['upcoming'] = DB::all("SELECT b.id, b.booking_no, b.status, b.check_in_date, b.check_out_date, g.name AS guest_name FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.room_id = ? AND b.status IN ('tentative','confirmed','checked_in') ORDER BY b.check_in_date LIMIT 10", [$r['id']]);
        $r['history'] = DB::all("SELECT b.id, b.booking_no, b.check_in_date, b.check_out_date, g.name AS guest_name FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.room_id = ? AND b.status = 'checked_out' ORDER BY b.check_out_date DESC LIMIT 10", [$r['id']]);
        $r['cleaning'] = DB::all('SELECT h.*, u.name AS staff_name FROM housekeeping_tasks h LEFT JOIN users u ON u.id = h.assigned_to WHERE h.room_id = ? ORDER BY h.id DESC LIMIT 10', [$r['id']]);
        $r['maintenance'] = DB::all('SELECT * FROM maintenance_requests WHERE room_id = ? ORDER BY id DESC LIMIT 10', [$r['id']]);
        Response::ok($r);
    }

    public function store(Request $req): void
    {
        $d = Validator::clean($req->all(), $this->rules());
        if (DB::val('SELECT COUNT(*) FROM rooms WHERE room_no = ? AND is_active = 1', [$d['room_no']])) Response::error("Room {$d['room_no']} already exists.", 422);
        if (!DB::val('SELECT COUNT(*) FROM room_types WHERE id = ?', [$d['room_type_id']])) Response::error('Choose a valid room type.', 422);
        // re-use a deleted room number
        DB::run('DELETE FROM rooms WHERE room_no = ? AND is_active = 0 AND NOT EXISTS (SELECT 1 FROM bookings WHERE bookings.room_id = rooms.id)', [$d['room_no']]);
        if (DB::val('SELECT COUNT(*) FROM rooms WHERE room_no = ?', [$d['room_no']])) Response::error("Room number {$d['room_no']} was used before. Choose another number.", 422);
        $d += ['floor' => 'Ground', 'max_occupancy' => 2];
        $d['floor'] = $d['floor'] ?: 'Ground';
        $d['max_occupancy'] = $d['max_occupancy'] ?: 2;
        $d['status'] = 'available';
        $d['hk_status'] = 'clean';
        $d['is_active'] = 1;
        $d['created_at'] = $d['updated_at'] = Helper::now();
        $id = DB::insert('rooms', $d);
        Helper::log('created', 'Room', $id, $d['room_no']);
        $this->show($req, (string) $id);
    }

    public function update(Request $req, string $id): void
    {
        $id = (int) $id;
        if (!DB::val('SELECT COUNT(*) FROM rooms WHERE id = ? AND is_active = 1', [$id])) Response::notFound('Room');
        $d = Validator::clean($req->all(), $this->rules(), true);
        if (isset($d['room_no']) && DB::val('SELECT COUNT(*) FROM rooms WHERE room_no = ? AND id <> ?', [$d['room_no'], $id])) Response::error("Room {$d['room_no']} already exists.", 422);
        $d['updated_at'] = Helper::now();
        DB::update('rooms', $d, 'id = ?', [$id]);
        Helper::log('updated', 'Room', $id);
        $this->show($req, (string) $id);
    }

    public function destroy(Request $req, string $id): void
    {
        $r = DB::row('SELECT * FROM rooms WHERE id = ?', [(int) $id]);
        if (!$r) Response::notFound('Room');
        if (DB::val("SELECT COUNT(*) FROM bookings WHERE room_id = ? AND status IN ('tentative','confirmed','checked_in')", [$r['id']])) Response::error('This room has active or upcoming bookings. Move them first.', 422);
        DB::update('rooms', ['is_active' => 0, 'updated_at' => Helper::now()], 'id = ?', [$r['id']]);
        Helper::log('deleted', 'Room', (int) $r['id'], $r['room_no']);
        Response::ok(null, "Room {$r['room_no']} removed.");
    }

    /** Put a room under maintenance / block it, or release it. */
    public function setStatus(Request $req, string $id): void
    {
        $r = DB::row('SELECT * FROM rooms WHERE id = ?', [(int) $id]);
        if (!$r) Response::notFound('Room');
        $st = $req->str('status');
        if (!in_array($st, ['available', 'maintenance', 'blocked'], true)) Response::error('Invalid status.', 422);
        if ($st !== 'available' && DB::val("SELECT COUNT(*) FROM bookings WHERE room_id = ? AND status = 'checked_in'", [$r['id']])) Response::error('A guest is staying in this room.', 422);
        DB::update('rooms', ['status' => $st, 'notes' => $req->has('notes') ? ($req->str('notes') ?: null) : $r['notes'], 'updated_at' => Helper::now()], 'id = ?', [$r['id']]);
        Helper::log('room_' . $st, 'Room', (int) $r['id'], $r['room_no']);
        Response::ok(null, "Room {$r['room_no']} is now " . ($st === 'available' ? 'available' : $st) . '.');
    }

    public function availability(Request $req): void
    {
        $from = $req->query('from') ?: Helper::today();
        $to = $req->query('to') ?: date('Y-m-d', strtotime("$from +1 day"));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) || $to <= $from) Response::error('Check-out must be after check-in.', 422);
        $rooms = BookingService::availableRooms($from, $to, Helper::intOrNull($req->query('exclude')), Helper::intOrNull($req->query('room_type_id')));
        Response::ok(array_map(fn($r) => $this->present($r), $rooms));
    }

    /** Tape chart: rooms × dates with bookings that overlap the window. */
    public function calendar(Request $req): void
    {
        $from = $req->query('from') ?: date('Y-m-d', strtotime('-2 days'));
        $days = min(45, max(7, (int) $req->query('days', 21)));
        $to = date('Y-m-d', strtotime("$from +$days days"));
        $rooms = DB::all('SELECT r.id, r.room_no, r.floor, r.status, r.hk_status, t.name AS room_type FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.is_active = 1 ORDER BY r.sort_order, r.room_no');
        $bookings = DB::all(
            "SELECT b.id, b.booking_no, b.room_id, b.status, b.check_in_date, b.check_out_date, b.source, b.adults, b.children, g.name AS guest_name, g.is_vip
             FROM bookings b JOIN guests g ON g.id = b.guest_id
             WHERE b.room_id IS NOT NULL AND b.status IN ('tentative','confirmed','checked_in','checked_out') AND b.check_in_date < ? AND b.check_out_date > ?
             ORDER BY b.check_in_date",
            [$to, $from]
        );
        $unassigned = DB::all("SELECT b.id, b.booking_no, b.check_in_date, b.check_out_date, g.name AS guest_name, t.name AS room_type FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN room_types t ON t.id = b.room_type_id WHERE b.room_id IS NULL AND b.status IN ('tentative','confirmed') AND b.check_out_date > ? ORDER BY b.check_in_date", [Helper::today()]);
        Response::ok(['from' => $from, 'days' => $days, 'rooms' => $rooms, 'bookings' => $bookings, 'unassigned' => $unassigned]);
    }
}
