<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\AuditEngagement;
use App\Entity\AuditFinding;
use App\Entity\AuditProgram;
use App\Entity\Organization;
use App\Entity\Scope;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class AuditFindingsExportTest extends WebTestCase
{
    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $organization = new Organization('Audit export');
        $user = new User('auditor-export@example.test', 'Alice', 'Auditrice', $organization, [User::ROLE_RISK_MANAGER]);
        $scope = new Scope('SI', 'DEPARTMENT', $organization);
        $program = new AuditProgram($organization, $user, 2026, 'Programme 2026');
        $engagement = new AuditEngagement($program, $scope, $user, 'Audit sauvegardes', 'Auditeur indépendant du périmètre.', new \DateTimeImmutable('2026-03-01'), new \DateTimeImmutable('2026-03-15'));
        $finding = new AuditFinding($engagement, $user, 'MAJOR_NONCONFORMITY', 'Sauvegardes jamais restaurées', 'Aucun test de restauration.', [], new \DateTimeImmutable('2026-06-30'));
        foreach ([$organization, $user, $scope, $program, $engagement, $finding] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.self::getContainer()->get(JWTTokenManagerInterface::class)->create($user));
    }

    public function testNonConformitiesAreExportedInPlainLanguage(): void
    {
        foreach (['csv', 'xlsx', 'pdf'] as $format) {
            $this->client->request('GET', '/api/exports/registers/audit-findings.'.$format);
            self::assertResponseIsSuccessful($format);
        }
        $this->client->request('GET', '/api/exports/registers/audit-findings.csv');
        $csv = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('Sauvegardes jamais restaurées', $csv);
        self::assertStringContainsString('Non-conformité majeure', $csv);
        self::assertStringContainsString('Ouvert', $csv);
        self::assertStringNotContainsString('MAJOR_NONCONFORMITY', $csv);
    }
}
