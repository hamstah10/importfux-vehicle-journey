<?php

declare(strict_types=1);

namespace App\Controller;

use App\Provider\Ai\AiProviderInterface;
use App\Provider\Vin\VinProviderInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

final class HealthController
{
    /** Public; exposes only whether providers are configured, never secrets or data. */
    #[Route('/api/health', name: 'api_health', methods: ['GET'])]
    public function __invoke(AiProviderInterface $ai, VinProviderInterface $vin): JsonResponse
    {
        return new JsonResponse(['status' => 'ok', 'version' => '1.0.0', 'services' => ['ai' => $ai->isConfigured(), 'vin' => $vin->isConfigured()]], 200, ['Cache-Control' => 'no-store']);
    }
}
