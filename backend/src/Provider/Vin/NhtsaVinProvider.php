<?php

declare(strict_types=1);

namespace App\Provider\Vin;

use App\Provider\ProviderException;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/**
 * NHTSA vPIC (public, no key). US database – results for non-US vehicles are often incomplete.
 * Only non-empty values are returned; nothing is inferred.
 */
final class NhtsaVinProvider implements VinProviderInterface
{
    private const MAP = ['Make' => 'brand', 'Model' => 'model', 'ModelYear' => 'year', 'Series' => 'series', 'Trim' => 'trim', 'BodyClass' => 'bodyClass',
        'DriveType' => 'driveType', 'EngineModel' => 'engineModel', 'DisplacementL' => 'displacementL', 'FuelTypePrimary' => 'fuelType',
        'PlantCountry' => 'plantCountry', 'PlantCity' => 'plantCity', 'Manufacturer' => 'manufacturer', 'ErrorText' => 'providerNote'];

    public function __construct(private readonly HttpClientInterface $http) {}

    public function isConfigured(): bool { return true; }

    public function decode(string $vin): array
    {
        try {
            $res = $this->http->request('GET', 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/'.rawurlencode($vin), ['query' => ['format' => 'json'], 'timeout' => 15]);
            if ($res->getStatusCode() >= 400) { throw new ProviderException('VIN-Provider antwortete mit HTTP '.$res->getStatusCode().'.'); }
            $row = $res->toArray(false)['Results'][0] ?? null;
        } catch (ProviderException $e) {
            throw $e;
        } catch (\Throwable) {
            throw new ProviderException('VIN-Provider nicht erreichbar.');
        }
        if (!\is_array($row)) { throw new ProviderException('VIN-Antwort entspricht nicht dem Vertrag.'); }
        $fields = [];
        foreach (self::MAP as $src => $dst) {
            $v = $row[$src] ?? null;
            if (\is_string($v) && trim($v) !== '' && $v !== 'Not Applicable') { $fields[$dst] = trim($v); }
        }

        return ['vin' => $vin, 'provider' => 'NHTSA vPIC', 'decodedAt' => (new \DateTimeImmutable())->format(\DATE_ATOM), 'fields' => $fields];
    }
}
