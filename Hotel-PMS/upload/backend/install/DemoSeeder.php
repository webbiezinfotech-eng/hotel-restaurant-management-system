<?php
/**
 * Demo data for the Hotel / Guest House edition — 20 rooms, 90 days of stays,
 * guests, housekeeping, maintenance, vendors, payroll and live front-desk state.
 * Dates are relative to today so the dashboard always looks current.
 */
class DemoSeeder
{
    private static array $u = [];
    private static array $types = [];
    private static array $rooms = [];
    private static array $guests = [];
    private static array $services = [];

    public static function essentials(): void
    {
        $now = Helper::now();
        $t = DB::insert('room_types', ['name' => 'Standard', 'base_rate' => 1800, 'max_adults' => 2, 'max_children' => 1, 'extra_adult_rate' => 500, 'extra_child_rate' => 300, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        foreach (['101', '102', '103', '104'] as $i => $n) {
            DB::insert('rooms', ['room_no' => $n, 'floor' => 'Ground', 'room_type_id' => $t, 'max_occupancy' => 3, 'is_ac' => 1, 'status' => 'available', 'hk_status' => 'clean', 'sort_order' => $i, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        DB::insert('shifts', ['name' => 'General', 'start_time' => '09:00:00', 'end_time' => '18:00:00', 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
    }

    public static function run(): void
    {
        mt_srand(20261208);
        DB::tx(function () {
            Helper::saveSetting('demo_mode', '1');
            self::staff();
            self::roomsAndServices();
            self::guests();
            self::stays();
            self::housekeeping();
            self::vendorsAndExpenses();
            self::attendanceAndPayroll();
            self::extras();
        });
    }

    private static function staff(): void
    {
        $now = Helper::now();
        $sh = [];
        foreach ([['Morning', '07:00:00', '15:00:00'], ['Evening', '15:00:00', '23:00:00'], ['Night', '23:00:00', '07:00:00']] as $s) {
            $sh[$s[0]] = DB::insert('shifts', ['name' => $s[0], 'start_time' => $s[1], 'end_time' => $s[2], 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        DB::update('users', ['name' => 'Vikram Rawat', 'designation' => 'Owner', 'phone' => '9837045678'], "role = 'admin'");
        self::$u['admin'] = (int) DB::val("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
        foreach ([
            ['manager', 'Anita Negi', 'manager', 'Manager@123', 'Front Office Manager', 'Morning', 30000],
            ['reception', 'Rohit Bisht', 'receptionist', 'Reception@123', 'Receptionist', 'Morning', 16000],
            ['reception2', 'Pooja Thapa', 'receptionist', 'Reception@123', 'Receptionist', 'Evening', 16000],
            ['nightdesk', 'Sunil Rana', 'receptionist', 'Reception@123', 'Night Auditor', 'Night', 15000],
            ['housekeeping', 'Kamla Devi', 'housekeeping', 'House@123', 'Housekeeping Supervisor', 'Morning', 14000],
            ['hk2', 'Ramesh Kumar', 'housekeeping', 'House@123', 'Room Attendant', 'Morning', 11000],
            ['hk3', 'Geeta Joshi', 'housekeeping', 'House@123', 'Room Attendant', 'Evening', 11000],
            ['accounts', 'Deepak Sharma', 'accountant', 'Accounts@123', 'Accountant', 'Morning', 22000],
        ] as [$un, $name, $role, $pw, $desig, $shift, $sal]) {
            self::$u[$un] = DB::insert('users', ['name' => $name, 'username' => $un, 'password_hash' => password_hash($pw, PASSWORD_DEFAULT), 'role' => $role, 'phone' => '98' . mt_rand(10000000, 99999999), 'designation' => $desig, 'shift_id' => $sh[$shift], 'salary_type' => 'monthly', 'base_salary' => $sal, 'joining_date' => date('Y-m-d', strtotime('-' . mt_rand(120, 1200) . ' days')), 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
    }

    private static function roomsAndServices(): void
    {
        $now = Helper::now();
        foreach ([
            ['Standard Non-AC', 'Cosy room with fan, attached bath and hot water.', 1400, 2, 1, 400, 200, 'Wi-Fi, TV, Hot water'],
            ['Standard AC', 'Air-conditioned double room with work desk.', 1900, 2, 1, 500, 300, 'AC, Wi-Fi, TV, Hot water, Tea kettle'],
            ['Deluxe', 'Spacious room with valley-view balcony.', 2800, 2, 2, 700, 400, 'AC, Wi-Fi, Smart TV, Balcony, Mini fridge'],
            ['Family Suite', 'Two connected rooms for families of four.', 4500, 4, 2, 800, 400, 'AC, Wi-Fi, 2 TVs, Sofa, Mini fridge'],
            ['Premium Suite', 'Top-floor suite with living area and mountain view.', 8500, 2, 2, 1200, 600, 'AC, Wi-Fi, Smart TV, Bathtub, Living room, Mini bar'],
        ] as $i => [$n, $d, $rate, $ma, $mc, $ea, $ec, $am]) {
            self::$types[$n] = ['id' => DB::insert('room_types', ['name' => $n, 'description' => $d, 'base_rate' => $rate, 'max_adults' => $ma, 'max_children' => $mc, 'extra_adult_rate' => $ea, 'extra_child_rate' => $ec, 'amenities' => $am, 'sort_order' => $i, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]), 'rate' => $rate, 'max' => $ma];
        }
        $plan = [
            ['Ground', ['101' => 'Standard Non-AC', '102' => 'Standard Non-AC', '103' => 'Standard AC', '104' => 'Standard AC', '105' => 'Standard AC', '106' => 'Family Suite']],
            ['First', ['201' => 'Standard AC', '202' => 'Standard AC', '203' => 'Deluxe', '204' => 'Deluxe', '205' => 'Deluxe', '206' => 'Deluxe', '207' => 'Family Suite', '208' => 'Standard Non-AC']],
            ['Second', ['301' => 'Deluxe', '302' => 'Deluxe', '303' => 'Deluxe', '304' => 'Family Suite', '305' => 'Premium Suite', '306' => 'Premium Suite']],
        ];
        $i = 0;
        foreach ($plan as [$floor, $rooms]) {
            foreach ($rooms as $no => $type) {
                $t = self::$types[$type];
                self::$rooms[$no] = ['id' => DB::insert('rooms', ['room_no' => (string) $no, 'floor' => $floor, 'room_type_id' => $t['id'], 'rate' => null, 'max_occupancy' => $t['max'] + 1, 'is_ac' => $type === 'Standard Non-AC' ? 0 : 1, 'status' => 'available', 'hk_status' => 'clean', 'amenities' => null, 'sort_order' => $i++, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]), 'type' => $type, 'rate' => $t['rate'], 'type_id' => $t['id']];
            }
        }
        foreach ([
            ['Masala tea / coffee', 'room_service', 60, 'cup', 5], ['Breakfast (per person)', 'food', 250, 'person', 5], ['Lunch thali', 'food', 350, 'plate', 5],
            ['Dinner thali', 'food', 400, 'plate', 5], ['Laundry — per piece', 'laundry', 40, 'piece', 5], ['Ironing — per piece', 'laundry', 20, 'piece', 5],
            ['Extra bed', 'extra_bed', 600, 'night', 5], ['Jolly Grant airport pickup', 'transport', 1200, 'trip', 5], ['Railway station pickup', 'transport', 500, 'trip', 5],
            ['Mussoorie sightseeing cab', 'transport', 2800, 'day', 5], ['Mineral water 1L', 'minibar', 30, 'bottle', 5], ['Snacks platter', 'room_service', 280, 'plate', 5],
        ] as [$n, $c, $p, $unit, $tax]) {
            self::$services[] = ['id' => DB::insert('services', ['name' => $n, 'category' => $c, 'price' => $p, 'unit' => $unit, 'tax_rate' => $tax, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]), 'name' => $n, 'cat' => $c, 'price' => $p, 'tax' => $tax];
        }
    }

    private static function guests(): void
    {
        $first = ['Amit', 'Neha', 'Rahul', 'Priya', 'Sanjay', 'Kavita', 'Arun', 'Meena', 'Vivek', 'Shalini', 'Manoj', 'Rekha', 'Gaurav', 'Swati', 'Nitin', 'Anjali', 'Rajesh', 'Sunita', 'Karan', 'Divya', 'Harish', 'Ritu', 'Ashok', 'Pallavi', 'Yash'];
        $last = ['Sharma', 'Verma', 'Gupta', 'Agarwal', 'Singh', 'Mehra', 'Joshi', 'Kapoor', 'Malhotra', 'Chauhan', 'Saxena', 'Bhatt', 'Arora', 'Pandey', 'Mishra'];
        $cities = [['Delhi', 'Delhi'], ['Noida', 'Uttar Pradesh'], ['Gurugram', 'Haryana'], ['Lucknow', 'Uttar Pradesh'], ['Chandigarh', 'Chandigarh'], ['Jaipur', 'Rajasthan'], ['Mumbai', 'Maharashtra'], ['Ahmedabad', 'Gujarat'], ['Kolkata', 'West Bengal'], ['Bengaluru', 'Karnataka'], ['Meerut', 'Uttar Pradesh'], ['Saharanpur', 'Uttar Pradesh']];
        $ids = ['Aadhaar', 'Aadhaar', 'Aadhaar', 'Driving Licence', 'Voter ID', 'PAN'];
        for ($i = 0; $i < 130; $i++) {
            [$city, $state] = $cities[mt_rand(0, count($cities) - 1)];
            $name = $first[mt_rand(0, count($first) - 1)] . ' ' . $last[mt_rand(0, count($last) - 1)];
            $idt = $ids[mt_rand(0, count($ids) - 1)];
            $created = date('Y-m-d H:i:s', strtotime('-' . mt_rand(95, 600) . ' days'));
            self::$guests[] = DB::insert('guests', [
                'name' => $name, 'phone' => '9' . mt_rand(100000000, 999999999), 'email' => mt_rand(0, 1) ? strtolower(str_replace(' ', '.', $name)) . mt_rand(1, 99) . '@gmail.com' : null,
                'gender' => mt_rand(0, 1) ? 'male' : 'female', 'address' => mt_rand(1, 300) . ', Sector ' . mt_rand(1, 60), 'city' => $city, 'state' => $state, 'country' => 'India', 'nationality' => 'Indian',
                'id_type' => $idt, 'id_number' => $idt === 'Aadhaar' ? 'XXXX-XXXX-' . mt_rand(1000, 9999) : strtoupper(substr(md5((string) $i), 0, 10)),
                'company' => mt_rand(0, 6) === 0 ? ['Infosys Ltd', 'ONGC', 'Tata Motors', 'HDFC Bank'][mt_rand(0, 3)] : null,
                'is_vip' => mt_rand(0, 15) === 0 ? 1 : 0, 'created_at' => $created, 'updated_at' => $created,
            ]);
        }
        foreach ([['James Wilson', 'United Kingdom', 'British'], ['Emma Schneider', 'Germany', 'German'], ['Michael Brown', 'United States', 'American'], ['Sophie Martin', 'France', 'French'], ['Hiroshi Tanaka', 'Japan', 'Japanese']] as [$n, $c, $nat]) {
            self::$guests[] = DB::insert('guests', ['name' => $n, 'phone' => '+44' . mt_rand(7000000000, 7999999999), 'email' => strtolower(str_replace(' ', '.', $n)) . '@mail.com', 'gender' => 'male', 'city' => '', 'country' => $c, 'nationality' => $nat, 'id_type' => 'Passport', 'id_number' => strtoupper(substr(md5($n), 0, 9)), 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
        }
        // one flagged guest
        DB::update('guests', ['is_blacklisted' => 1, 'blacklist_reason' => 'Damaged room furniture and left without paying balance (Mar).'], 'id = ?', [self::$guests[17]]);
    }

    private static function addCharge(int $bid, string $date, int $by): void
    {
        $s = self::$services[mt_rand(0, count(self::$services) - 1)];
        $qty = in_array($s['cat'], ['laundry'], true) ? mt_rand(3, 10) : (in_array($s['cat'], ['food', 'room_service', 'minibar'], true) ? mt_rand(1, 4) : 1);
        $amt = round($qty * $s['price'], 2);
        DB::insert('folio_charges', ['booking_id' => $bid, 'service_id' => $s['id'], 'category' => $s['cat'], 'description' => $s['name'], 'qty' => $qty, 'rate' => $s['price'], 'amount' => $amt, 'tax_rate' => $s['tax'], 'tax_amount' => round($amt * $s['tax'] / 100, 2), 'charge_date' => $date, 'created_by' => $by, 'created_at' => "$date 19:30:00"]);
    }

    private static function stays(): void
    {
        $today = Helper::today();
        $sources = ['walk_in', 'walk_in', 'phone', 'phone', 'website', 'ota', 'ota', 'ota', 'agent', 'corporate'];
        $otas = ['MakeMyTrip', 'Booking.com', 'Goibibo', 'Agoda', 'Airbnb'];
        $desk = [self::$u['reception'], self::$u['reception2'], self::$u['manager'], self::$u['nightdesk']];
        $usedGuests = [];
        foreach (self::$rooms as $no => $room) {
            $d = date('Y-m-d', strtotime('-' . mt_rand(88, 92) . ' days'));
            while ($d < date('Y-m-d', strtotime('+35 days'))) {
                $d = date('Y-m-d', strtotime("$d +" . (mt_rand(0, 9) < 6 ? mt_rand(0, 1) : mt_rand(2, 5)) . ' days'));
                $n = [1, 1, 2, 2, 2, 3, 3, 4, 5][mt_rand(0, 8)];
                $out = date('Y-m-d', strtotime("$d +$n days"));
                if ($d >= date('Y-m-d', strtotime('+35 days'))) break;
                if ($no === '305' && $out > date('Y-m-d', strtotime('-3 days')) && $d <= date('Y-m-d', strtotime('+3 days'))) { $d = $out; continue; } // under maintenance
                $future = $d > $today;
                if ($future && mt_rand(0, 9) < 4) { $d = $out; continue; } // fewer future bookings
                $g = self::$guests[mt_rand(0, count(self::$guests) - 1)];
                if ($g === self::$guests[17] && $d > date('Y-m-d', strtotime('-60 days'))) $g = self::$guests[18];
                $src = $sources[mt_rand(0, count($sources) - 1)];
                $rate = round($room['rate'] * (in_array($src, ['ota'], true) ? 1.0 : (mt_rand(0, 4) === 0 ? 0.9 : 1.0)), -1);
                $adults = $room['type'] === 'Family Suite' ? mt_rand(2, 5) : mt_rand(1, 3);
                $maxA = self::$types[$room['type']]['max'];
                $extraA = max(0, $adults - $maxA);
                $t = DB::row('SELECT extra_adult_rate FROM room_types WHERE id = ?', [$room['type_id']]);
                $created = date('Y-m-d H:i:s', strtotime($d . ' -' . ($src === 'walk_in' ? 0 : mt_rand(1, 25)) . ' days ' . mt_rand(9, 21) . ':' . mt_rand(10, 59) . ':00'));
                if ($created > Helper::now()) $created = Helper::now();
                $status = 'checked_out';
                if ($out <= $today && $d < $today) $status = 'checked_out';
                if ($d <= $today && $out > $today) $status = 'checked_in';
                if ($d === $today) $status = mt_rand(0, 1) ? 'checked_in' : 'confirmed';
                if ($d > $today) $status = mt_rand(0, 6) === 0 ? 'tentative' : 'confirmed';
                $cancel = !$future && $status === 'checked_out' && mt_rand(1, 100) <= 5;
                $noShow = !$future && !$cancel && $status === 'checked_out' && mt_rand(1, 100) <= 2;
                if ($out === $today && $d < $today && mt_rand(0, 9) < 6) $status = 'checked_in'; // due out today
                if ($cancel) $status = 'cancelled';
                if ($noShow) $status = 'no_show';
                $by = $desk[mt_rand(0, count($desk) - 1)];
                $bid = DB::insert('bookings', [
                    'booking_no' => Helper::nextNumber('booking', 'BK'), 'guest_id' => $g, 'room_id' => $room['id'], 'room_type_id' => $room['type_id'],
                    'source' => $src, 'source_ref' => $src === 'ota' ? $otas[mt_rand(0, 4)] . ' #' . mt_rand(100000, 999999) : null,
                    'status' => $status, 'check_in_date' => $d, 'check_out_date' => $out, 'expected_arrival' => sprintf('%02d:00', mt_rand(10, 20)),
                    'actual_check_in' => in_array($status, ['checked_in', 'checked_out'], true) ? "$d " . sprintf('%02d:%02d:00', mt_rand(11, 19), mt_rand(0, 59)) : null,
                    'actual_check_out' => $status === 'checked_out' ? min("$out " . sprintf('%02d:%02d:00', mt_rand(8, 11), mt_rand(0, 59)), date('Y-m-d H:i:s', time() - 1800)) : null,
                    'adults' => $adults, 'children' => mt_rand(0, 3) === 0 ? 1 : 0, 'rate_per_night' => $rate, 'extra_adults' => $extraA, 'extra_adult_rate' => $extraA ? $t['extra_adult_rate'] : 0,
                    'discount_amount' => mt_rand(0, 12) === 0 ? 200 * $n : 0, 'meal_plan' => ['EP', 'CP', 'CP', 'MAP'][mt_rand(0, 3)],
                    'special_requests' => mt_rand(0, 6) === 0 ? ['Early check-in if possible', 'Ground floor please', 'Extra pillows', 'Honeymoon couple — flowers', 'Late arrival ~11 pm'][mt_rand(0, 4)] : null,
                    'purpose' => ['Leisure', 'Leisure', 'Business', 'Family function', 'Pilgrimage'][mt_rand(0, 4)],
                    'arriving_from' => ['Delhi', 'Haridwar', 'Rishikesh', 'Chandigarh', 'Mussoorie'][mt_rand(0, 4)],
                    'cancel_reason' => $cancel ? ['Change of plans', 'Found cheaper option', 'Travel cancelled'][mt_rand(0, 2)] : ($noShow ? 'Guest did not arrive' : null),
                    'cancellation_charge' => $noShow ? $rate : ($cancel && mt_rand(0, 1) ? $rate : 0), 'cancelled_at' => $cancel || $noShow ? "$d 12:00:00" : null,
                    'created_by' => $by, 'checked_in_by' => in_array($status, ['checked_in', 'checked_out'], true) ? $by : null, 'checked_out_by' => $status === 'checked_out' ? $desk[mt_rand(0, 3)] : null,
                    'created_at' => $created, 'updated_at' => $created,
                ]);
                if ($extraA > 0 || mt_rand(0, 3) === 0) {
                    for ($k = 0; $k < max(1, $adults - 1); $k++) DB::insert('booking_guests', ['booking_id' => $bid, 'name' => trim(['Sunita', 'Aarav', 'Riya', 'Mohan', 'Kiran'][mt_rand(0, 4)] . ' ' . (explode(' ', (string) DB::val('SELECT name FROM guests WHERE id = ?', [$g]))[1] ?? '')), 'age' => mt_rand(8, 60), 'relation' => ['Spouse', 'Son', 'Daughter', 'Friend', 'Parent'][mt_rand(0, 4)]]);
                }
                // Advance
                if ($src !== 'walk_in' && mt_rand(0, 2) > 0 && $status !== 'no_show') {
                    $adv = round($rate * min($n, mt_rand(1, 2)), -2);
                    DB::insert('payments', ['booking_id' => $bid, 'kind' => 'advance', 'mode' => $src === 'ota' ? 'bank' : ['upi', 'upi', 'card', 'bank'][mt_rand(0, 3)], 'amount' => $adv, 'reference' => $src === 'ota' ? 'OTA prepaid' : null, 'note' => 'Advance at booking', 'paid_at' => $created, 'created_by' => $by, 'created_at' => $created]);
                }
                if (in_array($status, ['checked_in', 'checked_out'], true)) {
                    for ($cd = $d; $cd < min($out, date('Y-m-d', strtotime("$today +1 day"))); $cd = date('Y-m-d', strtotime("$cd +1 day"))) {
                        if (mt_rand(0, 9) < 5) self::addCharge($bid, $cd, $by);
                    }
                }
                if ($status === 'checked_out') {
                    $b = DB::row('SELECT * FROM bookings WHERE id = ?', [$bid]);
                    $f = BookingService::folio($b);
                    $bal = $f['balance'];
                    $leaveDue = mt_rand(1, 100) <= 4 && $d > date('Y-m-d', strtotime('-40 days'));
                    if ($bal > 0 && !$leaveDue) {
                        DB::insert('payments', ['booking_id' => $bid, 'kind' => 'payment', 'mode' => ['cash', 'upi', 'upi', 'card'][mt_rand(0, 3)], 'amount' => $bal, 'note' => 'Paid at check-out', 'paid_at' => $b['actual_check_out'], 'created_by' => $b['checked_out_by'], 'created_at' => $b['actual_check_out']]);
                    } elseif ($bal < -0.5) {
                        DB::insert('payments', ['booking_id' => $bid, 'kind' => 'refund', 'mode' => 'upi', 'amount' => -$bal, 'note' => 'Excess advance refunded', 'paid_at' => $b['actual_check_out'], 'created_by' => $b['checked_out_by'], 'created_at' => $b['actual_check_out']]);
                    }
                    $f = BookingService::folio($b);
                    DB::insert('invoices', ['invoice_no' => Helper::nextNumber('invoice', 'INV'), 'booking_id' => $bid, 'guest_id' => $g, 'nights' => $f['nights'], 'room_charges' => $f['room_charges'], 'extra_person_charges' => $f['extra_person_charges'], 'service_charges' => $f['service_charges'], 'discount' => $f['discount'], 'room_tax_rate' => $f['room_tax_rate'], 'room_tax' => $f['room_tax'], 'service_tax' => $f['service_tax'], 'cgst' => $f['cgst'], 'sgst' => $f['sgst'], 'total_tax' => $f['total_tax'], 'round_off' => $f['round_off'], 'grand_total' => $f['grand_total'], 'paid' => $f['paid'], 'balance' => $f['balance'], 'status' => 'final', 'created_by' => $b['checked_out_by'], 'created_at' => $b['actual_check_out']]);
                    DB::run('UPDATE guests SET total_stays = total_stays + 1, total_nights = total_nights + ?, total_spent = total_spent + ?, last_stay_at = ? WHERE id = ?', [$f['nights'], $f['grand_total'], $b['actual_check_out'], $g]);
                    $usedGuests[$g] = true;
                }
                $d = $out;
            }
        }
        // Rooms with in-house guests are occupied
        foreach (DB::all("SELECT DISTINCT room_id FROM bookings WHERE status = 'checked_in'") as $r) DB::update('rooms', ['status' => 'occupied'], 'id = ?', [$r['room_id']]);
        // Two bookings without a room yet (assign at arrival)
        foreach ([[2, 3, 'Deluxe'], [5, 2, 'Standard AC']] as [$in, $n, $type]) {
            $ci = date('Y-m-d', strtotime("+$in days"));
            DB::insert('bookings', ['booking_no' => Helper::nextNumber('booking', 'BK'), 'guest_id' => self::$guests[mt_rand(20, 100)], 'room_id' => null, 'room_type_id' => self::$types[$type]['id'], 'source' => 'website', 'status' => 'confirmed', 'check_in_date' => $ci, 'check_out_date' => date('Y-m-d', strtotime("$ci +$n days")), 'adults' => 2, 'children' => 0, 'rate_per_night' => self::$types[$type]['rate'], 'created_by' => self::$u['reception'], 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
        }
        // Demo data is generated room by room; renumber so booking & invoice numbers run in date order (as they would in real use)
        foreach ([['bookings', 'booking_no', 'BK'], ['invoices', 'invoice_no', 'INV']] as [$tbl, $col, $pre]) {
            $ids = array_column(DB::all("SELECT id FROM $tbl ORDER BY created_at, id"), 'id');
            foreach ($ids as $id) DB::update($tbl, [$col => 'TMP' . $id], 'id = ?', [$id]);
            foreach ($ids as $i => $id) DB::update($tbl, [$col => $pre . date('y') . str_pad((string) ($i + 1), 5, '0', STR_PAD_LEFT)], 'id = ?', [$id]);
        }
    }

    private static function housekeeping(): void
    {
        $hk = [self::$u['housekeeping'], self::$u['hk2'], self::$u['hk3']];
        // history from checkouts
        foreach (DB::all("SELECT id, room_id, booking_no, actual_check_out FROM bookings WHERE status = 'checked_out' AND actual_check_out >= ?", [date('Y-m-d', strtotime('-30 days'))]) as $b) {
            $start = date('Y-m-d H:i:s', strtotime($b['actual_check_out']) + mt_rand(600, 3600));
            if ($start > Helper::now()) continue;
            $done = date('Y-m-d H:i:s', strtotime($start) + mt_rand(1200, 2700));
            if ($done > Helper::now()) continue;
            DB::insert('housekeeping_tasks', ['room_id' => $b['room_id'], 'task_type' => 'cleaning', 'priority' => 'high', 'status' => mt_rand(0, 3) ? 'verified' : 'done', 'assigned_to' => $hk[mt_rand(1, 2)], 'notes' => 'Check-out cleaning (' . $b['booking_no'] . ')', 'created_by' => self::$u['reception'], 'created_at' => $b['actual_check_out'], 'started_at' => $start, 'completed_at' => $done, 'verified_by' => self::$u['housekeeping'], 'verified_at' => $done]);
        }
        // today's state: a few rooms dirty / in progress
        $free = DB::all("SELECT id, room_no FROM rooms WHERE status = 'available' ORDER BY room_no");
        foreach (array_slice($free, 0, 3) as $r) {
            DB::update('rooms', ['hk_status' => 'dirty'], 'id = ?', [$r['id']]);
            DB::insert('housekeeping_tasks', ['room_id' => $r['id'], 'task_type' => 'cleaning', 'priority' => 'high', 'status' => 'pending', 'assigned_to' => $hk[1], 'notes' => 'Check-out cleaning', 'created_by' => self::$u['reception'], 'created_at' => date('Y-m-d H:i:s', time() - 5400)]);
        }
        if (isset($free[3])) {
            DB::update('rooms', ['hk_status' => 'in_progress'], 'id = ?', [$free[3]['id']]);
            DB::insert('housekeeping_tasks', ['room_id' => $free[3]['id'], 'task_type' => 'deep_clean', 'priority' => 'normal', 'status' => 'in_progress', 'assigned_to' => $hk[2], 'notes' => 'Monthly deep clean — carpets & curtains', 'created_by' => self::$u['housekeeping'], 'created_at' => date('Y-m-d H:i:s', time() - 3600), 'started_at' => date('Y-m-d H:i:s', time() - 2400)]);
        }
        if (isset($free[4])) DB::update('rooms', ['hk_status' => 'inspected'], 'id = ?', [$free[4]['id']]);
        foreach (DB::all("SELECT room_id FROM bookings WHERE status = 'checked_in' LIMIT 4") as $i => $b) {
            DB::insert('housekeeping_tasks', ['room_id' => $b['room_id'], 'task_type' => $i % 2 ? 'turndown' : 'linen_change', 'priority' => 'normal', 'status' => 'pending', 'assigned_to' => $hk[($i % 2) + 1], 'notes' => $i % 2 ? 'Evening turndown' : 'Guest requested fresh towels', 'created_by' => self::$u['reception'], 'created_at' => date('Y-m-d H:i:s', time() - 1800)]);
        }
        // Maintenance
        $now = Helper::now();
        DB::update('rooms', ['status' => 'maintenance', 'notes' => 'AC compressor replacement'], 'id = ?', [self::$rooms['305']['id']]);
        foreach ([
            ['305', 'AC not cooling — compressor fault', 'Technician says compressor must be replaced.', 'high', 'in_progress', 1, 0],
            ['203', 'Bathroom tap leaking', 'Guest complaint at check-out.', 'normal', 'open', 0, 0],
            ['102', 'TV remote not working', '', 'low', 'resolved', 0, 350],
            ['207', 'Geyser tripping MCB', 'Replaced thermostat.', 'high', 'resolved', 0, 1850],
            [null, 'Lobby lift annual service due', 'Call Kone service centre.', 'normal', 'open', 0, 0],
        ] as $i => [$room, $title, $desc, $pri, $st, $block, $cost]) {
            DB::insert('maintenance_requests', ['room_id' => $room ? self::$rooms[$room]['id'] : null, 'title' => $title, 'description' => $desc ?: null, 'priority' => $pri, 'status' => $st, 'assigned_to' => self::$u['manager'], 'reported_by' => self::$u['housekeeping'], 'block_room' => $block, 'cost' => $cost, 'resolution' => $st === 'resolved' ? 'Fixed by in-house electrician' : null, 'created_at' => date('Y-m-d H:i:s', strtotime('-' . ($i * 3 + 1) . ' days')), 'updated_at' => $now, 'resolved_at' => $st === 'resolved' ? date('Y-m-d H:i:s', strtotime('-' . ($i * 3) . ' days')) : null]);
        }
        // Linen
        foreach (['Bedsheet', 'Pillow cover', 'Bath towel', 'Hand towel', 'Blanket cover'] as $item) {
            DB::insert('linen_logs', ['item' => $item, 'qty' => mt_rand(60, 120), 'direction' => 'purchased', 'vendor' => 'Doon Linen House', 'log_date' => date('Y-m-d', strtotime('-80 days')), 'note' => 'Opening stock', 'created_by' => self::$u['housekeeping'], 'created_at' => $now, 'updated_at' => $now]);
            for ($d = 42; $d >= 0; $d -= 3) {
                $q = mt_rand(20, 45);
                DB::insert('linen_logs', ['item' => $item, 'qty' => $q, 'direction' => 'sent', 'vendor' => 'Shine Laundry Services', 'log_date' => date('Y-m-d', strtotime("-$d days")), 'created_by' => self::$u['housekeeping'], 'created_at' => $now, 'updated_at' => $now]);
                if ($d > 0) DB::insert('linen_logs', ['item' => $item, 'qty' => $q - (mt_rand(0, 8) === 0 ? 1 : 0), 'direction' => 'received', 'vendor' => 'Shine Laundry Services', 'log_date' => date('Y-m-d', strtotime('-' . max(0, $d - 2) . ' days')), 'created_by' => self::$u['housekeeping'], 'created_at' => $now, 'updated_at' => $now]);
            }
            DB::insert('linen_logs', ['item' => $item, 'qty' => mt_rand(1, 4), 'direction' => 'damaged', 'log_date' => date('Y-m-d', strtotime('-' . mt_rand(2, 30) . ' days')), 'note' => 'Stained / torn', 'created_by' => self::$u['housekeeping'], 'created_at' => $now, 'updated_at' => $now]);
        }
    }

    private static function vendorsAndExpenses(): void
    {
        $now = Helper::now();
        $cat = fn($n) => SalaryController::categoryId($n);
        $v = [];
        foreach ([
            ['UPCL (Electricity)', 'Utility', 'Billing office'], ['Doon Valley Jal Sansthan', 'Utility', 'Office'], ['Shine Laundry Services', 'Laundry', 'Manoj'],
            ['Rawat Electricals & Plumbing', 'Maintenance', 'Pradeep Rawat'], ['Garhwal Grocery Mart', 'Supplies', 'Counter'], ['Himalaya Broadband', 'Internet', 'Support'],
        ] as [$n, $c, $p]) {
            $v[$n] = DB::insert('vendors', ['name' => $n, 'category' => $c, 'contact_person' => $p, 'phone' => '98' . mt_rand(10000000, 99999999), 'address' => 'Dehradun', 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        $bill = function (string $vendor, string $date, float $amt, string $catName, string $desc, bool $paid, ?string $payDate = null) use ($v, $cat, $now) {
            $id = DB::insert('vendor_bills', ['vendor_id' => $v[$vendor], 'bill_no' => 'B' . mt_rand(10000, 99999), 'bill_date' => $date, 'due_date' => date('Y-m-d', strtotime("$date +15 days")), 'category_id' => $cat($catName), 'description' => $desc, 'amount' => $amt, 'paid_amount' => $paid ? $amt : 0, 'due_amount' => $paid ? 0 : $amt, 'status' => $paid ? 'paid' : 'unpaid', 'created_by' => self::$u['accounts'], 'created_at' => "$date 11:00:00", 'updated_at' => $now]);
            if ($paid) {
                $pd = $payDate ?: $date;
                $eid = DB::insert('expenses', ['category_id' => $cat($catName), 'title' => "$vendor · $desc", 'amount' => $amt, 'expense_date' => $pd, 'payment_mode' => 'bank', 'paid_to' => $vendor, 'source' => 'vendor', 'source_id' => $id, 'created_by' => self::$u['accounts'], 'created_at' => "$pd 12:00:00", 'updated_at' => "$pd 12:00:00"]);
                DB::insert('vendor_payments', ['vendor_id' => $v[$vendor], 'bill_id' => $id, 'amount' => $amt, 'mode' => 'bank', 'paid_on' => $pd, 'expense_id' => $eid, 'created_by' => self::$u['accounts'], 'created_at' => "$pd 12:00:00"]);
            }
        };
        for ($m = 3; $m >= 0; $m--) {
            $first = date('Y-m-05', strtotime("-$m months", strtotime(date('Y-m-01'))));
            if ($first > Helper::today()) continue;
            $bill('UPCL (Electricity)', $first, mt_rand(38000, 52000), 'Electricity', 'Electricity bill ' . date('M Y', strtotime("$first -1 month")), $m > 0, date('Y-m-d', strtotime("$first +8 days")));
            $bill('Doon Valley Jal Sansthan', $first, mt_rand(4000, 6500), 'Water', 'Water charges', $m > 0, date('Y-m-d', strtotime("$first +10 days")));
            $bill('Himalaya Broadband', $first, 2950, 'Internet & Cable', 'Broadband + IPTV', true, $first);
            for ($w = 0; $w < 4; $w++) {
                $d = date('Y-m-d', strtotime("$first +" . ($w * 7 + 2) . ' days'));
                if ($d > Helper::today()) continue;
                $bill('Shine Laundry Services', $d, mt_rand(6000, 9500), 'Laundry', 'Weekly linen laundry', !($m === 0 && $w >= 2), date('Y-m-d', strtotime("$d +3 days")) > Helper::today() ? Helper::today() : date('Y-m-d', strtotime("$d +3 days")));
                $bill('Garhwal Grocery Mart', $d, mt_rand(5000, 11000), 'Kitchen & Food', 'Kitchen groceries', true, $d);
            }
        }
        $bill('Rawat Electricals & Plumbing', date('Y-m-d', strtotime('-9 days')), 1850, 'Maintenance & Repairs', 'Geyser thermostat — room 207', true);
        $bill('Rawat Electricals & Plumbing', date('Y-m-d', strtotime('-2 days')), 14500, 'Maintenance & Repairs', 'AC compressor — room 305 (advance)', false);
        for ($m = 2; $m >= 0; $m--) {
            $d = date('Y-m-03', strtotime("-$m months", strtotime(date('Y-m-01'))));
            if ($d > Helper::today()) continue;
            DB::insert('expenses', ['category_id' => $cat('Marketing & OTA Commission'), 'title' => 'OTA commission — ' . date('M Y', strtotime("$d -1 month")), 'amount' => mt_rand(18000, 26000), 'expense_date' => $d, 'payment_mode' => 'bank', 'paid_to' => 'MakeMyTrip / Booking.com', 'source' => 'manual', 'created_by' => self::$u['accounts'], 'created_at' => "$d 10:00:00", 'updated_at' => "$d 10:00:00"]);
        }
        for ($d = 60; $d >= 0; $d -= mt_rand(2, 4)) {
            $dt = date('Y-m-d', strtotime("-$d days"));
            DB::insert('expenses', ['category_id' => $cat(['Housekeeping Supplies', 'Guest Amenities', 'Miscellaneous'][mt_rand(0, 2)]), 'title' => ['Toiletries & dental kits', 'Cleaning chemicals', 'Room fresheners', 'Staff tea & snacks', 'Printer cartridge', 'Light bulbs'][mt_rand(0, 5)], 'amount' => mt_rand(300, 2600), 'expense_date' => $dt, 'payment_mode' => 'cash', 'source' => 'manual', 'created_by' => self::$u['manager'], 'created_at' => "$dt 16:00:00", 'updated_at' => "$dt 16:00:00"]);
        }
    }

    private static function attendanceAndPayroll(): void
    {
        $users = DB::all("SELECT id, base_salary, name FROM users WHERE role <> 'admin'");
        for ($day = 45; $day >= 0; $day--) {
            $date = date('Y-m-d', strtotime("-$day days"));
            foreach ($users as $u) {
                if ($day === 0 && mt_rand(0, 3) === 0) continue;
                $r = mt_rand(1, 100);
                $st = $r <= 85 ? 'present' : ($r <= 91 ? 'off' : ($r <= 95 ? 'half_day' : ($r <= 98 ? 'leave' : 'absent')));
                DB::insert('attendance', ['user_id' => $u['id'], 'att_date' => $date, 'status' => $st, 'check_in' => in_array($st, ['present', 'half_day'], true) ? sprintf('%02d:%02d:00', mt_rand(7, 15), mt_rand(0, 59)) : null, 'check_out' => $day > 0 && $st === 'present' ? sprintf('%02d:%02d:00', mt_rand(15, 23), mt_rand(0, 59)) : null, 'marked_by' => self::$u['manager'], 'created_at' => "$date 09:00:00", 'updated_at' => "$date 09:00:00"]);
            }
        }
        $month = date('Y-m', strtotime('first day of last month'));
        $days = (int) date('t', strtotime("$month-01"));
        $pay = min(Helper::today(), date('Y-m-05'));
        foreach ($users as $u) {
            $absent = (float) DB::val("SELECT COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 WHEN status = 'half_day' THEN 0.5 ELSE 0 END),0) FROM attendance WHERE user_id = ? AND att_date LIKE ?", [$u['id'], "$month%"]);
            $ded = round($u['base_salary'] / $days * $absent, 2);
            $net = round($u['base_salary'] - $ded, 2);
            $eid = DB::insert('expenses', ['category_id' => SalaryController::categoryId('Staff Salaries'), 'title' => 'Salary · ' . $u['name'] . ' · ' . date('M Y', strtotime("$month-01")), 'amount' => $net, 'expense_date' => $pay, 'payment_mode' => 'bank', 'paid_to' => $u['name'], 'source' => 'salary', 'created_by' => self::$u['admin'], 'created_at' => "$pay 12:00:00", 'updated_at' => "$pay 12:00:00"]);
            $sid = DB::insert('salary_payments', ['user_id' => $u['id'], 'month' => $month, 'working_days' => $days, 'present_days' => $days - $absent, 'absent_days' => $absent, 'base_amount' => $u['base_salary'], 'bonus' => 0, 'deductions' => $ded, 'advance' => 0, 'net_amount' => $net, 'status' => 'paid', 'paid_on' => $pay, 'payment_mode' => 'bank', 'expense_id' => $eid, 'created_at' => "$pay 12:00:00", 'updated_at' => "$pay 12:00:00"]);
            DB::update('expenses', ['source_id' => $sid], 'id = ?', [$eid]);
        }
    }

    private static function extras(): void
    {
        $open = date('Y-m-d') . ' 07:00:00';
        if (strtotime($open) > time()) $open = date('Y-m-d H:i:s', time() - 900);
        DB::insert('cash_registers', ['opened_by' => self::$u['reception'], 'opened_at' => $open, 'opening_cash' => 5000, 'status' => 'open']);
        foreach ([['login', 'Auth', 'Signed in', 'reception'], ['checked_in', 'Booking', 'Room 203', 'reception'], ['payment_received', 'Booking', '₹4,500 via upi', 'reception'], ['room_clean', 'Housekeeping', '104', 'hk2'], ['guest_flagged', 'Guest', '', 'manager']] as $i => [$a, $e, $d, $u]) {
            DB::insert('activity_logs', ['user_id' => self::$u[$u], 'action' => $a, 'entity' => $e, 'details' => $d, 'ip' => '192.168.0.' . (10 + $i), 'created_at' => date('Y-m-d H:i:s', time() - (90 - $i * 15) * 60)]);
        }
    }
}
