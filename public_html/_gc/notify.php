<?php
/**
 * Notifications, e-mail and deadline reminders.
 *
 *  - Notifications live in the `notifications` table, one row per person per item ("nkey").
 *    kind: action (something waits for you), info (an outcome you should know), reminder (a deadline), escalation.
 *  - Action items are raised by the browser of whoever changed something (it knows the approval rules),
 *    and resolved when the item leaves the person's queue. Each person's own browser also reports their queue,
 *    so the server always knows what is still waiting.
 *  - run_reminders() runs at most once an hour (from cron, or piggy-backed on normal traffic): deadline reminders
 *    computed here from the records, reminders for approvals left waiting, escalation to the Director, then e-mail.
 *  - E-mail goes out through Microsoft 365 (Graph, application permission Mail.Send) or PHP mail(), only on
 *    working days between 07:00 and 19:00 Nairobi time; notifications inside the system appear at once.
 */
declare(strict_types=1);

date_default_timezone_set((string)cfg('timezone', 'Africa/Nairobi'));

const NOTIF_KINDS = ['action', 'info', 'reminder', 'escalation'];

/* ---------------- storage ---------------- */
function notif_ensure(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    if ((int)setting('notif_schema', 0) >= 1) return;
    $ai = is_sqlite() ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $eng = is_sqlite() ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    db()->exec("CREATE TABLE IF NOT EXISTS notifications (
        id $ai, user_id INT NOT NULL, nkey VARCHAR(200) NOT NULL, kind VARCHAR(16) NOT NULL,
        title VARCHAR(200) NOT NULL, body VARCHAR(600) NOT NULL DEFAULT '', link VARCHAR(200) NOT NULL DEFAULT '',
        tender VARCHAR(60) NOT NULL DEFAULT '', actor_id INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL,
        read_at BIGINT NULL, resolved_at BIGINT NULL, email_state VARCHAR(10) NOT NULL DEFAULT 'skip',
        reminded INT NOT NULL DEFAULT 0, last_reminded BIGINT NULL)$eng");
    foreach (['notif_user ON notifications (user_id, resolved_at)', 'notif_key ON notifications (user_id, nkey)', 'notif_mail ON notifications (email_state)'] as $ix) {
        try { db()->exec('CREATE INDEX ' . (is_sqlite() ? 'IF NOT EXISTS ' : '') . $ix); } catch (PDOException $e) { /* already there */ }
    }
    setting_set('notif_schema', 1);
}

function notif_user(int $id): ?array {
    static $cache = [];
    if (!array_key_exists($id, $cache)) {
        $r = q('SELECT id, name, email, role, level, active FROM users WHERE id = ?', [$id])->fetch();
        $cache[$id] = $r ? ['id' => (int)$r['id'], 'name' => $r['name'], 'email' => $r['email'], 'role' => $r['role'], 'level' => (int)$r['level'], 'active' => (int)$r['active']] : null;
    }
    return $cache[$id];
}
/** Active staff: [name => user]. Names are how records refer to people. */
function notif_staff(): array {
    static $s = null;
    if ($s === null) {
        $s = [];
        foreach (q('SELECT id, name, email, role, level FROM users WHERE active = 1')->fetchAll() as $r) $s[$r['name']] = ['id' => (int)$r['id'], 'name' => $r['name'], 'email' => $r['email'], 'role' => $r['role'], 'level' => (int)$r['level']];
    }
    return $s;
}
function notif_ids_for(array $names): array {
    $s = notif_staff(); $out = [];
    foreach ($names as $n) if ($n !== '' && $n !== null && isset($s[$n])) $out[$s[$n]['id']] = true;
    return array_keys($out);
}
function notif_ids_where(callable $test): array { $out = []; foreach (notif_staff() as $u) if ($test($u)) $out[] = $u['id']; return $out; }

function notif_prefs(int $uid): array {
    $p = setting('np:' . $uid, []);
    return ['email_actions' => (bool)($p['email_actions'] ?? true), 'email_reminders' => (bool)($p['email_reminders'] ?? true), 'email_info' => (bool)($p['email_info'] ?? true)];
}

/**
 * Add a notification unless the same open item already exists for that person.
 * Outcomes (info) and reminders with the same key are sent only once.
 */
