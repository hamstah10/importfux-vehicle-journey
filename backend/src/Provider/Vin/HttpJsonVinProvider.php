<?php

declare(strict_types=1);

namespace App\Provider\Vin;

use App\Provider\ProviderException;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/** Generic adapter: POST {VIN_API_BASE_URL} {"vin": "..."} with header X-Api-Key; provider must return {"provider"?, "fields": {...}}. */
final class HttpJsonVinProvider implements VinProviderInterface
{
    public function __construct(private readonly HttpClientInterface $http, private readonly string $baseUrl, private readonly string $apiKey) {}

    public function isConfigured(): bool { return $this->baseUrl !== ''; }

    public function decode(string $vin): array
    {
        try {
            $res = $this->http->request('POST', $this->baseUrl, ['json' => ['vin' => $vin], 'headers' => $this->apiKey !== '' ? ['X-Api-Key' => $this->apiKey] : [], 'timeout' => 15]);
            if ($res->getStatusCode() >= 400) { throw new ProviderException('VIN-Provider antwortete mit HTTP '.$res->getStatusCode().'.'); }
            $d = $res->toArray(false);
        } catch (ProviderException $e) {
            throw $e;
        } catch (\Throwable) {
            throw new ProviderException('VIN-Provider nicht erreichbar.');
        }
        if (!\is_array($d['fields'] ?? null)) { throw new ProviderException('VIN-Antwort entspricht nicht dem Vertrag.'); }
        $fields = array_filter($d['fields'], fn ($v, $k) => \is_string($k) && (\is_string($v) || \is_int($v) || \is_float($v) || $v === null), \ARRAY_FILTER_USE_BOTH);

        return ['vin' => $vin, 'provider' => \is_string($d['provider'] ?? null) ? $d['provider'] : 'http_json', 'decodedAt' => (new \DateTimeImmutable())->format(\DATE_ATOM), 'fields' => $fields];
    }
}
