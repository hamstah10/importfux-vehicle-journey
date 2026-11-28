<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use App\Resource\ValidationException;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\Security\Core\Exception\AuthenticationException;

/** Uniform JSON errors for /api: {"error": {"message": "...", "violations"?: [...]}}. Internal details are logged, not returned. */
final class ApiExceptionSubscriber implements EventSubscriberInterface
{
    public function __construct(private readonly LoggerInterface $logger) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => ['onException', 0]];
    }

    public function onException(ExceptionEvent $event): void
    {
        if (!str_starts_with($event->getRequest()->getPathInfo(), '/api/')) { return; }
        $e = $event->getThrowable();
        if ($e instanceof AuthenticationException || $e instanceof AccessDeniedException) { return; } // handled by firewall
        if ($e instanceof ValidationException) {
            $event->setResponse(new JsonResponse(['error' => ['message' => $e->getMessage(), 'violations' => $e->violations]], 422));
            return;
        }
        if ($e instanceof HttpExceptionInterface) {
            $event->setResponse(new JsonResponse(['error' => ['message' => $e->getMessage() ?: 'Fehler.']], $e->getStatusCode(), $e->getHeaders()));
            return;
        }
        $this->logger->error('API-Fehler', ['exception' => $e]);
        $event->setResponse(new JsonResponse(['error' => ['message' => 'Interner Serverfehler.']], 500));
    }
}
