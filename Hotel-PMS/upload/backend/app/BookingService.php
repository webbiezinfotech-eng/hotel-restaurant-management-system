<?php
/**
 * Booking & folio logic.
 * Booking status: tentative → confirmed → checked_in → checked_out   (or cancelled / no_show)
 * Room status:    available | occupied | maintenance | blocked   (+ hk_status: clean | dirty | in_progress | inspected)
 */
class BookingService
{
    public const ACTIVE = ['tentative', 'confirmed', 'checked_in'];

    public static function find(int $id): array
    {
        $b = DB::row(
            'SELECT b.*, g.name AS guest_name, g.phone AS guest_phone, g.email AS guest_email, g.is_vip, g.is_blacklisted,
                    g.id_type, g.id_number, g.id_image, g.address AS guest_address, g.city AS guest_city, g.company, g.gstin AS guest_gstin, g.nationality,
                    r.room_no, r.floor, r.hk_status, t.name AS room_type, u.name AS created_by_name
             FROM bookings b JOIN guests g ON g.id = b.guest_id
             LEFT JOIN rooms r ON r.id = b.room_id
             LEFT JOIN room_types t ON t.id = COALESCE(b.room_type_id, r.room_type_id)
             LEFT JOIN users u ON u.id = b.created_by
             WHERE b.id = ?',
            [$id]
        );
        if (!$b) Response::notFound('Booking');
        return $b;
    }

    public static function full(int $id): array
    {
        $b = self::find($id);
        $b['companions'] = DB::all('SELECT * FROM booking_guests WHERE booking_id = ? ORDER BY id', [$id]);
        $b['charges'] = DB::all('SELECT c.*, u.name AS user_name FROM folio_charges c LEFT JOIN users u ON u.id = c.created_by WHERE c.booking_id = ? ORDER BY c.charge_date, c.id', [$id]);
        $b['payments'] = DB::all('SELECT p.*, u.name AS user_name FROM payments p LEFT JOIN users u ON u.id = p.created_by WHERE p.booking_id = ? ORDER BY p.paid_at, p.id', [$id]);
        $b['invoice'] = DB::row("SELECT * FROM invoices WHERE booking_id = ? AND status = 'final' ORDER BY id DESC LIMIT 1", [$id]);
        $b['folio'] = self::folio($b);
        return $b;
    }

    /** Room GST rate for a per-night tariff, from the slab setting. */
    public static function roomTaxRate(float $perNight): float
    {
        if (Helper::setting('gst_enabled', '1') !== '1') return 0.0;
        $slabs = json_decode((string) Helper::setting('room_gst_slabs', '[]'), true) ?: [['upto' => 7500, 'rate' => 5], ['upto' => null, 'rate' => 18]];
        foreach ($slabs as $s) {
            if ($s['upto'] === null || $s['upto'] === '' || $perNight <= (float) $s['upto']) return (float) $s['rate'];
        }
        return (float) end($slabs)['rate'];
    }

    public static function nights(array $b): int
    {
        return Helper::nights($b['check_in_date'], $b['check_out_date']);
    }

