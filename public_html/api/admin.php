<?php
/**
 * Administration: staff accounts, system settings and the audit log.
 * Staff accounts and settings: system administrators. Audit log: Director/MD/CEO and system administrators.
 */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
$u = api_user();
$action = (string)($_GET['action'] ?? '');

if ($action === 'audit') {
    if (!is_exec($u) && !is_sysadmin($u)) json_out(['error' => 'Not available at your level.', 'code' => 'invalid_argument'], 403);
    $rows = q('SELECT a.at, a.action, a.coll, a.doc_id, a.detail, a.ip, u.name FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 400')->fetchAll();
    json_out(['rows' => $rows]);
}
if (!is_sysadmin($u)) json_out(['error' => 'Only a system administrator can do this.', 'code' => 'invalid_argument'], 403);

if ($action === 'users') {
    $rows = q('SELECT id, email, name, role, level, active, sysadmin, last_login, (local_hash IS NOT NULL) AS has_local FROM users ORDER BY active DESC, level DESC, name')->fetchAll();
    json_out(['users' => $rows, 'roles' => ROLES, 'domains' => cfg('allowed_domains', ['greencom.co.ke'])]);
}
if ($action === 'settings') {
    json_out(['ai_enabled' => (bool)setting('ai_enabled', false), 'ai_key_set' => setting('ai_key', '') !== '', 'ai_model' => setting('ai_model', 'claude-opus-5-5'),
        'ai_sdk' => is_file(GC_DIR . '/vendor/autoload.php'), 'sop_public' => (bool)setting('sop_public', false), 'ai_hourly_limit' => (int)setting('ai_hourly_limit', 40),
        'emergency' => (bool)cfg('emergency_login', true), 'm365' => cfg('microsoft.client_id', '') !== '',
        'mail_method' => (string)setting('mail_method', 'off'), 'mail_from' => (string)setting('mail_from', ''), 'reminders_on' => (bool)setting('reminders_on', true),
        'approval_escalate_days' => (int)setting('approval_escalate_days', 3), 'mail_last_ok' => (int)setting('mail_last_ok', 0), 'mail_last_error' => setting('mail_last_error', null),
        'rem_summary' => setting('rem_summary', null), 'cron_last' => (int)setting('cron_last', 0)]);
}

api_write_guard();
$b = body_json();

if ($action === 'save_users') {
    $list = is_array($b['users'] ?? null) ? $b['users'] : [];
    $n = 0; $errors = [];
    foreach ($list as $row) {
        $email = strtolower(trim((string)($row['email'] ?? '')));
        $name = trim((string)($row['name'] ?? ''));
        if ($email === '' && $name === '') continue;
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !allowed_domain($email)) { $errors[] = "$email is not a company email address"; continue; }
        if ($name === '') { $errors[] = "$email needs a name"; continue; }
        $role = in_array($row['role'] ?? '', ROLES, true) ? $row['role'] : '';
        $level = max(0, min(3, (int)($row['level'] ?? 0)));
        $active = empty($row['active']) ? 0 : 1;
        $sys = empty($row['sysadmin']) ? 0 : 1;
        if ((int)($row['id'] ?? 0) === $u['id']) { $active = 1; $sys = 1; } // you cannot lock yourself out
        $ex = q('SELECT id FROM users WHERE email = ?', [$email])->fetch();
        if ($ex) q('UPDATE users SET name = ?, role = ?, level = ?, active = ?, sysadmin = ? WHERE id = ?', [$name, $role, $level, $active, $sys, $ex['id']]);
        else q('INSERT INTO users (email, name, role, level, active, sysadmin, created_at) VALUES (?,?,?,?,?,?,?)', [$email, $name, $role, $level, $active, $sys, now_ms()]);
        $n++;
    }
    touch_config($u['id']);
    audit('users', 'users', '', "$n saved" . ($errors ? '; ' . implode('; ', $errors) : ''));
    json_out(['ok' => true, 'saved' => $n, 'errors' => $errors]);
}
if ($action === 'save_settings') {
    if (array_key_exists('ai_enabled', $b)) setting_set('ai_enabled', (bool)$b['ai_enabled']);
    if (!empty($b['ai_key']) && is_string($b['ai_key'])) setting_set('ai_key', trim($b['ai_key']));
    if (!empty($b['ai_key_clear'])) setting_set('ai_key', '');
    if (!empty($b['ai_model']) && preg_match('/^claude-[a-z0-9\-]+$/', (string)$b['ai_model'])) setting_set('ai_model', $b['ai_model']);
    if (array_key_exists('ai_hourly_limit', $b)) setting_set('ai_hourly_limit', max(1, min(500, (int)$b['ai_hourly_limit'])));
    if (array_key_exists('sop_public', $b)) setting_set('sop_public', (bool)$b['sop_public']);
    if (in_array($b['mail_method'] ?? null, ['graph', 'php', 'off'], true)) setting_set('mail_method', $b['mail_method']);
    if (array_key_exists('mail_from', $b)) { $mf = strtolower(trim((string)$b['mail_from'])); if ($mf === '' || (filter_var($mf, FILTER_VALIDATE_EMAIL) && allowed_domain($mf))) setting_set('mail_from', $mf); }
    if (array_key_exists('reminders_on', $b)) setting_set('reminders_on', (bool)$b['reminders_on']);
    if (array_key_exists('approval_escalate_days', $b)) setting_set('approval_escalate_days', max(1, min(30, (int)$b['approval_escalate_days'])));
    audit('settings', 'settings', '', 'updated' . (!empty($b['ai_key']) ? ' (AI key replaced)' : ''));
    json_out(['ok' => true]);
}
if ($action === 'test_mail') {
    require GC_DIR . '/notify.php';
    if (!mail_enabled()) json_out(['error' => 'Choose how e-mail is sent and enter the sender mailbox first, then save.', 'code' => 'invalid_argument'], 400);
    try {
        [$html, $text] = mail_layout($u['name'], [['kind' => 'info', 'title' => 'Test e-mail from the Control Centre', 'body' => 'E-mail notifications and deadline reminders are working.', 'link' => '#dashboard', 'reminded' => 0]], false);
        mail_send($u['email'], 'Test e-mail from the Green Com Control Centre', $html, $text);
        setting_set('mail_last_ok', now_ms());
        audit('mail-test', 'settings', '', 'sent to ' . $u['email']);
        json_out(['ok' => true, 'to' => $u['email']]);
    } catch (Throwable $e) { setting_set('mail_last_error', ['at' => now_ms(), 'msg' => mb_substr($e->getMessage(), 0, 300)]); json_out(['error' => $e->getMessage(), 'code' => 'unavailable'], 502); }
}
if ($action === 'run_reminders') {
    require GC_DIR . '/notify.php';
    $sum = run_reminders(true);
    audit('reminders', 'settings', '', json_encode($sum));
    json_out(['ok' => true, 'summary' => $sum]);
}
if ($action === 'set_password') {
    // Emergency administrator password (used only when Microsoft 365 sign-in is unavailable).
    $pw = (string)($b['password'] ?? '');
    if (strlen($pw) < 12) json_out(['error' => 'Use at least 12 characters.', 'code' => 'invalid_argument'], 400);
    q('UPDATE users SET local_hash = ? WHERE id = ?', [password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
    audit('password', 'users', (string)$u['id'], 'emergency password set');
    json_out(['ok' => true]);
}
json_out(['error' => 'Unknown action', 'code' => 'invalid_argument'], 400);
