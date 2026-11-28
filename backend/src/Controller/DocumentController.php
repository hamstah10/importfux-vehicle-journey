<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Record\DocumentMeta;
use App\Service\DocumentStorage;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

/** Private document blobs. Only reachable through the authenticated firewall – never served by Nginx directly. */
#[Route('/api/documents/{id}/file', requirements: ['id' => '[A-Za-z0-9._:-]{1,64}'])]
final class DocumentController
{
    public function __construct(private readonly DocumentStorage $storage) {}

    #[Route('', name: 'api_document_upload', methods: ['PUT'])]
    public function upload(string $id, Request $request): JsonResponse
    {
        $size = $this->storage->writeStream($id, $request->getContent(true));

        return new JsonResponse(['id' => $id, 'size' => $size], 201);
    }

    #[Route('', name: 'api_document_download', methods: ['GET'])]
    public function download(string $id, EntityManagerInterface $em): Response
    {
        if (!$this->storage->exists($id)) { throw new NotFoundHttpException('Dokument nicht gefunden.'); }
        $meta = $em->find(DocumentMeta::class, $id);
        $r = new BinaryFileResponse($this->storage->path($id), 200, [], false, null, false, false);
        $r->headers->set('Content-Type', $meta?->mime ?: 'application/octet-stream');
        $r->headers->set('X-Content-Type-Options', 'nosniff');
        $r->headers->set('Cache-Control', 'private, no-store');
        $name = $meta?->name ?: $id;
        $r->setContentDisposition(ResponseHeaderBag::DISPOSITION_ATTACHMENT, $name, preg_replace('/[^A-Za-z0-9._-]/', '_', $name) ?: 'dokument');

        return $r;
    }

    #[Route('', name: 'api_document_delete', methods: ['DELETE'])]
    public function delete(string $id): Response
    {
        $this->storage->delete($id);

        return new Response(null, 204);
    }
}