function notif_add(int $uid, string $key, string $kind, string $title, string $body = '', string $link = '', string $tender = '', int $actor = 0, bool $email = true): ?int {
    notif_ensure();
    $u = notif_user($uid);
    if (!$u || !$u['active'] || !in_array($kind, NOTIF_KINDS, true)) return null;
    $key = mb_substr($key, 0, 200); $title = mb_substr(trim($title), 0, 200); $body = mb_substr(trim($body), 0, 600);
    if ($title === '') return null;
    if (!preg_match('/^#[A-Za-z0-9_\-]*$/', $link)) $link = '';
    if ($kind === 'action') {
        $ex = q('SELECT id FROM notifications WHERE user_id = ? AND nkey = ? AND resolved_at IS NULL', [$uid, $key])->fetch();
        if ($ex) { q('UPDATE notifications SET title = ?, body = ?, link = ? WHERE id = ?', [$title, $body, $link, $ex['id']]); return (int)$ex['id']; }
    } else {
        if (q('SELECT id FROM notifications WHERE user_id = ? AND nkey = ?', [$uid, $key])->fetch()) return null;
    }
    $pref = notif_prefs($uid);
    $want = $kind === 'action' || $kind === 'escalation' ? $pref['email_actions'] : ($kind === 'reminder' ? $pref['email_reminders'] : $pref['email_info']);
    $self = $actor === $uid;
    $state = ($email && $want && !$self && mail_enabled()) ? 'pending' : 'skip';
    q('INSERT INTO notifications (user_id, nkey, kind, title, body, link, tender, actor_id, created_at, read_at, email_state) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [$uid, $key, $kind, $title, $body, $link, mb_substr($tender, 0, 60), $actor, now_ms(), $self ? now_ms() : null, $state]);
    return (int)db()->lastInsertId();
}
function notif_resolve(int $uid, string $key): int {
    notif_ensure();
    return q('UPDATE notifications SET resolved_at = ?, read_at = COALESCE(read_at, ?) WHERE user_id = ? AND nkey = ? AND resolved_at IS NULL', [now_ms(), now_ms(), $uid, mb_substr($key, 0, 200)])->rowCount();
}
function notif_unread(int $uid): array {
    notif_ensure();
    $r = q('SELECT COUNT(*) AS n, MAX(id) AS last FROM notifications WHERE user_id = ? AND read_at IS NULL AND resolved_at IS NULL', [$uid])->fetch();
    $l = q('SELECT MAX(id) AS last FROM notifications WHERE user_id = ?', [$uid])->fetch();
    return ['n' => (int)($r['n'] ?? 0), 'last' => (int)($l['last'] ?? 0)];
}

/* ---------------- e-mail ---------------- */
function mail_method(): string { $m = (string)setting('mail_method', 'off'); return in_array($m, ['graph', 'php', 'off'], true) ? $m : 'off'; }
function mail_enabled(): bool { return mail_method() !== 'off' && filter_var((string)setting('mail_from', ''), FILTER_VALIDATE_EMAIL); }
function site_link(string $path = ''): string {
    $base = (string)cfg('site_url', '');
    if ($base === '' && !empty($_SERVER['HTTP_HOST'])) $base = (is_https() ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'] . rtrim((string)cfg('base_path', '/'), '/');
    return rtrim($base, '/') . '/' . ltrim($path, '/');
}
function http_post(string $url, $body, array $headers): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    return [$code, $res === false ? $err : (string)$res];
}
function graph_token(): string {
    $c = setting('graph_tok', []);
    if (!empty($c['t']) && ($c['exp'] ?? 0) > time() + 120) return $c['t'];
    [$code, $res] = http_post('https://login.microsoftonline.com/' . rawurlencode((string)cfg('microsoft.tenant_id', '')) . '/oauth2/v2.0/token',
        http_build_query(['client_id' => cfg('microsoft.client_id'), 'client_secret' => cfg('microsoft.client_secret'), 'grant_type' => 'client_credentials', 'scope' => 'https://graph.microsoft.com/.default']),
        ['Content-Type: application/x-www-form-urlencoded']);
    $j = json_decode($res, true);
    if ($code !== 200 || empty($j['access_token'])) throw new RuntimeException('Microsoft 365 refused the mail token (' . $code . '): ' . mb_substr((string)($j['error_description'] ?? $res), 0, 200));
    setting_set('graph_tok', ['t' => $j['access_token'], 'exp' => time() + (int)($j['expires_in'] ?? 3000)]);
    return $j['access_token'];
}
/** Send one message. Throws on failure. */
function mail_send(string $to, string $subject, string $html, string $text): void {
    $from = (string)setting('mail_from', '');
    if (mail_method() === 'graph') {
        $msg = ['message' => ['subject' => $subject, 'body' => ['contentType' => 'HTML', 'content' => $html], 'toRecipients' => [['emailAddress' => ['address' => $to]]]], 'saveToSentItems' => false];
        [$code, $res] = http_post('https://graph.microsoft.com/v1.0/users/' . rawurlencode($from) . '/sendMail', json_encode($msg), ['Authorization: Bearer ' . graph_token(), 'Content-Type: application/json']);
        if ($code !== 202) throw new RuntimeException('Microsoft 365 did not send the e-mail (' . $code . '): ' . mb_substr($res, 0, 200));
        return;
    }
    if (mail_method() === 'php') {
        $b = 'gc' . bin2hex(random_bytes(8));
        $headers = "From: Green Com Control Centre <$from>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"$b\"";
        $body = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n$text\r\n--$b\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n$html\r\n--$b--";
        if (!mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers, '-f' . $from)) throw new RuntimeException('The server mail program refused the message.');
        return;
    }
    throw new RuntimeException('E-mail is switched off.');
}
function mail_layout(string $name, array $items, bool $reminder): array {
    $rows = ''; $text = "Hello $name,\n\n";
    foreach ($items as $n) {
        $url = site_link('app/' . ($n['link'] ?: ''));
        $tag = ['action' => 'Needs your action', 'info' => 'For your information', 'reminder' => 'Deadline reminder', 'escalation' => 'Escalation'][$n['kind']] ?? '';
        $col = $n['kind'] === 'info' ? '#1e6041' : '#f06725';
        $rows .= '<tr><td style="padding:14px 0;border-bottom:1px solid #e4ebe7"><div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' . $col . ';font-weight:600">' . h(($n['reminded'] ?? 0) > 0 ? 'Reminder · ' . $tag : $tag) . '</div>'
            . '<div style="font-size:16px;font-weight:600;color:#13241b;margin:4px 0">' . h($n['title']) . '</div>'
            . ($n['body'] !== '' ? '<div style="font-size:14px;color:#5a6b62">' . h($n['body']) . '</div>' : '')
            . '<a href="' . h($url) . '" style="display:inline-block;margin-top:10px;background:#f06725;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:8px 16px;border-radius:99px">Open in the Control Centre</a></td></tr>';
        $text .= "- " . $n['title'] . ($n['body'] !== '' ? ": " . $n['body'] : '') . "\n  $url\n";
    }
    $html = '<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Segoe UI,Arial,sans-serif">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border:1px solid #e4ebe7;border-radius:14px;overflow:hidden">'
        . '<tr><td style="background:#1e6041;color:#fff;padding:16px 24px;font-size:15px;font-weight:600">Green Com · Marketing &amp; Bids Control Centre<div style="height:3px;width:40px;background:#f06725;margin-top:8px;border-radius:2px"></div></td></tr>'
        . '<tr><td style="padding:20px 24px"><p style="font-size:15px;color:#13241b;margin:0 0 6px">Hello ' . h($name) . ',</p><p style="font-size:14px;color:#5a6b62;margin:0">' . ($reminder ? 'These items are still waiting:' : 'New in the Control Centre:') . '</p>'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' . $rows . '</table>'
        . '<p style="font-size:12px;color:#8a9a92;margin:18px 0 0">You receive this because of your role in the Green Com Control Centre. To change which e-mails you get, open the bell at the top of the Control Centre and choose E-mail settings.</p></td></tr></table></td></tr></table></body></html>';
    return [$html, $text . "\nGreen Com Control Centre"];
}
function mail_hours_ok(): bool { $d = (int)date('N'); $h = (int)date('G'); return $d <= 5 && $h >= 7 && $h < 19; }

