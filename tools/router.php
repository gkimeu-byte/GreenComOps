<?php
// LOCAL TESTING ONLY (php -S router). Lives outside public_html and is never uploaded.
// /__devlogin?email=...&to=/app/ signs in a local test user so screenshots can show the app.
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($uri === '/__devlogin' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) {
    require __DIR__ . '/../public_html/_gc/bootstrap.php';
    $u = q('SELECT * FROM users WHERE email = ?', [strtolower((string)($_GET['email'] ?? ''))])->fetch();
    if (!$u) { http_response_code(404); echo 'no such user'; return true; }
    sign_in($u, 'devlogin');
    header('Location: ' . ($_GET['to'] ?? '/app/'));
    return true;
}
return false;
