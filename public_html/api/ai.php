<?php
/** POST {input, tier} — ask Claude for one of the app's smart features. Off until an administrator enables it. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
$u = api_user();
api_write_guard();
session_write_close();
if (!ai_enabled()) json_out(['error' => 'AI features are turned off.', 'code' => 'not_granted'], 403);

$limit = (int)setting('ai_hourly_limit', 40);
$used = (int)q('SELECT COUNT(*) AS n FROM ai_calls WHERE user_id = ? AND at > ?', [$u['id'], now_ms() - 3600_000])->fetch()['n'];
if ($used >= $limit) json_out(['error' => 'You have reached the hourly limit for AI requests.', 'code' => 'rate_limited'], 429);

$b = body_json();
$input = $b['input'] ?? '';
if (!(is_string($input) && trim($input) !== '') && !is_array($input)) json_out(['error' => 'Nothing to ask.', 'code' => 'invalid_request'], 400);
$size = strlen(is_string($input) ? $input : json_encode($input));
if ($size > 262144) json_out(['error' => 'Too much text for one request.', 'code' => 'prompt_too_large'], 413);
$tier = in_array($b['tier'] ?? '', ['quick', 'default', 'complex'], true) ? $b['tier'] : 'default';

require GC_DIR . '/ai.php';
@set_time_limit(600);
try {
    $r = claude_answer($input, $tier);
    q('INSERT INTO ai_calls (user_id, at, ok) VALUES (?,?,1)', [$u['id'], now_ms()]);
    json_out($r);
} catch (RuntimeException $e) {
    q('INSERT INTO ai_calls (user_id, at, ok) VALUES (?,?,0)', [$u['id'], now_ms()]);
    $code = $e->getMessage();
    json_out(['error' => 'Claude could not answer.', 'code' => $code], $code === 'rate_limited' ? 429 : 502);
} catch (Throwable $e) {
    error_log('GC AI error: ' . $e->getMessage());
    json_out(['error' => 'Claude could not answer.', 'code' => 'upstream_error'], 502);
}
