<?php

declare(strict_types=1);

namespace App\Tests\Entity;

use App\Entity\Asset;
use App\Entity\Organization;
use App\Entity\RiskScenario;
use App\Entity\Scope;
use App\Entity\Threat;
use App\Entity\User;
use PHPUnit\Framework\TestCase;

final class RiskTreatmentDueDateTest extends TestCase
{
    private function risk(): RiskScenario
    {
        $organization = new Organization('Test');
        $owner = new User('owner@example.test', 'Risk', 'Owner', $organization);
        $scope = new Scope('Scope', 'PROJECT', $organization);

        return new RiskScenario('Risk', $organization, $scope, new Asset('Asset', 'APPLICATION', $scope, $organization), new Threat('Threat', 'HUMAN', $organization), $owner);
    }

    public function testNoDueDateIsNeverOverdue(): void
    {
        self::assertFalse($this->risk()->isTreatmentOverdue(new \DateTimeImmutable('today')));
    }

    public function testPastDueDateIsOverdueUntilTheRiskIsSettled(): void
    {
        $risk = $this->risk()->setTargetTreatmentDate(new \DateTimeImmutable('2026-12-01'));
        $today = new \DateTimeImmutable('2026-12-06');

        self::assertTrue($risk->isTreatmentOverdue($today));
        foreach (['ACCEPTED', 'CLOSED', 'ARCHIVED'] as $status) {
            $risk->setStatus($status);
            self::assertFalse($risk->isTreatmentOverdue($today), $status);
        }
    }

    public function testDueDateTodayOrLaterIsNotOverdue(): void
    {
        $risk = $this->risk()->setTargetTreatmentDate(new \DateTimeImmutable('2026-12-06 18:00'));

        self::assertFalse($risk->isTreatmentOverdue(new \DateTimeImmutable('2026-12-06 08:00')));
        self::assertFalse($risk->isTreatmentOverdue(new \DateTimeImmutable('2026-12-05')));
    }
}
