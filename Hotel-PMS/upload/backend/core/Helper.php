<?php
/**
 * Helper — settings cache, numbering, activity logging, uploads, money math.
 */
class Helper
{
    private static ?array $settings = null;

    public static function now(): string   { return date('Y-m-d H:i:s'); }
    public static function today(): string { return date('Y-m-d'); }

    public static function settings(): array
    {
        if (self::$settings === null) {
            self::$settings = [];
            foreach (DB::all('SELECT skey, svalue FROM settings') as $r) {
                self::$settings[$r['skey']] = $r['svalue'];
            }
        }
        return self::$settings;
    }

    public static function setting(string $key, mixed $default = null): mixed
    {
        $s = self::settings();
        return array_key_exists($key, $s) && $s[$key] !== null && $s[$key] !== '' ? $s[$key] : $default;
    }

    public static function saveSetting(string $key, mixed $value): void
    {
        $value = is_bool($value) ? ($value ? '1' : '0') : (is_array($value) ? json_encode($value) : (string) $value);
        $exists = DB::val('SELECT COUNT(*) FROM settings WHERE skey = ?', [$key]);
        if ($exists) DB::update('settings', ['svalue' => $value], 'skey = ?', [$key]);
        else DB::insert('settings', ['skey' => $key, 'svalue' => $value]);
        self::$settings = null;
    }

    /**
     * Next human-friendly document number e.g. INV-2026-00042.
     * Counter is stored in settings so numbers never repeat even after deletes.
     */
    public static function nextNumber(string $counterKey, string $prefix, bool $yearly = true): string
    {
        return DB::tx(function () use ($counterKey, $prefix, $yearly) {
            $key = 'counter_' . $counterKey . ($yearly ? '_' . date('Y') : '');
            $row = DB::row('SELECT svalue FROM settings WHERE skey = ?', [$key]);
            $n = $row ? ((int) $row['svalue']) + 1 : 1;
            if ($row) DB::update('settings', ['svalue' => (string) $n], 'skey = ?', [$key]);
            else DB::insert('settings', ['skey' => $key, 'svalue' => (string) $n]);
            self::$settings = null;
            return $prefix . ($yearly ? date('y') : '') . str_pad((string) $n, 5, '0', STR_PAD_LEFT);
        });
    }

    public static function log(string $action, string $entity = '', ?int $entityId = null, string $details = ''): void
    {
        try {
            $uid = Auth::tryId();
            DB::insert('activity_logs', [
                'user_id'    => $uid,
                'action'     => mb_substr($action, 0, 60),
                'entity'     => mb_substr($entity, 0, 60),
                'entity_id'  => $entityId,
                'details'    => mb_substr($details, 0, 500),
                'ip'         => mb_substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45),
                'created_at' => self::now(),
            ]);
        } catch (Throwable) {
            // logging must never break the request
        }
    }

    public static function money(float|int|string|null $v): float
    {
        return round((float) $v, 2);
    }

    /** Save an uploaded image to backend/uploads/<folder>/ and return its public path. */
    public static function saveImage(array $file, string $folder): string
    {
        $max = 4 * 1024 * 1024;
        if ($file['size'] > $max) Response::error('Image must be smaller than 4 MB.', 422);
        $info = @getimagesize($file['tmp_name']);
        $allowed = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif'];
        if (!$info || !isset($allowed[$info[2]])) Response::error('Only JPG, PNG, WEBP or GIF images are allowed.', 422);
        $folder = preg_replace('/[^a-z0-9_-]/i', '', $folder) ?: 'misc';
        $dir = dirname(__DIR__) . '/uploads/' . $folder;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $name = date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $allowed[$info[2]];
        if (!move_uploaded_file($file['tmp_name'], "$dir/$name")) {
            if (!@rename($file['tmp_name'], "$dir/$name")) Response::error('Could not save the image.', 500);
        }
        return "uploads/$folder/$name";
    }

    /** Number of nights between two Y-m-d dates (min 1). */
    public static function nights(string $from, string $to): int
    {
        $d = (int) ((strtotime($to) - strtotime($from)) / 86400);
        return max(1, $d);
    }

    /** Split a tax amount into CGST/SGST halves that always add up exactly. */
    public static function splitTax(float $tax): array
    {
        $c = round($tax / 2, 2);
        return [$c, round($tax - $c, 2)];
    }

    public static function intOrNull(mixed $v): ?int
    {
        return is_numeric($v) && (int) $v > 0 ? (int) $v : null;
    }
}
