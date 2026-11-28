<?php

declare(strict_types=1);

namespace App\Tests;

use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class ApiFlowTest extends WebTestCase
{
    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $c = static::getContainer();
        $em = $c->get(EntityManagerInterface::class);
        if (method_exists($em->getConfiguration(), "setUseSchemaEditorApi")) { $em->getConfiguration()->setUseSchemaEditorApi(true); }
        $tool = new SchemaTool($em);
        $meta = $em->getMetadataFactory()->getAllMetadata();
        $tool->dropSchema($meta);
        $tool->createSchema($meta);
        $u = new User('andre');
        $u->setPassword($c->get(UserPasswordHasherInterface::class)->hashPassword($u, 'korrekt-pferd-batterie'));
        $em->persist($u);
        $em->flush();
    }

    /** @return array<mixed> */
    private function json(string $method, string $uri, mixed $body = null, ?string $csrf = null, array $server = []): array
    {
        $h = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'] + $server;
        if ($csrf !== null) { $h['HTTP_X_CSRF_TOKEN'] = $csrf; }
        $this->client->request($method, $uri, [], [], $h, $body === null ? null : json_encode($body));
        $c = $this->client->getResponse()->getContent();

        return $c ? (json_decode($c, true) ?? []) : [];
    }

    private function code(): int { return $this->client->getResponse()->getStatusCode(); }

    private function login(): string
    {
        $s = $this->json('GET', '/api/auth/session');
        $r = $this->json('POST', '/api/auth/login', ['username' => 'andre', 'password' => 'korrekt-pferd-batterie'], $s['csrfToken']);
        self::assertSame(200, $this->code());

        return $r['csrfToken'];
    }

    private function vehicle(string $id): array
    {
        return ['id' => $id, 'brand' => 'BMW', 'model' => '760 XI', 'modelNote' => '', 'chassis' => 'G70', 'year' => 2023, 'vin' => '', 'originCountry' => '',
            'targetCountry' => 'Deutschland', 'status' => 'eingang', 'mileage' => null, 'notes' => '', 'createdAt' => '2026-01-01T00:00:00Z', 'updatedAt' => '2026-01-01T00:00:00Z', 'customerId' => ''];
    }

    public function testHealthIsPublicAndStateRequiresLogin(): void
    {
        self::assertSame('ok', $this->json('GET', '/api/health')['status']);
        $this->json('GET', '/api/state');
        self::assertSame(401, $this->code());
    }

    public function testLoginRequiresCsrfAndRejectsWrongPassword(): void
    {
        $this->json('POST', '/api/auth/login', ['username' => 'andre', 'password' => 'korrekt-pferd-batterie']);
        self::assertSame(403, $this->code());
        $s = $this->json('GET', '/api/auth/session');
        self::assertFalse($s['authenticated']);
        $this->json('POST', '/api/auth/login', ['username' => 'andre', 'password' => 'falsch-falsch-falsch'], $s['csrfToken']);
        self::assertSame(401, $this->code());
    }

    public function testSessionCookieIsHttpOnlyStrict(): void
    {
        $this->login();
        $cookie = $this->client->getCookieJar()->get('IMPORTFUX_SID') ?? $this->client->getCookieJar()->get('MOCKSESSID');
        self::assertNotNull($cookie);
        $cfg = static::getContainer()->getParameter('session.storage.options');
        self::assertTrue($cfg['cookie_httponly']);
        self::assertSame('strict', $cfg['cookie_samesite']);
    }

    public function testRecordCrudValidationAndForeignOrigin(): void
    {
        $csrf = $this->login();
        $this->json('PUT', '/api/records/vehicles/v-1', $this->vehicle('v-1'));
        self::assertSame(403, $this->code(), 'missing CSRF header must be rejected');
        $this->json('PUT', '/api/records/vehicles/v-1', $this->vehicle('v-1'), $csrf, ['HTTP_ORIGIN' => 'https://evil.example']);
        self::assertSame(403, $this->code());
        $this->json('PUT', '/api/records/vehicles/v-1', $this->vehicle('v-1'), $csrf);
        self::assertSame(201, $this->code());
        $bad = ['status' => 'erfunden'] + $this->vehicle('v-1');
        $r = $this->json('PUT', '/api/records/vehicles/v-1', $bad, $csrf);
        self::assertSame(422, $this->code());
        self::assertSame('/status', $r['error']['violations'][0]['path']);
        $r = $this->json('PUT', '/api/records/vehicles/v-1', ['extra' => 1] + $this->vehicle('v-1'), $csrf);
        self::assertSame(422, $this->code());
        $ws = ['vehicleId' => 'v-1', 'phase' => 'plan', 'checks' => [], 'planConfirmed' => false, 'planConfirmedAt' => '', 'notes' => []];
        $this->json('PUT', '/api/records/workspaces/v-1', $ws, $csrf);
        self::assertSame(201, $this->code());
        $state = $this->json('GET', '/api/state');
        self::assertSame('760 XI', $state['vehicles'][0]['model']);
        self::assertSame('plan', $state['workspaces'][0]['phase']);
        $this->json('DELETE', '/api/records/vehicles/v-1', null, $csrf);
        self::assertSame(204, $this->code());
        self::assertSame([], $this->json('GET', '/api/state')['vehicles']);
    }

    public function testDocumentsAreStoredPrivatelyAndDownloadable(): void
    {
        $csrf = $this->login();
        $this->client->request('PUT', '/api/documents/d-1/file', [], [], ['CONTENT_TYPE' => 'application/pdf', 'HTTP_X_CSRF_TOKEN' => $csrf], '%PDF-1.4 test');
        self::assertSame(201, $this->code());
        $this->json('PUT', '/api/records/docs/d-1', ['id' => 'd-1', 'vehicleId' => 'v-1', 'name' => 'Gutachten.pdf', 'mime' => 'application/pdf', 'size' => 13, 'addedAt' => '2026-01-01'], $csrf);
        $this->client->request('GET', '/api/documents/d-1/file');
        self::assertSame(200, $this->code());
        self::assertStringContainsString('attachment', (string) $this->client->getResponse()->headers->get('Content-Disposition'));
        $this->json('POST', '/api/auth/logout', null, $csrf);
        self::assertSame(204, $this->code());
        $this->client->request('GET', '/api/documents/d-1/file');
        self::assertSame(401, $this->code());
    }

    public function testImportValidatesAndSkipsDuplicates(): void
    {
        $csrf = $this->login();
        $this->json('PUT', '/api/records/vehicles/v-1', $this->vehicle('v-1'), $csrf);
        $payload = ['app' => 'ImportFUX', 'version' => 1, 'data' => ['vehicles' => [$this->vehicle('v-1'), $this->vehicle('v-2')]], 'files' => []];
        $r = $this->json('POST', '/api/import?dryRun=1', $payload, $csrf);
        self::assertSame(['created' => 1, 'duplicates' => 1], ['created' => $r['created']['vehicles'], 'duplicates' => $r['duplicates']['vehicles']]);
        self::assertCount(1, $this->json('GET', '/api/state')['vehicles'], 'dry run writes nothing');
        $this->json('POST', '/api/import', $payload, $csrf);
        self::assertCount(2, $this->json('GET', '/api/state')['vehicles']);
        $broken = $payload; $broken['data']['vehicles'][] = ['id' => 'v-3'];
        $this->json('POST', '/api/import', $broken, $csrf);
        self::assertSame(422, $this->code());
        self::assertCount(2, $this->json('GET', '/api/state')['vehicles'], 'invalid file writes nothing');
    }

    public function testSeedFileIsValidAndIdempotent(): void
    {
        $import = static::getContainer()->get(\App\Service\ImportService::class);
        $payload = json_decode((string) file_get_contents(dirname(__DIR__).'/resources/seed/initial.json'), true);
        $first = $import->import($payload, false);
        self::assertSame(4, $first['created']['vehicles']);
        $second = $import->import($payload, false);
        self::assertSame(0, $second['created']['vehicles']);
        self::assertSame(4, $second['duplicates']['vehicles']);
    }
}
