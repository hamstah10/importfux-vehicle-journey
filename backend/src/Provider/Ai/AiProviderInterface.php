<?php

declare(strict_types=1);

namespace App\Provider\Ai;

interface AiProviderInterface
{
    public function isConfigured(): bool;

    /**
     * @param list<array{role: string, content: string}> $messages
     * @param array<mixed> $context explicitly selected by the user in the frontend
     * @return array{message: array{content: string}, sources: list<array{title: string, url: string}>, uncertainty: string, missingInfo: list<string>, drafts: list<array{type: string, data: array<string, string|int|float|null>}>}
     */
    public function chat(string $template, array $messages, array $context): array;
}
