<?php
/**
 * Standard Operating Procedures: the issued text lives in sop_<key>.php; once the Director edits an SOP,
 * the current version lives in the docs table (coll "sops") and every earlier version in coll "sophist".
 * Neither collection is in COLLECTIONS, so the general sync/write API can never read or change them.
 */
declare(strict_types=1);

const SOP_KEYS = ['marketing' => 'Marketing Department', 'bidding' => 'Bidding Department'];

function sop_key(?string $k): string { return array_key_exists((string)$k, SOP_KEYS) ? (string)$k : 'bidding'; }

/** May this person change SOPs? Only the Director. */
function sop_can_edit(?array $u): bool { return $u !== null && ($u['role'] ?? '') === 'Director'; }

/** The issued (file) version, in the stored shape. */
function sop_file(string $key): array {
    $d = require GC_DIR . '/sop_' . $key . '.php';
    return [
        'title' => (string)$d['title'], 'subtitle' => (string)$d['subtitle'], 'meta' => array_values(array_map('strval', $d['meta'])),
        'sections' => array_map(fn($s) => ['id' => (string)$s[0], 'title' => (string)$s[1], 'html' => (string)$s[2]], $d['sections']),
        'version' => 1, 'updatedAt' => 0, 'updatedBy' => '', 'note' => 'Issued version', 'source' => 'issued',
    ];
}

/** Current version: the Director's edited copy if there is one, otherwise the issued text. */
function sop_load(string $key): array {
    if (installed()) {
        try { $d = doc_get('sops', $key); if (is_array($d) && !empty($d['sections'])) return $d + ['source' => 'edited']; } catch (Throwable $e) { /* fall back to file */ }
    }
    return sop_file($key);
}

/* ---------------- HTML clean-up: only simple document markup survives ---------------- */
const SOP_TAGS = ['p', 'h3', 'h4', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'u', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'span', 'a', 'blockquote', 'hr', 'sub', 'sup'];
const SOP_CLASSES = ['box', 'o', 'tbl'];

function sop_clean_class(string $c): string { return implode(' ', array_intersect(preg_split('/\s+/', trim($c)) ?: [], SOP_CLASSES)); }
function sop_clean_href(string $h): string {
    $h = trim($h);
    return preg_match('~^(https://|mailto:|#)~i', $h) ? $h : '';
}

function sop_sanitize(string $html): string {
    $html = trim($html);
    if ($html === '') return '';
    if (strlen($html) > 300000) $html = substr($html, 0, 300000);
    if (!class_exists('DOMDocument')) {
        // No DOM extension: keep the allowed tags and drop every attribute.
        $s = strip_tags($html, '<' . implode('><', SOP_TAGS) . '>');
        return (string)preg_replace('/<([a-z0-9]+)\b[^>]*>/i', '<$1>', $s);
    }
    $doc = new DOMDocument('1.0', 'UTF-8');
    $prev = libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?><div id="gc-root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET);
    libxml_clear_errors(); libxml_use_internal_errors($prev);
    $root = $doc->getElementById('gc-root');
    if (!$root) return '';
    sop_clean_node($root);
    $out = '';
    foreach (iterator_to_array($root->childNodes) as $n) $out .= $doc->saveHTML($n);
    return trim($out);
}

