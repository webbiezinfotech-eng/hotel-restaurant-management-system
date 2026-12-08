<?php
/**
 * Command-line installer.
 *
 *   php backend/install/cli.php --driver=mysql --host=localhost --name=DB --user=USER --pass=PASS --demo
 *   php backend/install/cli.php --driver=sqlite --demo           (quick local demo)
 *
 * Options: --admin-user=admin --admin-pass=... --business="My Business" --timezone=Asia/Kolkata
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit('CLI only'); }

$backend = dirname(__DIR__);
spl_autoload_register(function ($c) use ($backend) {
    foreach (['core', 'controllers', 'app'] as $d) { if (is_file("$backend/$d/$c.php")) { require_once "$backend/$d/$c.php"; return; } }
});

$o = getopt('', ['driver::', 'host::', 'port::', 'name::', 'user::', 'pass::', 'sqlite-path::', 'demo', 'admin-user::', 'admin-pass::', 'admin-name::', 'business::', 'timezone::']);
$driver = $o['driver'] ?? 'mysql';
$opts = [
    'db' => [
        'driver' => $driver,
        'host' => $o['host'] ?? 'localhost', 'port' => $o['port'] ?? '3306',
        'name' => $o['name'] ?? AppMeta::DEFAULT_DB_NAME, 'user' => $o['user'] ?? 'root', 'pass' => $o['pass'] ?? '',
        'sqlite_path' => $o['sqlite-path'] ?? "$backend/storage/database.sqlite",
    ],
    'business_name' => $o['business'] ?? '',
    'admin_name' => $o['admin-name'] ?? 'Administrator',
    'admin_username' => $o['admin-user'] ?? 'admin',
    'admin_password' => $o['admin-pass'] ?? AppMeta::DEFAULT_ADMIN_PASSWORD,
    'demo' => isset($o['demo']),
    'timezone' => $o['timezone'] ?? 'Asia/Kolkata',
];

try {
    Installer::install($opts, $backend);
    echo "Installed " . AppMeta::PRODUCT_NAME . " ($driver)" . ($opts['demo'] ? ' with demo data' : '') . ".\n";
    echo "Login: {$opts['admin_username']} / {$opts['admin_password']}\n";
} catch (Throwable $e) {
    fwrite(STDERR, 'Install failed: ' . $e->getMessage() . "\n");
    exit(1);
}
