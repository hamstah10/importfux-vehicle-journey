<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Csrf\CsrfToken;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

/**
 * CSRF protection for every state-changing /api request (login and logout included):
 * 1. Origin (if sent) must match the request host (same-origin only, no CORS).
 * 2. Header X-CSRF-Token must match the session token from GET /api/auth/session.
 * Runs before the security firewall (priority 8) so json_login is protected too.
 */
final class CsrfSubscriber implements EventSubscriberInterface
{
    public function __construct(private readonly CsrfTokenManagerInterface $csrf) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::REQUEST => ['onRequest', 20]];
    }

    public function onRequest(RequestEvent $event): void
    {
        $r = $event->getRequest();
        if (!$event->isMainRequest() || !str_starts_with($r->getPathInfo(), '/api/')) { return; }
        if (\in_array($r->getMethod(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            if ($r->getPathInfo() === '/api/auth/logout') { $event->setResponse(new JsonResponse(['error' => ['message' => 'Nur POST.']], 405)); }
            return;
        }
        $origin = $r->headers->get('Origin');
        if ($origin !== null && $origin !== $r->getSchemeAndHttpHost()) {
            $event->setResponse(new JsonResponse(['error' => ['message' => 'Fremde Herkunft abgelehnt.']], 403));
            return;
        }
        // Public intake: no session/cookie auth – the custom X-Intake-Token header is the credential and cannot be
        // sent cross-site without a CORS preflight (which is never granted), so no session CSRF token is needed.
        if (str_starts_with($r->getPathInfo(), '/api/public/')) {
            if ((string) $r->headers->get('X-Intake-Token', '') === '') {
                $event->setResponse(new JsonResponse(['error' => ['message' => 'Zugangsschlüssel fehlt.']], 403));
            }
            return;
        }
        $token = (string) $r->headers->get('X-CSRF-Token', '');
        if ($token === '' || !$r->hasSession() || !$this->csrf->isTokenValid(new CsrfToken('api', $token))) {
            $event->setResponse(new JsonResponse(['error' => ['message' => 'CSRF-Token fehlt oder ist ungültig. Seite neu laden.', 'code' => 'csrf']], 403));
        }
    }
}
