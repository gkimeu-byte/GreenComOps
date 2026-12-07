<?php
/**
 * Scheduled job for deadline reminders and e-mail. Command line only.
 * DirectAdmin > Cron Jobs, every 15 minutes:
 *   php /home/USER/domains/DOMAIN/public_html/_gc/cron.php
 * (The reminder pass itself runs at most once an hour; e-mail waiting to go out is sent every run.)
 * Add --force to run the reminder pass now.
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/notify.php';
if (!installed()) { fwrite(STDERR, "Not installed.\n"); exit(1); }
$force = in_array('--force', $argv, true);
$sum = run_reminders($force);
if ($sum === null) { [$s, $f] = notif_flush_emails(); $sum = ['sent' => $s, 'failed' => $f, 'note' => 'reminder pass not due yet']; }
setting_set('cron_last', now_ms());
echo date('Y-m-d H:i') . ' ' . json_encode($sum) . "\n";
