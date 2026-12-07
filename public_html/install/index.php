<?php
/** Installation wizard. Runs once; afterwards it refuses to run while _gc/install.lock exists. Delete this folder after installing. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/installer.php';
start_session();
$done = installed();
$errors = []; $ok = false;
$checks = [
    'PHP 8.1 or newer' => version_compare(PHP_VERSION, '8.1.0', '>='),
    'PDO MySQL driver' => extension_loaded('pdo_mysql'),
    'cURL (Microsoft sign-in)' => extension_loaded('curl'),
    'OpenSSL' => extension_loaded('openssl'),
    'mbstring' => extension_loaded('mbstring'),
    '_gc folder writable' => is_writable(GC_DIR),
    'Starting data file (seed.json)' => is_file(GC_DIR . '/seed.json'),
];
if (!$done && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (!hash_equals((string)$_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) $errors[] = 'The form expired. Reload and try again.';
    else { $errors = gc_install($_POST); $ok = !$errors; }
}
$scheme = is_https() ? 'https' : 'http';
$guess = $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/install/index.php')), '/\\');
header('X-Frame-Options: DENY'); header('Cache-Control: no-store');
?><!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Install · Green Com Control Centre</title>
<style>body{margin:0;background:#f4f7f5;color:#13241b;font:15px/1.55 system-ui,Segoe UI,sans-serif}main{max-width:820px;margin:0 auto;padding:40px 20px}h1{font-weight:600;margin:0 0 6px}.card{background:#fff;border:1px solid #dbe4de;border-radius:14px;padding:22px;margin:18px 0}label{display:block;font-weight:600;font-size:13px;margin:12px 0 4px;color:#3c5248}input,select{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid #cfd9d3;border-radius:8px;font:inherit}.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}button{background:#1e6041;color:#fff;border:0;border-radius:10px;padding:12px 22px;font:600 15px inherit;cursor:pointer;margin-top:18px}.ok{color:#1f7a4c}.no{color:#c2362b}.err{background:#fdecea;border:1px solid #f6c9c3;color:#8f2a1e;padding:12px;border-radius:10px}.good{background:#e9f6ee;border:1px solid #c7e8d3;padding:14px;border-radius:10px}small{color:#5b6d65}code{background:#eef4f0;padding:1px 6px;border-radius:5px}</style></head><body><main>
<img src="../assets/logo.png" alt="Green Com Enterprise Solutions Limited" style="height:40px"><h1 style="margin-top:18px">Install the Control Centre</h1><p><small>Version <?= GC_VERSION ?>. This page runs once. Delete the <code>install</code> folder when you have finished.</small></p>
<?php if ($ok): ?>
  <div class="good"><b>Installed.</b> Next: open <a href="../login.php">the sign-in page</a> and use <b>Administrator emergency access</b> with the email and password you just set. Then add staff under Policy &amp; settings, and <b>delete the install folder</b> from the server.</div>
<?php elseif ($done): ?>
  <div class="good">The system is already installed. To reinstall, remove <code>_gc/install.lock</code> first (existing data is kept). <a href="../">Go to the home page</a>.</div>
<?php else: ?>
  <?php if ($errors): ?><div class="err"><?php foreach ($errors as $e) echo h($e) . '<br>'; ?></div><?php endif; ?>
  <div class="card"><b>Server checks</b><?php foreach ($checks as $k => $v): ?><div class="<?= $v ? 'ok' : 'no' ?>"><?= $v ? '✓' : '✗' ?> <?= h($k) ?></div><?php endforeach; ?></div>
  <form method="post"><input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
  <div class="card"><b>Website</b>
    <label>Public web address of the system</label><input name="site_url" value="<?= h($_POST['site_url'] ?? $guess) ?>" required>
    <label>Company email domain (only these staff can sign in)</label><input name="domain" value="<?= h($_POST['domain'] ?? 'greencom.co.ke') ?>" required></div>
  <div class="card"><b>Database</b> <small>(create an empty MySQL/MariaDB database and user in the hosting control panel first)</small>
    <input type="hidden" name="db_driver" value="mysql">
    <div class="row"><div><label>Database host</label><input name="db_host" value="<?= h($_POST['db_host'] ?? 'localhost') ?>"></div><div><label>Port</label><input name="db_port" value="<?= h($_POST['db_port'] ?? '3306') ?>"></div></div>
    <div class="row"><div><label>Database name</label><input name="db_name" value="<?= h($_POST['db_name'] ?? '') ?>" required></div><div><label>Database user</label><input name="db_user" value="<?= h($_POST['db_user'] ?? '') ?>" required></div></div>
    <label>Database password</label><input name="db_pass" type="password" autocomplete="new-password"></div>
  <div class="card"><b>Microsoft 365 sign-in</b> <small>(from the Entra ID app registration; can be filled in later in _gc/config.php)</small>
    <label>Directory (tenant) ID</label><input name="ms_tenant" value="<?= h($_POST['ms_tenant'] ?? '') ?>" placeholder="00000000-0000-0000-0000-000000000000">
    <div class="row"><div><label>Application (client) ID</label><input name="ms_client" value="<?= h($_POST['ms_client'] ?? '') ?>"></div><div><label>Client secret value</label><input name="ms_secret" type="password" autocomplete="off"></div></div>
    <p><small>Redirect URI to register in Entra ID: <code><?= h(rtrim($_POST['site_url'] ?? $guess, '/')) ?>/auth/callback.php</code></small></p></div>
  <div class="card"><b>First system administrator</b>
    <div class="row"><div><label>Name</label><input name="admin_name" value="<?= h($_POST['admin_name'] ?? 'George (Bid Manager)') ?>" required></div><div><label>Company email</label><input name="admin_email" type="email" value="<?= h($_POST['admin_email'] ?? '') ?>" required></div></div>
    <div class="row"><div><label>Role</label><select name="admin_role"><?php foreach (ROLES as $r): ?><option<?= ($r === ($_POST['admin_role'] ?? 'Bid Manager')) ? ' selected' : '' ?>><?= h($r) ?></option><?php endforeach; ?></select></div><div><label>Approval level</label><select name="admin_level"><?php foreach ([0, 1, 2, 3] as $l): ?><option><?= $l ?></option><?php endforeach; ?></select></div></div>
    <label>Emergency password (at least 12 characters)</label><input name="admin_password" type="password" autocomplete="new-password" required>
    <label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" name="import_seed" value="1" checked style="width:auto"> Import the starting data: 167 tenders, policy settings, staff roster and the workbook's sample records</label></div>
  <button type="submit">Install</button>
  </form>
<?php endif; ?>
</main></body></html>
