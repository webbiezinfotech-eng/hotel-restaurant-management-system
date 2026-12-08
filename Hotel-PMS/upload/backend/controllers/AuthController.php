<?php
class AuthController
{
    public function login(Request $req): void
    {
        $username = strtolower($req->str('username'));
        $password = (string) $req->input('password', '');
        if ($username === '' || $password === '') Response::error('Username and password are required.', 422);

        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        $since = date('Y-m-d H:i:s', time() - 900);
        $fails = (int) DB::val('SELECT COUNT(*) FROM login_attempts WHERE username = ? AND created_at >= ?', [$username, $since]);
        if ($fails >= 5) Response::error('Too many failed attempts. Please wait 15 minutes and try again.', 429);

        $u = DB::row('SELECT * FROM users WHERE LOWER(username) = ?', [$username]);
        if (!$u || !password_verify($password, $u['password_hash'])) {
            DB::insert('login_attempts', ['username' => $username, 'ip' => mb_substr($ip, 0, 45), 'created_at' => Helper::now()]);
            Response::error('Invalid username or password.', 401);
        }
        if (!(int) $u['is_active']) Response::error('Your account has been deactivated. Contact the administrator.', 403);

        DB::delete('login_attempts', 'username = ?', [$username]);
        DB::update('users', ['last_login_at' => Helper::now()], 'id = ?', [$u['id']]);
        $token = Auth::issue($u);
        $user = Auth::present($u);
        DB::insert('activity_logs', [
            'user_id' => $u['id'], 'action' => 'login', 'entity' => 'Auth', 'entity_id' => null,
            'details' => 'Signed in', 'ip' => mb_substr($ip, 0, 45), 'created_at' => Helper::now(),
        ]);
        Response::ok(['token' => $token, 'user' => $user], 'Welcome, ' . $u['name']);
    }

    public function me(Request $req): void
    {
        Response::ok(Auth::user());
    }

    public function logout(Request $req): void
    {
        Helper::log('logout', 'Auth');
        Response::ok(null, 'Signed out.');
    }

    public function changePassword(Request $req): void
    {
        $u = Auth::user();
        $current = (string) $req->input('current_password', '');
        $new = (string) $req->input('new_password', '');
        $row = DB::row('SELECT password_hash FROM users WHERE id = ?', [$u['id']]);
        if (!password_verify($current, $row['password_hash'])) Response::error('Current password is incorrect.', 422);
        if (strlen($new) < 6) Response::error('New password must be at least 6 characters.', 422);
        DB::update('users', ['password_hash' => password_hash($new, PASSWORD_DEFAULT), 'updated_at' => Helper::now()], 'id = ?', [$u['id']]);
        Helper::log('password_changed', 'User', $u['id']);
        Response::ok(null, 'Password changed successfully.');
    }

    public function updateProfile(Request $req): void
    {
        $u = Auth::user();
        $data = Validator::clean($req->all(), [
            'name' => 'string|required|max:100',
            'phone' => 'string|max:20',
            'email' => 'string|max:120',
        ], true);
        $data['updated_at'] = Helper::now();
        DB::update('users', $data, 'id = ?', [$u['id']]);
        Response::ok(Auth::present(DB::row('SELECT * FROM users WHERE id = ?', [$u['id']])), 'Profile updated.');
    }

    /** Permission catalogue + role defaults (for the staff form). */
    public function meta(Request $req): void
    {
        $roles = [];
        foreach (AppMeta::ROLES as $key => $r) {
            $roles[] = ['key' => $key, 'label' => $r['label'], 'permissions' => $key === 'admin' ? array_keys(AppMeta::PERMISSIONS) : $r['permissions']];
        }
        $perms = [];
        foreach (AppMeta::PERMISSIONS as $k => $label) $perms[] = ['key' => $k, 'label' => $label];
        Response::ok(['roles' => $roles, 'permissions' => $perms]);
    }
}
