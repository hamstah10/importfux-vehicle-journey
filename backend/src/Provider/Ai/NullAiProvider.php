<?php

declare(strict_types=1);

namespace App\Provider\Ai;

use App\Provider\ProviderException;

/** Used when AI_PROVIDER=none. Never fabricates answers. */
final class NullAiProvider implements AiProviderInterface
{
    public function isConfigured(): bool { return false; }

    public function chat(string $template, array $messages, array $context): array
    {
        throw new ProviderException('KI-Provider nicht konfiguriert.');
    }
}
