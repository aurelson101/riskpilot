<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Domain\Compliance\StarterFrameworkCatalog;
use App\Entity\ComplianceAssessment;
use App\Entity\ComplianceResult;
use App\Entity\Framework;
use App\Entity\Organization;
use App\Entity\Requirement;
use App\Entity\RequirementMapping;
use App\Entity\Scope;
use App\Entity\SecurityControl;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ComplianceGovernanceControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private JWTTokenManagerInterface $tokens;
    private User $manager;
    private User $admin;
    private User $auditor;
    private User $viewer;
    private User $foreignAdmin;
    private Framework $framework;
    private Requirement $requirement;
    private Scope $scope;
    private SecurityControl $control;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $manager->getMetadataFactory()->getAllMetadata();
        $schema = new SchemaTool($manager);
        $schema->dropSchema($metadata);
        $schema->createSchema($metadata);
        $organization = new Organization('Organisation certifiée');
        $foreign = new Organization('Organisation étrangère');
        $this->manager = new User('risk@example.test', 'Marie', 'Risques', $organization, [User::ROLE_RISK_MANAGER]);
        $this->admin = new User('admin@example.test', 'Alice', 'Admin', $organization, [User::ROLE_ADMIN]);
        $this->auditor = new User('auditor@example.test', 'Audrey', 'Audit', $organization, [User::ROLE_AUDITOR]);
        $this->viewer = new User('viewer@example.test', 'Victor', 'Lecture', $organization, [User::ROLE_VIEWER]);
        $this->foreignAdmin = new User('foreign@example.test', 'François', 'Externe', $foreign, [User::ROLE_ADMIN]);
        $this->framework = new Framework('ISO 27001', '2022');
        $this->requirement = new Requirement($this->framework, 'A.5.1', 'Politiques de sécurité', 'Organisation');
        $secondRequirement = new Requirement($this->framework, 'A.5.2', 'Rôles et responsabilités', 'Organisation');
        $this->scope = new Scope('SMSI principal', 'ORGANIZATION', $organization);
        $this->control = new SecurityControl('Revue des politiques', 'Gouvernance', $organization);
        foreach ([$organization, $foreign, $this->manager, $this->admin, $this->auditor, $this->viewer, $this->foreignAdmin, $this->framework, $this->requirement, $secondRequirement, $this->scope, $this->control] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();
        $this->tokens = self::getContainer()->get(JWTTokenManagerInterface::class);
    }

    public function testVersionedStatementAndControlTestLifecycle(): void
    {
        $this->authenticate($this->manager);
        $this->client->jsonRequest('POST', '/api/statements-of-applicability', ['title' => 'SoA ISO 27001', 'frameworkId' => $this->framework->getId(), 'scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId()]);
        self::assertResponseStatusCodeSame(201);
        $statement = $this->payload();
        self::assertSame(2, $statement['itemCount']);

        $this->client->request('GET', '/api/statements-of-applicability/'.$statement['id']);
        $detail = $this->payload();
        $this->client->jsonRequest('PUT', '/api/statements-of-applicability/'.$statement['id'].'/items/'.$detail['items'][0]['id'], ['applicable' => true, 'implementationStatus' => 'IMPLEMENTED', 'ownerId' => $this->manager->getId(), 'controlIds' => [$this->control->getId()], 'riskIds' => [], 'actionIds' => [], 'evidence' => ['POL-001'], 'nextReviewAt' => '2027-01-01']);
        self::assertResponseIsSuccessful();
        self::assertSame('POL-001', $this->payload()['evidence'][0]);

        $this->authenticate($this->admin);
        $this->client->jsonRequest('POST', '/api/statements-of-applicability/'.$statement['id'].'/approve');
        self::assertResponseIsSuccessful();
        self::assertSame('APPROVED', $this->payload()['status']);
        $this->client->jsonRequest('POST', '/api/statements-of-applicability/'.$statement['id'].'/revise');
        self::assertResponseStatusCodeSame(201);
        self::assertSame(2, $this->payload()['version']);

        $this->client->jsonRequest('POST', '/api/control-tests', ['controlId' => $this->control->getId(), 'testerId' => $this->admin->getId(), 'type' => 'OPERATING_EFFECTIVENESS', 'frequency' => 'ANNUAL', 'procedure' => 'Inspecter les approbations', 'performedAt' => '2026-07-19', 'nextReviewAt' => '2027-07-19', 'result' => 'EFFECTIVE', 'sampleSize' => 12, 'evidence' => ['AUDIT-12']]);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('EFFECTIVE', $this->payload()['result']);
    }

    public function testStatementOfApplicabilityPdfIsTenantScopedAndDownloadable(): void
    {
        $this->authenticate($this->manager);
        $this->client->jsonRequest('POST', '/api/statements-of-applicability', ['title' => 'SoA ISO 27001', 'frameworkId' => $this->framework->getId(), 'scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId()]);
        $statement = $this->payload();
        $this->client->request('GET', '/api/statements-of-applicability/'.$statement['id'].'/export.pdf');
        self::assertResponseIsSuccessful();
        self::assertSame('application/pdf', $this->client->getResponse()->headers->get('Content-Type'));
        self::assertStringStartsWith('%PDF', (string) $this->client->getResponse()->getContent());
        self::assertStringContainsString('soa-v1.pdf', (string) $this->client->getResponse()->headers->get('Content-Disposition'));
        self::assertNotEmpty($this->client->getResponse()->headers->get('X-RiskPilot-Document-SHA256'));

        $this->authenticate($this->foreignAdmin);
        $this->client->request('GET', '/api/statements-of-applicability/'.$statement['id'].'/export.pdf');
        self::assertResponseStatusCodeSame(404);
    }

    public function testSuggestedMappingsAreCreatedOnceByAnAuthorizedUserWithoutEvidenceInheritance(): void
    {
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        [$iso, $isoRequirements] = self::getContainer()->get(StarterFrameworkCatalog::class)->instantiate('iso27001');
        [$nis2, $nis2Requirements] = self::getContainer()->get(StarterFrameworkCatalog::class)->instantiate('nis2');
        foreach ([$iso, $nis2, ...$isoRequirements, ...$nis2Requirements] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();

        $this->authenticate($this->viewer);
        $this->client->jsonRequest('POST', '/api/requirement-mappings/suggested');
        self::assertResponseStatusCodeSame(403);

        $this->authenticate($this->manager);
        $this->client->jsonRequest('POST', '/api/requirement-mappings/suggested');
        self::assertResponseIsSuccessful();
        $first = $this->payload();
        self::assertSame(['iso27001', 'nis2'], $first['installedPacks']);
        self::assertGreaterThan(30, $first['created']);
        $mappings = $manager->getRepository(RequirementMapping::class)->findAll();
        self::assertCount($first['created'], $mappings);
        foreach ($mappings as $mapping) {
            self::assertFalse($mapping->doesInheritEvidence());
            self::assertStringStartsWith('[Suggestion à valider]', (string) $mapping->getRationale());
            self::assertSame($this->manager->getId(), $mapping->getCreatedBy()->getId());
        }

        $this->client->jsonRequest('POST', '/api/requirement-mappings/suggested');
        self::assertSame(0, $this->payload()['created'], 'A second call creates nothing.');
        self::assertCount($first['created'], $manager->getRepository(RequirementMapping::class)->findAll());

        $this->authenticate($this->foreignAdmin);
        $this->client->jsonRequest('POST', '/api/requirement-mappings/suggested');
        self::assertSame($first['created'], $this->payload()['created'], 'Each organization receives its own suggestions.');
    }

    public function testTenantIsolationAndMappingValidation(): void
    {
        $this->authenticate($this->foreignAdmin);
        $this->client->jsonRequest('POST', '/api/statements-of-applicability', ['frameworkId' => $this->framework->getId(), 'scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId()]);
        self::assertResponseStatusCodeSame(422);

        $this->authenticate($this->manager);
        $this->client->jsonRequest('POST', '/api/requirement-mappings', ['sourceRequirementId' => $this->requirement->getId(), 'targetRequirementId' => $this->requirement->getId(), 'coveragePercent' => 100]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testMappingsAreIdempotentTraceableAndTenantScoped(): void
    {
        $this->authenticate($this->manager);
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $target = $manager->getRepository(Requirement::class)->findOneBy(['reference' => 'A.5.2']);
        $input = ['sourceRequirementId' => $this->requirement->getId(), 'targetRequirementId' => $target->getId(), 'coveragePercent' => 80, 'inheritEvidence' => false, 'rationale' => 'Politique et responsabilités partagées'];
        $this->client->jsonRequest('POST', '/api/requirement-mappings', $input);
        self::assertResponseStatusCodeSame(201);
        $created = $this->payload();
        self::assertSame('SOURCE_TO_TARGET', $created['direction']);
        self::assertSame($this->manager->getId(), $created['createdBy']['id']);
        self::assertNotEmpty($created['createdAt']);
        self::assertFalse($created['inheritEvidence']);
        $this->client->jsonRequest('POST', '/api/requirement-mappings', $input);
        self::assertResponseStatusCodeSame(200);
        self::assertSame($created['id'], $this->payload()['id']);
        $this->client->jsonRequest('POST', '/api/requirement-mappings', [...$input, 'coveragePercent' => 50]);
        self::assertResponseStatusCodeSame(409);
        self::assertSame('MAPPING_CONFLICT', $this->payload()['code']);
        self::assertSame(1, $manager->getRepository(RequirementMapping::class)->count([]));

        $this->authenticate($this->foreignAdmin);
        $this->client->request('GET', '/api/requirement-mappings');
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->payload());
        $this->client->jsonRequest('POST', '/api/requirement-mappings', $input);
        self::assertResponseStatusCodeSame(201);
        self::assertNotSame($created['id'], $this->payload()['id']);
    }

    public function testMappingEvidenceInheritanceIsExplicitlyOptIn(): void
    {
        $this->authenticate($this->manager);
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $target = $manager->getRepository(Requirement::class)->findOneBy(['reference' => 'A.5.2']);

        $this->client->jsonRequest('POST', '/api/requirement-mappings', [
            'sourceRequirementId' => $this->requirement->getId(),
            'targetRequirementId' => $target->getId(),
        ]);
        self::assertResponseStatusCodeSame(201);
        $defaultMapping = $this->payload();
        self::assertFalse($defaultMapping['inheritEvidence']);
        self::assertSame('SOURCE_TO_TARGET', $defaultMapping['direction']);
        self::assertSame($this->manager->getId(), $defaultMapping['createdBy']['id']);
        self::assertNotEmpty($defaultMapping['createdAt']);

        $this->client->jsonRequest('POST', '/api/requirement-mappings', [
            'sourceRequirementId' => $target->getId(),
            'targetRequirementId' => $this->requirement->getId(),
            'inheritEvidence' => true,
        ]);
        self::assertResponseStatusCodeSame(201);
        self::assertTrue($this->payload()['inheritEvidence']);
    }

    public function testMappingRejectsInactiveRequirementsAndFrameworks(): void
    {
        $this->authenticate($this->manager);
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $inactiveRequirement = new Requirement($this->framework, 'A.5.3', 'Exigence archivée', 'Organisation');
        $inactiveRequirement->setStatus('ARCHIVED');
        $inactiveFramework = new Framework('Référentiel archivé', '1');
        $inactiveFramework->setStatus('ARCHIVED');
        $requirementFromInactiveFramework = new Requirement($inactiveFramework, 'R.1', 'Exigence active', 'Gouvernance');
        foreach ([$inactiveRequirement, $inactiveFramework, $requirementFromInactiveFramework] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();

        foreach ([
            [$inactiveRequirement, $this->requirement],
            [$this->requirement, $inactiveRequirement],
            [$requirementFromInactiveFramework, $this->requirement],
            [$this->requirement, $requirementFromInactiveFramework],
        ] as [$source, $target]) {
            $this->client->jsonRequest('POST', '/api/requirement-mappings', [
                'sourceRequirementId' => $source->getId(),
                'targetRequirementId' => $target->getId(),
            ]);
            self::assertResponseStatusCodeSame(422);
            self::assertSame('INVALID_INPUT', $this->payload()['code']);
        }
        self::assertSame(0, $manager->getRepository(RequirementMapping::class)->count([]));
    }

    public function testMappingManagementKeepsExistingRbacAndTenantIsolation(): void
    {
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $target = $manager->getRepository(Requirement::class)->findOneBy(['reference' => 'A.5.2']);
        $input = ['sourceRequirementId' => $this->requirement->getId(), 'targetRequirementId' => $target->getId()];

        $this->authenticate($this->viewer);
        $this->client->jsonRequest('POST', '/api/requirement-mappings', $input);
        self::assertResponseStatusCodeSame(403);

        $this->authenticate($this->auditor);
        $this->client->jsonRequest('POST', '/api/requirement-mappings', $input);
        self::assertResponseStatusCodeSame(201);
        $created = $this->payload();
        self::assertSame($this->auditor->getId(), $created['createdBy']['id']);

        $this->authenticate($this->foreignAdmin);
        $this->client->request('DELETE', '/api/requirement-mappings/'.$created['id']);
        self::assertResponseStatusCodeSame(404);
        self::assertSame(1, $manager->getRepository(RequirementMapping::class)->count([]));
    }

    public function testMappingRejectsAmbiguousTypesAndOversizedRationale(): void
    {
        $this->authenticate($this->manager);
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $target = $manager->getRepository(Requirement::class)->findOneBy(['reference' => 'A.5.2']);
        $input = ['sourceRequirementId' => $this->requirement->getId(), 'targetRequirementId' => $target->getId()];
        foreach ([['coveragePercent' => 80.5], ['coveragePercent' => null], ['inheritEvidence' => 'false'], ['inheritEvidence' => null], ['sourceRequirementId' => -1], ['rationale' => []], ['rationale' => str_repeat('é', 2001)]] as $invalid) {
            $this->client->jsonRequest('POST', '/api/requirement-mappings', [...$input, ...$invalid]);
            self::assertResponseStatusCodeSame(422);
        }
        self::assertSame(0, $manager->getRepository(RequirementMapping::class)->count([]));
    }

    public function testInheritedEvidenceExcludesOtherScopesTenantsAndArchivedAssessments(): void
    {
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $organization = $this->manager->getOrganization();
        $targetRequirement = $manager->getRepository(Requirement::class)->findOneBy(['reference' => 'A.5.2']);
        $otherScope = new Scope('Autre périmètre', 'ORGANIZATION', $organization);
        $foreignScope = new Scope('Périmètre étranger', 'ORGANIZATION', $this->foreignAdmin->getOrganization());
        $manager->persist($otherScope);
        $manager->persist($foreignScope);
        $targetAssessment = new ComplianceAssessment($organization, $this->framework, $this->scope, $this->manager, new \DateTimeImmutable());
        $targetResult = new ComplianceResult($targetAssessment, $targetRequirement);
        $manager->persist($targetAssessment);
        $manager->persist($targetResult);
        foreach ([[$this->manager, $this->scope, 'IN_PROGRESS', 'allowed'], [$this->manager, $otherScope, 'IN_PROGRESS', 'other-scope'], [$this->manager, $this->scope, 'ARCHIVED', 'archived'], [$this->foreignAdmin, $foreignScope, 'IN_PROGRESS', 'foreign']] as [$actor, $scope, $status, $evidence]) {
            $assessment = new ComplianceAssessment($actor->getOrganization(), $this->framework, $scope, $actor, new \DateTimeImmutable());
            $assessment->setStatus($status);
            $result = new ComplianceResult($assessment, $this->requirement);
            $result->setEvidence([$evidence]);
            $manager->persist($assessment);
            $manager->persist($result);
        }
        $mapping = new RequirementMapping($organization, $this->requirement, $targetRequirement, 80, true, $this->manager, 'Réutilisation à vérifier');
        $manager->persist($mapping);
        $manager->flush();
        $approval = '/api/requirement-mappings/'.$mapping->getId().'/approve';
        $this->authenticate($this->manager);
        $this->client->request('GET', '/api/compliance-results/'.$targetResult->getId().'/inherited-evidence');
        self::assertSame([], $this->payload());
        $this->client->request('POST', $approval);
        self::assertResponseStatusCodeSame(403);
        $this->authenticate($this->foreignAdmin);
        $this->client->request('POST', $approval);
        self::assertResponseStatusCodeSame(404);
        $this->authenticate($this->auditor);
        $this->client->request('POST', $approval);
        self::assertResponseStatusCodeSame(422);
        $this->client->jsonRequest('POST', $approval, ['relationType' => 'PARTIAL']);
        self::assertResponseIsSuccessful();
        self::assertSame('PARTIAL', $this->payload()['relationType']);
        self::assertSame($this->auditor->getId(), $this->payload()['reviewedBy']['id']);
        $this->authenticate($this->admin);
        $this->client->jsonRequest('POST', $approval, ['relationType' => 'EQUIVALENT']);
        self::assertResponseIsSuccessful();
        self::assertSame('PARTIAL', $this->payload()['relationType']);
        self::assertSame($this->auditor->getId(), $this->payload()['reviewedBy']['id']);
        $this->authenticate($this->manager);
        $this->client->request('GET', '/api/compliance-results/'.$targetResult->getId().'/inherited-evidence');
        self::assertResponseIsSuccessful();
        self::assertCount(1, $this->payload());
        self::assertSame(['allowed'], $this->payload()[0]['evidence']);
        self::assertSame(80, $this->payload()[0]['coveragePercent']);
        self::assertSame([], $targetResult->getEvidence());
        $this->authenticate($this->foreignAdmin);
        $this->client->request('GET', '/api/compliance-results/'.$targetResult->getId().'/inherited-evidence');
        self::assertResponseStatusCodeSame(404);
    }

    private function authenticate(User $user): void
    {
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$this->tokens->create($user));
    }

    /** @return array<mixed> */
    private function payload(): array
    {
        return json_decode((string) $this->client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
    }
}
