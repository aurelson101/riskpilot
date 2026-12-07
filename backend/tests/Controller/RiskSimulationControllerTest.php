<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\ActionPlan;
use App\Entity\Asset;
use App\Entity\Organization;
use App\Entity\RiskScenario;
use App\Entity\Scope;
use App\Entity\Threat;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class RiskSimulationControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $manager;
    private Organization $organization;
    private User $owner;
    private Scope $scope;
    private int $actionId;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $this->manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($this->manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $this->organization = new Organization('Simulation');
        $this->owner = new User('owner-sim@example.test', 'Olivia', 'Owner', $this->organization, [User::ROLE_RISK_MANAGER]);
        $this->scope = new Scope('SI', 'DEPARTMENT', $this->organization);
        foreach ([$this->organization, $this->owner, $this->scope] as $entity) {
            $this->manager->persist($entity);
        }
        $this->manager->flush();
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.self::getContainer()->get(JWTTokenManagerInterface::class)->create($this->owner));

        $risk = $this->risk('Rançongiciel', 20, 6);
        $this->risk('Panne mineure', 3, 2);
        $action = new ActionPlan('Segmenter le réseau', $this->organization, $risk, $this->owner, new \DateTimeImmutable('+30 days'));
        $action->setExpectedRiskReduction(14)->setEstimatedCost('7000.00');
        $this->manager->persist($action);
        $this->manager->flush();
        $this->actionId = (int) $action->getId();
    }

    private function risk(string $title, int $current, int $residual): RiskScenario
    {
        $risk = new RiskScenario($title, $this->organization, $this->scope, new Asset($title.' actif', 'APPLICATION', $this->scope, $this->organization), new Threat($title.' menace', 'HUMAN', $this->organization), $this->owner);
        $risk->setEvaluations(5, 5, 25, 5, 4, $current, 3, 2, $residual);
        $risk->setStatus('APPROVED');
        $this->manager->persist($risk->getAsset());
        $this->manager->persist($risk->getThreat());
        $this->manager->persist($risk);

        return $risk;
    }

    /** @return array<string, mixed> */
    private function simulate(array $body): array
    {
        $this->client->request('POST', '/api/risk-simulation', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));

        return json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    public function testThePlannedActionBringsTheCriticalRiskDownAndTheCostIsReported(): void
    {
        $result = $this->simulate(['excludedActionIds' => []]);
        self::assertResponseIsSuccessful();

        self::assertSame(2, $result['summary']['risks']);
        $ransom = $result['risks'][0];
        self::assertSame('Rançongiciel', $ransom['title']);
        self::assertSame(['score' => 20, 'level' => 'CRITICAL'], $ransom['before']);
        self::assertSame(['score' => 6, 'level' => 'MODERATE'], $ransom['after']);
        self::assertTrue($ransom['reachesTarget']);
        self::assertEquals(7000, $result["summary"]["cost"]);
        self::assertSame('Segmenter le réseau', $ransom['actions'][0]['title']);
        self::assertTrue($ransom['actions'][0]['included']);
    }

    public function testExcludingTheActionShowsWhatIsLostWithoutChangingAnything(): void
    {
        $result = $this->simulate(['excludedActionIds' => [$this->actionId]]);

        $ransom = $result['risks'][0];
        self::assertSame(20, $ransom['after']['score']);
        self::assertFalse($ransom['reachesTarget']);
        self::assertTrue($ransom['untreatedPriority']);
        self::assertSame(1, $result['summary']['untreatedPriority']);

        $action = $this->manager->getRepository(ActionPlan::class)->find($this->actionId);
        self::assertSame(14, $action?->getExpectedRiskReduction(), 'La simulation est en lecture seule.');
    }

    public function testMalformedExclusionsAreRefused(): void
    {
        $this->simulate(['excludedActionIds' => ['x']]);
        self::assertResponseStatusCodeSame(422);
        $this->simulate(['excludedActionIds' => 'all']);
        self::assertResponseStatusCodeSame(422);
    }

    public function testTheSimulationExportsToCsvExcelAndPdfAndHonoursExcludedActions(): void
    {
        foreach (['csv', 'xlsx', 'pdf'] as $format) {
            $this->client->request('GET', '/api/exports/registers/risk-simulation.'.$format);
            self::assertResponseIsSuccessful($format);
        }
        $this->client->request('GET', '/api/exports/registers/risk-simulation.csv');
        $csv = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('Rançongiciel', $csv);
        self::assertStringContainsString('Critique', $csv);
        self::assertStringContainsString('Segmenter le réseau', $csv);
        self::assertStringNotContainsString('CRITICAL', $csv);

        $this->client->request('GET', '/api/exports/registers/risk-simulation.csv?excluded='.$this->actionId);
        $withoutAction = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('Actions écartées', $withoutAction);
        self::assertMatchesRegularExpression('/Rançongiciel.*Critique.*20.*Critique.*20/', $withoutAction, 'Sans l’action, le niveau après reste critique.');
    }

    public function testTheCopilotContextSummarisesTheTreatmentWithoutLeakingTitlesInMinimalMode(): void
    {
        $context = self::getContainer()->get(\App\Application\RegulatoryAiContext::class);

        $minimal = $context->summary($this->owner, 'MINIMAL');
        self::assertSame(2, $minimal['riskTreatment']['risks']);
        self::assertSame(14, $minimal['riskTreatment']['pointsGained']);
        self::assertSame(0, $minimal['riskTreatment']['highOrCriticalWithoutAction']);
        self::assertArrayNotHasKey('riskTreatmentAlerts', $minimal);
        self::assertStringNotContainsString('Rançongiciel', json_encode($minimal, JSON_THROW_ON_ERROR));
    }
}
