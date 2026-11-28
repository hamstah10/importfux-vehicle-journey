<?php

declare(strict_types=1);

namespace App\Entity\Intake;

use Doctrine\ORM\Mapping as ORM;

/** Customer upload, stored privately via DocumentStorage under id "intake-<id>". */
#[ORM\Entity]
#[ORM\Table(name: 'intake_upload')]
#[ORM\Index(name: 'idx_intake_upload_request', columns: ['request_id'])]
class IntakeUpload
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    public string $id;

    #[ORM\Column(name: 'request_id', type: 'string', length: 36)]
    public string $requestId;

    #[ORM\Column(name: 'vehicle_id', type: 'string', length: 64)]
    public string $vehicleId;

    /** foto | dokument */
    #[ORM\Column(type: 'string', length: 16)]
    public string $kind;

    #[ORM\Column(name: 'file_name', type: 'string', length: 255)]
    public string $name;

    #[ORM\Column(type: 'string', length: 100)]
    public string $mime;

    #[ORM\Column(name: 'size_bytes', type: 'integer')]
    public int $size;

    #[ORM\Column(name: 'uploaded_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $uploadedAt;

    #[ORM\Column(name: 'adopted_doc_id', type: 'string', length: 64)]
    public string $adoptedDocId = '';

    public function __construct(string $id, string $requestId, string $vehicleId, string $kind, string $name, string $mime, int $size)
    {
        $this->id = $id; $this->requestId = $requestId; $this->vehicleId = $vehicleId; $this->kind = $kind;
        $this->name = $name; $this->mime = $mime; $this->size = $size; $this->uploadedAt = new \DateTimeImmutable();
    }

    public function storageId(): string { return 'intake-'.$this->id; }
}
