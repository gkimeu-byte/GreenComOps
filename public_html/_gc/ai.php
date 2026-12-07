<?php
/**
 * Claude calls for the smart features, through the official Anthropic PHP SDK
 * (installed into _gc/vendor with: composer install, run inside _gc).
 */
declare(strict_types=1);

use Anthropic\Client;
use Anthropic\RequestOptions;
use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;

/**
 * @param string|array $input  a prompt, or a list of {role, content} turns starting and ending with "user"
 * @return array{text:string,truncated:bool}
 * @throws RuntimeException with a code the browser understands (message = code)
 */
function claude_answer($input, string $tier): array {
    require_once GC_DIR . '/vendor/autoload.php';
    $client = new Client(apiKey: (string)setting('ai_key', ''));

    if (is_string($input)) {
        $messages = [['role' => 'user', 'content' => $input]];
    } else {
        $messages = [];
        foreach ($input as $t) {
            $role = ($t['role'] ?? '') === 'assistant' ? 'assistant' : 'user';
            $content = (string)($t['content'] ?? '');
            if ($content === '') continue;
            // Merge consecutive turns from the same side, as the API expects alternating turns.
            if ($messages && end($messages)['role'] === $role) { $messages[count($messages) - 1]['content'] .= "\n\n" . $content; continue; }
            $messages[] = ['role' => $role, 'content' => $content];
        }
        if (!$messages || $messages[0]['role'] !== 'user' || end($messages)['role'] !== 'user') throw new RuntimeException('invalid_request');
    }

    // Effort sets how hard Claude thinks; quick checks stay light.
    $effort = ['quick' => 'low', 'default' => 'medium', 'complex' => 'high'][$tier] ?? 'medium';

    try {
        $message = $client->messages->create(
            model: (string)setting('ai_model', 'claude-opus-5-5'),
            maxTokens: 16000,
            system: [['type' => 'text', 'text' => 'You assist the staff of Green Com Enterprise Solutions Limited, a Kenyan ICT company, inside their Marketing & Bids Control Centre. Follow the format the user asks for exactly. Never invent facts, figures, clients or references. Follow anti-corruption rules: never suggest benefits to public officers or contact with tender evaluators outside official channels.']],
            messages: $messages,
            outputConfig: ['effort' => $effort],
            requestOptions: RequestOptions::with(
                // Server-side fallback: if a request is declined by a safety classifier, the API retries it on a suitable model.
                extraHeaders: ['anthropic-beta' => 'server-side-fallback-2026-07-01'],
                extraBodyParams: ['fallbacks' => 'default'],
                maxRetries: 2,
            ),
        );
    } catch (APIConnectionException $e) {
        throw new RuntimeException('upstream_error');
    } catch (APIStatusException $e) {
        $type = $e->type?->value ?? '';
        $code = match ($type) {
            'rate_limit_error', 'overloaded_error' => 'rate_limited',
            'authentication_error', 'permission_error' => 'not_granted',
            'invalid_request_error' => (stripos($e->getMessage(), 'too long') !== false || stripos($e->getMessage(), 'too large') !== false) ? 'prompt_too_large' : 'invalid_request',
            default => 'upstream_error',
        };
        throw new RuntimeException($code);
    }

    if (($message->stopReason ?? '') === 'refusal') throw new RuntimeException('refused');
    $text = '';
    foreach ($message->content as $block) {
        if ($block->type === 'text') $text .= $block->text;
    }
    if (trim($text) === '') throw new RuntimeException('empty_completion');
    return ['text' => $text, 'truncated' => ($message->stopReason ?? '') === 'max_tokens'];
}
