<?php

declare(strict_types=1);

namespace App\Controller;

use App\Intake\IntakeService;
use App\Service\Json;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;
use Symfony\Component\Routing\Attribute\Route;

/** Admin side of vehicle-data requests (behind login + CSRF like every /api route). */
#[Route('/api/requests')]
final class IntakeAdminController
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];

    public function __construct(private readonly IntakeService $svc) {}

    #[Route('', name: 'api_requests_list', methods: ['GET'])]
    public function list(): JsonResponse { return new JsonResponse($this->svc->listAll(), 200, self::NO_STORE); }

    #[Route('', name: 'api_requests_create', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        return new JsonResponse($this->svc->detail($this->svc->create(Json::body($request))), 201, self::NO_STORE);
    }

    #[Route('/{id}', name: 'api_requests_get', methods: ['GET'])]
    public function get(string $id): JsonResponse { return new JsonResponse($this->svc->detail($this->svc->get($id)), 200, self::NO_STORE); }

    #[Route('/{id}', name: 'api_requests_put', methods: ['PUT'])]
    public function update(string $id, Request $request): JsonResponse
    {
        $r = $this->svc->get($id);
        $this->svc->update($r, Json::body($request));

        return new JsonResponse($this->svc->detail($r), 200, self::NO_STORE);
    }

    #[Route('/{id}', name: 'api_requests_delete', methods: ['DELETE'])]
    public function delete(string $id): Response { $this->svc->deleteDraft($this->svc->get($id)); return new Response(null, 204); }

    /** Generates a NEW link (older links stop working). The URL is returned once and stored nowhere. */
    #[Route('/{id}/link', name: 'api_requests_link', methods: ['POST'])]
    public function link(string $id): JsonResponse { return new JsonResponse($this->svc->createLink($this->svc->get($id)), 200, self::NO_STORE); }

    #[Route('/{id}/preview', name: 'api_requests_preview', methods: ['GET'])]
    public function preview(string $id, Request $request): JsonResponse
    {
        $r = $this->svc->get($id);
        $kind = $request->query->get('kind') === 'erinnerung' ? 'erinnerung' : 'einladung';

        return new JsonResponse($this->svc->render($r, $kind, '[Persönlicher Link – wird erst beim Versand erzeugt]'), 200, self::NO_STORE);
    }

    #[Route('/{id}/send', name: 'api_requests_send', methods: ['POST'])]
    public function send(string $id, Request $request): JsonResponse
    {
        $r = $this->svc->get($id);
        $res = $this->svc->send($r, (string) (Json::body($request)['kind'] ?? ''));

        return new JsonResponse($res + ['request' => $this->svc->detail($r)], 200, self::NO_STORE);
    }

    #[Route('/{id}/revoke', name: 'api_requests_revoke', methods: ['POST'])]
    public function revoke(string $id): JsonResponse
    {
        $r = $this->svc->get($id);
        $this->svc->revoke($r);

        return new JsonResponse($this->svc->detail($r), 200, self::NO_STORE);
    }

    #[Route('/{id}/review', name: 'api_requests_review', methods: ['POST'])]
    public function review(string $id, Request $request): JsonResponse
    {
        $r = $this->svc->get($id);
        $this->svc->review($r, Json::body($request));

        return new JsonResponse($this->svc->detail($r), 200, self::NO_STORE);
    }

    #[Route('/{id}/uploads/{uploadId}/adopt', name: 'api_requests_upload_adopt', methods: ['POST'])]
    public function adopt(string $id, string $uploadId, Request $request): JsonResponse
    {
        $r = $this->svc->get($id);
        $u = $this->svc->upload($r, $uploadId);
        $this->svc->adoptUpload($r, $u, Json::body($request)['docId'] ?? null);

        return new JsonResponse(['docId' => $u->adoptedDocId, 'name' => $u->name, 'mime' => $u->mime, 'size' => $u->size], 200, self::NO_STORE);
    }

    #[Route('/{id}/uploads/{uploadId}/file', name: 'api_requests_upload_file', methods: ['GET'])]
    public function file(string $id, string $uploadId): Response
    {
        $u = $this->svc->upload($this->svc->get($id), $uploadId);
        $res = new BinaryFileResponse($this->svc->filePath($u), 200, [], false, null, false, false);
        $res->headers->set('Content-Type', $u->mime);
        $res->headers->set('X-Content-Type-Options', 'nosniff');
        $res->headers->set('Cache-Control', 'private, no-store');
        $res->setContentDisposition(ResponseHeaderBag::DISPOSITION_ATTACHMENT, $u->name, preg_replace('/[^A-Za-z0-9._-]/', '_', $u->name) ?: 'datei');

        return $res;
    }
}