/** Send waiting e-mails, one combined message per person. Returns [sent, failed]. */
function notif_flush_emails(bool $ignoreHours = false, int $limitPeople = 40): array {
    notif_ensure();
    if (!mail_enabled()) { q("UPDATE notifications SET email_state = 'skip' WHERE email_state = 'pending'"); return [0, 0]; }
    if (!$ignoreHours && !mail_hours_ok()) return [0, 0];
    $rows = q("SELECT * FROM notifications WHERE email_state = 'pending' ORDER BY user_id, id LIMIT 500")->fetchAll();
    $by = [];
    foreach ($rows as $r) $by[(int)$r['user_id']][] = $r;
    $sent = 0; $failed = 0;
    foreach (array_slice($by, 0, $limitPeople, true) as $uid => $items) {
        $u = notif_user($uid);
        $ids = array_map(fn($r) => (int)$r['id'], $items);
        $in = implode(',', $ids);
        // Items resolved or read in the meantime need no e-mail.
        $items = array_values(array_filter($items, fn($r) => $r['resolved_at'] === null));
        if (!$u || !$items) { q("UPDATE notifications SET email_state = 'skip' WHERE id IN ($in)"); continue; }
        $reminder = (bool)array_filter($items, fn($r) => (int)$r['reminded'] > 0);
        $subject = count($items) === 1 ? (($reminder ? 'Reminder: ' : '') . $items[0]['title']) : (count($items) . ($reminder ? ' items still waiting' : ' new items') . ' in the Green Com Control Centre');
        [$html, $text] = mail_layout($u['name'], $items, $reminder);
        try { mail_send($u['email'], $subject, $html, $text); q("UPDATE notifications SET email_state = 'sent' WHERE id IN ($in)"); $sent++; }
        catch (Throwable $e) { q("UPDATE notifications SET email_state = 'failed' WHERE id IN ($in)"); $failed++; setting_set('mail_last_error', ['at' => now_ms(), 'msg' => mb_substr($e->getMessage(), 0, 300)]); }
    }
    if ($sent) setting_set('mail_last_ok', now_ms());
    return [$sent, $failed];
}