    /** Complete running bill for a booking. */
    public static function folio(array $b): array
    {
        $nights = self::nights($b);
        $room = round($nights * (float) $b['rate_per_night'], 2);
        $extra = round($nights * ((int) $b['extra_adults'] * (float) $b['extra_adult_rate'] + (int) $b['extra_children'] * (float) $b['extra_child_rate']), 2);
        $discount = min($room + $extra, round((float) $b['discount_amount'], 2));
        $roomTaxable = $room + $extra - $discount;
        $perNight = $nights ? $roomTaxable / $nights : 0;
        $roomRate = self::roomTaxRate($perNight);
        $roomTax = round($roomTaxable * $roomRate / 100, 2);

        $svc = DB::row('SELECT COALESCE(SUM(amount),0) AS amount, COALESCE(SUM(tax_amount),0) AS tax FROM folio_charges WHERE booking_id = ? AND is_void = 0', [$b['id']]);
        $svcAmt = round((float) $svc['amount'], 2);
        $svcTax = Helper::setting('gst_enabled', '1') === '1' ? round((float) $svc['tax'], 2) : 0.0;
        $cancel = $b['status'] === 'cancelled' ? round((float) $b['cancellation_charge'], 2) : 0.0;

        if ($b['status'] === 'cancelled' || $b['status'] === 'no_show') {
            $room = $extra = $discount = $roomTaxable = $roomTax = 0.0;
            if ($b['status'] === 'no_show') $cancel = round((float) $b['cancellation_charge'], 2);
        }
        $tax = round($roomTax + $svcTax, 2);
        $gross = $roomTaxable + $svcAmt + $tax + $cancel;
        $grand = Helper::setting('round_off', '1') === '1' ? round($gross) : round($gross, 2);
        $pay = DB::row("SELECT COALESCE(SUM(CASE WHEN kind <> 'refund' THEN amount ELSE 0 END),0) AS paid, COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount ELSE 0 END),0) AS refunded FROM payments WHERE booking_id = ?", [$b['id']]);
        $paid = round((float) $pay['paid'] - (float) $pay['refunded'], 2);
        [$cg, $sg] = Helper::splitTax($tax);
        return [
            'nights' => $nights, 'room_charges' => $room, 'extra_person_charges' => $extra, 'discount' => $discount,
            'room_taxable' => round($roomTaxable, 2), 'room_tax_rate' => $roomRate, 'room_tax' => $roomTax,
            'service_charges' => $svcAmt, 'service_tax' => $svcTax, 'cancellation_charge' => $cancel,
            'total_tax' => $tax, 'cgst' => $cg, 'sgst' => $sg, 'round_off' => round($grand - $gross, 2),
            'grand_total' => round($grand, 2), 'paid' => $paid, 'refunded' => round((float) $pay['refunded'], 2),
            'balance' => round($grand - $paid, 2),
        ];
    }

