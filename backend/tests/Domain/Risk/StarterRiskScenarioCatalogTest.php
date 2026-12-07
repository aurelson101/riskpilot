<?php

declare(strict_types=1);

namespace App\Tests\Domain\Risk;

use App\Domain\Compliance\StarterFrameworkCatalog;
use App\Domain\Risk\StarterRiskScenarioCatalog;
use PHPUnit\Framework\TestCase;

final class StarterRiskScenarioCatalogTest extends TestCase
{
    public function testScenariosAreWellFormedAndUnique(): void
    {
        $scenarios = (new StarterRiskScenarioCatalog())->scenarios();
        self::assertGreaterThanOrEqual(24, count($scenarios));
        self::assertCount(count($scenarios), array_unique(array_column($scenarios, 'key')), 'unique keys');
        self::assertCount(count($scenarios), array_unique(array_column($scenarios, 'title')), 'unique titles');
        foreach ($scenarios as $scenario) {
            $key = $scenario['key'];
            self::assertMatchesRegularExpression('/^[a-z0-9-]{3,60}$/D', $key);
            self::assertContains($scenario['family'], StarterRiskScenarioCatalog::FAMILIES, $key);
            self::assertLessThanOrEqual(255, strlen($scenario['title']), $key);
            self::assertLessThanOrEqual(100, strlen($scenario['threat']), $key);
            self::assertNotSame('', trim($scenario['description']), $key);
            self::assertGreaterThanOrEqual(1, $scenario['likelihood'], $key);
            self::assertLessThanOrEqual(5, $scenario['likelihood'], $key);
            self::assertGreaterThanOrEqual(1, $scenario['impact'], $key);
            self::assertLessThanOrEqual(5, $scenario['impact'], $key);
            self::assertCount(4, $scenario['dicp'], $key);
            foreach ($scenario['dicp'] as $axis => $level) {
                self::assertGreaterThanOrEqual(0, $level, "$key $axis");
                self::assertLessThanOrEqual(4, $level, "$key $axis");
            }
            self::assertGreaterThan(0, array_sum($scenario['dicp']), $key.' must affect at least one DICP criterion');
            self::assertNotEmpty($scenario['vulnerabilities'], $key);
            self::assertNotEmpty($scenario['controls'], $key);
        }
    }

    public function testSuggestedControlsAreRealIso27001AnnexAControls(): void
    {
        $references = array_column((new StarterFrameworkCatalog())->definition('iso27001')['requirements'], 0);
        foreach ((new StarterRiskScenarioCatalog())->scenarios() as $scenario) {
            foreach ($scenario['controls'] as $control) {
                self::assertContains($control, $references, $scenario['key'].' suggests an unknown control '.$control);
            }
        }
    }

    public function testEveryFamilyIsRepresentedAndKeyRegulatoryScenariosExist(): void
    {
        $scenarios = (new StarterRiskScenarioCatalog())->scenarios();
        self::assertEqualsCanonicalizing(StarterRiskScenarioCatalog::FAMILIES, array_values(array_unique(array_column($scenarios, 'family'))));
        $keys = array_column($scenarios, 'key');
        foreach (['ransomware', 'supply-chain-software', 'late-incident-notification', 'shadow-ai-leak', 'third-country-transfer'] as $expected) {
            self::assertContains($expected, $keys);
        }
    }
}
