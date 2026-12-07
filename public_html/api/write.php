<?php
/** POST {op: set|update|delete, path: "collection/id", data} — one change, checked against the rules. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/rules.php';
$u = api_user();
api_write_guard();
session_write_close();

$b = body_json();
$op = (string)($b['op'] ?? '');
$parts = explode('/', (string)($b['path'] ?? ''));
if (count($parts) !== 2 || !in_array($op, ['set', 'update', 'delete'], true)) json_out(['error' => 'Bad request', 'code' => 'invalid_argument'], 400);
[$coll, $id] = $parts;
if (!valid_path($coll, $id)) json_out(['error' => 'Unknown record', 'code' => 'invalid_argument'], 400);
if ($coll === 'people') json_out(['ok' => true]); // staff identity comes from the users table here

$incoming = is_array($b['data'] ?? null) ? $b['data'] : [];
$stored = doc_get($coll, $id);
$why = write_denied($u, $coll, $id, $op === 'delete' ? null : $incoming, $stored);
if ($why !== null) { audit('denied', $coll, $id, $op . ': ' . $why); json_out(['error' => $why, 'code' => 'invalid_argument'], 403); }

if ($op === 'delete') {
    if ($stored === null) json_out(['ok' => true]);
    if (in_array($coll, ['config', 'secure', 'signoffs'], true)) json_out(['error' => 'This record cannot be deleted.', 'code' => 'invalid_argument'], 403);
    $t = doc_put($coll, $id, [], $u['id'], true);
    audit('delete', $coll, $id, substr(json_encode($stored, JSON_UNESCAPED_UNICODE), 0, 900));
    json_out(['ok' => true, 'at' => $t]);
}
if ($op === 'update') {
    if ($stored === null) json_out(['error' => 'That record no longer exists.', 'code' => 'invalid_argument'], 404);
    $incoming = deep_merge($stored, $incoming);
}
$data = write_prepare($u, $coll, $id, $incoming, $stored);
if (strlen(json_encode($data)) > 250000) json_out(['error' => 'Record too large', 'code' => 'invalid_argument'], 413);
$t = doc_put($coll, $id, $data, $u['id']);
audit($stored === null ? 'create' : 'update', $coll, $id, $op);
json_out(['ok' => true, 'at' => $t, 'data' => $coll === 'signoffs' ? $data : null]);
