<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Intake\DataRequest;
use App\Intake\IntakeService;
use App\Resource\ValidationException;
use App\Service\Json;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Public customer endpoints. No session, no login: the access token in header X-Intake-Token is the only credential
 * (never in the URL, so it cannot end up in access logs). Everything is scoped to the request of that token.
 * Response headers: no-store, noindex, no-referrer (added by PublicIntakeHeadersSubscriber).
 */
#[Route('/api/public/intake')]
final class IntakePublicController
{
    public function __construct(
        private readonly IntakeService $svc,
        #[Autowire(service: 'limiter.intake_public')] private readonly RateLimiterFactoryInterface $publicLimiter,
        #[Autowire(service: 'limiter.intake_token_fail')] private readonly RateLimiterFactoryInterface $failLimiter,
        #[Autowire(service: 'limiter.intake_upload')] private readonly RateLimiterFactoryInterface $uploadLimiter,
    ) {}

    private function resolve(Request $request): DataRequest
    {
        $ip = $request->getClientIp() ?? 'unknown';
        if (!$this->publicLimiter->create($ip)->consume()->isAccepted()) { throw new TooManyRequestsHttpException(60, 'Zu viele Anfragen. Bitte kurz warten.'); }
        $fail = $this->failLimiter->create($ip);
        if ($fail->consume(0)->getRemainingTokens() <= 0) { throw new TooManyRequestsHttpException(900, 'Zu viele ungültige Versuche. Bitte später erneut versuchen.'); }
        try {
            return $this->svc->byToken((string) $request->headers->get('X-Intake-Token', ''));
        } catch (NotFoundHttpException $e) {
            if (!$fail->consume()->isAccepted()) { throw new TooManyRequestsHttpException(900, 'Zu viele ungültige Versuche. Bitte später erneut versuchen.'); }
            throw $e;
        }
    }

    private static function vid(string $vehicleId): string
    {
        if (!preg_match('/^[A-Za-z0-9._:-]{1,64}$/', $vehicleId)) { throw new NotFoundHttpException('Fahrzeug nicht gefunden.'); }

        return $vehicleId;
    }

    /** @param array<string, string> $errors */
    private static function fail(array $errors): never
    {
        throw new ValidationException(array_map(static fn ($k, $m) => ['path' => "/$k", 'message' => $m], array_keys($errors), $errors), 'Bitte die markierten Angaben prüfen.');
    }

    #[Route('', name: 'api_public_intake_view', methods: ['GET'])]
    public function view(Request $request): JsonResponse { return new JsonResponse($this->svc->publicView($this->resolve($request))); }

    #[Route('/vehicles/{vehicleId}/save', name: 'api_public_intake_save', methods: ['POST'])]
    public function save(string $vehicleId, Request $request): JsonResponse
    {
        $r = $this->resolve($request);
        if ($e = $this->svc->save($r, self::vid($vehicleId), Json::body($request)['values'] ?? null, false)) { self::fail($e); }

        return new JsonResponse($this->svc->publicView($r));
    }

    #[Route('/vehicles/{vehicleId}/submit', name: 'api_public_intake_submit', methods: ['POST'])]
    public function submit(string $vehicleId, Request $request): JsonResponse
    {
        $r = $this->resolve($request);
        if ($e = $this->svc->save($r, self::vid($vehicleId), Json::body($request)['values'] ?? null, true)) { self::fail($e); }

        return new JsonResponse($this->svc->publicView($r));
    }

    #[Route('/submit-all', name: 'api_public_intake_submit_all', methods: ['POST'])]
    public function submitAll(Request $request): JsonResponse
    {
        $r = $this->resolve($request);
        $all = Json::body($request)['vehicles'] ?? [];
        if (!\is_array($all) || ($all !== [] && array_is_list($all))) { self::fail(['vehicles' => 'Objekt erwartet.']); }
        if ($errors = $this->svc->submitAll($r, $all)) {
            $flat = [];
            foreach ($errors as $vid => $errs) { foreach ($errs as $f => $m) { $flat["$vid/$f"] = $m; } }
            self::fail($flat);
        }

        return new JsonResponse($this->svc->publicView($r));
    }

    #[Route('/vehicles/{vehicleId}/uploads', name: 'api_public_intake_upload', methods: ['POST'])]
    public function upload(string $vehicleId, Request $request): JsonResponse
    {
        $r = $this->resolve($request);
        if (!$this->uploadLimiter->create($r->id)->consume()->isAccepted()) { throw new TooManyRequestsHttpException(600, 'Zu viele Uploads. Bitte später erneut versuchen.'); }
        $len = $request->headers->get('Content-Length');
        $this->svc->addUpload($r, self::vid($vehicleId), (string) $request->query->get('kind', ''), rawurldecode((string) $request->headers->get('X-File-Name', '')),
            $request->getContent(true), $len !== null && ctype_digit($len) ? (int) $len : null);

        return new JsonResponse($this->svc->publicView($r), 201);
    }

    #[Route('/uploads/{uploadId}', name: 'api_public_intake_upload_delete', methods: ['DELETE'])]
    public function deleteUpload(string $uploadId, Request $request): JsonResponse
    {
        $r = $this->resolve($request);
        $this->svc->deleteUpload($r, $uploadId);

        return new JsonResponse($this->svc->publicView($r));
    }

    /** Explicitly refuse anything else under this prefix with JSON. */
    #[Route('/{rest}', name: 'api_public_intake_fallback', requirements: ['rest' => '.*'], priority: -10)]
    public function fallback(): Response { throw new HttpException(404, 'Nicht gefunden.'); }
}
