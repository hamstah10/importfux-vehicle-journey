<?php

declare(strict_types=1);

namespace App\Provider;

use App\Provider\Ai\AiProviderInterface;
use App\Provider\Ai\NullAiProvider;
use App\Provider\Ai\OpenAiCompatibleAiProvider;
use App\Provider\Vin\HttpJsonVinProvider;
use App\Provider\Vin\NhtsaVinProvider;
use App\Provider\Vin\NullVinProvider;
use App\Provider\Vin\VinProviderInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/** Selects provider adapters from server env. Secrets come only from env (.env.local / real env), never from the repo. */
final class ProviderFactory
{
    public function __construct(
        private readonly HttpClientInterface $http,
        #[Autowire('%env(AI_PROVIDER)%')] private readonly string $aiProvider,
        #[Autowire('%env(AI_API_BASE_URL)%')] private readonly string $aiBaseUrl,
        #[Autowire('%env(AI_API_KEY)%')] private readonly string $aiKey,
        #[Autowire('%env(AI_MODEL)%')] private readonly string $aiModel,
        #[Autowire('%env(VIN_PROVIDER)%')] private readonly string $vinProvider,
        #[Autowire('%env(VIN_API_BASE_URL)%')] private readonly string $vinBaseUrl,
        #[Autowire('%env(VIN_API_KEY)%')] private readonly string $vinKey,
    ) {}

    public function ai(): AiProviderInterface
    {
        return match ($this->aiProvider) {
            'openai_compatible' => new OpenAiCompatibleAiProvider($this->http, $this->aiBaseUrl, $this->aiKey, $this->aiModel),
            default => new NullAiProvider(),
        };
    }

    public function vin(): VinProviderInterface
    {
        return match ($this->vinProvider) {
            'nhtsa_vpic' => new NhtsaVinProvider($this->http),
            'http_json' => new HttpJsonVinProvider($this->http, $this->vinBaseUrl, $this->vinKey),
            default => new NullVinProvider(),
        };
    }
}
