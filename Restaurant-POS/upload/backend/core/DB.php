<?php
/**
 * DB — thin PDO wrapper.
 * Supports MySQL/MariaDB (production) and SQLite (quick local demo).
 * All SQL in the app is written to be portable between the two.
 */
class DB
{
    private static ?PDO $pdo = null;
    public static string $driver = 'mysql';

    public static function pdo(): PDO
    {
        if (self::$pdo !== null) return self::$pdo;

        $cfg = Config::get('db');
        self::$driver = $cfg['driver'] ?? 'mysql';
        $opts = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];

        try {
            if (self::$driver === 'sqlite') {
                $path = $cfg['sqlite_path'] ?? (dirname(__DIR__) . '/storage/database.sqlite');
                self::$pdo = new PDO('sqlite:' . $path, null, null, $opts);
                self::$pdo->exec('PRAGMA journal_mode = WAL');
                self::$pdo->exec('PRAGMA busy_timeout = 5000');
            } else {
                $dsn = sprintf(
                    'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                    $cfg['host'] ?? 'localhost', $cfg['port'] ?? '3306', $cfg['name'] ?? ''
                );
                self::$pdo = new PDO($dsn, $cfg['user'] ?? '', $cfg['pass'] ?? '', $opts);
                $offset = (new DateTime('now', new DateTimeZone(Config::get('timezone', 'Asia/Kolkata'))))->format('P');
                self::$pdo->exec("SET time_zone = '$offset'");
                self::$pdo->exec("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
            }
        } catch (PDOException $e) {
            Response::error('Database connection failed. Check backend/config/config.php', 503);
        }
        return self::$pdo;
    }

    /** Use an already-open PDO (installer / seeder). */
    public static function setPdo(PDO $pdo, string $driver): void
    {
        self::$pdo = $pdo;
        self::$driver = $driver;
    }

    public static function run(string $sql, array $params = []): PDOStatement
    {
        $stmt = self::pdo()->prepare($sql);
        $stmt->execute(array_values($params) === $params ? $params : $params);
        return $stmt;
    }

    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    public static function row(string $sql, array $params = []): ?array
    {
        $r = self::run($sql, $params)->fetch();
        return $r === false ? null : $r;
    }

    public static function val(string $sql, array $params = []): mixed
    {
        $v = self::run($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    public static function insert(string $table, array $data): int
    {
        $cols = array_keys($data);
        $sql = sprintf(
            'INSERT INTO %s (%s) VALUES (%s)',
            $table,
            implode(', ', $cols),
            implode(', ', array_fill(0, count($cols), '?'))
        );
        self::run($sql, array_values($data));
        return (int) self::pdo()->lastInsertId();
    }

    public static function update(string $table, array $data, string $where, array $params = []): int
    {
        if (!$data) return 0;
        $set = implode(', ', array_map(fn($c) => "$c = ?", array_keys($data)));
        $stmt = self::run("UPDATE $table SET $set WHERE $where", array_merge(array_values($data), $params));
        return $stmt->rowCount();
    }

    public static function delete(string $table, string $where, array $params = []): int
    {
        return self::run("DELETE FROM $table WHERE $where", $params)->rowCount();
    }

    /** Run a callback inside a transaction. */
    public static function tx(callable $fn): mixed
    {
        $pdo = self::pdo();
        if ($pdo->inTransaction()) return $fn();
        $pdo->beginTransaction();
        try {
            $out = $fn();
            $pdo->commit();
            return $out;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }

    /** Build "IN (?,?,?)" placeholder list. */
    public static function in(array $values): string
    {
        return '(' . implode(',', array_fill(0, max(1, count($values)), '?')) . ')';
    }

    public static function tables(): array
    {
        if (self::$driver === 'sqlite') {
            return array_column(self::all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"), 'name');
        }
        return array_map(fn($r) => array_values($r)[0], self::all('SHOW TABLES'));
    }
}