/* ---------------- deadline reminders computed from the records ---------------- */
function rem_docs(string $coll): array {
    $out = [];
    foreach (q('SELECT id, data FROM docs WHERE coll = ? AND deleted = 0', [$coll])->fetchAll() as $r) { $d = json_decode($r['data'], true); if (is_array($d)) $out[$r['id']] = $d; }
    return $out;
}
function rem_days(string $from, string $to): ?int {
    $a = strtotime(substr($from, 0, 10)); $b = strtotime(substr($to, 0, 10));
    return ($a === false || $b === false) ? null : (int)round(($b - $a) / 86400);
}
function rem_date_add(string $d, int $n): string { return date('Y-m-d', strtotime(substr($d, 0, 10) . " $n days")); }
function rem_fd(string $d): string { $t = strtotime(substr($d, 0, 10)); return $t ? date('j M Y', $t) : $d; }

/** Latest sign-off for a key across everyone's sign-off record: [entry, signer name]. */
function rem_signoff_index(array $signoffs): array {
    $staffById = [];
    foreach (notif_staff() as $s) $staffById['u' . $s['id']] = $s;
    $idx = [];
    foreach ($signoffs as $uid => $doc) {
        foreach ($doc as $k => $e) {
            if (!is_array($e)) continue;
            $e['_by'] = $staffById[$uid] ?? null;
            if (!isset($idx[$k]) || strcmp((string)($e['at'] ?? ''), (string)($idx[$k]['at'] ?? '')) > 0) $idx[$k] = $e;
        }
    }
    return $idx;
}

