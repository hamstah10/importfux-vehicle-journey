<?php

declare(strict_types=1);

namespace App\Entity\Intake;

use Doctrine\ORM\Mapping as ORM;

/** Append-only audit trail per request. Never contains the access token. */
#[ORM\Entity]
#[ORM\Table(name: 'intake_audit')]
#[ORM\Index(name: 'idx_intake_audit_request', columns: ['request_id'])]
class IntakeAudit
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    public string $id;

    #[ORM\Column(name: 'request_id', type: 'string', length: 36)]
    public string $requestId;

    #[ORM\Column(name: 'at_time', type: 'datetime_immutable')]
    public \DateTimeImmutable $at;

    /** admin | kunde | system */
    #[ORM\Column(type: 'string', length: 16)]
    public string $actor;

    #[ORM\Column(type: 'string', length: 64)]
    public string $action;

    /** @var array<string, mixed> */
    #[ORM\Column(type: 'json')]
    public array $detail = [];

    /** @param array<string, mixed> $detail */
    public function __construct(string $id, string $requestId, string $actor, string $action, array $detail = [])
    {
        $this->id = $id; $this->requestId = $requestId; $this->actor = $actor; $this->action = $action; $this->detail = $detail; $this->at = new \DateTimeImmutable();
    }
}
