<?php
/**
 * SOP library.
 *   GET  ?action=get&doc=marketing|bidding   any signed-in staff member
 *   GET  ?action=history&doc=...             Director, MD/CEO
 *   GET  ?action=version&doc=...&v=N         Director, MD/CEO
 *   POST ?action=save|restore|reset          Director only (checked here on the server, not just hidden in the page)
 */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/sops.php';
$u = api_user();
$action = (string)($_GET['action'] ?? 'get');
$key = sop_key($_GET['doc'] ?? '');

if ($action === 'get') {
    json_out(['doc' => sop_load($key), 'key' => $key, 'canEdit' => sop_can_edit($u)]);
}
if ($action === 'history' || $action === 'version') {
    if (!sop_can_edit($u) && !is_exec($u)) json_out(['error' => 'Not available at your level.', 'code' => 'invalid_argument'], 403);
    if ($action === 'history') json_out(['history' => sop_history($key)]);
    $d = doc_get('sophist', $key . '-v' . (int)($_GET['v'] ?? 0));
    if (!$d) json_out(['error' => 'That version is not on record.', 'code' => 'not_found'], 404);
    json_out(['doc' => $d]);
}

api_write_guard();
if (!sop_can_edit($u)) {
    audit('sop-denied', 'sops', $key, $action . ' refused for ' . ($u['role'] ?: 'no role'));
    json_out(['error' => 'Only the Director can change the SOPs.', 'code' => 'invalid_argument'], 403);
}
$b = body_json();

if ($action === 'save') {
    $cur = sop_load($key);
    // Optimistic lock: refuse if someone saved a newer version since the editor was opened.
    if (isset($b['baseVersion']) && (int)$b['baseVersion'] !== (int)($cur['version'] ?? 1)) {
        json_out(['error' => 'The SOP was changed since you opened it (now version ' . (int)$cur['version'] . '). Reload and apply your edits again.', 'code' => 'conflict'], 409);
    }
    [$clean, $err] = sop_clean_doc(is_array($b['doc'] ?? null) ? $b['doc'] : []);
    if ($err) json_out(['error' => $err, 'code' => 'invalid_argument'], 400);
    $doc = sop_save($key, $clean, $u, (string)($b['note'] ?? ''));
    audit('sop-save', 'sops', $key, 'version ' . $doc['version'] . ': ' . $doc['note']);
    json_out(['ok' => true, 'doc' => $doc]);
}
if ($action === 'restore') {
    $v = (int)($b['version'] ?? 0);
    $old = doc_get('sophist', $key . '-v' . $v);
    if (!$old) json_out(['error' => 'That version is not on record.', 'code' => 'not_found'], 404);
    [$clean, $err] = sop_clean_doc($old);
    if ($err) json_out(['error' => $err, 'code' => 'invalid_argument'], 400);
    $doc = sop_save($key, $clean, $u, 'Restored version ' . $v);
    audit('sop-restore', 'sops', $key, 'version ' . $v . ' restored as version ' . $doc['version']);
    json_out(['ok' => true, 'doc' => $doc]);
}
if ($action === 'reset') {
    $f = sop_file($key);
    $doc = sop_save($key, ['title' => $f['title'], 'subtitle' => $f['subtitle'], 'meta' => $f['meta'], 'sections' => $f['sections']], $u, 'Reset to the issued version 1 text');
    audit('sop-reset', 'sops', $key, 'reset to issued text as version ' . $doc['version']);
    json_out(['ok' => true, 'doc' => $doc]);
}
json_out(['error' => 'Unknown action', 'code' => 'invalid_argument'], 400);
