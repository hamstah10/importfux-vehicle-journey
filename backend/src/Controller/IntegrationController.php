<?php

declare(strict_types=1);

namespace App\Controller;

use App\Provider\Ai\AiProviderInterface;
use App\Provider\ProviderException;
use App\Provider\Vin\VinProviderInterface;
use App\Resource\ValidationException;
use App\Service\Json;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\Routing\Attribute\Route;

/** Server-side proxies; provider secrets exist only in server env. Contracts: docs/INTEGRATION.md. */
final class IntegrationController
{
    #[Route('/api/ai/chat', name: 'api_ai_chat', methods: ['POST'])]
    public function chat(Request $request, AiProviderInterface $ai): JsonResponse
    {
        $d = Json::body($request);
        $e = [];
        if (($d['locale'] ?? null) !== 'de-DE') { $e[] = ['path' => '/locale', 'message' => 'de-DE erwartet.']; }
        if (!\is_string($d['template'] ?? null) || mb_strlen($d['template']) > 100) { $e[] = ['path' => '/template', 'message' => 'Text erwartet.']; }
        if (!\is_array($d['messages'] ?? null) || !array_is_list($d['messages']) || \count($d['messages']) === 0 || \count($d['messages']) > 100) {
            $e[] = ['path' => '/messages', 'message' => 'Liste (1–100) erwartet.'];
        } else {
            foreach ($d['messages'] as $i => $m) {
                if (!\is_array($m) || !\in_array($m['role'] ?? null, ['user', 'assistant'], true) || !\is_string($m['content'] ?? null) || mb_strlen($m['content']) > 50000) {
                    $e[] = ['path' => "/messages/$i", 'message' => 'role user|assistant und content (max. 50000) erwartet.'];
                }
            }
        }
        if (!\is_array($d['context'] ?? null)) { $e[] = ['path' => '/context', 'message' => 'Objekt erwartet.']; }
        if (\strlen($request->getContent()) > 2_000_000) { $e[] = ['path' => '/', 'message' => 'Anfrage zu groß.']; }
        if ($e) { throw new ValidationException($e); }
        if (!$ai->isConfigured()) { throw new HttpException(503, 'KI-Provider ist auf dem Server nicht konfiguriert.'); }
        try {
            return new JsonResponse($ai->chat($d['template'], $d['messages'], $d['context']));
        } catch (ProviderException $ex) {
            throw new HttpException(502, $ex->getMessage());
        }
    }

    #[Route('/api/vin/decode', name: 'api_vin_decode', methods: ['POST'])]
    public function vin(Request $request, VinProviderInterface $vin): JsonResponse
    {
        $d = Json::body($request);
        $v = $d['vin'] ?? null;
        // Syntax only (17 chars, no I/O/Q). No mandatory US check digit – non-US markets do not require it.
        if (!\is_string($v) || !preg_match('/^[A-HJ-NPR-Z0-9]{17}$/', strtoupper($v))) {
            throw new ValidationException([['path' => '/vin', 'message' => '17 Zeichen, ohne I, O, Q.']]);
        }
        if (!$vin->isConfigured()) { throw new HttpException(503, 'VIN-Provider ist auf dem Server nicht konfiguriert.'); }
        try {
            return new JsonResponse($vin->decode(strtoupper($v)));
        } catch (ProviderException $ex) {
            throw new HttpException(502, $ex->getMessage());
        }
    }
}
