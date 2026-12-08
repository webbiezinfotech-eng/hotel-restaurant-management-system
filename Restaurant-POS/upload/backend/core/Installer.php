<?php
/**
 * Installer — creates tables, default settings, the admin account and
 * (optionally) demo data. Used by install/index.php (browser) and install/cli.php.
 */
class Installer
{
    public static function connect(array $db): PDO
    {
        $opts = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
        if (($db['driver'] ?? 'mysql') === 'sqlite') {
            $dir = dirname($db['sqlite_path']);
            if (!is_dir($dir)) mkdir($dir, 0755, true);
            return new PDO('sqlite:' . $db['sqlite_path'], null, null, $opts);
        }
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $db['host'], $db['port'] ?: '3306', $db['name']);
        return new PDO($dsn, $db['user'], $db['pass'], $opts);
    }

    /** Convert the MySQL schema file to SQLite statements. */
    public static function toSqlite(string $sql): array
    {
        $out = [];
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
            if (!preg_match('/^CREATE TABLE IF NOT EXISTS (\w+)\s*\((.*)\)[^)]*$/si', $stmt, $m)) continue;
            [$_, $table, $body] = $m;
            $cols = [];
            $indexes = [];
            foreach (preg_split('/,\s*\n/', trim($body)) as $line) {
                $line = trim($line, " \t\n\r,");
                if ($line === '') continue;
                if (preg_match('/^PRIMARY KEY/i', $line)) continue;
                if (preg_match('/^UNIQUE KEY (\w+) \((.+)\)$/i', $line, $k)) { $cols[] = "UNIQUE ({$k[2]})"; continue; }
                if (preg_match('/^KEY (\w+) \((.+)\)$/i', $line, $k)) { $indexes[] = "CREATE INDEX IF NOT EXISTS {$k[1]} ON $table ({$k[2]})"; continue; }
                if (preg_match('/AUTO_INCREMENT/i', $line)) {
                    $name = strtok($line, ' ');
                    $cols[] = "$name INTEGER PRIMARY KEY AUTOINCREMENT";
                    continue;
                }
                $line = preg_replace('/\bUNSIGNED\b/i', '', $line);
                $line = preg_replace('/\s+COLLATE\s+\w+/i', '', $line);
                $line = preg_replace('/\s+/', ' ', $line);
                $cols[] = $line;
            }
            $out[] = "CREATE TABLE IF NOT EXISTS $table (\n  " . implode(",\n  ", $cols) . "\n)";
            array_push($out, ...$indexes);
        }
        return $out;
    }

    public static function createTables(PDO $pdo, string $driver, string $schemaFile): void
    {
        $sql = (string) file_get_contents($schemaFile);
        if ($driver === 'sqlite') {
            foreach (self::toSqlite($sql) as $s) $pdo->exec($s);
            return;
        }
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        foreach (array_filter(array_map('trim', explode(';', $sql))) as $s) $pdo->exec($s);
    }

    /**
     * Full install. $opts: db[], business_name, admin_name, admin_username, admin_password, demo(bool), timezone
     */
    public static function install(array $opts, string $backendDir): array
    {
        $db = $opts['db'];
        $pdo = self::connect($db);
        self::createTables($pdo, $db['driver'], $backendDir . '/install/schema.sql');

        $config = [
            'app_name' => AppMeta::PRODUCT_NAME,
            'db' => $db,
            'jwt_secret' => bin2hex(random_bytes(32)),
            'jwt_ttl_hours' => 12,
            'timezone' => $opts['timezone'] ?? 'Asia/Kolkata',
            'debug' => false,
            'allowed_origins' => ['http://localhost:5173', 'http://127.0.0.1:5173'],
        ];
        Config::set($config);
        date_default_timezone_set($config['timezone']);
        DB::setPdo($pdo, $db['driver']);

        // Wipe data if re-installing on an existing database
        foreach (DB::tables() as $t) DB::run("DELETE FROM $t");

        foreach (AppMeta::DEFAULT_SETTINGS as $k => $v) {
            DB::insert('settings', ['skey' => $k, 'svalue' => (string) $v]);
        }
        Helper::saveSetting('business_name', $opts['business_name'] ?: AppMeta::DEFAULT_SETTINGS['business_name']);

        DB::insert('users', [
            'name' => $opts['admin_name'] ?: 'Administrator',
            'username' => strtolower($opts['admin_username'] ?: 'admin'),
            'password_hash' => password_hash($opts['admin_password'], PASSWORD_DEFAULT),
            'role' => 'admin', 'designation' => 'Owner', 'is_active' => 1,
            'joining_date' => date('Y-m-d'),
            'created_at' => Helper::now(), 'updated_at' => Helper::now(),
        ]);
        foreach (AppMeta::DEFAULT_EXPENSE_CATEGORIES as $c) {
            DB::insert('expense_categories', ['name' => $c, 'is_active' => 1, 'created_at' => Helper::now(), 'updated_at' => Helper::now()]);
        }

        if (!empty($opts['demo'])) {
            require_once $backendDir . '/install/DemoSeeder.php';
            DemoSeeder::run();
        } else {
            require_once $backendDir . '/install/DemoSeeder.php';
            DemoSeeder::essentials();
        }

        $cfgDir = $backendDir . '/config';
        if (!is_dir($cfgDir)) mkdir($cfgDir, 0755, true);
        $php = "<?php\n// Generated by the installer on " . date('Y-m-d H:i') . ". Keep this file private.\nreturn " . var_export($config, true) . ";\n";
        if (file_put_contents("$cfgDir/config.php", $php) === false) {
            throw new RuntimeException('Could not write backend/config/config.php — check folder permissions.');
        }
        return $config;
    }
}
