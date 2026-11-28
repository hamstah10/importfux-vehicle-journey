<?php

declare(strict_types=1);

namespace App\Tests;

use App\Entity\Intake\DataRequest;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Vehicle-data requests: admin lifecycle, token isolation, released-fields-only, read-only, uploads, honesty of mail status. */
final class IntakeFlowTest extends WebTestCase
{
    private KernelBrowser $client;
    private string $csrf = '';

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $c = static::getContainer();
        $em = $c->get(EntityManagerInterface::class);
        if (method_exists($em->getConfiguration(), 'setUseSchemaEditorApi')) { $em->getConfiguration()->setUseSchemaEditorApi(true); }
        $tool = new SchemaTool($em);
        $meta = $em->getMetadataFactory()->getAllMetadata();
        $tool->dropSchema($meta);
        $tool->createSchema($meta);
        $c->get('cache.intake_limiter')->clear(); // rate limiter state from earlier tests
        $u = new User('andre');
        $u->setPassword($c->get(UserPasswordHasherInterface::class)->hashPassword($u, 'korrekt-pferd-batterie'));
        $em->persist($u);
        $em->flush();
    }

    /** @return array<mixed> */
    private function call(string $method, string $uri, mixed $body = null, array $server = []): array
    {
        $h = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'] + $server;
        $this->client->request($method, $uri, [], [], $h, $body === null ? null : json_encode($body));
        $c = $this->client->getResponse()->getContent();

        return $c ? (json_decode($c, true) ?? []) : [];
    }

    private function admin(string $method, string $uri, mixed $body = null): array { return $this->call($method, $uri, $body, ['HTTP_X_CSRF_TOKEN' => $this->csrf]); }

    private function pub(string $method, string $uri, string $token, mixed $body = null): array { return $this->call($method, '/api/public/intake'.$uri, $body, ['HTTP_X_INTAKE_TOKEN' => $token]); }

    private function code(): int { return $this->client->getResponse()->getStatusCode(); }

    private function login(): void
    {
        $s = $this->call('GET', '/api/auth/session');
        $r = $this->call('POST', '/api/auth/login', ['username' => 'andre', 'password' => 'korrekt-pferd-batterie'], ['HTTP_X_CSRF_TOKEN' => $s['csrfToken']]);
        self::assertSame(200, $this->code());
        $this->csrf = $r['csrfToken'];
    }

    private function vehicle(string $id, string $customerId, string $vin = ''): void
    {
        $this->admin('PUT', "/api/records/vehicles/$id", ['id' => $id, 'brand' => 'BMW', 'model' => '760 XI', 'modelNote' => 'INTERN-NOTIZ', 'chassis' => 'G70', 'year' => 2023,
            'vin' => $vin, 'originCountry' => '', 'targetCountry' => 'Deutschland', 'status' => 'eingang', 'mileage' => null, 'notes' => 'GEHEIME-INTERNE-NOTIZ',
            'createdAt' => '2026-01-01T00:00:00Z', 'updatedAt' => '2026-01-01T00:00:00Z', 'customerId' => $customerId]);
        self::assertContains($this->code(), [200, 201]);
    }

    private function customer(string $id, string $email = 'kunde@example.com'): void
    {
        $this->admin('PUT', "/api/records/customers/$id", ['id' => $id, 'name' => "Kunde $id", 'company' => '', 'email' => $email, 'phone' => '', 'notes' => 'INTERN',
            'createdAt' => '2026-01-01T00:00:00Z', 'updatedAt' => '2026-01-01T00:00:00Z']);
        self::assertContains($this->code(), [200, 201]);
    }

    private function modes(array $over = []): array
    {
        return $over + ['vin' => 'pflicht', 'mileage' => 'optional', 'firstRegistration' => 'aus', 'modelYear' => 'aus', 'engine' => 'aus', 'originCountry' => 'optional',
            'originalMarket' => 'aus', 'equipment' => 'aus', 'infotainment' => 'aus', 'licensePlate' => 'aus', 'remarks' => 'optional', 'photos' => 'optional', 'documents' => 'aus'];
    }

    private function request(string $customerId, array $vehicleIds, array $modes = []): string
    {
        $r = $this->admin('POST', '/api/requests', ['customerId' => $customerId, 'vehicles' => array_map(fn ($v) => ['vehicleId' => $v, 'fields' => $this->modes($modes)], $vehicleIds),
            'expiryDays' => 14, 'inviteSubject' => 'Daten bitte', 'inviteBody' => "Hallo {{name}}\n{{fahrzeuge}}\n{{link}}\nbis {{ablaufdatum}}", 'reminderSubject' => 'Erinnerung', 'reminderBody' => '{{link}}']);
        self::assertSame(201, $this->code(), json_encode($r));

        return $r['id'];
    }

    private function token(string $requestId): string
    {
        $l = $this->admin('POST', "/api/requests/$requestId/link");
        self::assertSame(200, $this->code());
        self::assertMatchesRegularExpression('#^http://localhost/erfassung/[A-Za-z0-9_-]{43}$#', $l['url']);

        return substr($l['url'], strrpos($l['url'], '/') + 1);
    }

    /** Two customers, two requests. */
    private function scenario(): array
    {
        $this->login();
        $this->customer('c-a'); $this->customer('c-b');
        $this->vehicle('v-a1', 'c-a'); $this->vehicle('v-a2', 'c-a', 'WBA00000000000001'); $this->vehicle('v-b1', 'c-b'); $this->vehicle('v-x', '');
        $ra = $this->request('c-a', ['v-a1', 'v-a2']);
        $rb = $this->request('c-b', ['v-b1']);

        return [$ra, $this->token($ra), $rb, $this->token($rb)];
    }

    public function testAdminEndpointsNeedLogin(): void
    {
        $this->call('GET', '/api/requests');
        self::assertSame(401, $this->code());
        $this->call('POST', '/api/requests', []);
        self::assertSame(403, $this->code()); // CSRF first
    }

    public function testOnlyVehiclesOfTheCustomerCanBeRequested(): void
    {
        $this->login();
        $this->customer('c-a'); $this->vehicle('v-b1', 'c-b');
        $r = $this->admin('POST', '/api/requests', ['customerId' => 'c-a', 'vehicles' => [['vehicleId' => 'v-b1', 'fields' => $this->modes()]], 'expiryDays' => 14,
            'inviteSubject' => 's', 'inviteBody' => '{{link}}', 'reminderSubject' => 's', 'reminderBody' => '{{link}}']);
        self::assertSame(422, $this->code());
        self::assertStringContainsString('nicht zugeordnet', json_encode($r, \JSON_UNESCAPED_UNICODE));
    }

    public function testPublicViewShowsOnlyReleasedVehiclesAndFieldsAndStoresOnlyHash(): void
    {
        [$ra, $ta] = $this->scenario();
        $v = $this->pub('GET', '', $ta);
        self::assertSame(200, $this->code());
        self::assertSame(['v-a1', 'v-a2'], array_column($v['vehicles'], 'vehicleId'));
        self::assertSame(['vin', 'mileage', 'originCountry', 'remarks', 'photos'], array_keys($v['vehicles'][0]['fields']));
        $raw = $this->client->getResponse()->getContent();
        foreach (['GEHEIME-INTERNE-NOTIZ', 'INTERN-NOTIZ', 'WBA00000000000001', 'v-b1', 'kunde@example.com', 'INTERN'] as $secret) { self::assertStringNotContainsString($secret, $raw); }
        $h = $this->client->getResponse()->headers;
        self::assertStringContainsString('noindex', (string) $h->get('X-Robots-Tag'));
        self::assertSame('no-referrer', $h->get('Referrer-Policy'));
        self::assertStringContainsString('no-store', (string) $h->get('Cache-Control'));
        self::assertEmpty($this->client->getResponse()->headers->getCookies(), 'public endpoint must not start a session');
        $em = static::getContainer()->get(EntityManagerInterface::class);
        $row = $em->getConnection()->fetchAssociative('SELECT * FROM intake_request WHERE id = ?', [$ra]);
        self::assertSame(hash('sha256', $ta), $row['token_hash']);
        self::assertStringNotContainsString($ta, json_encode($row));
        self::assertStringNotContainsString($ta, (string) json_encode($em->getConnection()->fetchAllAssociative('SELECT * FROM intake_audit')));
    }

    public function testTokenCannotReachForeignVehiclesOrUploads(): void
    {
        [$ra, $ta, $rb, $tb] = $this->scenario();
        // vehicle of customer B and an unassigned vehicle via token A
        foreach (['v-b1', 'v-x', '..%2F..', 'v-a1x'] as $vid) {
            $this->pub('POST', "/vehicles/$vid/save", $ta, ['values' => ['vin' => 'WBA00000000000002']]);
            self::assertSame(404, $this->code(), $vid);
        }
        // upload by B, delete attempt with A
        $this->client->request('POST', '/api/public/intake/vehicles/v-b1/uploads?kind=foto', [], [], ['HTTP_X_INTAKE_TOKEN' => $tb, 'CONTENT_TYPE' => 'image/png', 'HTTP_X_FILE_NAME' => 'b.png'], self::png());
        self::assertSame(201, $this->code());
        $uid = json_decode((string) $this->client->getResponse()->getContent(), true)['vehicles'][0]['uploads'][0]['id'];
        $this->pub('DELETE', "/uploads/$uid", $ta);
        self::assertSame(404, $this->code());
        $this->client->request('POST', '/api/public/intake/vehicles/v-b1/uploads?kind=foto', [], [], ['HTTP_X_INTAKE_TOKEN' => $ta, 'CONTENT_TYPE' => 'image/png'], self::png());
        self::assertSame(404, $this->code());
        // admin download of B's upload via request A is refused
        $this->admin('GET', "/api/requests/$ra/uploads/$uid/file");
        self::assertSame(404, $this->code());
        // A still sees only its own data
        self::assertSame([], array_merge(...array_column($this->pub('GET', '', $ta)['vehicles'], 'uploads')));
        self::assertNotSame($ra, $rb);
    }

    public function testFieldRulesDraftSubmitAndReadOnly(): void
    {
        [$ra, $ta] = $this->scenario();
        $this->pub('POST', '/vehicles/v-a1/save', $ta, ['values' => ['engine' => 'V8']]);
        self::assertSame(422, $this->code(), 'field not released');
        $this->pub('POST', '/vehicles/v-a1/save', $ta, ['values' => ['vin' => 'WBAI0000000000000']]);
        self::assertSame(422, $this->code(), 'VIN with I');
        $v = $this->pub('POST', '/vehicles/v-a1/save', $ta, ['values' => ['mileage' => '12000', 'mileageUnit' => 'mi']]);
        self::assertSame(200, $this->code());
        self::assertSame('entwurf', $v['vehicles'][0]['state']);
        $this->pub('POST', '/vehicles/v-a1/submit', $ta, ['values' => ['mileage' => '12000', 'mileageUnit' => 'mi']]);
        self::assertSame(422, $this->code(), 'required VIN missing');
        $this->pub('POST', '/vehicles/v-a1/submit', $ta, ['values' => ['vin' => 'wba12345678901234', 'mileage' => '12000', 'mileageUnit' => 'mi']]);
        self::assertSame(200, $this->code());
        $this->pub('POST', '/vehicles/v-a1/save', $ta, ['values' => ['vin' => 'WBA12345678901235']]);
        self::assertSame(409, $this->code(), 'submitted vehicle is read-only');
        self::assertSame('teilweise', $this->admin('GET', "/api/requests/$ra")['status']);
        // submit-all validates first: v-a2 lacks VIN → nothing submitted
        $this->pub('POST', '/submit-all', $ta, ['vehicles' => ['v-a2' => ['remarks' => 'ok']]]);
        self::assertSame(422, $this->code());
        $v = $this->pub('POST', '/submit-all', $ta, ['vehicles' => ['v-a2' => ['vin' => 'WBA12345678901236']]]);
        self::assertSame(200, $this->code());
        self::assertTrue($v['readOnly']);
        $d = $this->admin('GET', "/api/requests/$ra");
        self::assertSame('abgeschlossen', $d['status']);
        self::assertSame('WBA12345678901234', $d['vehicles'][0]['values']['vin']);
        // proposals are separate: the vehicle file is unchanged
        self::assertSame('', $this->admin('GET', '/api/records/vehicles/v-a1')['vin']);
        $this->pub('GET', '', $ta);
        self::assertSame(200, $this->code(), 'completed stays readable');
        $this->admin('POST', "/api/requests/$ra/link");
        self::assertSame(409, $this->code(), 'no new link after completion');
        $this->admin('POST', "/api/requests/$ra/review", ['vehicleId' => 'v-a1', 'decisions' => ['vin' => 'uebernommen', 'mileage' => 'verworfen']]);
        self::assertSame(200, $this->code());
        $this->admin('POST', "/api/requests/$ra/review", ['vehicleId' => 'v-b1', 'decisions' => ['vin' => 'uebernommen']]);
        self::assertSame(422, $this->code());
        $actions = array_column($this->admin('GET', "/api/requests/$ra")['audit'], 'action');
        foreach (['angelegt', 'link_erzeugt', 'fahrzeug_abgesendet', 'abgeschlossen', 'pruefung'] as $a) { self::assertContains($a, $actions); }
    }

    public function testRevokeExpiryAndRotation(): void
    {
        [$ra, $ta, $rb, $tb] = $this->scenario();
        $newA = $this->token($ra);
        $this->pub('GET', '', $ta);
        self::assertSame(404, $this->code(), 'old link replaced');
        $this->pub('GET', '', $newA);
        self::assertSame(200, $this->code());
        $this->admin('POST', "/api/requests/$ra/revoke");
        self::assertSame('widerrufen', $this->admin('GET', "/api/requests/$ra")['status']);
        $this->pub('GET', '', $newA);
        self::assertSame(404, $this->code(), 'revoked token hash removed');
        $this->admin('POST', "/api/requests/$ra/link");
        self::assertSame(409, $this->code());
        $em = static::getContainer()->get(EntityManagerInterface::class);
        $em->getConnection()->executeStatement('UPDATE intake_request SET expires_at = ? WHERE id = ?', ['2020-01-01 00:00:00', $rb]);
        $this->pub('GET', '', $tb);
        self::assertSame(410, $this->code());
        self::assertSame('abgelaufen', $this->admin('GET', "/api/requests/$rb")['status']);
    }

    public function testInvalidTokensMissingHeaderAndRateLimit(): void
    {
        $this->client->disableReboot();
        $this->call('POST', '/api/public/intake/submit-all', ['vehicles' => []]);
        self::assertSame(403, $this->code(), 'header required');
        $this->pub('POST', '/submit-all', 'x', ['vehicles' => []], );
        self::assertSame(404, $this->code());
        $this->call('POST', '/api/public/intake/submit-all', ['vehicles' => []], ['HTTP_X_INTAKE_TOKEN' => str_repeat('a', 43), 'HTTP_ORIGIN' => 'https://evil.example']);
        self::assertSame(403, $this->code(), 'foreign origin');
        for ($i = 0; $i < 25; $i++) { $this->pub('GET', '', str_repeat('b', 42).\chr(97 + $i % 26)); }
        self::assertSame(429, $this->code());
    }

    public function testUploadTypeAndReleaseChecks(): void
    {
        [, $ta] = $this->scenario();
        $up = fn (string $kind, string $type, string $body) => $this->client->request('POST', "/api/public/intake/vehicles/v-a1/uploads?kind=$kind", [], [], ['HTTP_X_INTAKE_TOKEN' => $ta, 'CONTENT_TYPE' => $type, 'HTTP_X_FILE_NAME' => rawurlencode('../../böse.png')], $body);
        $up('foto', 'image/png', '<?php echo 1;');
        self::assertSame(415, $this->code(), 'content sniffed, not trusted from header');
        $up('dokument', 'application/pdf', "%PDF-1.4\n");
        self::assertSame(422, $this->code(), 'documents not released');
        $up('foto', 'image/png', self::png());
        self::assertSame(201, $this->code());
        $u = json_decode((string) $this->client->getResponse()->getContent(), true)['vehicles'][0]['uploads'][0];
        self::assertSame('böse.png', $u['name']);
    }

    public function testSendIsHonestWithoutMailerAndKeepsOldLink(): void
    {
        [$ra, $ta] = $this->scenario();
        $p = $this->admin('GET', "/api/requests/$ra/preview?kind=einladung");
        self::assertStringContainsString('Kunde c-a', $p['body']);
        self::assertStringContainsString('BMW 760 XI 2023', $p['body']);
        self::assertStringContainsString('nicht eingerichtet', $p['problem']);
        $r = $this->admin('POST', "/api/requests/$ra/send", ['kind' => 'einladung']);
        self::assertSame('nicht_konfiguriert', $r['status']);
        self::assertNull($r['url']);
        self::assertSame('nicht_konfiguriert', $r['request']['mails'][0]['status']);
        $this->pub('GET', '', $ta);
        self::assertSame(200, $this->code(), 'failed send does not rotate the link');
    }

    public function testDraftCanBeEditedAndDeletedButNotAfterLink(): void
    {
        [$ra] = $this->scenario();
        $this->admin('DELETE', "/api/requests/$ra");
        self::assertSame(409, $this->code());
        $this->customer('c-c'); $this->vehicle('v-c1', 'c-c');
        $rc = $this->request('c-c', ['v-c1']);
        $this->admin('DELETE', "/api/requests/$rc");
        self::assertSame(204, $this->code());
        self::assertNull(static::getContainer()->get(EntityManagerInterface::class)->find(DataRequest::class, $rc));
    }

    private static function png(): string
    {
        return base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
    }
}
