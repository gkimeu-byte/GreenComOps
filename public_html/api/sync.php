<?php
/** GET ?since=<ms> — every document this user may read that changed since that moment. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/rules.php';
$u = api_user();
session_write_close();

$since = max(0, (int)($_GET['since'] ?? 0));
$now = now_ms();
$rows = q('SELECT coll, id, data, updated_at, deleted FROM docs WHERE updated_at >= ? ORDER BY updated_at LIMIT 20000', [$since])->fetchAll();
$out = [];
$tenderCache = [];
$sawConfig = false;
foreach ($rows as $r) {
    if (!in_array($r['coll'], COLLECTIONS, true)) continue;
    if ((int)$r['deleted']) { $out[] = ['c' => $r['coll'], 'id' => $r['id'], 'del' => 1]; continue; }
    $d = json_decode($r['data'], true);
    if (!is_array($d)) $d = [];
    $f = read_filter($u, $r['coll'], $r['id'], $d, $tenderCache);
    if ($r['coll'] === 'config' && $r['id'] === 'main') $sawConfig = true;
    if ($f === null) { if ($since > 0 && in_array($r['coll'], ['tenders', 'biditems', 'mycomm'], true)) $out[] = ['c' => $r['coll'], 'id' => $r['id'], 'del' => 1]; continue; }
    $out[] = ['c' => $r['coll'], 'id' => $r['id'], 'data' => $f ?: new stdClass()];
}
// The first sync always carries the settings and staff roster, even before anyone has saved settings.
if ($since === 0 && !$sawConfig) {
    $f = read_filter($u, 'config', 'main', doc_get('config', 'main') ?? [], $tenderCache);
    $out[] = ['c' => 'config', 'id' => 'main', 'data' => $f];
}
// Unread notifications ride along with every sync, and the hourly reminder job starts from here when no cron is set up.
require __DIR__ . '/../_gc/notify.php';
$notif = ['n' => 0, 'last' => 0];
try { $notif = notif_unread($u['id']); } catch (Throwable $e) { /* never block the sync */ }
if (now_ms() - (int)setting('rem_last', 0) >= 3600000) after_response(fn() => run_reminders());
json_out(['now' => $now, 'changes' => $out, 'notif' => $notif]);