function rem_tender_reminders(array $c, array $staff, array $so, string $today): int {
    $n = 0;
    $tenders = rem_docs('tenders');
    $acts = [];
    foreach (rem_docs('biditems') as $id => $x) if (($x['kind'] ?? '') === 'act' && !empty($x['nextAction']) && empty($x['done'])) $acts[(string)($x['tender'] ?? '')][] = ['id' => $id, 'text' => $x['nextAction'], 'due' => (string)($x['due'] ?? '')];
    $bms = array_values(array_filter($staff, fn($s) => $s['role'] === 'Bid Manager'));
    $dirs = notif_ids_where(fn($u) => $u['level'] >= 2);
    foreach ($tenders as $tid => $t) {
        $b = is_array($t['bid'] ?? null) ? $t['bid'] : [];
        $team = is_array($b['team'] ?? null) ? $b['team'] : [];
        $bm = (string)($team['bm'] ?? ($bms[0]['name'] ?? ''));
        $bidTeam = notif_ids_for([$bm, $team['senior'] ?? '', $team['junior'] ?? '']);
        $all = array_values(array_unique(array_merge($bidTeam, notif_ids_for([(string)($t['lead'] ?? '')]))));
        $dec = $so['dec:' . $tid] ?? null;
        $noBid = $dec && ($dec['v'] ?? '') === 'No-Bid';
        $bidDecided = $dec && in_array($dec['v'] ?? '', ['Bid', 'Bid with conditions'], true);
        $label = trim(($t['institution'] ?? '') . ' · ' . ($t['project'] ?? $t['title'] ?? ''), ' ·');
        $link = '#tender-' . $tid;
        $closed = !empty($b['result']);
        if ($closed || $noBid) continue;
        $close = (string)($t['closeDate'] ?? '');
        if ($close !== '' && empty($b['submittedAt'])) {
            $dd = rem_days($today, $close);
            if ($dd !== null && $dd >= 0 && $dd <= 7) {
                $band = $dd === 0 ? 0 : ($dd <= 1 ? 1 : ($dd <= 3 ? 3 : 7));
                $title = $dd === 0 ? "Tender closes today: $tid" : "Tender closes in $dd day" . ($dd === 1 ? '' : 's') . ": $tid";
                $submitBy = date('j M Y H:i', strtotime($close) - (int)($c['submitBufferH'] ?? 48) * 3600);
                $to = $all;
                if ($band <= 1 && $bidDecided) $to = array_values(array_unique(array_merge($to, $dirs)));
                foreach ($to as $uid) if (notif_add($uid, "dl:$tid:close:$band", 'reminder', $title, "$label. Not submitted yet. SOP-10: submit by $submitBy (" . (int)($c['submitBufferH'] ?? 48) . " hours before closing).", $link, $tid)) $n++;
                $sb = date('Y-m-d', strtotime($close) - (int)($c['submitBufferH'] ?? 48) * 3600);
                if ($sb === $today && $bidDecided) foreach ($bidTeam as $uid) if (notif_add($uid, "dl:$tid:submitby", 'reminder', "Submit today: $tid", "$label. Today is the last day to submit under the " . (int)($c['submitBufferH'] ?? 48) . "-hour rule.", $link, $tid)) $n++;
            }
        }
        $clar = (string)($t['clarDeadline'] ?? '');
        if ($clar !== '' && empty($b['submittedAt']) && ($bidDecided || !$dec)) {
            $sendBy = rem_date_add($clar, -(int)($c['clarBufferDays'] ?? 3));
            $dd = rem_days($today, $sendBy);
            if ($dd !== null && $dd >= 0 && $dd <= 2) foreach ($bidTeam as $uid) if (notif_add($uid, "dl:$tid:clar:" . ($dd === 0 ? 0 : 2), 'reminder', "Send clarification questions: $tid", "$label. Send questions by " . rem_fd($sendBy) . "; the client's deadline is " . rem_fd($clar) . '.', $link, $tid)) $n++;
        }
        $na = $acts[$tid] ?? [];
        if (!empty($t['nextAction'])) $na[] = ['id' => 'main', 'text' => $t['nextAction'], 'due' => (string)($t['nextDue'] ?? '')];
        foreach ($na as $a) {
            if ($a['due'] === '') continue;
            $dd = rem_days($today, $a['due']);
            if ($dd === 0 || $dd === -1) {
                $h = substr(md5($a['id'] . $a['text'] . $a['due']), 0, 8);
                foreach ($all as $uid) if (notif_add($uid, "dl:$tid:na:$h:" . ($dd === 0 ? 'due' : 'late'), 'reminder', ($dd === 0 ? 'Next action due today: ' : 'Next action overdue: ') . $tid, $a['text'] . " · $label", $link, $tid)) $n++;
            }
        }
        if (!empty($b['submittedAt']) && !empty($b['validityDays'])) {
            $exp = rem_date_add((string)$b['submittedAt'], (int)$b['validityDays']);
            $dd = rem_days($today, $exp);
            $alert = (int)($c['validityAlertDays'] ?? 14);
            if ($dd !== null && $dd >= 0 && $dd <= $alert) {
                $band = $dd <= 1 ? 1 : ($dd <= 7 ? 7 : $alert);
                foreach (array_unique(array_merge(notif_ids_for([$bm]), $dirs)) as $uid) if (notif_add($uid, "dl:$tid:valid:$band", 'reminder', "Bid validity ends " . rem_fd($exp) . ": $tid", "$label. No result yet: request an extension from the client if needed (SOP-11).", $link, $tid)) $n++;
            }
        }
    }
    return $n;
}

