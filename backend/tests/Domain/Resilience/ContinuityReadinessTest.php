<?php

declare(strict_types=1);

namespace App\Tests\Domain\Resilience;

use App\Domain\Resilience\ContinuityReadiness;
use PHPUnit\Framework\TestCase;

final class ContinuityReadinessTest extends TestCase
{
    private const NOW = '2026-12-07 10:00:00';

    /**
     * @param list<array<string, mixed>> $exercises
     *
     * @return array<string, mixed>
     */
    private function evaluate(string $criticality = 'CRITICAL', int $rto = 4, int $rpo = 1, bool $bcp = true, bool $drp = true, ?string $next = null, array $exercises = []): array
    {
        return (new ContinuityReadiness())->evaluate($criticality, $rto, $rpo, $bcp, $drp, null === $next ? null : new \DateTimeImmutable($next), $exercises, new \DateTimeImmutable(self::NOW));
    }

    /** @param array<string, mixed> $result @return list<string> */
    private static function codes(array $result): array
    {
        return array_column($result['issues'], 'code');
    }

    public function testAProcessWithPlansARecentExerciseAndMetObjectivesIsOk(): void
    {
        $result = $this->evaluate(exercises: [['date' => '2026-10-01', 'achievedRtoHours' => 3, 'achievedRpoHours' => 1]], next: '2027-10-01');

        self::assertSame('OK', $result['level']);
        self::assertSame([], $result['issues']);
        self::assertTrue($result['rtoMet']);
        self::assertTrue($result['rpoMet']);
        self::assertSame('2026-10-01', $result['lastExerciseAt']);
        self::assertSame(3, $result['lastAchievedRtoHours']);
    }

    public function testMissingPlansAreSevereForACriticalProcessAndMinorOtherwise(): void
    {
        $critical = $this->evaluate('CRITICAL', bcp: false, drp: false);
        self::assertContains('NO_BCP', self::codes($critical));
        self::assertContains('NO_DRP', self::codes($critical));
        self::assertSame('ALERT', $critical['level']);

        $low = $this->evaluate('LOW', bcp: false, drp: false, exercises: [['date' => '2026-11-01', 'achievedRtoHours' => 1, 'achievedRpoHours' => 0]]);
        self::assertSame(['NO_BCP', 'NO_DRP'], self::codes($low));
        self::assertSame('WARNING', $low['level']);
    }

    public function testNoExerciseIsAnAlertForCriticalProcessesAndAWarningForMinorOnes(): void
    {
        self::assertSame('ALERT', $this->evaluate('HIGH')['level']);
        self::assertContains('NO_EXERCISE', self::codes($this->evaluate('HIGH')));
        $medium = $this->evaluate('MEDIUM');
        self::assertSame('WARNING', $medium['level']);
        self::assertNull($medium['rtoMet']);
    }

    public function testAnAchievedRtoAboveTheTargetIsAnAlertEvenWhenEverythingElseIsFine(): void
    {
        $result = $this->evaluate(rto: 4, exercises: [['date' => '2026-11-15', 'achievedRtoHours' => 9, 'achievedRpoHours' => 0]]);

        self::assertFalse($result['rtoMet']);
        self::assertContains('RTO_NOT_MET', self::codes($result));
        self::assertSame('ALERT', $result['level']);
    }

    public function testTheTargetItselfCountsAsMet(): void
    {
        $result = $this->evaluate(rto: 4, rpo: 2, exercises: [['date' => '2026-11-15', 'achievedRtoHours' => 4, 'achievedRpoHours' => 2]]);

        self::assertTrue($result['rtoMet']);
        self::assertTrue($result['rpoMet']);
        self::assertSame('OK', $result['level']);
    }

    public function testAnAchievedRpoAboveTheTargetIsAnAlert(): void
    {
        $result = $this->evaluate(rpo: 1, exercises: [['date' => '2026-11-15', 'achievedRtoHours' => 1, 'achievedRpoHours' => 6]]);

        self::assertFalse($result['rpoMet']);
        self::assertContains('RPO_NOT_MET', self::codes($result));
    }

    public function testAnExerciseWithoutMeasuredObjectivesIsOnlyAWarning(): void
    {
        $result = $this->evaluate(exercises: [['date' => '2026-11-15']]);

        self::assertContains('RTO_NOT_MEASURED', self::codes($result));
        self::assertContains('RPO_NOT_MEASURED', self::codes($result));
        self::assertNull($result['rtoMet']);
        self::assertSame('WARNING', $result['level']);
    }

