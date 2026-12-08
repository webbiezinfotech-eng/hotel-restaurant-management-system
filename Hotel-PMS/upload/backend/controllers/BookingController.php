<?php
/**
 * Reservations, check-in / check-out, folio charges, payments, invoices.
 */
class BookingController
{
    private const SOURCES = ['walk_in', 'phone', 'website', 'ota', 'agent', 'corporate'];
    private const MODES = ['cash', 'upi', 'card', 'bank', 'other'];

    public function index(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        $st = $req->query('status');
        if ($st === 'upcoming') { $where[] = "b.status IN ('tentative','confirmed') AND b.check_out_date > ?"; $p[] = Helper::today(); }
        elseif ($st === 'active') { $where[] = "b.status IN ('tentative','confirmed','checked_in')"; }
        elseif ($st) { $where[] = 'b.status = ?'; $p[] = $st; }
        if ($s = $req->query('source')) { $where[] = 'b.source = ?'; $p[] = $s; }
        if ($q = $req->query('q')) { $where[] = '(b.booking_no LIKE ? OR g.name LIKE ? OR g.phone LIKE ? OR r.room_no LIKE ? OR b.source_ref LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%", "%$q%"); }
        if ($req->query('from') || $req->query('to')) {
            [$from, $to] = $req->range();
            $field = $req->query('date_field', 'stay');
            if ($field === 'created') { $where[] = 'b.created_at >= ? AND b.created_at <= ?'; array_push($p, "$from 00:00:00", "$to 23:59:59"); }
            elseif ($field === 'checkin') { $where[] = 'b.check_in_date >= ? AND b.check_in_date <= ?'; array_push($p, $from, $to); }
            else { $where[] = 'b.check_in_date <= ? AND b.check_out_date >= ?'; array_push($p, $to, $from); }
        }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $base = "FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN room_types t ON t.id = COALESCE(b.room_type_id, r.room_type_id) WHERE $w";
        $total = (int) DB::val("SELECT COUNT(*) $base", $p);
        $rows = DB::all(
            "SELECT b.*, g.name AS guest_name, g.phone AS guest_phone, g.is_vip, g.is_blacklisted, r.room_no, t.name AS room_type,
                    (SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END),0) FROM payments p WHERE p.booking_id = b.id) AS paid
             $base ORDER BY " . ($req->query('sort') === 'checkin' ? 'b.check_in_date ASC, b.id' : 'b.created_at DESC, b.id DESC') . " LIMIT $per OFFSET $off",
            $p
        );
        foreach ($rows as &$r) {
            $n = Helper::nights($r['check_in_date'], $r['check_out_date']);
            $r['nights'] = $n;
            $r['estimate'] = round($n * ((float) $r['rate_per_night'] + (int) $r['extra_adults'] * (float) $r['extra_adult_rate'] + (int) $r['extra_children'] * (float) $r['extra_child_rate']) - (float) $r['discount_amount'], 2);
        }
        unset($r);
        $counts = [];
        foreach (DB::all('SELECT status, COUNT(*) AS c FROM bookings GROUP BY status') as $c) $counts[$c['status']] = (int) $c['c'];
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'counts' => $counts]);
    }

    public function show(Request $req, string $id): void
    {
        Response::ok(BookingService::full((int) $id));
    }

    /** Price suggestion for a room/type and dates. */
    public function quote(Request $req): void
    {
        $from = $req->query('from'); $to = $req->query('to');
        if (!$from || !$to || $to <= $from) Response::error('Choose valid dates.', 422);
        $roomId = Helper::intOrNull($req->query('room_id'));
        $typeId = Helper::intOrNull($req->query('room_type_id'));
        $t = $roomId ? DB::row('SELECT r.rate, t.* FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.id = ?', [$roomId]) : DB::row('SELECT NULL AS rate, t.* FROM room_types t WHERE t.id = ?', [$typeId]);
        if (!$t) Response::error('Choose a room or room type.', 422);
        $rate = $t['rate'] !== null ? (float) $t['rate'] : (float) $t['base_rate'];
        $adults = max(1, (int) $req->query('adults', 1)); $children = max(0, (int) $req->query('children', 0));
        $ea = max(0, $adults - (int) $t['max_adults']); $ec = max(0, $children - (int) $t['max_children']);
        $n = Helper::nights($from, $to);
        $sub = $n * ($rate + $ea * (float) $t['extra_adult_rate'] + $ec * (float) $t['extra_child_rate']);
        $taxRate = BookingService::roomTaxRate($sub / $n);
        Response::ok(['nights' => $n, 'rate_per_night' => $rate, 'extra_adults' => $ea, 'extra_adult_rate' => (float) $t['extra_adult_rate'], 'extra_children' => $ec, 'extra_child_rate' => (float) $t['extra_child_rate'], 'subtotal' => round($sub, 2), 'tax_rate' => $taxRate, 'tax' => round($sub * $taxRate / 100, 2), 'total' => round($sub * (1 + $taxRate / 100), 2), 'max_adults' => (int) $t['max_adults'], 'max_children' => (int) $t['max_children']]);
    }

    private function rules(): array
    {
        return [
            'check_in_date' => 'date|required', 'check_out_date' => 'date|required', 'room_id' => 'int|nullable', 'room_type_id' => 'int|nullable',
            'adults' => 'int|min:1|max:20', 'children' => 'int|zero|min:0|max:20', 'rate_per_night' => 'money|required|min:0',
            'extra_adults' => 'int|zero|min:0', 'extra_adult_rate' => 'money|min:0', 'extra_children' => 'int|zero|min:0', 'extra_child_rate' => 'money|min:0',
            'discount_amount' => 'money|min:0', 'source' => 'enum:' . implode(',', self::SOURCES), 'source_ref' => 'string|max:80',
            'status' => 'enum:confirmed,tentative', 'expected_arrival' => 'string|max:10', 'meal_plan' => 'string|max:10',
            'special_requests' => 'text|max:500', 'purpose' => 'string|max:60', 'arriving_from' => 'string|max:100', 'vehicle_no' => 'string|max:30',
        ];
    }

    public function store(Request $req): void
    {
        $d = Validator::clean($req->all(), $this->rules());
        if ($d['check_out_date'] <= $d['check_in_date']) Response::error('Check-out date must be after check-in date.', 422);
        $walkIn = (bool) $req->input('check_in_now', false);
        if (!$walkIn && $d['check_in_date'] < Helper::today()) Response::error('Check-in date cannot be in the past.', 422);
        if ($walkIn && !$d['room_id']) Response::error('Choose a room to check the guest in now.', 422);
        if (!$d['room_id'] && !$d['room_type_id']) Response::error('Choose a room or at least a room type.', 422);
        if ($d['room_id']) {
            BookingService::assertRoomFree($d['room_id'], $d['check_in_date'], $d['check_out_date']);
            $d['room_type_id'] = (int) DB::val('SELECT room_type_id FROM rooms WHERE id = ?', [$d['room_id']]);
        }
        $guest = (array) $req->input('guest', []);
        if (!$guest) Response::error('Guest details are required.', 422);
        $advance = (array) $req->input('advance', []);
        $advAmt = round((float) ($advance['amount'] ?? 0), 2);
        if ($advAmt < 0) Response::error('Advance cannot be negative.', 422);
        if ($walkIn && Helper::setting('id_required', '1') === '1' && empty($guest['id']) && trim((string) ($guest['id_number'] ?? '')) === '') {
            Response::error('Enter the guest\'s ID proof number to check in.', 422);
        }

        $id = DB::tx(function () use ($d, $guest, $req, $walkIn, $advance, $advAmt) {
            $guestId = BookingService::findOrCreateGuest($guest);
            $g = DB::row('SELECT is_blacklisted, name FROM guests WHERE id = ?', [$guestId]);
            if ((int) $g['is_blacklisted']) {
                if (!$req->input('override_flag') || !Auth::can('guest_flag')) Response::error("{$g['name']} is flagged in guest records. Confirm with a manager to continue.", 409);
                Helper::log('flag_override', 'Guest', $guestId, $g['name']);
            }
            $d['source'] = $d['source'] ?: ($walkIn ? 'walk_in' : 'phone');
            $data = $d + [
                'booking_no' => Helper::nextNumber('booking', Helper::setting('booking_prefix', 'BK')),
                'guest_id' => $guestId, 'created_by' => Auth::id(), 'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ];
            $data['status'] = $walkIn ? 'checked_in' : ($d['status'] ?: 'confirmed');
            if ($walkIn) { $data['actual_check_in'] = Helper::now(); $data['checked_in_by'] = Auth::id(); }
            $id = DB::insert('bookings', $data);
            BookingService::saveCompanions($id, (array) $req->input('companions', []));
            if ($advAmt > 0) {
                $mode = in_array($advance['mode'] ?? '', self::MODES, true) ? $advance['mode'] : 'cash';
                DB::insert('payments', ['booking_id' => $id, 'kind' => 'advance', 'mode' => $mode, 'amount' => $advAmt, 'reference' => mb_substr((string) ($advance['reference'] ?? ''), 0, 80) ?: null, 'note' => 'Advance at booking', 'paid_at' => Helper::now(), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            }
            if ($walkIn) BookingService::refreshRoom((int) $d['room_id']);
            return $id;
        });
        Helper::log($walkIn ? 'walk_in_checked_in' : 'booking_created', 'Booking', $id);
        Response::created(BookingService::full($id), $walkIn ? 'Guest checked in.' : 'Booking confirmed.');
    }

    /** Modify dates / room / rate / guests count / notes. */
    public function update(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if (!in_array($b['status'], BookingService::ACTIVE, true)) Response::error('Only upcoming or in-house bookings can be changed.', 422);
        $d = Validator::clean($req->all(), $this->rules(), true);
        $m = array_merge($b, $d);
        if ($m['check_out_date'] <= $m['check_in_date']) Response::error('Check-out date must be after check-in date.', 422);
        if ($b['status'] === 'checked_in' && isset($d['check_in_date']) && $d['check_in_date'] !== $b['check_in_date']) Response::error('Guest is already checked in — the arrival date cannot change.', 422);
        if (isset($d['room_id']) && (int) $d['room_id'] !== (int) $b['room_id'] && $b['status'] === 'checked_in') Response::error('Use "Change room" for in-house guests.', 422);
        if ($m['room_id']) BookingService::assertRoomFree((int) $m['room_id'], $m['check_in_date'], $m['check_out_date'], (int) $b['id']);
        if (!empty($d['room_id'])) $d['room_type_id'] = (int) DB::val('SELECT room_type_id FROM rooms WHERE id = ?', [$d['room_id']]);
        unset($d['status']);
        $d['updated_at'] = Helper::now();
        DB::tx(function () use ($b, $d, $req) {
            DB::update('bookings', $d, 'id = ?', [$b['id']]);
            if ($req->has('companions')) BookingService::saveCompanions((int) $b['id'], (array) $req->input('companions'));
        });
        Helper::log('booking_modified', 'Booking', (int) $b['id'], implode(', ', array_keys($d)));
        Response::ok(BookingService::full((int) $b['id']), 'Booking updated.');
    }

    public function cancel(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if (!in_array($b['status'], ['tentative', 'confirmed'], true)) Response::error('Only bookings that have not checked in can be cancelled.', 422);
        $reason = $req->str('reason');
        if ($reason === '') Response::error('Please give a cancellation reason.', 422);
        $noShow = $req->str('type') === 'no_show';
        $charge = max(0, $req->num('charge'));
        DB::update('bookings', ['status' => $noShow ? 'no_show' : 'cancelled', 'cancel_reason' => mb_substr($reason, 0, 200), 'cancellation_charge' => $charge, 'cancelled_at' => Helper::now(), 'updated_at' => Helper::now()], 'id = ?', [$b['id']]);
        Helper::log($noShow ? 'booking_no_show' : 'booking_cancelled', 'Booking', (int) $b['id'], $reason);
        $full = BookingService::full((int) $b['id']);
        $msg = $noShow ? 'Marked as no-show.' : 'Booking cancelled.';
        if ($full['folio']['balance'] < -0.009) $msg .= ' Refund due to guest: ₹' . number_format(-$full['folio']['balance'], 2) . '.';
        Response::ok($full, $msg);
    }

    public function checkIn(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if (!in_array($b['status'], ['tentative', 'confirmed'], true)) Response::error('This booking cannot be checked in (status: ' . $b['status'] . ').', 422);
        $roomId = Helper::intOrNull($req->input('room_id')) ?? ($b['room_id'] ? (int) $b['room_id'] : null);
        if (!$roomId) Response::error('Assign a room to check in.', 422);
        if ($b['check_in_date'] > Helper::today()) Response::error('Check-in date is ' . date('d M', strtotime($b['check_in_date'])) . '. Modify the booking dates to check in early.', 422);
        BookingService::assertRoomFree($roomId, $b['check_in_date'], $b['check_out_date'], (int) $b['id']);
        $room = DB::row('SELECT * FROM rooms WHERE id = ?', [$roomId]);
        $idNo = $req->str('id_number');
        if (Helper::setting('id_required', '1') === '1' && $idNo === '' && !$b['id_number']) Response::error('Record the guest\'s ID proof before check-in.', 422);
        DB::tx(function () use ($b, $roomId, $room, $req, $idNo) {
            $gUpd = [];
            foreach (['id_type', 'id_number', 'id_image', 'address', 'city', 'nationality'] as $k) if ($req->str($k) !== '') $gUpd[$k] = $req->str($k);
            if ($gUpd) DB::update('guests', $gUpd + ['updated_at' => Helper::now()], 'id = ?', [$b['guest_id']]);
            if ($req->has('companions')) BookingService::saveCompanions((int) $b['id'], (array) $req->input('companions'));
            DB::update('bookings', [
                'status' => 'checked_in', 'room_id' => $roomId, 'room_type_id' => $room['room_type_id'],
                'actual_check_in' => Helper::now(), 'checked_in_by' => Auth::id(), 'updated_at' => Helper::now(),
                'vehicle_no' => $req->str('vehicle_no') ?: $b['vehicle_no'], 'arriving_from' => $req->str('arriving_from') ?: $b['arriving_from'],
            ], 'id = ?', [$b['id']]);
            $early = $req->num('early_checkin_charge');
            if ($early > 0) {
                DB::insert('folio_charges', ['booking_id' => $b['id'], 'category' => 'early_checkin', 'description' => 'Early check-in', 'qty' => 1, 'rate' => $early, 'amount' => $early, 'tax_rate' => BookingService::roomTaxRate((float) $b['rate_per_night']), 'tax_amount' => round($early * BookingService::roomTaxRate((float) $b['rate_per_night']) / 100, 2), 'charge_date' => Helper::today(), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            }
            BookingService::refreshRoom($roomId);
        });
        Helper::log('checked_in', 'Booking', (int) $b['id'], "Room {$room['room_no']}");
        Response::ok(BookingService::full((int) $b['id']), "Checked in to room {$room['room_no']}.");
    }

    public function changeRoom(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if (!in_array($b['status'], BookingService::ACTIVE, true)) Response::error('Room can only be changed for upcoming or in-house bookings.', 422);
        $to = $req->int('room_id');
        if ($to === (int) $b['room_id']) Response::error('Guest is already in this room.', 422);
        $from = $b['status'] === 'checked_in' ? max($b['check_in_date'], Helper::today()) : $b['check_in_date'];
        BookingService::assertRoomFree($to, $from, $b['check_out_date'], (int) $b['id']);
        $room = DB::row('SELECT r.*, t.base_rate FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE r.id = ?', [$to]);
        $upd = ['room_id' => $to, 'room_type_id' => $room['room_type_id'], 'updated_at' => Helper::now()];
        if ($req->input('apply_new_rate')) $upd['rate_per_night'] = $room['rate'] !== null ? (float) $room['rate'] : (float) $room['base_rate'];
        $old = $b['room_id'];
        DB::tx(function () use ($b, $upd, $old, $to, $req) {
            DB::update('bookings', $upd, 'id = ?', [$b['id']]);
            if ($b['status'] === 'checked_in') {
                BookingService::refreshRoom($old ? (int) $old : null);
                BookingService::refreshRoom($to);
                if ($old) {
                    DB::update('rooms', ['hk_status' => 'dirty'], 'id = ?', [$old]);
                    DB::insert('housekeeping_tasks', ['room_id' => $old, 'task_type' => 'cleaning', 'priority' => 'normal', 'status' => 'pending', 'notes' => 'Guest moved to another room', 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
                }
            }
        });
        Helper::log('room_changed', 'Booking', (int) $b['id'], ($b['room_no'] ?? '—') . " → {$room['room_no']}" . ($req->str('reason') ? ' · ' . $req->str('reason') : ''));
        Response::ok(BookingService::full((int) $b['id']), "Moved to room {$room['room_no']}.");
    }

    public function addCharge(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if (!in_array($b['status'], ['confirmed', 'tentative', 'checked_in'], true)) Response::error('Charges can only be added before check-out.', 422);
        $svcId = Helper::intOrNull($req->input('service_id'));
        $svc = $svcId ? DB::row('SELECT * FROM services WHERE id = ?', [$svcId]) : null;
        $qty = max(0.01, (float) $req->input('qty', 1));
        $rate = $req->has('rate') && is_numeric($req->input('rate')) ? round((float) $req->input('rate'), 2) : (float) ($svc['price'] ?? 0);
        if ($rate <= 0) Response::error('Enter the charge amount.', 422);
        $desc = $req->str('description') ?: ($svc['name'] ?? '');
        if ($desc === '') Response::error('Describe the charge.', 422);
        $tax = $req->has('tax_rate') && is_numeric($req->input('tax_rate')) ? (float) $req->input('tax_rate') : (float) ($svc['tax_rate'] ?? Helper::setting('service_gst_default', 5));
        $cat = $req->str('category') ?: ($svc['category'] ?? 'other');
        $amount = round($qty * $rate, 2);
        DB::insert('folio_charges', [
            'booking_id' => $b['id'], 'service_id' => $svcId, 'category' => mb_substr($cat, 0, 20), 'description' => mb_substr($desc, 0, 200),
            'qty' => $qty, 'rate' => $rate, 'amount' => $amount, 'tax_rate' => $tax, 'tax_amount' => round($amount * $tax / 100, 2),
            'charge_date' => $req->str('charge_date') ?: Helper::today(), 'created_by' => Auth::id(), 'created_at' => Helper::now(),
        ]);
        Helper::log('charge_added', 'Booking', (int) $b['id'], "$desc ₹$amount");
        Response::ok(BookingService::full((int) $b['id']), 'Charge added to the room bill.');
    }

    public function voidCharge(Request $req, string $id, string $chargeId): void
    {
        $b = BookingService::find((int) $id);
        if ($b['status'] === 'checked_out') Response::error('Bill is already closed.', 422);
        $reason = $req->str('reason');
        if ($reason === '') Response::error('Give a reason to remove the charge.', 422);
        $n = DB::update('folio_charges', ['is_void' => 1, 'void_reason' => mb_substr($reason, 0, 200)], 'id = ? AND booking_id = ?', [(int) $chargeId, $b['id']]);
        if (!$n) Response::notFound('Charge');
        Helper::log('charge_voided', 'Booking', (int) $b['id'], $reason);
        Response::ok(BookingService::full((int) $b['id']), 'Charge removed.');
    }

    public function addPayment(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        $kind = $req->str('kind') ?: 'payment';
        if (!in_array($kind, ['advance', 'payment', 'refund'], true)) Response::error('Invalid payment type.', 422);
        if ($kind === 'refund') Auth::require('refunds');
        $amt = $req->num('amount');
        $mode = $req->str('mode') ?: 'cash';
        if ($amt <= 0) Response::error('Enter an amount.', 422);
        if (!in_array($mode, self::MODES, true)) Response::error('Invalid payment mode.', 422);
        $f = BookingService::folio($b);
        if ($kind === 'refund' && $amt > $f['paid'] + 0.009) Response::error('Refund cannot be more than the amount paid (₹' . number_format($f['paid'], 2) . ').', 422);
        DB::tx(function () use ($b, $kind, $mode, $amt, $req) {
            DB::insert('payments', ['booking_id' => $b['id'], 'kind' => $kind, 'mode' => $mode, 'amount' => $amt, 'reference' => $req->str('reference') ?: null, 'note' => $req->str('note') ?: null, 'paid_at' => Helper::now(), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            // keep a closed invoice's paid / balance in step
            $inv = DB::row("SELECT * FROM invoices WHERE booking_id = ? AND status = 'final' ORDER BY id DESC LIMIT 1", [$b['id']]);
            if ($inv) {
                $net = (float) DB::val("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END),0) FROM payments WHERE booking_id = ?", [$b['id']]);
                DB::update('invoices', ['paid' => round($net, 2), 'balance' => round((float) $inv['grand_total'] - $net, 2)], 'id = ?', [$inv['id']]);
            }
        });
        Helper::log($kind === 'refund' ? 'refund_paid' : 'payment_received', 'Booking', (int) $b['id'], "₹$amt via $mode");
        Response::ok(BookingService::full((int) $b['id']), $kind === 'refund' ? 'Refund recorded.' : 'Payment recorded.');
    }

    /** Close the stay: final nights, optional late-checkout charge, invoice, room → dirty. */
    public function checkOut(Request $req, string $id): void
    {
        $b = BookingService::find((int) $id);
        if ($b['status'] !== 'checked_in') Response::error('Only in-house guests can be checked out.', 422);
        $today = Helper::today();
        $newOut = $today > $b['check_in_date'] ? $today : date('Y-m-d', strtotime($b['check_in_date'] . ' +1 day'));
        DB::tx(function () use ($b, $newOut, $req) {
            if ($newOut !== $b['check_out_date']) DB::update('bookings', ['check_out_date' => $newOut], 'id = ?', [$b['id']]);
            $late = $req->num('late_checkout_charge');
            if ($late > 0) {
                $tr = BookingService::roomTaxRate((float) $b['rate_per_night']);
                DB::insert('folio_charges', ['booking_id' => $b['id'], 'category' => 'late_checkout', 'description' => 'Late check-out', 'qty' => 1, 'rate' => $late, 'amount' => $late, 'tax_rate' => $tr, 'tax_amount' => round($late * $tr / 100, 2), 'charge_date' => Helper::today(), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            }
            $fresh = DB::row('SELECT * FROM bookings WHERE id = ?', [$b['id']]);
            $f = BookingService::folio($fresh);
            // Optional final payment collected at the desk
            $pay = (array) $req->input('payment', []);
            $pAmt = round((float) ($pay['amount'] ?? 0), 2);
            if ($pAmt > 0) {
                if ($pAmt > $f['balance'] + 0.009) Response::error('Payment is more than the balance (₹' . number_format($f['balance'], 2) . ').', 422);
                $mode = in_array($pay['mode'] ?? '', self::MODES, true) ? $pay['mode'] : 'cash';
                DB::insert('payments', ['booking_id' => $b['id'], 'kind' => 'payment', 'mode' => $mode, 'amount' => $pAmt, 'reference' => mb_substr((string) ($pay['reference'] ?? ''), 0, 80) ?: null, 'note' => 'Paid at check-out', 'paid_at' => Helper::now(), 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
                $f = BookingService::folio($fresh);
            }
            if ($f['balance'] > 0.009 && !$req->input('allow_balance')) Response::error('Balance of ₹' . number_format($f['balance'], 2) . ' is pending. Collect payment or tick "allow balance" to bill later.', 422);
            DB::insert('invoices', [
                'invoice_no' => Helper::nextNumber('invoice', Helper::setting('invoice_prefix', 'INV')),
                'booking_id' => $b['id'], 'guest_id' => $b['guest_id'], 'nights' => $f['nights'],
                'room_charges' => $f['room_charges'], 'extra_person_charges' => $f['extra_person_charges'], 'service_charges' => $f['service_charges'],
                'discount' => $f['discount'], 'room_tax_rate' => $f['room_tax_rate'], 'room_tax' => $f['room_tax'], 'service_tax' => $f['service_tax'],
                'cgst' => $f['cgst'], 'sgst' => $f['sgst'], 'total_tax' => $f['total_tax'], 'round_off' => $f['round_off'],
                'grand_total' => $f['grand_total'], 'paid' => $f['paid'], 'balance' => $f['balance'], 'status' => 'final',
                'created_by' => Auth::id(), 'created_at' => Helper::now(),
            ]);
            DB::update('bookings', ['status' => 'checked_out', 'actual_check_out' => Helper::now(), 'checked_out_by' => Auth::id(), 'updated_at' => Helper::now()], 'id = ?', [$b['id']]);
            DB::run('UPDATE guests SET total_stays = total_stays + 1, total_nights = total_nights + ?, total_spent = total_spent + ?, last_stay_at = ? WHERE id = ?', [$f['nights'], $f['grand_total'], Helper::now(), $b['guest_id']]);
            BookingService::refreshRoom((int) $b['room_id']);
            if (Helper::setting('auto_dirty_on_checkout', '1') === '1') {
                DB::update('rooms', ['hk_status' => 'dirty', 'updated_at' => Helper::now()], 'id = ?', [$b['room_id']]);
                DB::insert('housekeeping_tasks', ['room_id' => $b['room_id'], 'task_type' => 'cleaning', 'priority' => 'high', 'status' => 'pending', 'notes' => 'Check-out cleaning (' . $b['booking_no'] . ')', 'created_by' => Auth::id(), 'created_at' => Helper::now()]);
            }
        });
        Helper::log('checked_out', 'Booking', (int) $b['id'], "Room {$b['room_no']}");
        Response::ok(BookingService::full((int) $b['id']), 'Checked out. Invoice generated and room sent for cleaning.');
    }

    public function invoices(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        [$from, $to] = $req->range();
        $where[] = 'i.created_at >= ? AND i.created_at <= ?'; array_push($p, "$from 00:00:00", "$to 23:59:59");
        if ($req->query('due') === '1') $where[] = 'i.balance > 0';
        if ($q = $req->query('q')) { $where[] = '(i.invoice_no LIKE ? OR g.name LIKE ? OR b.booking_no LIKE ? OR r.room_no LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%"); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $base = "FROM invoices i JOIN bookings b ON b.id = i.booking_id JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id WHERE $w AND i.status = 'final'";
        $total = (int) DB::val("SELECT COUNT(*) $base", $p);
        $sum = DB::row("SELECT COALESCE(SUM(i.grand_total),0) AS total, COALESCE(SUM(i.total_tax),0) AS tax, COALESCE(SUM(CASE WHEN i.balance > 0 THEN i.balance ELSE 0 END),0) AS due $base", $p);
        $rows = DB::all("SELECT i.*, b.booking_no, b.check_in_date, b.check_out_date, g.name AS guest_name, g.phone AS guest_phone, r.room_no $base ORDER BY i.created_at DESC, i.id DESC LIMIT $per OFFSET $off", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => $sum]);
    }

    public function payments(Request $req): void
    {
        [$from, $to] = $req->range();
        $where = ['p.paid_at >= ? AND p.paid_at <= ?'];
        $p = ["$from 00:00:00", "$to 23:59:59"];
        if ($m = $req->query('mode')) { $where[] = 'p.mode = ?'; $p[] = $m; }
        if ($k = $req->query('kind')) { $where[] = 'p.kind = ?'; $p[] = $k; }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM payments p WHERE $w", $p);
        $sum = DB::row("SELECT COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE 0 END),0) AS received, COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount ELSE 0 END),0) AS refunded FROM payments p WHERE $w", $p);
        $rows = DB::all("SELECT p.*, b.booking_no, g.name AS guest_name, r.room_no, u.name AS user_name FROM payments p JOIN bookings b ON b.id = p.booking_id JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN users u ON u.id = p.created_by WHERE $w ORDER BY p.paid_at DESC, p.id DESC LIMIT $per OFFSET $off", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => $sum]);
    }

    /** Arrivals, departures and in-house list for the front desk. */
    public function today(Request $req): void
    {
        $d = $req->query('date') ?: Helper::today();
        $sel = "SELECT b.*, g.name AS guest_name, g.phone AS guest_phone, g.is_vip, g.is_blacklisted, r.room_no, t.name AS room_type,
                       (SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END),0) FROM payments p WHERE p.booking_id = b.id) AS paid
                FROM bookings b JOIN guests g ON g.id = b.guest_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN room_types t ON t.id = COALESCE(b.room_type_id, r.room_type_id)";
        $arrivals = DB::all("$sel WHERE b.status IN ('tentative','confirmed') AND b.check_in_date <= ? AND b.check_out_date > ? ORDER BY b.check_in_date, b.expected_arrival", [$d, $d]);
        $departures = DB::all("$sel WHERE b.status = 'checked_in' AND b.check_out_date <= ? ORDER BY r.room_no", [$d]);
        $inHouse = DB::all("$sel WHERE b.status = 'checked_in' ORDER BY r.room_no");
        $checkedOut = DB::all("$sel WHERE b.status = 'checked_out' AND b.actual_check_out >= ? AND b.actual_check_out <= ? ORDER BY b.actual_check_out DESC", ["$d 00:00:00", "$d 23:59:59"]);
        foreach ([&$arrivals, &$departures, &$inHouse] as &$list) {
            foreach ($list as &$b) $b['balance'] = BookingService::folio($b)['balance'];
            unset($b);
        }
        unset($list);
        Response::ok(['date' => $d, 'arrivals' => $arrivals, 'departures' => $departures, 'in_house' => $inHouse, 'checked_out' => $checkedOut]);
    }
}