function rem_other_reminders(array $c, array $staff, array $so, string $today): int {
    $n = 0;
    $fin = notif_ids_where(fn($u) => $u['role'] === 'Finance');
    $dirs = notif_ids_where(fn($u) => $u['level'] >= 2);
    $bmIds = notif_ids_where(fn($u) => $u['role'] === 'Bid Manager');
    // Marketing fees paid but not retired.
    foreach (rem_docs('fees') as $fid => $f) {
        $p = $so["fee:$fid:pay"] ?? null;
        if (!$p && !empty($f['sample'])) $p = ['paid' => $f['paid'] ?? 0, 'retired' => $f['retired'] ?? 0, 'paidDate' => $f['paidDate'] ?? ''];
        if (!$p || (float)($p['paid'] ?? 0) <= 0 || (float)($p['retired'] ?? 0) >= (float)$p['paid'] || empty($p['paidDate'])) continue;
        $over = rem_days((string)$p['paidDate'], $today) - (int)($c['retireDays'] ?? 7);
        if ($over < 0) continue;
        $step = intdiv($over, 3);
        $ref = $f['ref'] ?? $fid;
        foreach (notif_ids_for([(string)($f['staff'] ?? '')]) as $uid) if (notif_add($uid, "rem:fee:$fid:retire:$step", 'reminder', "Retire marketing fee $ref", 'Paid ' . rem_fd((string)$p['paidDate']) . '. Submit receipts and return any balance: retirement is due within ' . (int)($c['retireDays'] ?? 7) . ' days (MKT-13).', '#fees', (string)($f['tender'] ?? ''))) $n++;
        if ($step >= 1) foreach ($fin as $uid) if (notif_add($uid, "rem:fee:$fid:retire-fin:$step", 'reminder', "Retirement overdue: fee $ref", ($f['staff'] ?? 'The requester') . " has not retired a fee paid " . rem_fd((string)$p['paidDate']) . '.', '#fees', (string)($f['tender'] ?? ''))) $n++;
    }
    // Meetings: minutes and follow-ups.
    $minChars = (int)($c['minChars'] ?? 120);
    foreach (rem_docs('meetings') as $mid => $m) {
        $staffName = (string)($m['staff'] ?? ''); $date = (string)($m['date'] ?? '');
        $ref = $m['ref'] ?? $mid;
        if ($date !== '') {
            $age = rem_days($date, $today);
            if ($age !== null && $age >= 1 && $age <= 14 && mb_strlen(trim((string)($m['minutes'] ?? ''))) < $minChars) {
                $step = $age >= 3 ? 2 : 1;
                foreach (notif_ids_for([$staffName]) as $uid) if (notif_add($uid, "rem:mtg:$mid:minutes:$step", 'reminder', "Write the minutes for meeting $ref", 'Held ' . rem_fd($date) . ". Minutes are due within 24 hours (MKT-09); the meeting does not count until they are written and reviewed.", '#meetings', (string)($m['tender'] ?? ''))) $n++;
            }
        }
        $fu = (string)($m['followUp'] ?? '');
        if ($fu !== '' && rem_days($today, $fu) === 0) foreach (notif_ids_for([$staffName]) as $uid) if (notif_add($uid, "rem:mtg:$mid:fu:$fu", 'reminder', "Client follow-up due today", "Meeting $ref with " . ($m['contact'] ?? 'the client') . ': ' . ($m['nextStep'] ?? 'agreed next step') . '.', '#meetings', (string)($m['tender'] ?? ''))) $n++;
    }
    // Company documents used in bids.
    foreach (rem_docs('documents') as $did => $d) {
        if (empty($d['expiry'])) continue;
        $dd = rem_days($today, (string)$d['expiry']);
        if ($dd === null || $dd > 30 || $dd < -1) continue;
        $band = $dd < 0 ? -1 : ($dd === 0 ? 0 : ($dd <= 7 ? 7 : 30));
        $title = ($dd < 0 ? 'Company document expired: ' : 'Company document expires ' . rem_fd((string)$d['expiry']) . ': ') . ($d['name'] ?? $did);
        foreach ($bmIds as $uid) if (notif_add($uid, "rem:doc:$did:$band", 'reminder', $title, 'Renew it before it is needed in a bid (SOP-05).', '#documents')) $n++;
    }
    // Performance securities on contracts.
    foreach (rem_docs('deals') as $id => $d) {
        if (empty($d['perfExpiry'])) continue;
        $dd = rem_days($today, (string)$d['perfExpiry']);
        if ($dd === null || $dd > 30 || $dd < 0) continue;
        $band = $dd === 0 ? 0 : ($dd <= 7 ? 7 : 30);
        foreach (array_unique(array_merge($fin, $dirs)) as $uid) if (notif_add($uid, "rem:perf:$id:$band", 'reminder', "Performance security expires " . rem_fd((string)$d['perfExpiry']) . ": $id", 'Renew or extend it with the bank before it lapses.', '#deal-' . $id, (string)($d['tender'] ?? ''))) $n++;
    }
    return $n;
}