    public function testTheLatestExerciseIsTheOneThatCounts(): void
    {
        $result = $this->evaluate(rto: 4, exercises: [
            ['date' => '2026-11-15', 'achievedRtoHours' => 2, 'achievedRpoHours' => 0],
            ['date' => '2026-03-01', 'achievedRtoHours' => 20, 'achievedRpoHours' => 9],
        ]);

        self::assertSame('2026-11-15', $result['lastExerciseAt']);
        self::assertTrue($result['rtoMet']);
        self::assertSame('OK', $result['level']);
    }

    public function testAnExerciseOlderThanAYearIsStale(): void
    {
        $stale = $this->evaluate(exercises: [['date' => '2025-12-06', 'achievedRtoHours' => 1, 'achievedRpoHours' => 0]]);
        self::assertContains('EXERCISE_STALE', self::codes($stale));

        $fresh = $this->evaluate(exercises: [['date' => '2025-12-07', 'achievedRtoHours' => 1, 'achievedRpoHours' => 0]]);
        self::assertNotContains('EXERCISE_STALE', self::codes($fresh), 'exactly one year ago is still valid');
    }

    public function testAnOverdueNextExerciseIsFlaggedButTodayIsNot(): void
    {
        $exercise = [['date' => '2026-10-01', 'achievedRtoHours' => 1, 'achievedRpoHours' => 0]];

        self::assertContains('EXERCISE_OVERDUE', self::codes($this->evaluate(exercises: $exercise, next: '2026-12-06')));
        self::assertNotContains('EXERCISE_OVERDUE', self::codes($this->evaluate(exercises: $exercise, next: '2026-12-07')));
        self::assertNotContains('EXERCISE_OVERDUE', self::codes($this->evaluate(exercises: $exercise, next: null)));
    }

    /**
     * @param list<array<string, mixed>> $suppliers
     *
     * @return array<string, mixed>
     */
    private function withSuppliers(array $suppliers): array
    {
        return (new ContinuityReadiness())->evaluate('CRITICAL', 4, 1, true, true, new \DateTimeImmutable('2027-10-01'), [['date' => '2026-10-01', 'achievedRtoHours' => 3, 'achievedRpoHours' => 1]], new \DateTimeImmutable(self::NOW), $suppliers);
    }

    /** @return array<string, mixed> */
    private static function supplier(string $name, string $criticality = 'CRITICAL', string $status = 'ACTIVE', bool $exit = true, ?string $ends = null, ?string $assessment = null): array
    {
        return ['name' => $name, 'criticality' => $criticality, 'status' => $status, 'hasExitPlan' => $exit, 'contractEndsAt' => $ends, 'nextAssessmentAt' => $assessment];
    }

    public function testASoundSupplierKeepsTheProcessOk(): void
    {
        $result = $this->withSuppliers([self::supplier('Hébergeur', ends: '2027-12-01', assessment: '2027-03-01')]);

        self::assertSame('OK', $result['level']);
    }

    public function testACriticalSupplierWithoutExitPlanRaisesAnAlertNamingTheSupplier(): void
    {
        $result = $this->withSuppliers([self::supplier('Hébergeur', exit: false)]);

        self::assertSame('ALERT', $result['level']);
        self::assertSame(['code' => 'SUPPLIER_NO_EXIT_PLAN', 'severity' => 'HIGH', 'subject' => 'Hébergeur'], $result['issues'][0]);
    }

    public function testASupplierWithoutExitPlanIsOnlyAWarningWhenItIsNotCritical(): void
    {
        $result = $this->withSuppliers([self::supplier('Imprimeur', 'LOW', exit: false)]);

        self::assertSame('WARNING', $result['level']);
    }

    public function testContractEndingAssessmentOverdueAndExitingSuppliersAreReported(): void
    {
        $result = $this->withSuppliers([
            self::supplier('A', ends: '2027-06-01'),
            self::supplier('B', ends: '2026-12-01'),
            self::supplier('C', assessment: '2026-11-01'),
            self::supplier('D', status: 'EXIT_PLANNED'),
        ]);

        $bySubject = [];
        foreach ($result['issues'] as $issue) {
            $bySubject[$issue['subject']][] = $issue['code'].':'.$issue['severity'];
        }
        self::assertArrayNotHasKey('A', $bySubject, 'Un contrat qui se termine dans plus de 90 jours n’alerte pas encore.');
        self::assertSame(['SUPPLIER_CONTRACT_ENDING:HIGH'], $bySubject['B']);
        self::assertSame(['SUPPLIER_ASSESSMENT_OVERDUE:MEDIUM'], $bySubject['C']);
        self::assertSame(['SUPPLIER_EXITING:MEDIUM'], $bySubject['D']);
    }

    public function testTerminatedSuppliersAreIgnored(): void
    {
        self::assertSame('OK', $this->withSuppliers([self::supplier('Ancien', status: 'TERMINATED', exit: false, ends: '2020-01-01')])['level']);
    }
}
