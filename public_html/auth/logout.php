<?php
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
start_session();
if (current_user()) audit('sign-out', 'users', (string)current_user()['id']);
$_SESSION = [];
if (ini_get('session.use_cookies')) { $p = session_get_cookie_params(); setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']); }
session_destroy();
header('Location: ' . rel('login.php?bye=1'));
