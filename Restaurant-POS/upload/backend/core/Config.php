<?php
/**
 * Config — loads backend/config/config.php (created by the installer).
 */
class Config
{
    private static ?array $cfg = null;

    public static function path(): string
    {
        return dirname(__DIR__) . '/config/config.php';
    }

    public static function exists(): bool
    {
        return is_file(self::path());
    }

    public static function all(): array
    {
        if (self::$cfg === null) {
            self::$cfg = self::exists() ? (require self::path()) : [];
        }
        return self::$cfg;
    }

    public static function set(array $cfg): void
    {
        self::$cfg = $cfg;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $cfg = self::all();
        return $cfg[$key] ?? $default;
    }
}
