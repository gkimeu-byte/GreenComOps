<?php
/**
 * Green Com Marketing & Bids Control Centre — server core.
 * Loaded by every page. Holds config, database, session, sign-in state and role rules.
 */
declare(strict_types=1);

const GC_VERSION = '1.0.0';
const GC_DIR = __DIR__;
const MONEY_ROLES = ['Director', 'MD/CEO', 'Finance'];
const PRICE_ROLES = ['Director', 'MD/CEO', 'Finance', 'Bid Manager'];
const ROLES = ['Director', 'MD/CEO', 'Bid Manager', 'Senior Associate', 'Junior Associate', 'Marketing Manager', 'Marketing Officer', 'Finance', 'Legal Reviewer', 'Technical Lead'];
const COLLECTIONS = ['tenders', 'meetings', 'stakeholders', 'deals', 'invoices', 'payouts', 'documents', 'fees', 'checkins', 'biditems', 'library', 'experience', 'signoffs', 'people', 'mycomm', 'config', 'secure'];
const COMM_KEYS = ['commRate', 'commCap', 'minMarginPct', 'minVerified', 'whtComm', 'retentionPct', 'bidCommBM', 'bidCommSA', 'bidCommJA', 'bidCommBase'];

function cfg(?string $key = null, $default = null) {
    static $c = null;
    if ($c === null) {
        $f = GC_DIR . '/config.php';
        $c = is_file($f) ? (require $f) : [];
    }
    if ($key === null) return $c;
    $v = $c;
    foreach (explode('.', $key) as $k) { if (!is_array($v) || !array_key_exists($k, $v)) return $default; $v = $v[$k]; }
    return $v;
}
function installed(): bool { return is_file(GC_DIR . '/config.php') && is_file(GC_DIR . '/install.lock'); }
function base_url(string $path = ''): string { return rtrim((string)cfg('site_url', ''), '/') . '/' . ltrim($path, '/'); }
function is_https(): bool { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'); }
function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function now_ms(): int { return (int)floor(microtime(true) * 1000); }

/* ---------------- database ---------------- */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $d = cfg('db', []);
    if (($d['driver'] ?? 'mysql') === 'sqlite') {
        $pdo = new PDO('sqlite:' . $d['path']);
        $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
    } else {
        $pdo = new PDO('mysql:host=' . $d['host'] . ';port=' . ($d['port'] ?? 3306) . ';dbname=' . $d['name'] . ';charset=utf8mb4', $d['user'], $d['pass'], [PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+00:00'"]);
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    return $pdo;
}
function is_sqlite(): bool { return (cfg('db.driver') === 'sqlite'); }
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }

function doc_get(string $coll, string $id): ?array {
    $r = q('SELECT data, deleted FROM docs WHERE coll = ? AND id = ?', [$coll, $id])->fetch();
    if (!$r || (int)$r['deleted']) return null;
    $d = json_decode($r['data'], true);
    return is_array($d) ? $d : [];
}
function doc_put(string $coll, string $id, array $data, int $uid, bool $deleted = false): int {
    $t = now_ms();
    $json = json_encode($data ?: new stdClass(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (is_sqlite()) {
        q('INSERT INTO docs (coll, id, data, updated_at, updated_by, deleted) VALUES (?,?,?,?,?,?)
           ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by, deleted = excluded.deleted',
           [$coll, $id, $json, $t, $uid, $deleted ? 1 : 0]);
    } else {
        q('INSERT INTO docs (coll, id, data, updated_at, updated_by, deleted) VALUES (?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = VALUES(updated_at), updated_by = VALUES(updated_by), deleted = VALUES(deleted)',
           [$coll, $id, $json, $t, $uid, $deleted ? 1 : 0]);
    }
    return $t;
}
function setting(string $k, $default = null) { $r = q('SELECT v FROM settings WHERE k = ?', [$k])->fetch(); return $r ? json_decode($r['v'], true) : $default; }
function setting_set(string $k, $v): void {
    $json = json_encode($v);
    if (is_sqlite()) q('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', [$k, $json]);
    else q('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $json]);
}
function audit(string $action, string $coll = '', string $docId = '', string $detail = ''): void {
    try { q('INSERT INTO audit (at, user_id, action, coll, doc_id, detail, ip) VALUES (?,?,?,?,?,?,?)', [now_ms(), (int)(current_user()['id'] ?? 0), $action, $coll, $docId, mb_substr($detail, 0, 1000), client_ip()]); } catch (Throwable $e) { /* never block on audit */ }
}
function client_ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45); }
/** Bump config/main so every open app re-reads the staff roster. */
function touch_config(int $uid): void { $c = doc_get('config', 'main') ?? []; doc_put('config', 'main', $c, $uid); }

/* ---------------- session ---------------- */
function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('gcsid');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
    $idle = 8 * 3600;
    if (!empty($_SESSION['uid']) && (time() - (int)($_SESSION['seen'] ?? 0)) > $idle) { $_SESSION = []; session_regenerate_id(true); }
    $_SESSION['seen'] = time();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24));
}
function current_user(): ?array {
    static $u = false;
    if ($u !== false) return $u;
    start_session();
    $u = null;
    if (!empty($_SESSION['uid']) && installed()) {
        $r = q('SELECT * FROM users WHERE id = ? AND active = 1', [(int)$_SESSION['uid']])->fetch();
        if ($r) { $r['id'] = (int)$r['id']; $r['level'] = (int)$r['level']; $r['sysadmin'] = (int)$r['sysadmin']; $u = $r; }
        else { $_SESSION = []; }
    }
    return $u;
}
function sign_in(array $user, string $method): void {
    start_session();
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$user['id'];
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['method'] = $method;
    q('UPDATE users SET last_login = ? WHERE id = ?', [now_ms(), $user['id']]);
    audit('sign-in', 'users', (string)$user['id'], $method);
}
function require_user_page(): array { $u = current_user(); if (!$u) { header('Location: ' . rel('login.php')); exit; } return $u; }
/** Path from the site root, honouring an install in a sub-folder (config base_path, e.g. "/" or "/ops/"). */
/** Cache-busting version for a file in assets/: changes whenever the file changes. */
function asset_v(string $file): string { $p = dirname(__DIR__) . '/assets/' . $file; return is_file($p) ? (string)filemtime($p) : GC_VERSION; }
function rel(string $path): string { return rtrim((string)cfg('base_path', '/'), '/') . '/' . ltrim($path, '/'); }

