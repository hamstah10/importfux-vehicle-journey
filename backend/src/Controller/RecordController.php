<?php

declare(strict_types=1);

namespace App\Controller;

use App\Resource\RecordMapper;
use App\Resource\ValidationException;
use App\Service\DocumentStorage;
use App\Service\Json;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

/** Generic REST endpoints for every collection in ResourceRegistry: /api/records/{resource}[/{id}]. */
#[Route('/api/records/{resource}', requirements: ['resource' => '[A-Za-z]+'])]
final class RecordController
{
    public function __construct(private readonly EntityManagerInterface $em, private readonly RecordMapper $mapper) {}

    #[Route('', name: 'api_records_list', methods: ['GET'])]
    public function list(string $resource): JsonResponse
    {
        $spec = $this->spec($resource);
        $rows = $this->em->getRepository($spec['class'])->findBy([], ['id' => 'ASC']);

        return new JsonResponse(array_map(fn ($e) => $this->mapper->toArray($resource, $e), $rows));
    }

    #[Route('/{id}', name: 'api_records_get', methods: ['GET'], requirements: ['id' => '[A-Za-z0-9._:-]{1,64}'])]
    public function get(string $resource, string $id): JsonResponse
    {
        $spec = $this->spec($resource);
        $e = $this->em->find($spec['class'], $id) ?? throw new NotFoundHttpException('Datensatz nicht gefunden.');

        return new JsonResponse($this->mapper->toArray($resource, $e));
    }

    /** Create or replace (idempotent upsert). Body must be the complete record; path ID must match. */
    #[Route('/{id}', name: 'api_records_put', methods: ['PUT'], requirements: ['id' => '[A-Za-z0-9._:-]{1,64}'])]
    public function put(string $resource, string $id, Request $request): JsonResponse
    {
        $spec = $this->spec($resource);
        $data = Json::body($request);
        if (($data[$spec['idField']] ?? null) !== $id) {
            throw new ValidationException([['path' => '/'.$spec['idField'], 'message' => 'ID im Pfad und im Body stimmen nicht überein.']]);
        }
        $existing = $this->em->find($spec['class'], $id);
        $entity = $this->mapper->hydrate($resource, $data, $existing);
        $this->em->persist($entity);
        $this->em->flush();

        return new JsonResponse($this->mapper->toArray($resource, $entity), $existing ? 200 : 201);
    }

    #[Route('/{id}', name: 'api_records_delete', methods: ['DELETE'], requirements: ['id' => '[A-Za-z0-9._:-]{1,64}'])]
    public function delete(string $resource, string $id, DocumentStorage $storage): Response
    {
        $spec = $this->spec($resource);
        $e = $this->em->find($spec['class'], $id);
        if ($e !== null) {
            $this->em->remove($e);
            $this->em->flush();
        }
        if ($resource === 'docs') { $storage->delete($id); }

        return new Response(null, 204);
    }

    /** @return array{class: class-string<\App\Entity\AbstractRecord>, idField: string, fields: array<string, array{0: string, 1: mixed}>} */
    private function spec(string $resource): array
    {
        try {
            return $this->mapper->spec($resource);
        } catch (\InvalidArgumentException) {
            throw new NotFoundHttpException('Unbekannte Ressource.');
        }
    }
}
