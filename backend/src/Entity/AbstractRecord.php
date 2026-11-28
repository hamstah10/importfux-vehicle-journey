<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

/** Base for every synchronised frontend record. IDs are generated client-side (UUIDs or deterministic seed IDs). */
#[ORM\MappedSuperclass]
abstract class AbstractRecord
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 64)]
    #[Assert\NotBlank]
    #[Assert\Regex(pattern: '/^[A-Za-z0-9._:-]{1,64}$/')]
    public string $id = '';

    #[ORM\Column(name: 'server_updated_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $serverUpdatedAt;

    public function __construct()
    {
        $this->serverUpdatedAt = new \DateTimeImmutable();
    }
}
