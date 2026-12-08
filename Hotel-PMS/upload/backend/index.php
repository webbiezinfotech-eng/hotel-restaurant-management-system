<?php
/**
 * API entry point. Every request to /backend/* is routed here by .htaccess.
 */
declare(strict_types=1);

set_error_handler(function (int $no, string $str, string $file, int $line): bool {
    if (!(error_reporting() & $no)) return false;
    throw new ErrorException($str, 0, $no, $file, $line);
});

// PHP built-in dev server (local demo):  php -S localhost:8080 backend/index.php  from the web root
if (PHP_SAPI === 'cli-server') {
    $raw = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $webRoot = dirname(__DIR__);
    if (!preg_match('#^/(backend|api)(/|$)#', $raw) && is_file("$webRoot/index.html")) {
        $mime = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript', 'css' => 'text/css', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'ico' => 'image/x-icon', 'json' => 'application/json', 'woff2' => 'font/woff2', 'webp' => 'image/webp'];
        $file = realpath($webRoot . $raw);
        $root = realpath($webRoot);
        if ($raw !== '/' && $file && str_starts_with($file, $root . DIRECTORY_SEPARATOR) && is_file($file) && !str_starts_with($file, __DIR__)) {
            header('Content-Type: ' . ($mime[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
            readfile($file);
            exit;
        }
        header('Content-Type: text/html; charset=utf-8');
        readfile("$webRoot/index.html"); // single-page app: every other path loads the app
        exit;
    }
    if (preg_match('#^/backend/install(/|/index\.php)?$#', $raw)) { require __DIR__ . '/install/index.php'; exit; }
    $p = preg_replace('#^/(backend|api)(?=/)#', '', (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
    $f = __DIR__ . $p;
    if (str_starts_with($p, '/uploads/') && is_file($f)) {
        $types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif'];
        header('Content-Type: ' . ($types[strtolower(pathinfo($f, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
        readfile($f);
        exit;
    }
}

spl_autoload_register(function (string $class): void {
    foreach (['core', 'controllers', 'app'] as $dir) {
        $f = __DIR__ . "/$dir/$class.php";
        if (is_file($f)) { require_once $f; return; }
    }
});

require_once __DIR__ . '/core/Config.php';
require_once __DIR__ . '/core/Response.php';

if (!Config::exists()) {
    header('Access-Control-Allow-Origin: *');
    Response::json([
        'success' => false, 'setup_required' => true,
        'message' => 'Software is not installed yet. Open /backend/install/ in your browser.',
    ], 503);
}

date_default_timezone_set((string) Config::get('timezone', 'Asia/Kolkata'));

// ---- CORS (same-origin deploys need nothing; dev / split-domain uses allowed_origins) ----
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = $_SERVER['HTTP_HOST'] ?? '';
$allowed = (array) Config::get('allowed_origins', []);
if ($origin !== '' && (in_array($origin, $allowed, true) || parse_url($origin, PHP_URL_HOST) === parse_url("http://$host", PHP_URL_HOST))) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') { http_response_code(204); exit; }

// Some shared hosts strip the Authorization header — recover it.
if (empty($_SERVER['HTTP_AUTHORIZATION']) && !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
    $_SERVER['HTTP_AUTHORIZATION'] = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
}

// ---- Resolve the route path ----
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
if ($base !== '' && str_starts_with($path, $base)) $path = substr($path, strlen($base));
$path = preg_replace('#^/index\.php#', '', $path);
$path = preg_replace('#^/(api|backend)(?=/|$)#', '', $path);
$path = '/' . trim((string) $path, '/');

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method === 'POST' && isset($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
    $method = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']);
}

try {
    $router = new Router();
    CommonRoutes::register($router);
    require __DIR__ . '/app/routes.php';
    $router->dispatch($method, $path, new Request());
} catch (PDOException $e) {
    error_log('[DB] ' . $e->getMessage());
    $msg = $e->getMessage();
    if (str_contains($msg, 'Duplicate') || str_contains($msg, 'UNIQUE')) {
        Response::error('This record already exists (duplicate value).', 422);
    }
    Response::error(Config::get('debug') ? 'Database error: ' . $msg : 'A database error occurred. Please try again.', 500);
} catch (Throwable $e) {
    error_log('[APP] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    Response::error(Config::get('debug') ? $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine() : 'Something went wrong. Please try again.', 500);
}
