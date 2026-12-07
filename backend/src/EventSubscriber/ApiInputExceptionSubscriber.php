<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Une date saisie mal formée (« pas-une-date », « 2026-02-31 ») fait lever \DateMalformedStringException à la conversion.
 * Sans ce filet, chaque endpoint qui convertit une saisie libre répondrait par une erreur 500 au lieu d'un refus clair.
 */
final class ApiInputExceptionSubscriber implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => ['onException', 10]];
    }

    public function onException(ExceptionEvent $event): void
    {
        if (!str_starts_with($event->getRequest()->getPathInfo(), '/api/')) {
            return;
        }
        $error = $event->getThrowable();
        if ($error instanceof \DateMalformedStringException || $error instanceof \DateMalformedIntervalStringException) {
            $event->setResponse(new JsonResponse(['code' => 'INVALID_DATE', 'message' => 'Une date ou une heure saisie est invalide (format attendu : AAAA-MM-JJ ou AAAA-MM-JJTHH:MM:SS+00:00).'], 422));
        }
    }
}
