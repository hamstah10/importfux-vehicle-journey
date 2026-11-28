<?php

declare(strict_types=1);

namespace App\Entity\Intake;

use Doctrine\ORM\Mapping as ORM;

/** Mail history. status is what really happened: gesendet | fehlgeschlagen | nicht_konfiguriert. The link itself is never stored. */
#[ORM\Entity]
#[ORM\Table(name: 'intake_mail')]
#[ORM\Index(name: 'idx_intake_mail_request', columns: ['request_id'])]
class IntakeMail
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    public string $id;

    #[ORM\Column(name: 'request_id', type: 'string', length: 36)]
    public string $requestId;

    /** einladung | erinnerung */
    #[ORM\Column(type: 'string', length: 16)]
    public string $kind;

    #[ORM\Column(type: 'string', length: 254)]
    public string $recipient;

    #[ORM\Column(type: 'string', length: 255)]
    public string $subject;

    #[ORM\Column(type: 'string', length: 24)]
    public string $status;

    #[ORM\Column(name: 'error_message', type: 'string', length: 500)]
    public string $error = '';

    #[ORM\Column(name: 'sent_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $at;

    public function __construct(string $id, string $requestId, string $kind, string $recipient, string $subject, string $status, string $error = '')
    {
        $this->id = $id; $this->requestId = $requestId; $this->kind = $kind; $this->recipient = $recipient;
        $this->subject = mb_substr($subject, 0, 255); $this->status = $status; $this->error = mb_substr($error, 0, 500); $this->at = new \DateTimeImmutable();
    }
}
