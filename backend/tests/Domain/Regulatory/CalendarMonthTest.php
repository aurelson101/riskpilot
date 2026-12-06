<?php

declare(strict_types=1);

namespace App\Tests\Domain\Regulatory;

use App\Domain\Regulatory\CalendarMonth;
use App\Domain\Regulatory\RegulatoryDeadlines;
use App\Domain\Resilience\Nis2Deadlines;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class CalendarMonthTest extends TestCase
{
    /** @return iterable<string, array{string, string}> */
    public static function months(): iterable
    {
        yield 'ordinary day' => ['2026-03-15 10:30:45', '2026-04-15 10:30:45'];
        yield '31 January stops at end of February' => ['2026-01-31 10:00:00', '2026-02-28 10:00:00'];
        yield '31 January in a leap year' => ['2028-01-31 23:59:59', '2028-02-29 23:59:59'];
        yield '30 January' => ['2026-01-30 08:00:00', '2026-02-28 08:00:00'];
        yield '29 January in a leap year' => ['2028-01-29 08:00:00', '2028-02-29 08:00:00'];
        yield '31 March stops at 30 April' => ['2026-03-31 12:00:00', '2026-04-30 12:00:00'];
        yield '31 May stops at 30 June' => ['2026-05-31 00:00:00', '2026-06-30 00:00:00'];
        yield 'December rolls to January' => ['2026-12-31 18:00:00', '2027-01-31 18:00:00'];
        yield '28 February keeps its day' => ['2026-02-28 09:00:00', '2026-03-28 09:00:00'];
    }

    #[DataProvider('months')]
    public function testAddsACalendarMonthWithoutOverflow(string $from, string $expected): void
    {
        self::assertSame($expected, CalendarMonth::after(new \DateTimeImmutable($from))->format('Y-m-d H:i:s'));
    }

    public function testNis2FinalReportIsDueByTheEndOfFebruaryAfterANotificationOn31January(): void
    {
        $notified = new \DateTimeImmutable('2026-01-31 10:00:00');
        $steps = (new Nis2Deadlines())->steps(new \DateTimeImmutable('2026-01-28 10:00:00'), true, null, $notified, null, new \DateTimeImmutable('2026-02-01'));

        self::assertSame('2026-02-28T10:00:00+00:00', $steps[2]['dueAt']);
    }

    public function testCraIncidentFinalReportDoesNotOverflow(): void
    {
        $steps = (new RegulatoryDeadlines())->steps(RegulatoryDeadlines::CRA_INCIDENT, new \DateTimeImmutable('2026-01-27 09:00:00'), true, [], ['NOTIFICATION' => new \DateTimeImmutable('2026-01-31 09:00:00')], new \DateTimeImmutable('2026-02-01'));

        self::assertSame('2026-02-28T09:00:00+00:00', $steps[2]['dueAt']);
    }

    public function testDoraFinalReportDoesNotOverflow(): void
    {
        $steps = (new RegulatoryDeadlines())->steps(RegulatoryDeadlines::DORA, new \DateTimeImmutable('2026-01-20 09:00:00'), true, [], ['INITIAL' => new \DateTimeImmutable('2026-01-20 10:00:00'), 'INTERMEDIATE' => new \DateTimeImmutable('2026-01-31 09:00:00')], new \DateTimeImmutable('2026-02-01'));

        self::assertSame('2026-02-28T09:00:00+00:00', $steps[2]['dueAt']);
    }
}
