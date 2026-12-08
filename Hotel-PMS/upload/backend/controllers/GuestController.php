<?php
class GuestController
{
    public static function rules(): array
    {
        return [
            'name' => 'string|required|max:100', 'phone' => 'string|max:20', 'email' => 'string|max:120',
            'gender' => 'enum:,male,female,other', 'dob' => 'date', 'address' => 'text|max:300', 'city' => 'string|max:60',
            'state' => 'string|max:60', 'country' => 'string|max:60', 'nationality' => 'string|max:60',
            'id_type' => 'string|max:30', 'id_number' => 'string|max:60', 'id_image' => 'string|max:255',
            'company' => 'string|max:120', 'gstin' => 'string|max:20', 'is_vip' => 'bool', 'notes' => 'text|max:500',
        ];
    }

    public static function normalizePhone(?string $phone): ?string
    {
        $p = preg_replace('/[^\d+]/', '', (string) $phone);
        if ($p === '') return null;
        if (preg_match('/^(\+?91)?(\d{10})$/', $p, $m)) return $m[2];
        return $p;
    }

    private function maskForRole(array $g): array
    {
        // Blacklist reason is visible only to users who may flag guests
        if (!Auth::can('guest_flag')) unset($g['blacklist_reason']);
        return $g;
    }

    public function index(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($q = $req->query('q')) { $where[] = '(g.name LIKE ? OR g.phone LIKE ? OR g.email LIKE ? OR g.id_number LIKE ? OR g.company LIKE ? OR g.city LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%", "%$q%", "%$q%"); }
        $f = $req->query('filter');
        if ($f === 'vip') $where[] = 'g.is_vip = 1';
        if ($f === 'flagged') $where[] = 'g.is_blacklisted = 1';
        if ($f === 'repeat') $where[] = 'g.total_stays >= 2';
        if ($f === 'inhouse') $where[] = "EXISTS (SELECT 1 FROM bookings b WHERE b.guest_id = g.id AND b.status = 'checked_in')";
        if ($f === 'foreign') $where[] = "g.nationality IS NOT NULL AND g.nationality <> '' AND g.nationality <> 'Indian'";
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM guests g WHERE $w", $p);
        $rows = DB::all("SELECT g.* FROM guests g WHERE $w ORDER BY COALESCE(g.last_stay_at, g.created_at) DESC, g.id DESC LIMIT $per OFFSET $off", $p);
        $stats = DB::row("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_vip = 1 THEN 1 ELSE 0 END),0) AS vip, COALESCE(SUM(CASE WHEN total_stays >= 2 THEN 1 ELSE 0 END),0) AS repeat_guests, COALESCE(SUM(CASE WHEN is_blacklisted = 1 THEN 1 ELSE 0 END),0) AS flagged FROM guests");
        Response::ok(array_map(fn($g) => $this->maskForRole($g), $rows), 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'stats' => $stats]);
    }

    public function lookup(Request $req): void
    {
        $q = trim((string) $req->query('q', ''));
        if (mb_strlen($q) < 3) Response::ok([]);
        $phone = self::normalizePhone($q);
        $rows = DB::all('SELECT id, name, phone, email, city, nationality, id_type, id_number, is_vip, is_blacklisted, total_stays, company FROM guests WHERE phone LIKE ? OR name LIKE ? ORDER BY total_stays DESC LIMIT 8', ["%" . ($phone ?: $q) . "%", "%$q%"]);
        Response::ok($rows);
    }

    public function show(Request $req, string $id): void
    {
        $g = DB::row('SELECT * FROM guests WHERE id = ?', [(int) $id]);
        if (!$g) Response::notFound('Guest');
        $g['stays'] = DB::all(
            "SELECT b.id, b.booking_no, b.status, b.check_in_date, b.check_out_date, b.source, r.room_no, t.name AS room_type,
                    (SELECT i.grand_total FROM invoices i WHERE i.booking_id = b.id AND i.status = 'final' ORDER BY i.id DESC LIMIT 1) AS invoice_total
             FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN room_types t ON t.id = COALESCE(b.room_type_id, r.room_type_id)
             WHERE b.guest_id = ? ORDER BY b.check_in_date DESC",
            [$g['id']]
        );
        Response::ok($this->maskForRole($g));
    }

    public function store(Request $req): void
    {
        $d = Validator::clean($req->all(), self::rules());
        $d['phone'] = self::normalizePhone($d['phone'] ?? null);
        if ($d['phone'] && DB::val('SELECT COUNT(*) FROM guests WHERE phone = ?', [$d['phone']])) Response::error('A guest with this mobile number already exists — search for them instead.', 422);
        $d['created_at'] = $d['updated_at'] = Helper::now();
        $id = DB::insert('guests', $d);
        Helper::log('created', 'Guest', $id, $d['name']);
        Response::created(DB::row('SELECT * FROM guests WHERE id = ?', [$id]), 'Guest saved.');
    }

    public function update(Request $req, string $id): void
    {
        $id = (int) $id;
        if (!DB::val('SELECT COUNT(*) FROM guests WHERE id = ?', [$id])) Response::notFound('Guest');
        $d = Validator::clean($req->all(), self::rules(), true);
        if (array_key_exists('phone', $d)) {
            $d['phone'] = self::normalizePhone($d['phone']);
            if ($d['phone'] && DB::val('SELECT COUNT(*) FROM guests WHERE phone = ? AND id <> ?', [$d['phone'], $id])) Response::error('Another guest already uses this mobile number.', 422);
        }
        $d['updated_at'] = Helper::now();
        DB::update('guests', $d, 'id = ?', [$id]);
        Response::ok($this->maskForRole(DB::row('SELECT * FROM guests WHERE id = ?', [$id])), 'Guest updated.');
    }

    /** Flag / un-flag a guest (blacklist). Requires guest_flag permission. */
    public function flag(Request $req, string $id): void
    {
        $g = DB::row('SELECT * FROM guests WHERE id = ?', [(int) $id]);
        if (!$g) Response::notFound('Guest');
        $on = (bool) $req->input('flagged', true);
        $reason = $req->str('reason');
        if ($on && $reason === '') Response::error('Please record the reason for flagging this guest.', 422);
        DB::update('guests', ['is_blacklisted' => $on ? 1 : 0, 'blacklist_reason' => $on ? mb_substr($reason, 0, 300) : null, 'updated_at' => Helper::now()], 'id = ?', [$g['id']]);
        Helper::log($on ? 'guest_flagged' : 'guest_unflagged', 'Guest', (int) $g['id'], $g['name']);
        Response::ok(null, $on ? 'Guest flagged. Staff will see a warning at booking.' : 'Flag removed.');
    }
}
