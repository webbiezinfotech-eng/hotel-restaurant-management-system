<?php
class CustomerController
{
    private function rules(): array
    {
        return [
            'name' => 'string|required|max:100', 'phone' => 'string|max:20', 'email' => 'string|max:120',
            'birthday' => 'date', 'anniversary' => 'date', 'address' => 'text|max:300',
            'preferences' => 'text|max:500', 'tags' => 'string|max:200',
        ];
    }

    public function index(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($q = $req->query('q')) { $where[] = '(c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.tags LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%"); }
        $seg = $req->query('segment');
        if ($seg === 'loyal') $where[] = 'c.visits >= 5';
        if ($seg === 'new') { $where[] = 'c.created_at >= ?'; $p[] = date('Y-m-d', strtotime('-30 days')); }
        if ($seg === 'inactive') { $where[] = '(c.last_visit_at IS NULL OR c.last_visit_at < ?)'; $p[] = date('Y-m-d', strtotime('-60 days')); }
        if ($seg === 'due') $where[] = "EXISTS (SELECT 1 FROM bills b WHERE b.customer_id = c.id AND b.status = 'active' AND b.due_amount > 0)";
        $w = implode(' AND ', $where);
        $sort = ['spent' => 'c.total_spent DESC', 'visits' => 'c.visits DESC', 'recent' => 'c.last_visit_at DESC', 'points' => 'c.loyalty_points DESC', 'name' => 'c.name'][$req->query('sort', 'recent')] ?? 'c.last_visit_at DESC';
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM customers c WHERE $w", $p);
        $rows = DB::all(
            "SELECT c.*, (SELECT COALESCE(SUM(b.due_amount),0) FROM bills b WHERE b.customer_id = c.id AND b.status = 'active') AS due
             FROM customers c WHERE $w ORDER BY $sort, c.id DESC LIMIT $per OFFSET $off",
            $p
        );
        $stats = DB::row('SELECT COUNT(*) AS total, COALESCE(SUM(loyalty_points),0) AS points, COALESCE(SUM(CASE WHEN visits >= 5 THEN 1 ELSE 0 END),0) AS loyal FROM customers');
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'stats' => $stats]);
    }

    public function lookup(Request $req): void
    {
        $phone = CustomerService::normalizePhone($req->query('phone'));
        if (!$phone || strlen($phone) < 6) Response::ok(null);
        Response::ok(DB::row('SELECT id, name, phone, loyalty_points, visits, total_spent, preferences FROM customers WHERE phone = ?', [$phone]));
    }

    public function show(Request $req, string $id): void
    {
        $c = DB::row('SELECT * FROM customers WHERE id = ?', [(int) $id]);
        if (!$c) Response::notFound('Customer');
        $c['bills'] = DB::all("SELECT b.id, b.bill_no, b.grand_total, b.due_amount, b.payment_status, b.status, b.created_at, b.order_type FROM bills b WHERE b.customer_id = ? ORDER BY b.id DESC LIMIT 50", [$c['id']]);
        $c['favourites'] = DB::all(
            "SELECT oi.name, SUM(oi.qty) AS qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
             WHERE o.customer_id = ? AND o.status = 'completed' AND oi.status = 'active' GROUP BY oi.name ORDER BY qty DESC LIMIT 5",
            [$c['id']]
        );
        $c['loyalty'] = DB::all('SELECT * FROM loyalty_transactions WHERE customer_id = ? ORDER BY id DESC LIMIT 30', [$c['id']]);
        $c['feedback'] = DB::all('SELECT * FROM feedback WHERE customer_id = ? ORDER BY id DESC LIMIT 10', [$c['id']]);
        $c['due'] = (float) DB::val("SELECT COALESCE(SUM(due_amount),0) FROM bills WHERE customer_id = ? AND status = 'active'", [$c['id']]);
        Response::ok($c);
    }

    public function store(Request $req): void
    {
        $d = Validator::clean($req->all(), $this->rules());
        $d['phone'] = CustomerService::normalizePhone($d['phone'] ?? null);
        if ($d['phone'] && DB::val('SELECT COUNT(*) FROM customers WHERE phone = ?', [$d['phone']])) Response::error('A customer with this phone already exists.', 422);
        $d['created_at'] = $d['updated_at'] = Helper::now();
        $id = DB::insert('customers', $d);
        Helper::log('created', 'Customer', $id, $d['name']);
        Response::created(DB::row('SELECT * FROM customers WHERE id = ?', [$id]), 'Customer added.');
    }

    public function update(Request $req, string $id): void
    {
        $id = (int) $id;
        if (!DB::val('SELECT COUNT(*) FROM customers WHERE id = ?', [$id])) Response::notFound('Customer');
        $d = Validator::clean($req->all(), $this->rules(), true);
        if (array_key_exists('phone', $d)) {
            $d['phone'] = CustomerService::normalizePhone($d['phone']);
            if ($d['phone'] && DB::val('SELECT COUNT(*) FROM customers WHERE phone = ? AND id <> ?', [$d['phone'], $id])) Response::error('Another customer already uses this phone.', 422);
        }
        $d['updated_at'] = Helper::now();
        DB::update('customers', $d, 'id = ?', [$id]);
        Response::ok(DB::row('SELECT * FROM customers WHERE id = ?', [$id]), 'Customer updated.');
    }

    public function adjustPoints(Request $req, string $id): void
    {
        $c = DB::row('SELECT * FROM customers WHERE id = ?', [(int) $id]);
        if (!$c) Response::notFound('Customer');
        $pts = $req->int('points');
        if ($pts === 0) Response::error('Enter points to add (or negative to deduct).', 422);
        if ((int) $c['loyalty_points'] + $pts < 0) Response::error('Points cannot go below zero.', 422);
        CustomerService::addPoints((int) $c['id'], $pts, 'adjust', null, $req->str('note') ?: 'Manual adjustment');
        Helper::log('points_adjusted', 'Customer', (int) $c['id'], (string) $pts);
        Response::ok(null, 'Points updated.');
    }

    /** Birthdays & anniversaries in the next N days. */
    public function events(Request $req): void
    {
        $days = min(60, max(1, $req->int('days', 15)));
        $rows = DB::all('SELECT id, name, phone, birthday, anniversary, visits, total_spent FROM customers WHERE birthday IS NOT NULL OR anniversary IS NOT NULL');
        $out = [];
        $today = new DateTime(Helper::today());
        foreach ($rows as $r) {
            foreach (['birthday', 'anniversary'] as $k) {
                if (!$r[$k]) continue;
                $md = substr($r[$k], 5);
                $next = new DateTime($today->format('Y') . '-' . $md);
                if ($next < $today) $next->modify('+1 year');
                $diff = (int) $today->diff($next)->days;
                if ($diff <= $days) $out[] = ['id' => $r['id'], 'name' => $r['name'], 'phone' => $r['phone'], 'type' => $k, 'date' => $next->format('Y-m-d'), 'in_days' => $diff, 'visits' => $r['visits'], 'total_spent' => $r['total_spent']];
            }
        }
        usort($out, fn($a, $b) => $a['in_days'] <=> $b['in_days']);
        Response::ok($out);
    }

    // ---------------- Feedback ----------------

    public function feedback(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($r = $req->query('rating')) { $where[] = 'f.rating = ?'; $p[] = (int) $r; }
        if ($req->query('from') || $req->query('to')) { [$from, $to] = $req->range(); $where[] = 'f.created_at >= ? AND f.created_at <= ?'; array_push($p, "$from 00:00:00", "$to 23:59:59"); }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM feedback f WHERE $w", $p);
        $rows = DB::all("SELECT f.*, c.name AS customer_name, o.order_no FROM feedback f LEFT JOIN customers c ON c.id = f.customer_id LEFT JOIN orders o ON o.id = f.order_id WHERE $w ORDER BY f.id DESC LIMIT $per OFFSET $off", $p);
        $stats = DB::row("SELECT COUNT(*) AS count, AVG(rating) AS avg_rating, AVG(food_rating) AS avg_food, AVG(service_rating) AS avg_service, AVG(ambience_rating) AS avg_ambience FROM feedback f WHERE $w", $p);
        $dist = DB::all("SELECT rating, COUNT(*) AS c FROM feedback f WHERE $w GROUP BY rating ORDER BY rating DESC", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'stats' => $stats, 'distribution' => $dist]);
    }

    public function addFeedback(Request $req): void
    {
        $d = Validator::clean($req->all(), [
            'name' => 'string|max:100', 'phone' => 'string|max:20', 'rating' => 'int|required|min:1|max:5',
            'food_rating' => 'int|nullable|min:1|max:5', 'service_rating' => 'int|nullable|min:1|max:5',
            'ambience_rating' => 'int|nullable|min:1|max:5', 'comment' => 'text|max:1000', 'order_id' => 'int|nullable',
        ]);
        $d['customer_id'] = !empty($d['phone']) ? CustomerService::findOrCreate((string) ($d['name'] ?? ''), $d['phone']) : null;
        $d['source'] = 'staff';
        $d['created_at'] = Helper::now();
        $id = DB::insert('feedback', $d);
        Response::created(['id' => $id], 'Feedback saved.');
    }
}
