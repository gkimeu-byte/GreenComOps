<?php
/** One-time installation: writes config.php, creates the tables, the first administrator and the starting data. */
declare(strict_types=1);
require_once __DIR__ . '/schema.php';

/** @return string[] errors (empty on success) */
function gc_install(array $o): array {
    $err = [];
    $site = rtrim(trim((string)($o['site_url'] ?? '')), '/');
    if (!preg_match('#^https?://[^/\s]+#', $site)) $err[] = 'Enter the full web address, e.g. https://ops.greencom.co.ke';
    $domain = strtolower(trim((string)($o['domain'] ?? 'greencom.co.ke')));
    $adminEmail = strtolower(trim((string)($o['admin_email'] ?? '')));
    if (!filter_var($adminEmail, FILTER_VALIDATE_EMAIL) || !str_ends_with($adminEmail, '@' . $domain)) $err[] = "The administrator email must end in @$domain";
    if (trim((string)($o['admin_name'] ?? '')) === '') $err[] = 'Enter the administrator\'s name';
    if (strlen((string)($o['admin_password'] ?? '')) < 12) $err[] = 'The emergency password needs at least 12 characters';
    $driver = ($o['db_driver'] ?? 'mysql') === 'sqlite' ? 'sqlite' : 'mysql';
    if ($err) return $err;

    $path = parse_url($site, PHP_URL_PATH) ?: '/';
    $db = $driver === 'sqlite'
        ? ['driver' => 'sqlite', 'path' => (string)($o['db_path'] ?? (__DIR__ . '/data/greencom.sqlite'))]
        : ['driver' => 'mysql', 'host' => (string)($o['db_host'] ?? 'localhost'), 'port' => (int)($o['db_port'] ?? 3306), 'name' => (string)$o['db_name'], 'user' => (string)$o['db_user'], 'pass' => (string)$o['db_pass']];
    try {
        if ($driver === 'sqlite') {
            if (!is_dir(dirname($db['path']))) mkdir(dirname($db['path']), 0750, true);
            $pdo = new PDO('sqlite:' . $db['path']);
        } else {
            $pdo = new PDO('mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['name'] . ';charset=utf8mb4', $db['user'], $db['pass']);
        }
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        create_schema($pdo, $driver);
    } catch (Throwable $e) { return ['Could not connect to or set up the database: ' . $e->getMessage()]; }

    $config = [
        'site_url' => $site,
        'base_path' => rtrim($path, '/') . '/',
        'company' => 'Green Com Enterprise Solutions Limited',
        'db' => $db,
        'allowed_domains' => [$domain],
        'microsoft' => ['tenant_id' => trim((string)($o['ms_tenant'] ?? '')), 'client_id' => trim((string)($o['ms_client'] ?? '')), 'client_secret' => trim((string)($o['ms_secret'] ?? ''))],
        'emergency_login' => true,
    ];
    $php = "<?php\n// Green Com Control Centre configuration. Written by the installer on " . gmdate('Y-m-d H:i') . " UTC. Keep this file private.\nreturn " . var_export($config, true) . ";\n";
    if (file_put_contents(__DIR__ . '/config.php', $php) === false) return ['Could not write _gc/config.php. Make the _gc folder writable, then try again.'];
    @chmod(__DIR__ . '/config.php', 0640);

    $now = (int)floor(microtime(true) * 1000);
    $ins = $driver === 'sqlite'
        ? 'INSERT INTO users (email, name, role, level, active, sysadmin, local_hash, created_at) VALUES (?,?,?,?,1,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name, role=excluded.role, level=excluded.level, sysadmin=MAX(sysadmin, excluded.sysadmin), local_hash=COALESCE(excluded.local_hash, local_hash)'
        : 'INSERT INTO users (email, name, role, level, active, sysadmin, local_hash, created_at) VALUES (?,?,?,?,1,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role), level=VALUES(level), sysadmin=GREATEST(sysadmin, VALUES(sysadmin)), local_hash=COALESCE(VALUES(local_hash), local_hash)';
    $st = $pdo->prepare($ins);

    $seedFile = __DIR__ . '/seed.json';
    $seed = (!empty($o['import_seed']) && is_file($seedFile)) ? (json_decode((string)file_get_contents($seedFile), true) ?: []) : [];
    foreach (($seed['users'] ?? []) as $u) {
        if (!str_ends_with(strtolower($u['email']), '@' . $domain)) continue;
        $st->execute([strtolower($u['email']), $u['name'], $u['role'] ?? '', (int)($u['level'] ?? 0), (int)($u['sysadmin'] ?? 0), null, $now]);
    }
    $st->execute([$adminEmail, trim((string)$o['admin_name']), (string)($o['admin_role'] ?? ''), (int)($o['admin_level'] ?? 0), 1, password_hash((string)$o['admin_password'], PASSWORD_DEFAULT), $now]);

    $put = $driver === 'sqlite'
        ? $pdo->prepare('INSERT INTO docs (coll, id, data, updated_at, updated_by, deleted) VALUES (?,?,?,?,0,0) ON CONFLICT(coll, id) DO NOTHING')
        : $pdo->prepare('INSERT IGNORE INTO docs (coll, id, data, updated_at, updated_by, deleted) VALUES (?,?,?,?,0,0)');
    $n = 0;
    foreach (($seed['docs'] ?? []) as $d) {
        $put->execute([$d['c'], $d['id'], json_encode($d['data'] ?: new stdClass(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $now + ($n++)]);
    }
    if (!$seed) { // a clean start still needs settings
        $put->execute(['config', 'main', '{}', $now]);
    }
    file_put_contents(__DIR__ . '/install.lock', 'Installed ' . gmdate('c') . "\n");
    return [];
}
