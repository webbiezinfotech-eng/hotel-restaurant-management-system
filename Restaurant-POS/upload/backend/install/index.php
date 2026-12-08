<?php
/**
 * Browser installer — open https://your-domain/backend/install/
 * Locked automatically once backend/config/config.php exists.
 */
declare(strict_types=1);
$backend = dirname(__DIR__);
spl_autoload_register(function ($c) use ($backend) {
    foreach (['core', 'controllers', 'app'] as $d) { if (is_file("$backend/$d/$c.php")) { require_once "$backend/$d/$c.php"; return; } }
});

$installed = is_file("$backend/config/config.php");
$error = '';
$done = false;
$v = fn(string $k, string $d = '') => htmlspecialchars((string) ($_POST[$k] ?? $d), ENT_QUOTES);

if (!$installed && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $driver = ($_POST['driver'] ?? 'mysql') === 'sqlite' ? 'sqlite' : 'mysql';
    $pass = (string) ($_POST['admin_password'] ?? '');
    if (strlen($pass) < 6) {
        $error = 'Admin password must be at least 6 characters.';
    } elseif (!preg_match('/^[a-z0-9._-]{3,50}$/i', (string) ($_POST['admin_username'] ?? ''))) {
        $error = 'Admin username: letters, numbers, dot, dash, underscore (min 3).';
    } else {
        try {
            Installer::install([
                'db' => [
                    'driver' => $driver,
                    'host' => trim((string) ($_POST['db_host'] ?? 'localhost')),
                    'port' => trim((string) ($_POST['db_port'] ?? '3306')),
                    'name' => trim((string) ($_POST['db_name'] ?? '')),
                    'user' => trim((string) ($_POST['db_user'] ?? '')),
                    'pass' => (string) ($_POST['db_pass'] ?? ''),
                    'sqlite_path' => "$backend/storage/database.sqlite",
                ],
                'business_name' => trim((string) ($_POST['business_name'] ?? '')),
                'admin_name' => trim((string) ($_POST['admin_name'] ?? '')),
                'admin_username' => trim((string) ($_POST['admin_username'] ?? 'admin')),
                'admin_password' => $pass,
                'demo' => !empty($_POST['demo']),
                'timezone' => (string) ($_POST['timezone'] ?? 'Asia/Kolkata'),
            ], $backend);
            $done = true;
        } catch (Throwable $e) {
            $error = $e->getMessage();
        }
    }
}
$product = AppMeta::PRODUCT_NAME;
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Install · <?= htmlspecialchars($product) ?></title>
<style>
  *{box-sizing:border-box} body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1f2430}
  .wrap{max-width:640px;margin:40px auto;padding:0 16px} .card{background:#fff;border:1px solid #e3e5ea;border-radius:14px;padding:28px;margin-bottom:16px}
  h1{font-size:22px;margin:0 0 4px} p.sub{color:#6b7280;margin:0 0 20px;font-size:14px} h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#6b7280;margin:22px 0 10px}
  label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px} input,select{width:100%;padding:10px 12px;border:1px solid #d5d8de;border-radius:8px;font-size:14px}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px} .btn{background:#1f2430;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-weight:600;font-size:14px;cursor:pointer;width:100%;margin-top:20px}
  .err{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px;border-radius:8px;font-size:14px} .ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:16px;border-radius:8px}
  .chk{display:flex;gap:8px;align-items:center;margin-top:14px;font-size:14px} .chk input{width:auto} .muted{font-size:12px;color:#6b7280} code{background:#f1f2f4;padding:2px 6px;border-radius:4px}
  .mysql-only{display:block}
</style></head><body><div class="wrap">
<div class="card">
  <h1><?= htmlspecialchars($product) ?> — Setup</h1>
  <p class="sub">One-time installation. Creates the database tables, your admin login and (optionally) demo data.</p>

<?php if ($installed && !$done): ?>
  <div class="ok"><b>Already installed.</b><br>To reinstall, delete <code>backend/config/config.php</code> first (this will erase all data on reinstall).</div>
<?php elseif ($done): ?>
  <div class="ok"><b>Installation complete.</b><br><br>
    Open the app: <a href="../../">Go to login</a><br>
    Username: <b><?= $v('admin_username', 'admin') ?></b><br>
    For security, you may delete the <code>backend/install</code> folder now.</div>
<?php else: ?>
  <?php if ($error): ?><div class="err"><?= htmlspecialchars($error) ?></div><?php endif; ?>
  <form method="post" autocomplete="off">
    <h2>Database</h2>
    <label>Database type</label>
    <select name="driver" id="driver" onchange="document.getElementById('my').style.display=this.value==='mysql'?'block':'none'">
      <option value="mysql" <?= ($_POST['driver'] ?? '') !== 'sqlite' ? 'selected' : '' ?>>MySQL / MariaDB (recommended)</option>
      <option value="sqlite" <?= ($_POST['driver'] ?? '') === 'sqlite' ? 'selected' : '' ?>>SQLite file (quick demo, no database server)</option>
    </select>
    <div id="my" style="display:<?= ($_POST['driver'] ?? '') === 'sqlite' ? 'none' : 'block' ?>">
      <div class="row"><div><label>Host</label><input name="db_host" value="<?= $v('db_host', 'localhost') ?>"></div>
      <div><label>Port</label><input name="db_port" value="<?= $v('db_port', '3306') ?>"></div></div>
      <label>Database name</label><input name="db_name" value="<?= $v('db_name', AppMeta::DEFAULT_DB_NAME) ?>">
      <div class="row"><div><label>Database user</label><input name="db_user" value="<?= $v('db_user', AppMeta::DEFAULT_DB_USER) ?>"></div>
      <div><label>Database password</label><input type="password" name="db_pass" value=""></div></div>
      <p class="muted">Create an empty database + user first (cPanel/hPanel → MySQL Databases).</p>
    </div>

    <h2>Business</h2>
    <label>Business name</label><input name="business_name" value="<?= $v('business_name', AppMeta::DEFAULT_SETTINGS['business_name']) ?>">
    <label>Time zone</label><input name="timezone" value="<?= $v('timezone', 'Asia/Kolkata') ?>">

    <h2>Administrator login</h2>
    <label>Full name</label><input name="admin_name" value="<?= $v('admin_name', 'Administrator') ?>">
    <div class="row"><div><label>Username</label><input name="admin_username" value="<?= $v('admin_username', 'admin') ?>"></div>
    <div><label>Password</label><input type="password" name="admin_password" placeholder="min 6 characters"></div></div>

    <label class="chk"><input type="checkbox" name="demo" value="1" <?= !isset($_POST['driver']) || !empty($_POST['demo']) ? 'checked' : '' ?>> Load demo data (sample records, staff logins &amp; a few months of history)</label>
    <button class="btn" type="submit">Install</button>
  </form>
<?php endif; ?>
</div>
<p class="muted" style="text-align:center"><?= htmlspecialchars($product) ?> v<?= AppMeta::VERSION ?></p>
</div></body></html>