/* ---------------- JSON API helpers ---------------- */
function json_out($data, int $code = 200): void { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function api_user(): array {
    if (!installed()) json_out(['error' => 'The system is not installed yet.', 'code' => 'unavailable'], 503);
    $u = current_user();
    if (!$u) json_out(['error' => 'Your session has ended. Sign in again.', 'code' => 'session_expired'], 401);
    return $u;
}
function api_write_guard(): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(['error' => 'POST required', 'code' => 'invalid_argument'], 405);
    $t = $_SERVER['HTTP_X_CSRF'] ?? '';
    if (!$t || !hash_equals((string)($_SESSION['csrf'] ?? ''), $t)) json_out(['error' => 'The page is out of date. Reload it and try again.', 'code' => 'invalid_argument'], 403);
}
function body_json(): array { $raw = file_get_contents('php://input') ?: ''; if (strlen($raw) > 2_000_000) json_out(['error' => 'Request too large', 'code' => 'invalid_argument'], 413); $d = json_decode($raw, true); return is_array($d) ? $d : []; }

/* ---------------- roles ---------------- */
function uid_str(array $u): string { return 'u' . $u['id']; }
function is_exec(array $u): bool { return $u['level'] >= 2; }
function is_money(array $u): bool { return is_exec($u) || in_array($u['role'], MONEY_ROLES, true); }
function is_sysadmin(array $u): bool { return (bool)$u['sysadmin']; }
function allowed_domain(string $email): bool {
    $email = strtolower(trim($email));
    foreach ((array)cfg('allowed_domains', ['greencom.co.ke']) as $d) { if (str_ends_with($email, '@' . strtolower($d))) return true; }
    return false;
}
/** Staff roster in the shape the app expects. */
function staff_roster(): array {
    $out = [];
    foreach (q('SELECT id, name, email, role, level FROM users WHERE active = 1 ORDER BY level DESC, name')->fetchAll() as $r) {
        $out[] = ['name' => $r['name'], 'email' => $r['email'], 'role' => $r['role'], 'level' => (int)$r['level'], 'uid' => 'u' . $r['id']];
    }
    return $out;
}

function ai_enabled(): bool { return (bool)setting('ai_enabled', false) && (string)setting('ai_key', '') !== '' && is_file(GC_DIR . '/vendor/autoload.php'); }
/** What the browser app receives at start-up (and from api/me.php). */
function boot_payload(array $u): array {
    start_session();
    return ['id' => uid_str($u), 'name' => $u['name'], 'email' => $u['email'], 'role' => $u['role'], 'level' => $u['level'],
        'sysadmin' => is_sysadmin($u), 'money' => is_money($u), 'csrf' => $_SESSION['csrf'], 'ai' => ai_enabled(),
        'version' => GC_VERSION, 'company' => (string)cfg('company', 'Green Com Enterprise Solutions Limited')];
}

/* ---------------- security headers for HTML pages ---------------- */
function page_headers(): void {
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: DENY');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://login.microsoftonline.com");
    if (is_https()) header('Strict-Transport-Security: max-age=31536000');
}
