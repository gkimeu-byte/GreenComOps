<?php
/** Local test install (SQLite) at http://localhost:8099. Never used on the server. */
$gc = __DIR__ . '/../public_html/_gc';
@unlink($gc . '/config.php'); @unlink($gc . '/install.lock'); @unlink(__DIR__ . '/local.sqlite'); @unlink(__DIR__ . '/local.sqlite-wal'); @unlink(__DIR__ . '/local.sqlite-shm');
require $gc . '/installer.php';
$err = gc_install([
    'site_url' => 'http://localhost:8099', 'domain' => 'greencom.co.ke', 'db_driver' => 'sqlite', 'db_path' => __DIR__ . '/local.sqlite',
    'admin_email' => 'gkimeu@greencom.co.ke', 'admin_name' => 'George (Bid Manager)', 'admin_role' => 'Bid Manager', 'admin_level' => 0,
    'admin_password' => 'LocalTestOnly-2026!', 'import_seed' => 1,
]);
if ($err) { echo implode("\n", $err), "\n"; exit(1); }
// Test accounts for each role (local only), all sharing the emergency password so they can sign in here.
$pdo = new PDO('sqlite:' . __DIR__ . '/local.sqlite');
$hash = password_hash('LocalTestOnly-2026!', PASSWORD_DEFAULT);
$test = [['geoffrey@greencom.co.ke', 'Geoffery Mwanthi (Director)', 'Director', 2], ['twambua@greencom.co.ke', 'Tobias Wambua (Marketing Manager)', 'Marketing Manager', 1], ['joy@greencom.co.ke', 'Joy (Junior Associate)', 'Junior Associate', 0], ['fay@greencom.co.ke', 'Fay (Finance)', 'Finance', 0], ['mo@greencom.co.ke', 'Mo (Marketing Officer)', 'Marketing Officer', 0]];
foreach ($test as [$e, $n, $r, $l]) {
    $pdo->prepare('INSERT INTO users (email, name, role, level, active, sysadmin, local_hash, created_at) VALUES (?,?,?,?,1,1,?,0) ON CONFLICT(email) DO UPDATE SET name=excluded.name, role=excluded.role, level=excluded.level, sysadmin=1, local_hash=excluded.local_hash')->execute([$e, $n, $r, $l, $hash]);
}
// Local tests sign in through emergency access, which needs sysadmin; turn it back off for the non-admin roles after login in tests if needed.
echo "Local install done\n";
foreach ($pdo->query('SELECT id, email, role, level, sysadmin FROM users') as $r) echo "  {$r['id']} {$r['email']} {$r['role']} L{$r['level']} sys{$r['sysadmin']}\n";
echo "docs: " . $pdo->query('SELECT COUNT(*) FROM docs')->fetchColumn() . "\n";
