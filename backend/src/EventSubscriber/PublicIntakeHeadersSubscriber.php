<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/** Privacy headers for every customer intake response (success and error). */
final class PublicIntakeHeadersSubscriber implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array { return [KernelEvents::RESPONSE => ['onResponse', -10]]; }

    public function onResponse(ResponseEvent $event): void
    {
        if (!str_starts_with($event->getRequest()->getPathInfo(), '/api/public/')) { return; }
        $h = $event->getResponse()->headers;
        $h->set('Cache-Control', 'no-store, private');
        $h->set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        $h->set('Referrer-Policy', 'no-referrer');
        $h->set('X-Content-Type-Options', 'nosniff');
    }
}
