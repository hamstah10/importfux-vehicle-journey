<?php

declare(strict_types=1);

namespace App\Provider\Vin;

interface VinProviderInterface
{
    public function isConfigured(): bool;

    /** @return array{vin: string, provider: string, decodedAt: string, fields: array<string, string|int|float|null>} */
    public function decode(string $vin): array;
}
