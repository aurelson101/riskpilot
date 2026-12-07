<?php

declare(strict_types=1);

namespace App\Tests\EventSubscriber;

use App\EventSubscriber\ApiInputExceptionSubscriber;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;

final class ApiInputExceptionSubscriberTest extends TestCase
{
    private function handle(string $path, \Throwable $error): ExceptionEvent
    {
        $event = new ExceptionEvent($this->createStub(HttpKernelInterface::class), Request::create($path), HttpKernelInterface::MAIN_REQUEST, $error);
        (new ApiInputExceptionSubscriber())->onException($event);

        return $event;
    }

    public function testAMalformedDateOnTheApiBecomesA422(): void
    {
        try {
            new \DateTimeImmutable('pas-une-date');
            self::fail('PHP should reject this date.');
        } catch (\DateMalformedStringException $error) {
            $event = $this->handle('/api/risks', $error);
        }

        self::assertNotNull($event->getResponse());
        self::assertSame(422, $event->getResponse()->getStatusCode());
        self::assertSame('INVALID_DATE', json_decode((string) $event->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR)['code']);
    }

    public function testOtherErrorsAndNonApiPathsAreLeftToTheFramework(): void
    {
        self::assertNull($this->handle('/api/risks', new \RuntimeException('boom'))->getResponse());
        self::assertNull($this->handle('/healthz', new \DateMalformedStringException('x'))->getResponse());
    }
}
