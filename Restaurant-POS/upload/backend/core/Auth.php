<?php
/**
 * Auth — stateless JWT (HS256). The user row is re-read on every request,
 * so deactivating a user or changing permissions takes effect immediately.
 */
class Auth
{
    private static ?array $user = null;

    private static function b64(string $d): string
    {
        return rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
    }

    private static function unb64(string $d): string
    {
        $pad = strlen($d) % 4;
        if ($pad) $d .= str_repeat('=', 4 - $pad);
        return (string) base64_decode(strtr($d, '-_', '+/'));
    }

    private static function secret(): string
    {
        $s = (string) Config::get('jwt_secret', '');
        if (strlen($s) < 16) Response::error('JWT secret missing in config.php', 500);
        return $s;
    }

    public static function issue(array $user): string
    {
        $h = self::b64(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $ttl = (int) Config::get('jwt_ttl_hours', 12) * 3600;
        $p = self::b64(json_encode([
            'uid' => (int) $user['id'],
            'app' => AppMeta::PRODUCT_KEY,
            'iat' => time(),
            'exp' => time() + $ttl,
        ]));
        $sig = self::b64(hash_hmac('sha256', "$h.$p", self::secret(), true));
        return "$h.$p.$sig";
    }

    public static function decode(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) return null;
        [$h, $p, $s] = $parts;
        $expected = self::b64(hash_hmac('sha256', "$h.$p", self::secret(), true));
        if (!hash_equals($expected, $s)) return null;
        $payload = json_decode(self::unb64($p), true);
        if (!is_array($payload) || ($payload['exp'] ?? 0) < time()) return null;
        if (($payload['app'] ?? '') !== AppMeta::PRODUCT_KEY) return null;
        return $payload;
    }

    public static function bearer(): ?string
    {
        $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if ($h === '' && function_exists('getallheaders')) {
            foreach ((array) getallheaders() as $k => $v) {
                if (strcasecmp((string) $k, 'Authorization') === 0) { $h = (string) $v; break; }
            }
        }
        if (str_starts_with($h, 'Bearer ')) return substr($h, 7);
        $q = $_GET['token'] ?? '';
        return is_string($q) && $q !== '' ? $q : null;
    }

    /** Current user or 401. */
    public static function user(): array
    {
        if (self::$user !== null) return self::$user;
        $token = self::bearer();
        if (!$token) Response::unauthorized('Login required.');
        $payload = self::decode($token);
        if (!$payload) Response::unauthorized('Session expired. Please log in again.');
        $u = DB::row('SELECT * FROM users WHERE id = ?', [$payload['uid']]);
        if (!$u || !(int) $u['is_active']) Response::unauthorized('Your account is inactive.');
        self::$user = self::present($u);
        return self::$user;
    }

    /** User id from the token if present and valid, otherwise null (never exits). */
    public static function tryId(): ?int
    {
        if (self::$user !== null) return (int) self::$user['id'];
        $t = self::bearer();
        if (!$t) return null;
        $p = self::decode($t);
        return $p ? (int) $p['uid'] : null;
    }

    public static function id(): int
    {
        return (int) self::user()['id'];
    }

    public static function isAdmin(): bool
    {
        return self::user()['role'] === 'admin';
    }

    /** Public-safe user shape + resolved permission list. */
    public static function present(array $u): array
    {
        unset($u['password_hash']);
        $u['permissions'] = self::resolvePermissions($u['role'], $u['permissions'] ?? null);
        $u['id'] = (int) $u['id'];
        $u['is_active'] = (int) $u['is_active'];
        return $u;
    }

    public static function resolvePermissions(string $role, mixed $raw): array
    {
        $all = array_keys(AppMeta::PERMISSIONS);
        if ($role === 'admin') return $all;
        if (is_string($raw) && $raw !== '') $raw = json_decode($raw, true);
        if (!is_array($raw)) $raw = AppMeta::ROLES[$role]['permissions'] ?? [];
        return array_values(array_intersect($all, $raw));
    }

    public static function can(string $perm): bool
    {
        return in_array($perm, self::user()['permissions'], true);
    }

    /** Require a permission; 403 otherwise. */
    public static function require(string $perm): array
    {
        $u = self::user();
        if ($perm === 'admin') {
            if ($u['role'] !== 'admin') Response::forbidden('Only the administrator can do this.');
            return $u;
        }
        if (!in_array($perm, $u['permissions'], true)) {
            $label = AppMeta::PERMISSIONS[$perm] ?? $perm;
            Response::forbidden("You don't have access to \"$label\". Ask your admin to enable it.");
        }
        return $u;
    }

    /** Require at least one of the given permissions. */
    public static function requireAny(array $perms): array
    {
        $u = self::user();
        foreach ($perms as $p) {
            if (in_array($p, $u['permissions'], true)) return $u;
        }
        Response::forbidden();
    }
}