function sop_clean_node(DOMNode $node): void {
    foreach (iterator_to_array($node->childNodes) as $child) {
        if ($child instanceof DOMText) continue;
        if (!$child instanceof DOMElement) { $node->removeChild($child); continue; } // comments, processing instructions
        $tag = strtolower($child->tagName);
        if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'svg', 'math', 'img', 'video', 'audio', 'link', 'meta'], true)) { $node->removeChild($child); continue; }
        sop_clean_node($child);
        if (!in_array($tag, SOP_TAGS, true)) {
            // Unknown wrapper (font, section, h1, ...): keep its contents, drop the tag. Headings become h3.
            if (in_array($tag, ['h1', 'h2', 'h5', 'h6'], true)) {
                $h = $node->ownerDocument->createElement('h3');
                while ($child->firstChild) $h->appendChild($child->firstChild);
                $node->replaceChild($h, $child);
            } else {
                while ($child->firstChild) $node->insertBefore($child->firstChild, $child);
                $node->removeChild($child);
            }
            continue;
        }
        $keep = [];
        if ($child->hasAttribute('class')) { $c = sop_clean_class($child->getAttribute('class')); if ($c !== '') $keep['class'] = $c; }
        if ($tag === 'a' && $child->hasAttribute('href')) { $hr = sop_clean_href($child->getAttribute('href')); if ($hr !== '') $keep['href'] = $hr; }
        if (in_array($tag, ['td', 'th'], true)) foreach (['colspan', 'rowspan'] as $a) if ($child->hasAttribute($a)) { $v = (int)$child->getAttribute($a); if ($v > 1 && $v < 20) $keep[$a] = (string)$v; }
        foreach (iterator_to_array($child->attributes) as $attr) $child->removeAttribute($attr->name);
        foreach ($keep as $k => $v) $child->setAttribute($k, $v);
        if ($tag === 'a' && isset($keep['href']) && str_starts_with($keep['href'], 'https://')) { $child->setAttribute('rel', 'noopener noreferrer'); $child->setAttribute('target', '_blank'); }
    }
}

function sop_clean_text(string $s, int $max): string { return mb_substr(trim(preg_replace('/\s+/u', ' ', strip_tags($s))), 0, $max); }

/** Validate and clean a document sent by the editor. Returns [doc, error]. */
function sop_clean_doc(array $in): array {
    $title = sop_clean_text((string)($in['title'] ?? ''), 200);
    if ($title === '') return [null, 'The SOP needs a title.'];
    $meta = [];
    foreach ((array)($in['meta'] ?? []) as $m) { $m = sop_clean_text((string)$m, 80); if ($m !== '') $meta[] = $m; }
    $sections = []; $ids = [];
    foreach ((array)($in['sections'] ?? []) as $i => $s) {
        if (!is_array($s)) continue;
        $t = sop_clean_text((string)($s['title'] ?? ''), 200);
        $html = sop_sanitize((string)($s['html'] ?? ''));
        if ($t === '' && trim(strip_tags($html)) === '') continue;
        if ($t === '') return [null, 'Section ' . ($i + 1) . ' needs a heading.'];
        $id = preg_replace('/[^a-z0-9\-]/', '', strtolower((string)($s['id'] ?? '')));
        if ($id === '' || isset($ids[$id])) $id = 's' . substr(bin2hex(random_bytes(4)), 0, 8);
        $ids[$id] = 1;
        $sections[] = ['id' => $id, 'title' => $t, 'html' => $html];
    }
    if (!$sections) return [null, 'The SOP needs at least one section.'];
    if (count($sections) > 120) return [null, 'Too many sections (120 at most).'];
    return [['title' => $title, 'subtitle' => sop_clean_text((string)($in['subtitle'] ?? ''), 400), 'meta' => array_slice($meta, 0, 8), 'sections' => $sections], null];
}

/** Save a new version; the version it replaces goes to the history. */
function sop_save(string $key, array $clean, array $u, string $note, string $source = 'edited'): array {
    $cur = sop_load($key);
    $n = (int)($cur['version'] ?? 1);
    doc_put('sophist', $key . '-v' . $n, $cur, $u['id']);
    $doc = $clean + ['version' => $n + 1, 'updatedAt' => now_ms(), 'updatedBy' => $u['name'], 'note' => sop_clean_text($note, 300) ?: 'Updated', 'source' => $source];
    doc_put('sops', $key, $doc, $u['id']);
    return $doc;
}

function sop_history(string $key): array {
    $rows = q('SELECT id, data, updated_at FROM docs WHERE coll = ? AND id LIKE ? AND deleted = 0', ['sophist', $key . '-v%'])->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $d = json_decode($r['data'], true) ?: [];
        $out[] = ['version' => (int)($d['version'] ?? 0), 'updatedAt' => (int)($d['updatedAt'] ?? 0), 'updatedBy' => (string)($d['updatedBy'] ?? ''), 'note' => (string)($d['note'] ?? ''), 'sections' => count($d['sections'] ?? [])];
    }
    usort($out, fn($a, $b) => $b['version'] <=> $a['version']);
    return $out;
}
