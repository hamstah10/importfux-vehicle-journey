<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\AppSettings;
use App\Resource\SettingsValidator;
use App\Resource\ValidationException;
use App\Service\ImportService;
use App\Service\Json;
use App\Service\StateService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

final class StateController
{
    #[Route('/api/state', name: 'api_state', methods: ['GET'])]
    public function state(StateService $state): JsonResponse
    {
        return new JsonResponse($state->export(), 200, ['Cache-Control' => 'no-store']);
    }

    #[Route('/api/settings', name: 'api_settings_put', methods: ['PUT'])]
    public function putSettings(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $data = Json::body($request);
        if ($errors = SettingsValidator::check($data)) { throw new ValidationException($errors); }
        $s = $em->find(AppSettings::class, 1) ?? new AppSettings();
        $s->data = $data;
        $s->serverUpdatedAt = new \DateTimeImmutable();
        $em->persist($s);
        $em->flush();

        return new JsonResponse($s->data);
    }

    /** Explicit backup import. `?dryRun=1` validates and reports duplicates without writing. */
    #[Route('/api/import', name: 'api_import', methods: ['POST'])]
    public function import(Request $request, ImportService $import): JsonResponse
    {
        return new JsonResponse($import->import(Json::body($request), $request->query->getBoolean('dryRun')));
    }
}
