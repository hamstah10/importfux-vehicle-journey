<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;

/**
 * Runs after Symfony migrated the session and cleared old CSRF tokens (session fixation protection),
 * then adds a fresh CSRF token to the JSON login response.
 */
final class LoginCsrfSubscriber implements EventSubscriberInterface
{
    public function __construct(private readonly CsrfTokenManagerInterface $csrf) {}

    public static function getSubscribedEvents(): array
    {
        return [LoginSuccessEvent::class => ['onLogin', -1000]];
    }

    public function onLogin(LoginSuccessEvent $event): void
    {
        $response = $event->getResponse();
        if (!$response instanceof JsonResponse) { return; }
        $data = json_decode((string) $response->getContent(), true) ?: [];
        $data['csrfToken'] = $this->csrf->getToken('api')->getValue();
        $response->setData($data);
    }
}
