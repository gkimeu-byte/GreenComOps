<?php
/** Starts Microsoft 365 sign-in (OpenID Connect authorization code flow with PKCE). */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
start_session();
$tenant = (string)cfg('microsoft.tenant_id', '');
$client = (string)cfg('microsoft.client_id', '');
if (!installed() || $tenant === '' || $client === '') { header('Location: ' . rel('login.php?err=m365_off')); exit; }

$verifier = rtrim(strtr(base64_encode(random_bytes(48)), '+/', '-_'), '=');
$_SESSION['oauth'] = ['state' => bin2hex(random_bytes(16)), 'nonce' => bin2hex(random_bytes(16)), 'verifier' => $verifier, 'at' => time()];
$params = [
    'client_id' => $client,
    'response_type' => 'code',
    'redirect_uri' => base_url('auth/callback.php'),
    'response_mode' => 'query',
    'scope' => 'openid profile email User.Read',
    'state' => $_SESSION['oauth']['state'],
    'nonce' => $_SESSION['oauth']['nonce'],
    'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
    'code_challenge_method' => 'S256',
    'prompt' => 'select_account',
    'domain_hint' => (string)((array)cfg('allowed_domains', ['greencom.co.ke']))[0],
];
header('Location: https://login.microsoftonline.com/' . rawurlencode($tenant) . '/oauth2/v2.0/authorize?' . http_build_query($params));
