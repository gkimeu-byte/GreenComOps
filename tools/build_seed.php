<?php
/** Builds public_html/_gc/seed.json from the data exported out of the claude.ai version (tools/export). */
$exp = __DIR__ . '/export';
$docs = [];
foreach (glob($exp . '/*', GLOB_ONLYDIR) as $dir) {
    $coll = basename($dir);
    foreach (glob($dir . '/*.json') as $f) {
        $data = json_decode(file_get_contents($f), true);
        if (!is_array($data)) continue;
        $id = basename($f, '.json');
        if ($coll === 'config') { unset($data['staff']); }
        $docs[] = ['c' => $coll, 'id' => $id, 'data' => $data];
    }
}
// Staff with a company email become user accounts. George (Bid Manager) is the first system administrator.
$cfg = json_decode(file_get_contents($exp . '/config/main.json'), true) ?: [];
$users = [];
foreach (($cfg['staff'] ?? []) as $s) {
    if (empty($s['email'])) continue;
    $users[] = ['email' => strtolower($s['email']), 'name' => $s['name'], 'role' => $s['role'] ?? '', 'level' => (int)($s['level'] ?? 0), 'sysadmin' => strtolower($s['email']) === 'gkimeu@greencom.co.ke' ? 1 : 0];
}
$out = ['generated' => gmdate('c'), 'source' => 'claude.ai Control Centre export', 'users' => $users, 'docs' => $docs];
file_put_contents(__DIR__ . '/../public_html/_gc/seed.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
echo count($docs) . " documents, " . count($users) . " users\n";
