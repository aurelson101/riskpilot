<?php

declare(strict_types=1);

namespace App\Tests\Domain\Isms;

use App\Domain\Isms\MandatoryDocuments;
use PHPUnit\Framework\TestCase;

final class MandatoryDocumentsTest extends TestCase
{
    /** @return array{id: int, title: string, category: string, status: string, reviewOverdue: bool} */
    private function document(int $id, string $title, string $status = 'APPROVED', bool $overdue = false, string $category = 'Politique'): array
    {
        return ['id' => $id, 'title' => $title, 'category' => $category, 'status' => $status, 'reviewOverdue' => $overdue];
    }

    public function testEveryRequirementIsMissingWithoutDocuments(): void
    {
        $result = (new MandatoryDocuments())->evaluate([]);

        self::assertSame(12, $result['summary']['total']);
        self::assertSame(12, $result['summary']['missing']);
        self::assertCount(12, $result['items']);
    }

    public function testAnApprovedAndUpToDateDocumentWinsOverAnOlderDraftAndOverdueCopy(): void
    {
        $result = (new MandatoryDocuments())->evaluate([
            $this->document(1, 'Politique de sécurité v1', 'DRAFT'),
            $this->document(2, 'Politique de sécurité', 'APPROVED', true),
            $this->document(3, 'Politique de sécurité révisée', 'APPROVED'),
        ]);

        self::assertSame('APPROVED', array_column($result['items'], 'state', 'key')['POLICY']);
    }

    public function testOnlyOverdueApprovedCopiesMeanReviewOverdue(): void
    {
        $states = array_column((new MandatoryDocuments())->evaluate([$this->document(2, 'Revue de direction 2025', 'APPROVED', true)])['items'], 'state', 'key');

        self::assertSame('REVIEW_OVERDUE', $states['REVIEW']);
    }

    public function testArchivedDocumentsDoNotCountAndTheDeclarationOfApplicabilityIsRecognised(): void
    {
        $result = (new MandatoryDocuments())->evaluate([
            $this->document(1, 'Déclaration d’applicabilité', 'ARCHIVED'),
            $this->document(2, 'SoA 2026', 'IN_REVIEW'),
        ]);

        $states = array_column($result['items'], 'state', 'key');
        self::assertSame('IN_PROGRESS', $states['SOA']);
        self::assertSame([2], array_column($result['items'][5]['documents'], 'id'));
    }

    public function testTheWordInformationDoesNotPassForTraining(): void
    {
        $states = array_column((new MandatoryDocuments())->evaluate([$this->document(1, 'Politique de sécurité de l’information et informations documentées')])['items'], 'state', 'key');

        self::assertSame('MISSING', $states['COMPETENCE']);
        self::assertSame('APPROVED', $states['POLICY']);
    }
}
