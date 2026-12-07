<?php
/**
 * Emergency sign-in for system administrators only, for when Microsoft 365 sign-in is not yet set up or is down.
 * Can be switched off with 'emergency_login' => false in _gc/config.php.
 */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
start_session();
if (!installed() || !cfg('emergency_login', true) || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Location: ' . rel('login.php')); exit; }
if (!hash_equals((string)($_SESSION['csrf'] ?? ''), (string)($_POST['csrf'] ?? ''))) { header('Location: ' . rel('login.php?err=state&mode=admin')); exit; }

$email = strtolower(trim((string)($_POST['email'] ?? '')));
$pw = (string)($_POST['password'] ?? '');
$key = hash('sha256', client_ip() . '|' . $email);
q('DELETE FROM login_attempts WHERE at < ?', [now_ms() - 900_000]);
$n = (int)q('SELECT COUNT(*) AS n FROM login_attempts WHERE k = ?', [$key])->fetch()['n'];
if ($n >= 5) { audit('sign-in-locked', 'users', '', $email); header('Location: ' . rel('login.php?err=locked&mode=admin')); exit; }

$user = q('SELECT * FROM users WHERE email = ? AND active = 1 AND sysadmin = 1', [$email])->fetch();
if (!$user || empty($user['local_hash']) || !password_verify($pw, $user['local_hash'])) {
    q('INSERT INTO login_attempts (k, at) VALUES (?, ?)', [$key, now_ms()]);
    usleep(400000);
    audit('sign-in-failed', 'users', '', 'emergency: ' . $email);
    header('Location: ' . rel('login.php?err=badpw&mode=admin'));
    exit;
}
q('DELETE FROM login_attempts WHERE k = ?', [$key]);
sign_in($user, 'emergency');
header('Location: ' . rel('app/'));
