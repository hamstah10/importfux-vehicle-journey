<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Http\Event\LogoutEvent;

final class LogoutSubscriber implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return [LogoutEvent::class => ['onLogout', -10]];
    }

    public function onLogout(LogoutEvent $event): void
    {
        $event->getRequest()->getSession()->invalidate();
        $event->setResponse(new Response(null, 204));
    }
}
