<?php
/**
 * Staff management — profiles, roles, login credentials, permissions.
 */
class UsersController
{
    private function rules(): array
    {
        return [
            'name'              => 'string|required|max:100',
            'username'          => 'string|required|max:50',
            'role'              => 'enum:' . implode(',', array_keys(AppMeta::ROLES)),
            'phone'             => 'string|max:20',
            'email'             => 'string|max:120',
            'address'           => 'text|max:500',
            'designation'       => 'string|max:80',
            'shift_id'          => 'int|nullable',
            'salary_type'       => 'enum:monthly,daily',
            'base_salary'       => 'money|min:0',
            'joining_date'      => 'date',
            'emergency_contact' => 'string|max:120',
            'id_proof'          => 'string|max:120',
            'is_active'         => 'bool',
        ];
    }

    public function index(Request $req): void
    {
        $where = '1=1';
        $p = [];
        if ($q = $req->query('q')) { $where .= ' AND (u.name LIKE ? OR u.username LIKE ? OR u.phone LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%"); }
        if ($r = $req->query('role')) { $where .= ' AND u.role = ?'; $p[] = $r; }
        if ($req->query('active') === '1') $where .= ' AND u.is_active = 1';
        $rows = DB::all("SELECT u.*, s.name AS shift_name FROM users u LEFT JOIN shifts s ON s.id = u.shift_id WHERE $where ORDER BY u.is_active DESC, u.name", $p);
        Response::ok(array_map(fn($u) => Auth::present($u), $rows));
    }

    /** Lightweight list for dropdowns (waiters, housekeepers…). Any staff may call it. */
    public function lookup(Request $req): void
    {
        $where = 'is_active = 1';
        $p = [];
        if ($r = $req->query('role')) {
            $roles = explode(',', $r);
            $where .= ' AND role IN ' . DB::in($roles);
            $p = $roles;
        }
        Response::ok(DB::all("SELECT id, name, role, designation FROM users WHERE $where ORDER BY name", $p));
    }

    public function show(Request $req, string $id): void
    {
        $u = DB::row('SELECT u.*, s.name AS shift_name FROM users u LEFT JOIN shifts s ON s.id = u.shift_id WHERE u.id = ?', [(int) $id]);
        if (!$u) Response::notFound('Staff member');
        $u = Auth::present($u);
        $month = date('Y-m');
        $u['attendance_month'] = DB::all("SELECT status, COUNT(*) AS c FROM attendance WHERE user_id = ? AND att_date LIKE ? GROUP BY status", [(int) $id, "$month%"]);
        $u['recent_activity'] = DB::all('SELECT action, entity, details, created_at FROM activity_logs WHERE user_id = ? ORDER BY id DESC LIMIT 15', [(int) $id]);
        $u['salaries'] = DB::all('SELECT * FROM salary_payments WHERE user_id = ? ORDER BY month DESC LIMIT 12', [(int) $id]);
        Response::ok($u);
    }

    public function store(Request $req): void
    {
        $data = Validator::clean($req->all(), $this->rules());
        $data['username'] = strtolower($data['username']);
        if (!preg_match('/^[a-z0-9._-]{3,50}$/', $data['username'])) Response::error('Username may contain letters, numbers, dot, dash and underscore (min 3).', 422);
        if (DB::val('SELECT COUNT(*) FROM users WHERE LOWER(username) = ?', [$data['username']])) Response::error('This username is already taken.', 422);
        $password = (string) $req->input('password', '');
        if (strlen($password) < 6) Response::error('Password must be at least 6 characters.', 422);
        $data['role'] = $data['role'] ?? array_key_last(AppMeta::ROLES);
        $data['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        $data['permissions'] = $this->permissionsFrom($req, $data['role']);
        $data['is_active'] = $req->has('is_active') ? $data['is_active'] : 1;
        $data['created_at'] = $data['updated_at'] = Helper::now();
        $id = DB::insert('users', $data);
        Helper::log('created', 'Staff', $id, $data['name'] . ' (' . $data['role'] . ')');
        Response::created(Auth::present(DB::row('SELECT * FROM users WHERE id = ?', [$id])), 'Staff member added.');
    }

    public function update(Request $req, string $id): void
    {
        $id = (int) $id;
        $u = DB::row('SELECT * FROM users WHERE id = ?', [$id]);
        if (!$u) Response::notFound('Staff member');
        $data = Validator::clean($req->all(), $this->rules(), true);
        if (isset($data['username'])) {
            $data['username'] = strtolower($data['username']);
            if (DB::val('SELECT COUNT(*) FROM users WHERE LOWER(username) = ? AND id <> ?', [$data['username'], $id])) Response::error('This username is already taken.', 422);
        }
        $me = Auth::user();
        if ($id === $me['id']) {
            if (isset($data['is_active']) && !$data['is_active']) Response::error('You cannot deactivate your own account.', 422);
            if (isset($data['role']) && $data['role'] !== 'admin' && $u['role'] === 'admin') Response::error('You cannot remove your own admin role.', 422);
        }
        if ($u['role'] === 'admin' && (($data['role'] ?? 'admin') !== 'admin' || (isset($data['is_active']) && !$data['is_active']))) {
            $admins = (int) DB::val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?", [$id]);
            if ($admins === 0) Response::error('At least one active administrator is required.', 422);
        }
        if ($req->has('permissions') || isset($data['role'])) {
            $data['permissions'] = $this->permissionsFrom($req, $data['role'] ?? $u['role']);
        }
        $password = (string) $req->input('password', '');
        if ($password !== '') {
            if (strlen($password) < 6) Response::error('Password must be at least 6 characters.', 422);
            $data['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        }
        $data['updated_at'] = Helper::now();
        DB::update('users', $data, 'id = ?', [$id]);
        Helper::log('updated', 'Staff', $id, $password !== '' ? 'password reset' : '');
        Response::ok(Auth::present(DB::row('SELECT * FROM users WHERE id = ?', [$id])), 'Staff member updated.');
    }

    private function permissionsFrom(Request $req, string $role): ?string
    {
        $p = $req->input('permissions');
        if ($role === 'admin' || !is_array($p)) return null;
        $valid = array_values(array_intersect(array_keys(AppMeta::PERMISSIONS), $p));
        return json_encode($valid);
    }
}