/** Re-send approvals that are still waiting, and tell the Director about ones waiting too long. */
function rem_waiting_approvals(bool $ignoreHours = false): array {
    $now = now_ms(); $day = 86400000; $re = 0; $esc = 0;
    $escDays = max(1, (int)setting('approval_escalate_days', 3));
    if (!$ignoreHours && !mail_hours_ok()) return [0, 0];
    $rows = q("SELECT * FROM notifications WHERE kind = 'action' AND resolved_at IS NULL AND created_at < ?", [$now - $day])->fetchAll();
    $dirs = notif_ids_where(fn($u) => $u['level'] >= 2);
    foreach ($rows as $r) {
        $last = (int)($r['last_reminded'] ?? 0) ?: (int)$r['created_at'];
        if ((int)$r['reminded'] < 5 && $now - $last >= $day && notif_prefs((int)$r['user_id'])['email_actions'] && mail_enabled()) {
            q("UPDATE notifications SET reminded = reminded + 1, last_reminded = ?, email_state = 'pending', read_at = NULL WHERE id = ?", [$now, $r['id']]);
            $re++;
        }
        $u = notif_user((int)$r['user_id']);
        if ($u && $u['level'] < 2 && str_starts_with((string)$r['nkey'], 'ap:') && $now - (int)$r['created_at'] >= $escDays * $day) {
            $daysWaiting = intdiv($now - (int)$r['created_at'], $day);
            foreach ($dirs as $d) if (notif_add($d, 'esc:' . $r['id'], 'escalation', 'Waiting ' . $daysWaiting . ' days: ' . $r['title'], 'Assigned to ' . $u['name'] . ($r['body'] !== '' ? ' · ' . $r['body'] : '') . '.', (string)$r['link'], (string)$r['tender'])) $esc++;
        }
    }
    return [$re, $esc];
}

/**
 * The hourly job. Safe to call often: it does real work at most once an hour unless $force.
 * Returns a summary, or null when it was not yet due.
 */
function run_reminders(bool $force = false): ?array {
    if (!installed()) return null;
    notif_ensure();
    $last = (int)setting('rem_last', 0);
    if (!$force && now_ms() - $last < 3600000) return null;
    setting_set('rem_last', now_ms());
    $today = date('Y-m-d');
    $c = array_merge(['submitBufferH' => 48, 'clarBufferDays' => 3, 'validityAlertDays' => 14, 'retireDays' => 7, 'minChars' => 120], doc_get('config', 'main') ?? []);
    $staff = notif_staff();
    $so = rem_signoff_index(rem_docs('signoffs'));
    $sum = ['deadlines' => 0, 'other' => 0, 'reminded' => 0, 'escalated' => 0, 'sent' => 0, 'failed' => 0];
    if (setting('reminders_on', true)) {
        $sum['deadlines'] = rem_tender_reminders($c, $staff, $so, $today);
        $sum['other'] = rem_other_reminders($c, $staff, $so, $today);
        [$sum['reminded'], $sum['escalated']] = rem_waiting_approvals();
    }
    [$sum['sent'], $sum['failed']] = notif_flush_emails();
    // Tidy: resolved or read notifications older than 120 days.
    q('DELETE FROM notifications WHERE created_at < ? AND (resolved_at IS NOT NULL OR read_at IS NOT NULL)', [now_ms() - 120 * 86400000]);
    setting_set('rem_summary', $sum + ['at' => now_ms()]);
    return $sum;
}

/** Run work after the response has gone to the browser (PHP-FPM), so nobody waits for e-mail. */
function after_response(callable $fn): void {
    register_shutdown_function(function () use ($fn) {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        try { $fn(); } catch (Throwable $e) { error_log('Green Com background task: ' . $e->getMessage()); }
    });
}
