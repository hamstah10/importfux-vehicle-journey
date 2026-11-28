<?php

declare(strict_types=1);

namespace App\Provider\Vin;

use App\Provider\ProviderException;

final class NullVinProvider implements VinProviderInterface
{
    public function isConfigured(): bool { return false; }

    public function decode(string $vin): array { throw new ProviderException('VIN-Provider nicht konfiguriert.'); }
}
