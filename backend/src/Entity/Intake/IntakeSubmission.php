<?php

declare(strict_types=1);

namespace App\Entity\Intake;

use Doctrine\ORM\Mapping as ORM;

/** Customer's proposed values for one vehicle of a request. Never written into the vehicle file automatically. */
#[ORM\Entity]
#[ORM\Table(name: 'intake_submission')]
#[ORM\UniqueConstraint(name: 'uniq_intake_submission', columns: ['request_id', 'vehicle_id'])]
class IntakeSubmission
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    public string $id;

    #[ORM\Column(name: 'request_id', type: 'string', length: 36)]
    public string $requestId;

    #[ORM\Column(name: 'vehicle_id', type: 'string', length: 64)]
    public string $vehicleId;

    /** @var array<string, string> */
    #[ORM\Column(name: 'field_values', type: 'json')]
    public array $values = [];

    /** offen | entwurf | abgesendet */
    #[ORM\Column(type: 'string', length: 16)]
    public string $state = 'offen';

    #[ORM\Column(name: 'saved_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $savedAt = null;

    #[ORM\Column(name: 'submitted_at', type: 'datetime_immutable', nullable: true)]
    public ?\DateTimeImmutable $submittedAt = null;

    /** @var array<string, array{decision: string, at: string}> admin decision per field */
    #[ORM\Column(type: 'json')]
    public array $review = [];

    public function __construct(string $id, string $requestId, string $vehicleId)
    {
        $this->id = $id; $this->requestId = $requestId; $this->vehicleId = $vehicleId;
    }
}
