<?php
/**
 * Server-side access rules. The browser only hides what a role should not see;
 * these rules decide what actually leaves the server and what may be changed.
 */
declare(strict_types=1);

const PRICE_FIELDS = ['price', 'cost', 'competitorEstimate', 'priceAssumptions', 'paymentPlan', 'priceLink'];

function valid_path(string $coll, string $id): bool {
    return in_array($coll, COLLECTIONS, true) && (bool)preg_match('/^[A-Za-z0-9_\-.~:@+]{1,200}$/', $id);
}

/** May this user see a tender's pricing? Director/MD/Finance/Bid Manager always; Associates only on bids they work on. */
function can_see_price(array $u, ?array $tender): bool {
    if (is_money($u) || in_array($u['role'], PRICE_ROLES, true)) return true;
    if (in_array($u['role'], ['Senior Associate', 'Junior Associate'], true) && $tender) {
        $team = $tender['bid']['team'] ?? [];
        return in_array($u['name'], [$team['senior'] ?? null, $team['junior'] ?? null], true);
    }
    return false;
}
function strip_price(array $t): array {
    if (isset($t['bid']) && is_array($t['bid'])) foreach (PRICE_FIELDS as $f) unset($t['bid'][$f]);
    return $t;
}

/** Returns the data this user may read for one document, or null when it must not be sent. */
function read_filter(array $u, string $coll, string $id, array $data, array &$tenderCache): ?array {
    switch ($coll) {
        case 'secure': case 'deals': case 'invoices': case 'payouts':
            return is_money($u) ? $data : null;
        case 'mycomm':
            return (is_money($u) || $id === uid_str($u)) ? $data : null;
        case 'people':
            return null;
        case 'config':
            if ($id !== 'main') return null;
            foreach (COMM_KEYS as $k) unset($data[$k]);
            $data['staff'] = staff_roster();
            return $data;
        case 'tenders':
            return can_see_price($u, $data) ? $data : strip_price($data);
        case 'biditems':
            if (($data['kind'] ?? '') === 'cost') {
                $tid = (string)($data['tender'] ?? '');
                if (!array_key_exists($tid, $tenderCache)) $tenderCache[$tid] = doc_get('tenders', $tid);
                return can_see_price($u, $tenderCache[$tid]) ? $data : null;
            }
            return $data;
        default:
            return $data;
    }
}

/** null = allowed; otherwise the reason it is refused. */
function write_denied(array $u, string $coll, string $id, ?array $incoming, ?array $stored): ?string {
    switch ($coll) {
        case 'config': return ($id === 'main' && (is_exec($u) || is_sysadmin($u))) ? null : 'Only the Director or a system administrator can change settings.';
        case 'secure': return is_exec($u) ? null : 'Only the Director or MD/CEO can change commission rules.';
        case 'deals': case 'invoices': case 'payouts': case 'checkins': case 'mycomm':
            return is_money($u) ? null : 'This record is managed by the Director, MD/CEO or Finance.';
        case 'signoffs': return $id === uid_str($u) ? null : 'You can only record your own sign-offs.';
        case 'biditems':
            $kind = $incoming['kind'] ?? $stored['kind'] ?? '';
            if ($kind === 'cost') { $t = doc_get('tenders', (string)($incoming['tender'] ?? $stored['tender'] ?? '')); if (!can_see_price($u, $t)) return 'Pricing is limited to the bid team.'; }
            return null;
        default: return null;
    }
}

/** Last-minute server adjustments before a write is stored. */
function write_prepare(array $u, string $coll, string $id, array $data, ?array $stored): array {
    if ($coll === 'config') { unset($data['staff']); foreach (COMM_KEYS as $k) unset($data[$k]); }
    if ($coll === 'tenders' && $stored && !can_see_price($u, $stored)) {
        // People who cannot see the price must never be able to erase or change it.
        $data['bid'] = is_array($data['bid'] ?? null) ? $data['bid'] : [];
        foreach (PRICE_FIELDS as $f) { unset($data['bid'][$f]); if (isset($stored['bid'][$f])) $data['bid'][$f] = $stored['bid'][$f]; }
    }
    if ($coll === 'signoffs') {
        // Stamp every new or changed sign-off with the server's clock.
        $t = gmdate('Y-m-d\TH:i:s\Z');
        foreach ($data as $k => $v) {
            if (!is_array($v)) { unset($data[$k]); continue; }
            $old = $stored[$k] ?? null; $cmp = $v; unset($cmp['at']); $oc = is_array($old) ? $old : []; unset($oc['at']);
            $data[$k]['at'] = ($old && $cmp == $oc) ? ($old['at'] ?? $t) : $t;
        }
    }
    return $data;
}

/** Recursive merge used by "update": objects merge, everything else replaces. */
function deep_merge(array $base, array $patch): array {
    foreach ($patch as $k => $v) {
        if (is_array($v) && !array_is_list($v) && isset($base[$k]) && is_array($base[$k]) && !array_is_list($base[$k])) $base[$k] = deep_merge($base[$k], $v);
        else $base[$k] = $v;
    }
    return $base;
}
