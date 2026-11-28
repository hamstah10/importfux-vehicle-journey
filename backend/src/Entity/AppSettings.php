<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Singleton row (id = 1) holding the frontend Settings object. */
#[ORM\Entity]
#[ORM\Table(name: 'app_settings')]
class AppSettings
{
    #[ORM\Id]
    #[ORM\Column(type: 'integer')]
    public int $id = 1;

    /** @var array<string, mixed> */
    #[ORM\Column(type: 'json')]
    public array $data = [];

    #[ORM\Column(name: 'server_updated_at', type: 'datetime_immutable')]
    public \DateTimeImmutable $serverUpdatedAt;

    public function __construct()
    {
        $this->serverUpdatedAt = new \DateTimeImmutable();
    }
}
