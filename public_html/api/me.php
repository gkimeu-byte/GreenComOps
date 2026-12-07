<?php
/** Who is signed in, and what the app may offer them. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
$u = api_user();
json_out(boot_payload($u));
