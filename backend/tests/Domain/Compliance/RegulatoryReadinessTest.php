<?php

declare(strict_types=1);

namespace App\Tests\Domain\Compliance;

use App\Domain\Compliance\StarterFrameworkCatalog;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Garde-fou de couverture : chaque référence listée ci-dessous correspond à une obligation ou à une mesure de la
 * norme ou du texte public. Un retrait accidentel du pack fait échouer le test correspondant.
 */
final class RegulatoryReadinessTest extends TestCase
{
    /** @return list<string> */
    private static function references(string $pack): array
    {
        return array_column((new StarterFrameworkCatalog())->definition($pack)['requirements'], 0);
    }

    /** @return iterable<string, array{string, string}> */
    public static function requiredReferences(): iterable
    {
        $required = [
            'nis2' => ['ART-3', 'ART-20', 'ART-20.1', 'ART-20.2', 'ART-21.1', 'ART-21.2-A', 'ART-21.2-B', 'ART-21.2-C', 'ART-21.2-D', 'ART-21.2-E', 'ART-21.2-F', 'ART-21.2-G', 'ART-21.2-H', 'ART-21.2-I', 'ART-21.2-J', 'ART-21.3', 'ART-21.4', 'ART-23', 'ART-23.1', 'ART-23.2', 'ART-23.3', 'ART-23.4-A', 'ART-23.4-B', 'ART-23.4-C', 'ART-23.4-D', 'ART-23.4-E', 'ART-24', 'ART-27', 'ART-29', 'ART-30'],
            'ai-act' => ['ART-4', 'ART-5', 'ART-6', 'ART-8', 'ART-9', 'ART-10', 'ART-11', 'ART-12', 'ART-13', 'ART-14', 'ART-15', 'ART-16', 'ART-17', 'ART-21', 'ART-22', 'ART-23', 'ART-24', 'ART-26', 'ART-26.8', 'ART-26.9', 'ART-26.12', 'ART-27', 'ART-43', 'ART-44', 'ART-49', 'ART-50', 'ART-51', 'ART-52', 'ART-53', 'ART-54', 'ART-55', 'ART-56', 'ART-71', 'ART-72', 'ART-73', 'ART-86', 'ART-99', 'ART-111', 'ART-113'],
            'rgpd' => ['ART-5', 'ART-5.1-A', 'ART-5.1-B', 'ART-5.1-C', 'ART-5.1-D', 'ART-5.1-E', 'ART-5.1-F', 'ART-5.2', 'ART-6', 'ART-7', 'ART-8', 'ART-9', 'ART-13', 'ART-14', 'ART-15', 'ART-16', 'ART-17', 'ART-18', 'ART-19', 'ART-20', 'ART-21', 'ART-22', 'ART-25', 'ART-28', 'ART-30', 'ART-32', 'ART-33', 'ART-34', 'ART-35', 'ART-36', 'ART-37-39', 'ART-44-46'],
            'dora' => ['ART-4', 'ART-5', 'ART-6', 'ART-15', 'ART-17', 'ART-19', 'ART-20', 'ART-23', 'ART-24', 'ART-26', 'ART-27', 'ART-28', 'ART-28.3', 'ART-28.4', 'ART-28.7', 'ART-28.8', 'ART-29', 'ART-30', 'ART-30.2', 'ART-30.3', 'ART-45'],
            'cra' => ['ART-13', 'ART-14', 'ART-15', 'ART-18', 'ART-19', 'ART-20', 'ART-24', 'ART-28', 'ART-30', 'ART-32', 'ANNEX-I-P1', 'ANNEX-I-P2', 'ANNEX-II', 'ANNEX-III', 'ANNEX-IV', 'ANNEX-V', 'ANNEX-VII'],
            'iso27001' => ['CLAUSE-4.1', 'CLAUSE-4.1-CLIMAT', 'CLAUSE-4.2', 'CLAUSE-4.2-CLIMAT', 'CLAUSE-4.3', 'CLAUSE-4.4', 'CLAUSE-5.1', 'CLAUSE-5.2', 'CLAUSE-5.3', 'CLAUSE-6.1.2', 'CLAUSE-6.1.3', 'CLAUSE-6.2', 'CLAUSE-6.3', 'CLAUSE-7.2', 'CLAUSE-7.5', 'CLAUSE-8.1', 'CLAUSE-8.2', 'CLAUSE-8.3', 'CLAUSE-9.1', 'CLAUSE-9.2', 'CLAUSE-9.3', 'CLAUSE-10.1', 'CLAUSE-10.2'],
        ];
        foreach ($required as $pack => $references) {
            foreach ($references as $reference) {
                yield $pack.' '.$reference => [$pack, $reference];
            }
        }
    }

    #[DataProvider('requiredReferences')]
    public function testRequiredReferenceIsPresent(string $pack, string $reference): void
    {
        self::assertContains($reference, self::references($pack));
    }

    /** @return iterable<string, array{string}> */
    public static function annexAControls(): iterable
    {
        foreach (['5' => 37, '6' => 8, '7' => 14, '8' => 34] as $theme => $count) {
            for ($i = 1; $i <= $count; ++$i) {
                yield 'A.'.$theme.'.'.$i => ['A.'.$theme.'.'.$i];
            }
        }
    }

    #[DataProvider('annexAControls')]
    public function testEveryIso27001AnnexAControlExists(string $control): void
    {
        self::assertContains($control, self::references('iso27001'));
    }

    public function testNis2NotificationDeadlinesAreAllPresentAndNestedUnderArticle23(): void
    {
        $rows = array_column((new StarterFrameworkCatalog())->definition('nis2')['requirements'], null, 0);
        foreach (['ART-23.1', 'ART-23.2', 'ART-23.3', 'ART-23.4-A', 'ART-23.4-B', 'ART-23.4-C', 'ART-23.4-D'] as $reference) {
            self::assertSame('ART-23', $rows[$reference][3] ?? null, $reference);
        }
    }

    public function testNewRequirementsDeclareTheirChapterAsParent(): void
    {
        $rows = array_column((new StarterFrameworkCatalog())->definition('ai-act')['requirements'], null, 0);
        self::assertSame('CH-III-S3', $rows['ART-23'][3]);
        self::assertSame('CH-V', $rows['ART-54'][3]);
        self::assertSame('ART-26', $rows['ART-26.12'][3]);
    }

    /** Intitulés relevés sur les textes officiels (EUR-Lex, FR) : un retour en arrière réintroduirait une erreur de sens. */
    public function testTitlesCorrectedAfterOfficialValidationAreKept(): void
    {
        $cra = array_column((new StarterFrameworkCatalog())->definition('cra')['requirements'], 1, 0);
        self::assertStringContainsString('mainteneur', $cra['ART-13.6']);
        self::assertStringContainsString('période d’assistance', $cra['ART-13.8']);
        self::assertStringContainsString('intendants de logiciels ouverts', $cra['ART-24']);
        $ai = array_column((new StarterFrameworkCatalog())->definition('ai-act')['requirements'], 1, 0);
        self::assertStringContainsString('annexe III', $ai['ART-71']);
    }
}
