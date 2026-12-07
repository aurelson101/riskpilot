<?php

declare(strict_types=1);

namespace App\Tests\Domain\Risk;

use App\Domain\Risk\RiskCalculation;
use App\Domain\Risk\TreatmentSimulation;
use PHPUnit\Framework\TestCase;

final class TreatmentSimulationTest extends TestCase
{
    private const THRESHOLDS = ['lowMax' => 4, 'moderateMax' => 9, 'highMax' => 15, 'criticalMax' => 25];

    /**
     * @param list<array{id: int, title: string, status: string, reduction: int, cost: float, included: bool}> $actions
     *
     * @return array{id: int, title: string, status: string, currentScore: int, residualScore: int, actions: list<array{id: int, title: string, status: string, reduction: int, cost: float, included: bool}>}
     */
    private static function risk(int $id, int $current, int $residual, array $actions = [], string $status = 'APPROVED'): array
    {
        return ['id' => $id, 'title' => 'Risque '.$id, 'status' => $status, 'currentScore' => $current, 'residualScore' => $residual, 'actions' => $actions];
    }

    /** @return array{id: int, title: string, status: string, reduction: int, cost: float, included: bool} */
    private static function action(int $id, int $reduction, float $cost = 0.0, bool $included = true): array
    {
        return ['id' => $id, 'title' => 'Action '.$id, 'status' => 'IN_PROGRESS', 'reduction' => $reduction, 'cost' => $cost, 'included' => $included];
    }

    private function simulate(array $risks): array
    {
        return (new TreatmentSimulation(new RiskCalculation()))->evaluate($risks, self::THRESHOLDS);
    }

    public function testPlannedActionsLowerTheScoreAndTheLevel(): void
    {
        $result = $this->simulate([self::risk(1, 20, 6, [self::action(1, 8, 4000.0), self::action(2, 6, 2000.0)])]);
        $row = $result['risks'][0];

        self::assertSame(['score' => 20, 'level' => 'CRITICAL'], $row['before']);
        self::assertSame(['score' => 6, 'level' => 'MODERATE'], $row['after']);
        self::assertSame(14, $row['pointsGained']);
        self::assertTrue($row['reachesTarget']);
        self::assertSame(6000.0, $row['cost']);
        self::assertSame(428.57, $result['summary']['costPerPoint']);
    }

    public function testTheScoreNeverFallsBelowOne(): void
    {
        self::assertSame(1, $this->simulate([self::risk(1, 6, 1, [self::action(1, 25)])])['risks'][0]['after']['score']);
    }

    public function testAnExcludedActionNoLongerCountsForTheScoreOrTheCost(): void
    {
        $row = $this->simulate([self::risk(1, 16, 4, [self::action(1, 6, 1000.0), self::action(2, 6, 500.0, false)])])['risks'][0];

        self::assertSame(10, $row['after']['score']);
        self::assertSame(1000.0, $row['cost']);
        self::assertFalse($row['reachesTarget']);
        self::assertSame(6, $row['remainingGap']);
    }

    public function testPriorityRisksWithoutAnyIncludedActionAreFlagged(): void
    {
        $result = $this->simulate([
            self::risk(1, 20, 5),
            self::risk(2, 16, 5, [self::action(1, 5, 0.0, false)]),
            self::risk(3, 3, 1),
        ]);

        self::assertSame(2, $result['summary']['untreatedPriority']);
        self::assertSame(['untreated' => [true, true, false]], ['untreated' => array_column(array_map(static fn (array $row): array => ['v' => $row['untreatedPriority']], $result['risks']), 'v')]);
    }

    public function testClosedAndArchivedRisksAreLeftOut(): void
    {
        $result = $this->simulate([self::risk(1, 20, 5, [], 'CLOSED'), self::risk(2, 20, 5, [], 'ARCHIVED'), self::risk(3, 9, 4)]);

        self::assertSame(1, $result['summary']['risks']);
    }

    public function testSummaryCountsLevelsBeforeAfterAndTargetAndSortsTheMostExposedFirst(): void
    {
        $result = $this->simulate([
            self::risk(1, 6, 4, [self::action(1, 2)]),
            self::risk(2, 20, 8, [self::action(2, 14)]),
        ]);

        self::assertSame(['LOW' => 0, 'MODERATE' => 1, 'HIGH' => 0, 'CRITICAL' => 1], $result['summary']['levelsBefore']);
        self::assertSame(['LOW' => 1, 'MODERATE' => 1, 'HIGH' => 0, 'CRITICAL' => 0], $result['summary']['levelsAfter']);
        self::assertSame(26, $result['summary']['scoreBefore']);
        self::assertSame(10, $result['summary']['scoreAfter']);
        self::assertSame(16, $result['summary']['pointsGained']);
        self::assertSame([2, 1], array_column($result['risks'], 'id'));
        self::assertNull($this->simulate([self::risk(1, 6, 4)])['summary']['costPerPoint'], 'Sans gain ni coût, pas de coût par point.');
    }

    public function testATargetAboveTheCurrentScoreIsNotCountedAsAGap(): void
    {
        $row = $this->simulate([self::risk(1, 4, 9)])['risks'][0];

        self::assertSame(4, $row['target']['score']);
        self::assertTrue($row['reachesTarget']);
    }
}
