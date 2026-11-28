<?php

declare(strict_types=1);

namespace App\Entity\Intake;

use Doctrine\ORM\Mapping as ORM;

/** External vehicle-data request for one customer. Only the SHA-256 hash of the access token is stored. */
#[ORM\Entity]
#[ORM\Table(name: 'intake_request')]
#[ORM\Index(name: 'idx_intake_request_customer', columns: ['customer_id'])]
#[ORM\UniqueConstraint(name: 'uniq_intake_request_token', columns: ['token_hash'])]
class DataRequest
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    public string $id;

    #[ORM\Column(name: 'customer_id', type: 'string', length: 64)]
    public string $customerId = '';

    /** @var list<array{vehicleId: string, fields: array<string, string>}> */
    #[ORM\Column(type: 'json')]
    public array $vehicles = [];

    #[ORM\Column(name: 'token_hash', type: 'string', length: 64, nullable: true)]
    public ?string $tokenHash = null;

    #[ORM\Column(name: 'token_issued_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $tokenIssuedAt = null;

    /** entwurf | versendet | widerrufen – the shown status is derived (IntakeService::status). */
    #[ORM\Column(name: 'base_status', type: 'string', length: 16)]
    public string $baseStatus = 'entwurf';

    #[ORM\Column(name: 'expiry_days', type: 'integer')]
    public int $expiryDays = 14;

    #[ORM\Column(name: 'expires_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $expiresAt = null;

    #[ORM\Column(name: 'invite_subject', type: 'string', length: 255)]
    public string $inviteSubject = '';

    #[ORM\Column(name: 'invite_body', type: 'text')]
    public string $inviteBody = '';

    #[ORM\Column(name: 'reminder_subject', type: 'string', length: 255)]
    public string $reminderSubject = '';

    #[ORM\Column(name: 'reminder_body', type: 'text')]
    public string $reminderBody = '';

    #[ORM\Column(name: 'created_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $createdAt;

    #[ORM\Column(name: 'updated_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $updatedAt;

    #[ORM\Column(name: 'completed_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $completedAt = null;

    #[ORM\Column(name: 'revoked_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $revokedAt = null;

    public function __construct(string $id)
    {
        $this->id = $id;
        $this->createdAt = $this->updatedAt = new \DateTimeImmutable();
    }

    /** @return list<string> */
    public function vehicleIds(): array { return array_values(array_map(static fn (array $v) => $v['vehicleId'], $this->vehicles)); }

    /** @return array<string, string>|null */
    public function fieldsFor(string $vehicleId): ?array
    {
        foreach ($this->vehicles as $v) { if ($v['vehicleId'] === $vehicleId) { return $v['fields']; } }

        return null;
    }
}
