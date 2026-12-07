<?php
/** The Control Centre itself. Signed-in staff only; the browser app receives who they are and a request token. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
if (!installed()) { header('Location: ../install/'); exit; }
$u = require_user_page();
page_headers();
header('Cache-Control: no-store');
$boot = json_encode(boot_payload($u) + ['base' => rel('')], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
$html = file_get_contents(GC_DIR . '/app.html');
echo str_replace('/*GC_BOOT*/', 'window.GC_BOOT = ' . $boot . ';', $html);
