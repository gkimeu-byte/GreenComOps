<?php
/** Microsoft 365 returns here. Exchanges the code, reads the account, and signs in registered Green Com staff only. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
start_session();
$fail = function (string $code, string $log = '') { if ($log) error_log('GC sign-in: ' . $log); audit('sign-in-failed', 'users', '', $code . ($log ? ': ' . $log : '')); header('Location: ' . rel('login.php?err=' . $code)); exit; };

$o = $_SESSION['oauth'] ?? null;
unset($_SESSION['oauth']);
if (!$o || !hash_equals((string)$o['state'], (string)($_GET['state'] ?? '')) || time() - (int)$o['at'] > 900) $fail('state');
if (!empty($_GET['error'])) $fail('denied', (string)($_GET['error_description'] ?? $_GET['error']));
$code = (string)($_GET['code'] ?? '');
if ($code === '') $fail('state');

$tenant = (string)cfg('microsoft.tenant_id');
$post = function (string $url, array $fields) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query($fields), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
    $r = curl_exec($ch); $s = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    return [$s, json_decode((string)$r, true) ?: []];
};
[$status, $tok] = $post('https://login.microsoftonline.com/' . rawurlencode($tenant) . '/oauth2/v2.0/token', [
    'client_id' => cfg('microsoft.client_id'), 'client_secret' => cfg('microsoft.client_secret'), 'grant_type' => 'authorization_code',
    'code' => $code, 'redirect_uri' => base_url('auth/callback.php'), 'code_verifier' => $o['verifier'], 'scope' => 'openid profile email User.Read',
]);
if ($status !== 200 || empty($tok['access_token']) || empty($tok['id_token'])) $fail('token', 'token endpoint ' . $status . ' ' . ($tok['error_description'] ?? ''));

// The ID token came straight from Microsoft over TLS; check it belongs to our tenant and to this sign-in.
$claims = json_decode(base64_decode(strtr(explode('.', $tok['id_token'])[1] ?? '', '-_', '+/')), true) ?: [];
if (($claims['tid'] ?? '') !== $tenant) $fail('tenant', 'tid ' . ($claims['tid'] ?? '?'));
if (($claims['nonce'] ?? '') !== $o['nonce']) $fail('state', 'nonce mismatch');
if (($claims['aud'] ?? '') !== cfg('microsoft.client_id')) $fail('state', 'aud mismatch');

$ch = curl_init('https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName');
curl_setopt_array($ch, [CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $tok['access_token']], CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
$me = json_decode((string)curl_exec($ch), true) ?: [];
curl_close($ch);
$email = strtolower(trim((string)($me['mail'] ?? '') ?: (string)($me['userPrincipalName'] ?? '')));
if ($email === '' || !allowed_domain($email)) $fail('domain', $email);

$user = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
if (!$user) $fail('unregistered', $email);
if (!(int)$user['active']) $fail('inactive', $email);
if (!empty($me['id'])) q('UPDATE users SET ms_oid = ? WHERE id = ?', [$me['id'], $user['id']]);
sign_in($user, 'microsoft');
header('Location: ' . rel('app/'));
