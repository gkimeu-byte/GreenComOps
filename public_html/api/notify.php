<?php
/**
 * Notifications API (signed-in staff).
 *   GET  ?action=list                 my notifications (open first, then recent)
 *   POST ?action=read   {ids|all}     mark as read
 *   POST ?action=push   {items, resolve}   raised by the browser of whoever just changed something:
 *        items:   [{to:"u3", key, kind:"action"|"info", title, body, link:"#...", tender}]
 *        resolve: [{to:"u3", key}]
 *   POST ?action=queue  {items:[{key,title,body,link,tender}]}   my own browser's view of my queue:
 *        new keys are recorded quietly, keys no longer in my queue are resolved.
 *   GET/POST ?action=prefs            my e-mail preferences
 */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/notify.php';
$u = api_user();
notif_ensure();
$action = (string)($_GET['action'] ?? 'list');

if ($action === 'list') {
    session_write_close();
    $rows = q('SELECT id, kind, title, body, link, tender, created_at, read_at, resolved_at, reminded FROM notifications WHERE user_id = ? ORDER BY (resolved_at IS NULL) DESC, id DESC LIMIT 120', [$u['id']])->fetchAll();
    foreach ($rows as &$r) { foreach (['id', 'created_at', 'read_at', 'resolved_at', 'reminded'] as $k) $r[$k] = $r[$k] === null ? null : (int)$r[$k]; }
    json_out(['items' => $rows] + notif_unread($u['id']) + ['mail' => mail_enabled()]);
}
if ($action === 'prefs' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') json_out(['prefs' => notif_prefs($u['id']), 'mail' => mail_enabled()]);

api_write_guard();
$b = body_json();
session_write_close();

if ($action === 'read') {
    if (!empty($b['all'])) q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [now_ms(), $u['id']]);
    else foreach (array_slice((array)($b['ids'] ?? []), 0, 200) as $id) q('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL', [now_ms(), (int)$id, $u['id']]);
    json_out(['ok' => true] + notif_unread($u['id']));
}

if ($action === 'prefs') {
    $p = notif_prefs($u['id']);
    foreach (['email_actions', 'email_reminders', 'email_info'] as $k) if (array_key_exists($k, $b)) $p[$k] = (bool)$b[$k];
    setting_set('np:' . $u['id'], $p);
    json_out(['ok' => true, 'prefs' => $p]);
}

/** "u12" -> 12 when that is an active account. */
function target_id($to): ?int {
    if (!is_string($to) || !preg_match('/^u(\d{1,9})$/', $to, $m)) return null;
    $t = notif_user((int)$m[1]);
    return $t && $t['active'] ? $t['id'] : null;
}

if ($action === 'push') {
    // Guard against a runaway page: at most 300 notifications per person per hour.
    $recent = (int)q('SELECT COUNT(*) AS n FROM notifications WHERE actor_id = ? AND created_at > ?', [$u['id'], now_ms() - 3600000])->fetch()['n'];
    $added = 0; $resolved = 0;
    foreach (array_slice((array)($b['items'] ?? []), 0, 100) as $it) {
        if (!is_array($it) || $recent + $added >= 300) break;
        $to = target_id($it['to'] ?? null); if (!$to) continue;
        $kind = in_array($it['kind'] ?? '', ['action', 'info'], true) ? $it['kind'] : 'info';
        $id = notif_add($to, (string)($it['key'] ?? ''), $kind, (string)($it['title'] ?? ''), (string)($it['body'] ?? ''), (string)($it['link'] ?? ''), (string)($it['tender'] ?? ''), $u['id']);
        if ($id) $added++;
    }
    foreach (array_slice((array)($b['resolve'] ?? []), 0, 200) as $it) {
        $to = target_id($it['to'] ?? null); if (!$to || !is_string($it['key'] ?? null)) continue;
        $resolved += notif_resolve($to, $it['key']);
    }
    if ($added) after_response(fn() => notif_flush_emails());
    json_out(['ok' => true, 'added' => $added, 'resolved' => $resolved]);
}

if ($action === 'queue') {
    $keep = [];
    foreach (array_slice((array)($b['items'] ?? []), 0, 300) as $it) {
        if (!is_array($it) || !is_string($it['key'] ?? null)) continue;
        $k = mb_substr($it['key'], 0, 200); $keep[$k] = true;
        // Recorded quietly: you are looking at it now, so no e-mail and already read. Reminders pick it up if it waits.
        notif_add($u['id'], $k, 'action', (string)($it['title'] ?? ''), (string)($it['body'] ?? ''), (string)($it['link'] ?? ''), (string)($it['tender'] ?? ''), $u['id'], false);
    }
    $open = q("SELECT nkey FROM notifications WHERE user_id = ? AND kind = 'action' AND resolved_at IS NULL", [$u['id']])->fetchAll();
    $resolved = 0;
    foreach ($open as $r) if (!isset($keep[$r['nkey']])) $resolved += notif_resolve($u['id'], $r['nkey']);
    json_out(['ok' => true, 'resolved' => $resolved] + notif_unread($u['id']));
}
json_out(['error' => 'Unknown action', 'code' => 'invalid_argument'], 400);
