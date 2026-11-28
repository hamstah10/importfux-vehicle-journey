<?php

declare(strict_types=1);

namespace App\Intake;

use App\Entity\Intake\DataRequest;
use App\Entity\Intake\IntakeAudit;
use App\Entity\Intake\IntakeMail;
use App\Entity\Intake\IntakeSubmission;
use App\Entity\Intake\IntakeUpload;
use App\Entity\Record\Customer;
use App\Entity\Record\Vehicle;
use App\Resource\ValidationException;
use App\Service\DocumentStorage;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Vehicle-data requests: admin lifecycle, mail, public token access, customer drafts/submissions, uploads, review.
 * Security rules: only the SHA-256 token hash is stored; every public operation is scoped to the request the token
 * belongs to and to the vehicles/fields released in it; the raw token is returned only once and never logged.
 */
final class IntakeService
{
    public const MAX_VEHICLES = 20;
    public const MAX_FILES_PER_KIND = 10;
    public const MAX_EXPIRY_DAYS = 90;
    private const FOTO_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    private const DOC_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly DocumentStorage $storage,
        private readonly IntakeMailer $mailer,
        #[Autowire('%env(DEFAULT_URI)%')] private readonly string $publicBaseUrl,
        #[Autowire('%env(int:INTAKE_UPLOAD_MAX_BYTES)%')] private readonly int $uploadMaxBytes,
    ) {}

    // ---------- helpers ----------

    public static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = \chr((\ord($b[6]) & 0x0F) | 0x40);
        $b[8] = \chr((\ord($b[8]) & 0x3F) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    /** 256 bit, URL-safe. */
    public static function newToken(): string { return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='); }

    public static function hashToken(string $raw): string { return hash('sha256', $raw); }

    public function uploadMaxBytes(): int { return min($this->uploadMaxBytes, $this->storage->maxBytes()); }

    /** @param array<string, mixed> $detail */
    private function audit(DataRequest $r, string $actor, string $action, array $detail = []): void
    {
        $this->em->persist(new IntakeAudit(self::uuid(), $r->id, $actor, $action, $detail));
    }

    /** @return list<IntakeSubmission> */
    private function submissions(DataRequest $r): array
    {
        return $this->em->getRepository(IntakeSubmission::class)->findBy(['requestId' => $r->id]);
    }

    /** @var array<string, IntakeSubmission> new, not yet flushed submissions (repository lookups do not see them) */
    private array $pending = [];

    private function submission(DataRequest $r, string $vehicleId): IntakeSubmission
    {
        $key = $r->id.'|'.$vehicleId;
        if (isset($this->pending[$key]) && $this->em->contains($this->pending[$key])) { return $this->pending[$key]; }
        $s = $this->em->getRepository(IntakeSubmission::class)->findOneBy(['requestId' => $r->id, 'vehicleId' => $vehicleId]);
        if ($s === null) { $s = new IntakeSubmission(self::uuid(), $r->id, $vehicleId); $this->em->persist($s); $this->pending[$key] = $s; }

        return $s;
    }

    /** @return list<IntakeUpload> */
    private function uploads(DataRequest $r, ?string $vehicleId = null): array
    {
        $crit = ['requestId' => $r->id] + ($vehicleId !== null ? ['vehicleId' => $vehicleId] : []);

        return $this->em->getRepository(IntakeUpload::class)->findBy($crit, ['uploadedAt' => 'ASC']);
    }

    /** @return array{foto: int, dokument: int} */
    private function fileCounts(DataRequest $r, string $vehicleId): array
    {
        $c = ['foto' => 0, 'dokument' => 0];
        foreach ($this->uploads($r, $vehicleId) as $u) { $c[$u->kind === 'foto' ? 'foto' : 'dokument']++; }

        return $c;
    }

    public function status(DataRequest $r, ?array $subs = null): string
    {
        if ($r->baseStatus === 'widerrufen') { return 'widerrufen'; }
        $subs ??= $this->submissions($r);
        $done = \count(array_filter($subs, static fn (IntakeSubmission $s) => $s->state === 'abgesendet' && \in_array($s->vehicleId, $r->vehicleIds(), true)));
        if ($done > 0 && $done >= \count($r->vehicles)) { return 'abgeschlossen'; }
        if ($r->expiresAt !== null && $r->expiresAt < new \DateTimeImmutable()) { return 'abgelaufen'; }
        if ($done > 0) { return 'teilweise'; }

        return $r->baseStatus === 'versendet' ? 'versendet' : 'entwurf';
    }

    private function vehicleLabel(?Vehicle $v): string
    {
        return $v === null ? 'Fahrzeug' : trim(preg_replace('/\s+/', ' ', "{$v->brand} {$v->model} ".($v->year ?? '')) ?? '');
    }

    // ---------- admin ----------

    public function get(string $id): DataRequest
    {
        if (!preg_match('/^[a-f0-9-]{36}$/', $id)) { throw new NotFoundHttpException('Anfrage nicht gefunden.'); }

        return $this->em->find(DataRequest::class, $id) ?? throw new NotFoundHttpException('Anfrage nicht gefunden.');
    }

    /** @param array<mixed> $d */
    private function apply(DataRequest $r, array $d): void
    {
        $e = [];
        $customerId = $d['customerId'] ?? null;
        $customer = \is_string($customerId) && $customerId !== '' ? $this->em->find(Customer::class, $customerId) : null;
        if ($customer === null) { $e[] = ['path' => '/customerId', 'message' => 'Kunde nicht gefunden.']; }
        $vehicles = [];
        $raw = $d['vehicles'] ?? null;
        if (!\is_array($raw) || !array_is_list($raw) || $raw === [] || \count($raw) > self::MAX_VEHICLES) {
            $e[] = ['path' => '/vehicles', 'message' => 'Ein bis '.self::MAX_VEHICLES.' Fahrzeuge auswählen.'];
        } else {
            foreach ($raw as $i => $item) {
                $vid = \is_array($item) ? ($item['vehicleId'] ?? null) : null;
                $veh = \is_string($vid) && $vid !== '' ? $this->em->find(Vehicle::class, $vid) : null;
                if ($veh === null) { $e[] = ['path' => "/vehicles/$i/vehicleId", 'message' => 'Fahrzeug nicht gefunden.']; continue; }
                if ($customer !== null && $veh->customerId !== $customer->id) { $e[] = ['path' => "/vehicles/$i/vehicleId", 'message' => 'Fahrzeug ist diesem Kunden nicht zugeordnet.']; continue; }
                if (isset($vehicles[$vid])) { $e[] = ['path' => "/vehicles/$i/vehicleId", 'message' => 'Fahrzeug doppelt ausgewählt.']; continue; }
                $vehicles[$vid] = ['vehicleId' => $vid, 'fields' => IntakeFields::modes($item['fields'] ?? null, "/vehicles/$i/fields", $e)];
            }
        }
        $days = $d['expiryDays'] ?? null;
        if (!\is_int($days) || $days < 1 || $days > self::MAX_EXPIRY_DAYS) { $e[] = ['path' => '/expiryDays', 'message' => 'Gültigkeit 1 bis '.self::MAX_EXPIRY_DAYS.' Tage.']; }
        foreach (['inviteSubject' => 255, 'reminderSubject' => 255, 'inviteBody' => 20000, 'reminderBody' => 20000] as $k => $max) {
            $v = $d[$k] ?? null;
            if (!\is_string($v) || trim($v) === '' || mb_strlen($v) > $max) { $e[] = ['path' => "/$k", 'message' => "Text (1–$max Zeichen) erwartet."]; continue; }
            if (str_ends_with($k, 'Body') && !str_contains($v, '{{link}}')) { $e[] = ['path' => "/$k", 'message' => 'Der Platzhalter {{link}} fehlt.']; }
        }
        if ($e) { throw new ValidationException($e); }
        $r->customerId = $customer->id;
        $r->vehicles = array_values($vehicles);
        $r->expiryDays = $days;
        $r->inviteSubject = $d['inviteSubject']; $r->inviteBody = $d['inviteBody'];
        $r->reminderSubject = $d['reminderSubject']; $r->reminderBody = $d['reminderBody'];
        $r->updatedAt = new \DateTimeImmutable();
    }

    /** @param array<mixed> $d */
    public function create(array $d): DataRequest
    {
        $r = new DataRequest(self::uuid());
        $this->apply($r, $d);
        $this->em->persist($r);
        $this->audit($r, 'admin', 'angelegt', ['fahrzeuge' => \count($r->vehicles)]);
        $this->em->flush();

        return $r;
    }

    /** @param array<mixed> $d */
    public function update(DataRequest $r, array $d): void
    {
        if ($this->status($r) !== 'entwurf') { throw new ConflictHttpException('Nur Entwürfe können bearbeitet werden.'); }
        $this->apply($r, $d);
        $this->audit($r, 'admin', 'bearbeitet');
        $this->em->flush();
    }

    public function deleteDraft(DataRequest $r): void
    {
        if ($this->status($r) !== 'entwurf') { throw new ConflictHttpException('Nur Entwürfe können gelöscht werden. Versendete Anfragen widerrufen.'); }
        foreach ([IntakeAudit::class, IntakeSubmission::class, IntakeMail::class] as $cls) {
            foreach ($this->em->getRepository($cls)->findBy(['requestId' => $r->id]) as $x) { $this->em->remove($x); }
        }
        $this->em->remove($r);
        $this->em->flush();
    }

    private function assertCanIssue(DataRequest $r): void
    {
        $st = $this->status($r);
        if ($st === 'widerrufen') { throw new ConflictHttpException('Anfrage wurde widerrufen.'); }
        if ($st === 'abgeschlossen') { throw new ConflictHttpException('Anfrage ist abgeschlossen.'); }
    }

    /** Issues a new token (previous links stop working). Returns the raw token – show once, never store. */
    private function issue(DataRequest $r, string $raw): void
    {
        $now = new \DateTimeImmutable();
        $r->tokenHash = self::hashToken($raw);
        $r->tokenIssuedAt = $now;
        $r->expiresAt = $now->modify("+{$r->expiryDays} days");
        if ($r->baseStatus === 'entwurf') { $r->baseStatus = 'versendet'; }
        $r->updatedAt = $now;
    }

    private function url(string $raw): string { return rtrim($this->publicBaseUrl, '/').'/erfassung/'.$raw; }

    /** @return array{url: string, expiresAt: string} */
    public function createLink(DataRequest $r): array
    {
        $this->assertCanIssue($r);
        $raw = self::newToken();
        $this->issue($r, $raw);
        $this->audit($r, 'admin', 'link_erzeugt', ['gueltigBis' => $r->expiresAt?->format(\DATE_ATOM)]);
        $this->em->flush();

        return ['url' => $this->url($raw), 'expiresAt' => $r->expiresAt?->format(\DATE_ATOM) ?? ''];
    }

    /** @return array{to: string, subject: string, body: string, problem: string} */
    public function render(DataRequest $r, string $kind, string $link, ?\DateTimeImmutable $expires = null): array
    {
        $c = $this->em->find(Customer::class, $r->customerId);
        $lines = [];
        foreach ($r->vehicleIds() as $vid) { $lines[] = '- '.$this->vehicleLabel($this->em->find(Vehicle::class, $vid)); }
        $exp = ($expires ?? (new \DateTimeImmutable())->modify("+{$r->expiryDays} days"))->setTimezone(new \DateTimeZone('Europe/Berlin'));
        $vars = ['name' => $c?->name ?? '', 'firma' => $c?->company ?? '', 'fahrzeuge' => implode("\n", $lines), 'link' => $link, 'ablaufdatum' => $exp->format('d.m.Y')];
        $fill = static fn (string $t) => preg_replace_callback('/\{\{\s*([a-z_]+)\s*\}\}/', static fn ($m) => $vars[$m[1]] ?? $m[0], $t) ?? $t;
        [$subject, $body] = $kind === 'erinnerung' ? [$r->reminderSubject, $r->reminderBody] : [$r->inviteSubject, $r->inviteBody];
        $to = $c?->email ?? '';
        $problem = $c === null ? 'Kunde nicht gefunden.' : (filter_var($to, \FILTER_VALIDATE_EMAIL) ? $this->mailer->configProblem() : 'Beim Kunden ist keine gültige E-Mail-Adresse hinterlegt.');

        return ['to' => $to, 'subject' => $fill($subject), 'body' => $fill($body), 'problem' => $problem];
    }

    /**
     * Sends invitation or reminder. The new link becomes valid only after the transport accepted the mail;
     * on failure or missing configuration the previous link (if any) stays valid and the attempt is logged honestly.
     *
     * @return array{status: string, message: string, url: string|null}
     */
    public function send(DataRequest $r, string $kind): array
    {
        if (!\in_array($kind, ['einladung', 'erinnerung'], true)) { throw new ValidationException([['path' => '/kind', 'message' => 'einladung oder erinnerung.']]); }
        $this->assertCanIssue($r);
        if ($kind === 'erinnerung' && $r->baseStatus === 'entwurf') { throw new ConflictHttpException('Zuerst die Einladung senden.'); }
        $raw = self::newToken();
        $expires = (new \DateTimeImmutable())->modify("+{$r->expiryDays} days");
        $m = $this->render($r, $kind, $this->url($raw), $expires);
        if ($m['problem'] !== '') {
            $status = filter_var($m['to'], \FILTER_VALIDATE_EMAIL) && $this->em->find(Customer::class, $r->customerId) ? 'nicht_konfiguriert' : 'fehlgeschlagen';
            $this->em->persist(new IntakeMail(self::uuid(), $r->id, $kind, mb_substr($m['to'], 0, 254), $m['subject'], $status, $m['problem']));
            $this->audit($r, 'admin', 'versand_nicht_moeglich', ['art' => $kind, 'grund' => $m['problem']]);
            $this->em->flush();

            return ['status' => $status, 'message' => $m['problem'], 'url' => null];
        }
        try {
            $this->mailer->send($m['to'], $m['subject'], $m['body']);
        } catch (\Throwable $ex) {
            // transport message may contain host names but never the token (it is only in the body)
            $msg = 'Versand fehlgeschlagen: '.mb_substr(preg_replace('/\s+/', ' ', $ex->getMessage()) ?? '', 0, 300);
            $this->em->persist(new IntakeMail(self::uuid(), $r->id, $kind, $m['to'], $m['subject'], 'fehlgeschlagen', $msg));
            $this->audit($r, 'admin', 'versand_fehlgeschlagen', ['art' => $kind]);
            $this->em->flush();

            return ['status' => 'fehlgeschlagen', 'message' => $msg, 'url' => null];
        }
        $this->issue($r, $raw);
        $this->em->persist(new IntakeMail(self::uuid(), $r->id, $kind, $m['to'], $m['subject'], 'gesendet'));
        $this->audit($r, 'admin', $kind === 'erinnerung' ? 'erinnerung_gesendet' : 'einladung_gesendet', ['an' => $m['to']]);
        $this->em->flush();

        return ['status' => 'gesendet', 'message' => 'E-Mail wurde an den Mailserver übergeben.', 'url' => $this->url($raw)];
    }

    public function revoke(DataRequest $r): void
    {
        if ($r->baseStatus === 'widerrufen') { return; }
        $r->baseStatus = 'widerrufen';
        $r->revokedAt = new \DateTimeImmutable();
        $r->tokenHash = null;
        $this->audit($r, 'admin', 'widerrufen');
        $this->em->flush();
    }

    /** @param array<mixed> $d */
    public function review(DataRequest $r, array $d): void
    {
        $vid = $d['vehicleId'] ?? null;
        if (!\is_string($vid) || $r->fieldsFor($vid) === null) { throw new ValidationException([['path' => '/vehicleId', 'message' => 'Fahrzeug gehört nicht zu dieser Anfrage.']]); }
        $dec = $d['decisions'] ?? null;
        if (!\is_array($dec) || $dec === [] || array_is_list($dec)) { throw new ValidationException([['path' => '/decisions', 'message' => 'Objekt erwartet.']]); }
        $s = $this->submission($r, $vid);
        if ($s->state !== 'abgesendet') { throw new ConflictHttpException('Der Kunde hat dieses Fahrzeug noch nicht abgesendet.'); }
        $at = (new \DateTimeImmutable())->format(\DATE_ATOM);
        foreach ($dec as $field => $decision) {
            if (!\in_array($field, IntakeFields::KEYS, true) || !\in_array($decision, ['uebernommen', 'verworfen'], true)) {
                throw new ValidationException([['path' => "/decisions/$field", 'message' => 'uebernommen oder verworfen.']]);
            }
            $s->review[$field] = ['decision' => $decision, 'at' => $at];
        }
        $this->audit($r, 'admin', 'pruefung', ['fahrzeug' => $vid, 'entscheidungen' => $dec]);
        $this->em->flush();
    }

    public function upload(DataRequest $r, string $uploadId): IntakeUpload
    {
        $u = preg_match('/^[a-f0-9-]{36}$/', $uploadId) ? $this->em->find(IntakeUpload::class, $uploadId) : null;
        if ($u === null || $u->requestId !== $r->id) { throw new NotFoundHttpException('Datei nicht gefunden.'); }

        return $u;
    }

    public function filePath(IntakeUpload $u): string { return $this->storage->path($u->storageId()); }

    /** Copies an upload into the private document storage under a client-generated document ID. */
    public function adoptUpload(DataRequest $r, IntakeUpload $u, mixed $docId): void
    {
        if (!\is_string($docId) || !preg_match('/^[A-Za-z0-9._:-]{1,64}$/', $docId) || str_contains($docId, '..') || str_starts_with($docId, 'intake-')) {
            throw new ValidationException([['path' => '/docId', 'message' => 'Ungültige Dokument-ID.']]);
        }
        if ($u->adoptedDocId !== '') { throw new ConflictHttpException('Datei wurde bereits übernommen.'); }
        $this->storage->copy($u->storageId(), $docId);
        $u->adoptedDocId = $docId;
        $this->audit($r, 'admin', 'datei_uebernommen', ['datei' => $u->name, 'fahrzeug' => $u->vehicleId]);
        $this->em->flush();
    }

    /** @return array<string, mixed> */
    public function summary(DataRequest $r): array
    {
        $subs = $this->submissions($r);
        $c = $this->em->find(Customer::class, $r->customerId);
        $lastMail = $this->em->getRepository(IntakeMail::class)->findOneBy(['requestId' => $r->id], ['at' => 'DESC']);

        return [
            'id' => $r->id, 'customerId' => $r->customerId, 'customerName' => $c?->name ?? '', 'status' => $this->status($r, $subs),
            'vehicleIds' => $r->vehicleIds(), 'submittedCount' => \count(array_filter($subs, static fn ($s) => $s->state === 'abgesendet')),
            'createdAt' => $r->createdAt->format(\DATE_ATOM), 'expiresAt' => $r->expiresAt?->format(\DATE_ATOM) ?? '', 'hasLink' => $r->tokenHash !== null,
            'lastMailAt' => $lastMail?->at->format(\DATE_ATOM) ?? '', 'lastMailStatus' => $lastMail?->status ?? '',
        ];
    }

    /** @return list<array<string, mixed>> */
    public function listAll(): array
    {
        return array_map(fn (DataRequest $r) => $this->summary($r), $this->em->getRepository(DataRequest::class)->findBy([], ['createdAt' => 'DESC']));
    }

    /** @return array<string, mixed> */
    public function detail(DataRequest $r): array
    {
        $subs = [];
        foreach ($this->submissions($r) as $s) { $subs[$s->vehicleId] = $s; }
        $vehicles = [];
        foreach ($r->vehicles as $v) {
            $s = $subs[$v['vehicleId']] ?? null;
            $vehicles[] = ['vehicleId' => $v['vehicleId'], 'label' => $this->vehicleLabel($this->em->find(Vehicle::class, $v['vehicleId'])), 'fields' => $v['fields'],
                'values' => $s?->values ?: new \stdClass(), 'state' => $s?->state ?? 'offen', 'savedAt' => $s?->savedAt?->format(\DATE_ATOM) ?? '',
                'submittedAt' => $s?->submittedAt?->format(\DATE_ATOM) ?? '', 'review' => $s?->review ?: new \stdClass(),
                'uploads' => array_map(static fn (IntakeUpload $u) => ['id' => $u->id, 'kind' => $u->kind, 'name' => $u->name, 'mime' => $u->mime, 'size' => $u->size,
                    'uploadedAt' => $u->uploadedAt->format(\DATE_ATOM), 'adoptedDocId' => $u->adoptedDocId], $this->uploads($r, $v['vehicleId']))];
        }
        $mails = array_map(static fn (IntakeMail $m) => ['id' => $m->id, 'kind' => $m->kind, 'recipient' => $m->recipient, 'subject' => $m->subject, 'status' => $m->status,
            'error' => $m->error, 'at' => $m->at->format(\DATE_ATOM)], $this->em->getRepository(IntakeMail::class)->findBy(['requestId' => $r->id], ['at' => 'DESC']));
        $audit = array_map(static fn (IntakeAudit $a) => ['id' => $a->id, 'at' => $a->at->format(\DATE_ATOM), 'actor' => $a->actor, 'action' => $a->action, 'detail' => $a->detail ?: new \stdClass()],
            $this->em->getRepository(IntakeAudit::class)->findBy(['requestId' => $r->id], ['at' => 'DESC']));

        return $this->summary($r) + ['expiryDays' => $r->expiryDays, 'inviteSubject' => $r->inviteSubject, 'inviteBody' => $r->inviteBody,
            'reminderSubject' => $r->reminderSubject, 'reminderBody' => $r->reminderBody, 'tokenIssuedAt' => $r->tokenIssuedAt?->format(\DATE_ATOM) ?? '',
            'revokedAt' => $r->revokedAt?->format(\DATE_ATOM) ?? '', 'completedAt' => $r->completedAt?->format(\DATE_ATOM) ?? '',
            'vehicles' => $vehicles, 'mails' => $mails, 'audit' => $audit, 'mailConfigured' => $this->mailer->isConfigured()];
    }

    // ---------- public (token) ----------

    /** Resolves a raw token. Throws 404 for unknown, 410 for revoked/expired. Completed requests resolve read-only. */
    public function byToken(string $raw): DataRequest
    {
        if (!preg_match('/^[A-Za-z0-9_-]{40,64}$/', $raw)) { throw new NotFoundHttpException('Dieser Link ist ungültig.'); }
        $r = $this->em->getRepository(DataRequest::class)->findOneBy(['tokenHash' => self::hashToken($raw)]);
        if ($r === null) { throw new NotFoundHttpException('Dieser Link ist ungültig oder wurde durch einen neueren Link ersetzt.'); }
        $st = $this->status($r);
        if ($st === 'widerrufen') { throw new HttpException(410, 'Dieser Link wurde zurückgezogen.'); }
        if ($st === 'abgelaufen') { throw new HttpException(410, 'Dieser Link ist abgelaufen. Bitte fordern Sie einen neuen Link an.'); }

        return $r;
    }

    private function writableVehicle(DataRequest $r, string $vehicleId): IntakeSubmission
    {
        if ($this->status($r) === 'abgeschlossen') { throw new ConflictHttpException('Alle Angaben wurden bereits abgesendet.'); }
        if ($r->fieldsFor($vehicleId) === null) { throw new NotFoundHttpException('Fahrzeug nicht gefunden.'); }
        $s = $this->submission($r, $vehicleId);
        if ($s->state === 'abgesendet') { throw new ConflictHttpException('Dieses Fahrzeug wurde bereits abgesendet.'); }

        return $s;
    }

    /** Only explicitly released vehicles and fields – no internal notes, costs, codings, VIN or other vehicle data. */
    public function publicView(DataRequest $r): array
    {
        $c = $this->em->find(Customer::class, $r->customerId);
        $subs = [];
        foreach ($this->submissions($r) as $s) { $subs[$s->vehicleId] = $s; }
        $status = $this->status($r, array_values($subs));
        $vehicles = [];
        foreach ($r->vehicles as $v) {
            $s = $subs[$v['vehicleId']] ?? null;
            $vehicles[] = ['vehicleId' => $v['vehicleId'], 'label' => $this->vehicleLabel($this->em->find(Vehicle::class, $v['vehicleId'])),
                'fields' => array_filter($v['fields'], static fn ($m) => $m !== 'aus'), 'values' => $s?->values ?: new \stdClass(), 'state' => $s?->state ?? 'offen',
                'savedAt' => $s?->savedAt?->format(\DATE_ATOM) ?? '', 'submittedAt' => $s?->submittedAt?->format(\DATE_ATOM) ?? '',
                'uploads' => array_map(static fn (IntakeUpload $u) => ['id' => $u->id, 'kind' => $u->kind, 'name' => $u->name, 'size' => $u->size], $this->uploads($r, $v['vehicleId']))];
        }

        return ['customerName' => $c?->name ?? '', 'status' => $status, 'readOnly' => $status === 'abgeschlossen', 'expiresAt' => $r->expiresAt?->format(\DATE_ATOM) ?? '',
            'maxUploadBytes' => $this->uploadMaxBytes(), 'maxFilesPerKind' => self::MAX_FILES_PER_KIND, 'vehicles' => $vehicles];
    }

    /** @return array<string, string> errors (empty = ok) */
    public function save(DataRequest $r, string $vehicleId, mixed $values, bool $submit): array
    {
        $s = $this->writableVehicle($r, $vehicleId);
        [$clean, $err] = IntakeFields::validate($values, $r->fieldsFor($vehicleId) ?? [], $this->fileCounts($r, $vehicleId), $submit);
        // invalid values are never stored; the customer corrects them first (drafts may still leave required fields empty)
        if ($err) { return $err; }
        $now = new \DateTimeImmutable();
        $s->values = $clean;
        $s->savedAt = $now;
        if ($submit) {
            $s->state = 'abgesendet'; $s->submittedAt = $now;
            $this->audit($r, 'kunde', 'fahrzeug_abgesendet', ['fahrzeug' => $vehicleId]);
        } else {
            if ($s->state === 'offen') { $this->audit($r, 'kunde', 'erste_eingabe', ['fahrzeug' => $vehicleId]); }
            $s->state = 'entwurf';
        }
        $this->em->flush();
        if ($submit && $this->status($r) === 'abgeschlossen') {
            $r->completedAt = $now;
            $this->audit($r, 'system', 'abgeschlossen');
            $this->em->flush();
        }

        return [];
    }

    /**
     * @param array<mixed> $all vehicleId → values
     * @return array<string, array<string, string>> vehicleId → errors; nothing is submitted unless every vehicle is valid
     */
    public function submitAll(DataRequest $r, array $all): array
    {
        $errors = [];
        $open = array_filter($r->vehicleIds(), fn ($vid) => $this->submission($r, $vid)->state !== 'abgesendet');
        foreach (array_keys($all) as $vid) { if (!\in_array($vid, $open, true)) { $errors[(string) $vid] = ['_' => 'Fahrzeug nicht offen oder nicht freigegeben.']; } }
        foreach ($open as $vid) {
            [, $err] = IntakeFields::validate($all[$vid] ?? $this->submission($r, $vid)->values, $r->fieldsFor($vid) ?? [], $this->fileCounts($r, $vid), true);
            if ($err) { $errors[$vid] = $err; }
        }
        if ($errors) {
            foreach ($open as $vid) { if (isset($all[$vid]) && !isset($errors[$vid])) { $this->save($r, $vid, $all[$vid], false); } }

            return $errors;
        }
        foreach ($open as $vid) { $this->save($r, $vid, $all[$vid] ?? $this->submission($r, $vid)->values, true); }

        return [];
    }

    /** @param resource $stream */
    public function addUpload(DataRequest $r, string $vehicleId, string $kind, string $fileName, $stream, ?int $declaredLength): IntakeUpload
    {
        $this->writableVehicle($r, $vehicleId);
        if (!\in_array($kind, ['foto', 'dokument'], true)) { throw new ValidationException([['path' => '/kind', 'message' => 'foto oder dokument.']]); }
        $field = $kind === 'foto' ? 'photos' : 'documents';
        if (($r->fieldsFor($vehicleId)[$field] ?? 'aus') === 'aus') { throw new ValidationException([['path' => "/$field", 'message' => 'Dieses Feld ist nicht freigegeben.']]); }
        if ($this->fileCounts($r, $vehicleId)[$kind] >= self::MAX_FILES_PER_KIND) { throw new ConflictHttpException('Höchstens '.self::MAX_FILES_PER_KIND.' Dateien pro Bereich.'); }
        $max = $this->uploadMaxBytes();
        if ($declaredLength !== null && $declaredLength > $max) { throw new HttpException(413, 'Datei ist zu groß (max. '.round($max / 1048576).' MB).'); }
        $name = preg_replace('/[\x00-\x1F\x7F\/\\\\]/u', '', basename(str_replace('\\', '/', $fileName))) ?? '';
        $name = mb_substr(trim($name), 0, 200) ?: 'datei';
        $u = new IntakeUpload(self::uuid(), $r->id, $vehicleId, $kind, $name, 'application/octet-stream', 0);
        try {
            $size = $this->storage->writeStream($u->storageId(), $stream, $max);
        } catch (HttpException $ex) {
            if ($ex->getStatusCode() === 413) { throw new HttpException(413, 'Datei ist zu groß (max. '.round($max / 1048576).' MB).'); }
            throw $ex;
        }
        $mime = (new \finfo(\FILEINFO_MIME_TYPE))->file($this->storage->path($u->storageId())) ?: '';
        if ($size === 0 || !\in_array($mime, $kind === 'foto' ? self::FOTO_MIME : self::DOC_MIME, true)) {
            $this->storage->delete($u->storageId());
            throw new HttpException(415, $kind === 'foto' ? 'Nur Fotos im Format JPG, PNG, WebP oder HEIC.' : 'Nur PDF oder Bilder (JPG, PNG, WebP, HEIC).');
        }
        $u->mime = $mime; $u->size = $size;
        $this->em->persist($u);
        $s = $this->submission($r, $vehicleId);
        if ($s->state === 'offen') { $s->state = 'entwurf'; $s->savedAt = new \DateTimeImmutable(); }
        $this->audit($r, 'kunde', 'datei_hochgeladen', ['fahrzeug' => $vehicleId, 'art' => $kind, 'datei' => $name]);
        $this->em->flush();

        return $u;
    }

    public function deleteUpload(DataRequest $r, string $uploadId): void
    {
        $u = $this->upload($r, $uploadId);
        $this->writableVehicle($r, $u->vehicleId);
        $this->storage->delete($u->storageId());
        $this->em->remove($u);
        $this->audit($r, 'kunde', 'datei_geloescht', ['fahrzeug' => $u->vehicleId, 'datei' => $u->name]);
        $this->em->flush();
    }
}
