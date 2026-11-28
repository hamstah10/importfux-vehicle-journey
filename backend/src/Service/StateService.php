<?php

declare(strict_types=1);

namespace App\Service;

use App\Entity\AppSettings;
use App\Resource\RecordMapper;
use App\Resource\ResourceRegistry;
use Doctrine\ORM\EntityManagerInterface;

/** Builds the complete AppData object for the frontend. */
final class StateService
{
    public function __construct(private readonly EntityManagerInterface $em, private readonly RecordMapper $mapper) {}

    /** @return array<string, mixed> */
    public function export(): array
    {
        $out = [];
        foreach (ResourceRegistry::all() as $resource => $spec) {
            $rows = $this->em->getRepository($spec['class'])->findBy([], ['id' => 'ASC']);
            $out[$resource] = array_map(fn ($e) => $this->mapper->toArray($resource, $e), $rows);
        }
        $settings = $this->em->find(AppSettings::class, 1);
        $out['settings'] = $settings?->data;

        return $out;
    }
}