    /** Rooms free for the whole stay [from, to). */
    public static function availableRooms(string $from, string $to, ?int $excludeBooking = null, ?int $typeId = null): array
    {
        $p = [$to, $from];
        $ex = '';
        if ($excludeBooking) { $ex = ' AND b.id <> ?'; $p[] = $excludeBooking; }
        $typeSql = '';
        $tp = [];
        if ($typeId) { $typeSql = ' AND r.room_type_id = ?'; $tp[] = $typeId; }
        return DB::all(
            "SELECT r.*, t.name AS room_type, t.base_rate, t.max_adults, t.max_children, t.extra_adult_rate, t.extra_child_rate
             FROM rooms r JOIN room_types t ON t.id = r.room_type_id
             WHERE r.is_active = 1 AND r.status NOT IN ('maintenance','blocked') $typeSql
               AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_id = r.id AND b.status IN ('tentative','confirmed','checked_in')
                               AND b.check_in_date < ? AND b.check_out_date > ? $ex)
             ORDER BY r.sort_order, r.room_no",
            array_merge($tp, $p)
        );
    }

    public static function assertRoomFree(int $roomId, string $from, string $to, ?int $exclude = null): void
    {
        $r = DB::row('SELECT * FROM rooms WHERE id = ? AND is_active = 1', [$roomId]);
        if (!$r) Response::error('Room not found.', 422);
        if (in_array($r['status'], ['maintenance', 'blocked'], true)) Response::error("Room {$r['room_no']} is under {$r['status']}.", 422);
        $p = [$roomId, $to, $from];
        $ex = '';
        if ($exclude) { $ex = ' AND id <> ?'; $p[] = $exclude; }
        $clash = DB::row("SELECT booking_no, check_in_date, check_out_date FROM bookings WHERE room_id = ? AND status IN ('tentative','confirmed','checked_in') AND check_in_date < ? AND check_out_date > ? $ex LIMIT 1", $p);
        if ($clash) Response::error("Room {$r['room_no']} is already booked ({$clash['booking_no']}: {$clash['check_in_date']} → {$clash['check_out_date']}).", 422);
    }

    public static function refreshRoom(?int $roomId): void
    {
        if (!$roomId) return;
        $r = DB::row('SELECT status FROM rooms WHERE id = ?', [$roomId]);
        if (!$r) return;
        $inHouse = (int) DB::val("SELECT COUNT(*) FROM bookings WHERE room_id = ? AND status = 'checked_in'", [$roomId]);
        if ($inHouse && $r['status'] !== 'occupied') DB::update('rooms', ['status' => 'occupied', 'updated_at' => Helper::now()], 'id = ?', [$roomId]);
        if (!$inHouse && $r['status'] === 'occupied') DB::update('rooms', ['status' => 'available', 'updated_at' => Helper::now()], 'id = ?', [$roomId]);
    }

    public static function findOrCreateGuest(array $g): int
    {
        if (!empty($g['id'])) {
            $id = (int) $g['id'];
            if (!DB::val('SELECT COUNT(*) FROM guests WHERE id = ?', [$id])) Response::error('Guest not found.', 422);
            return $id;
        }
        $d = Validator::clean($g, GuestController::rules());
        $d['phone'] = GuestController::normalizePhone($d['phone'] ?? null);
        if ($d['phone']) {
            $id = DB::val('SELECT id FROM guests WHERE phone = ?', [$d['phone']]);
            if ($id) {
                $upd = array_filter($d, fn($v) => $v !== null && $v !== '' && $v !== 0);
                unset($upd['is_vip']);
                if ($upd) DB::update('guests', $upd + ['updated_at' => Helper::now()], 'id = ?', [$id]);
                return (int) $id;
            }
        }
        $d['created_at'] = $d['updated_at'] = Helper::now();
        return DB::insert('guests', $d);
    }

    public static function saveCompanions(int $bookingId, array $list): void
    {
        DB::delete('booking_guests', 'booking_id = ?', [$bookingId]);
        foreach ($list as $c) {
            $name = trim((string) ($c['name'] ?? ''));
            if ($name === '') continue;
            DB::insert('booking_guests', [
                'booking_id' => $bookingId, 'name' => mb_substr($name, 0, 100),
                'age' => is_numeric($c['age'] ?? null) ? (int) $c['age'] : null,
                'gender' => mb_substr((string) ($c['gender'] ?? ''), 0, 10) ?: null,
                'relation' => mb_substr((string) ($c['relation'] ?? ''), 0, 40) ?: null,
                'id_type' => mb_substr((string) ($c['id_type'] ?? ''), 0, 30) ?: null,
                'id_number' => mb_substr((string) ($c['id_number'] ?? ''), 0, 60) ?: null,
            ]);
        }
    }

    /** Outstanding money across in-house, checked-out and cancelled (with charge) bookings. */
    public static function pendingTotal(): array
    {
        $total = 0.0;
        $count = 0;
        $rows = DB::all(
            "SELECT b.*, (SELECT i.grand_total FROM invoices i WHERE i.booking_id = b.id AND i.status = 'final' ORDER BY i.id DESC LIMIT 1) AS inv_total,
                    (SELECT COALESCE(SUM(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END),0) FROM payments p WHERE p.booking_id = b.id) AS net_paid
             FROM bookings b WHERE b.status IN ('checked_in','checked_out','cancelled','no_show')"
        );
        foreach ($rows as $b) {
            if ($b['status'] === 'checked_in') $bal = self::folio($b)['balance'];
            elseif ($b['status'] === 'checked_out') $bal = (float) $b['inv_total'] - (float) $b['net_paid'];
            else $bal = (float) $b['cancellation_charge'] - (float) $b['net_paid'];
            if ($bal > 0.009) { $total += $bal; $count++; }
        }
        return ['amount' => round($total, 2), 'count' => $count];
    }
}
