<?php

declare(strict_types=1);

namespace App\Tests\Domain\Isms;

use App\Domain\Isms\DocumentTemplates;
use App\Domain\Isms\MandatoryDocuments;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class DocumentTemplatesTest extends TestCase
{
    public function testThereIsOneTemplateForEveryMandatoryDocument(): void
    {
        self::assertEqualsCanonicalizing(array_column(MandatoryDocuments::REQUIRED, 'key'), (new DocumentTemplates())->keys());
    }

    /** @return iterable<string, array{string, string}> */
    public static function everyTemplateInBothLanguages(): iterable
    {
        foreach (array_column(MandatoryDocuments::REQUIRED, 'key') as $key) {
            foreach (['fr', 'en'] as $locale) {
                yield $key.' '.$locale => [$key, $locale];
            }
        }
    }

    #[DataProvider('everyTemplateInBothLanguages')]
    public function testEachTemplateCoversItsOwnRequirementOnceApproved(string $key, string $locale): void
    {
        $template = (new DocumentTemplates())->render($key, $locale, 'Acme', new \DateTimeImmutable('2026-12-07'));
        self::assertNotNull($template);

        $result = (new MandatoryDocuments())->evaluate([['id' => 1, 'title' => $template['title'], 'category' => $template['category'], 'status' => 'APPROVED', 'reviewOverdue' => false]]);

        self::assertSame('APPROVED', array_column($result['items'], 'state', 'key')[$key], 'Le titre du modèle doit être reconnu par la liste de contrôle.');
    }

    public function testTheOrganizationAndDateAreFilledInAndNothingElseIsLeftToReplace(): void
    {
        $template = (new DocumentTemplates())->render('POLICY', 'fr', 'Acme', new \DateTimeImmutable('2026-12-07'));

        self::assertNotNull($template);
        self::assertStringContainsString('Organisation : Acme', $template['content']);
        self::assertStringContainsString('Date : 2026-12-07', $template['content']);
        self::assertStringNotContainsString('{', $template['content']);
        self::assertStringContainsString('[À compléter', $template['content']);
    }

    public function testEnglishTemplatesAreReallyEnglishAndUnknownKeysAreRefused(): void
    {
        $templates = new DocumentTemplates();
        $english = $templates->render('SCOPE', 'en', 'Acme', new \DateTimeImmutable('2026-12-07'));

        self::assertNotNull($english);
        self::assertSame('ISMS scope', $english['title']);
        self::assertStringContainsString('[To complete', $english['content']);
        self::assertNull($templates->render('UNKNOWN', 'fr', 'Acme', new \DateTimeImmutable('2026-12-07')));
    }
}
