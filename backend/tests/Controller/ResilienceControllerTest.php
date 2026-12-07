<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\Organization;
use App\Entity\Scope;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ResilienceControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private JWTTokenManagerInterface $tokens;
    private User $manager;
    private Scope $scope;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $organization = new Organization('Organisation résiliente');
        $this->manager = new User('manager@example.test', 'Marie', 'Crise', $organization, [User::ROLE_RISK_MANAGER]);
        $this->scope = new Scope('Production', 'DEPARTMENT', $organization);
        foreach ([$organization, $this->manager, $this->scope] as $entity) {
            $manager->persist($entity);
        } $manager->flush();
        $this->tokens = self::getContainer()->get(JWTTokenManagerInterface::class);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$this->tokens->create($this->manager));
    }

    public function testIncidentChronologyAndClosureGuard(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/incidents', ['ownerId' => $this->manager->getId(), 'title' => 'Indisponibilité', 'description' => 'Service arrêté', 'severity' => 'CRITICAL', 'detectedAt' => '2026-07-19T10:00:00+00:00']);
        self::assertResponseStatusCodeSame(201);
        $incident = $this->payload();
        self::assertCount(1, $incident['timeline']);
        $this->client->jsonRequest('POST', '/api/resilience/incidents/'.$incident['id'].'/timeline', ['event' => 'Service contenu']);
        self::assertResponseIsSuccessful();
        self::assertCount(2, $this->payload()['timeline']);
        $this->client->jsonRequest('PUT', '/api/resilience/incidents/'.$incident['id'], ['status' => 'CLOSED', 'impacts' => ['availabilityHours' => 3], 'evidence' => ['INC-001'], 'regulatoryNotificationRequired' => true]);
        self::assertResponseStatusCodeSame(422);
        $this->client->jsonRequest('PUT', '/api/resilience/incidents/'.$incident['id'], ['status' => 'CLOSED', 'impacts' => ['availabilityHours' => 3], 'evidence' => ['INC-001'], 'regulatoryNotificationRequired' => true, 'notifiedAt' => '2026-07-19T12:00:00+00:00', 'lessonsLearned' => 'Tester la bascule']);
        self::assertResponseIsSuccessful();
        self::assertSame('CLOSED', $this->payload()['status']);
    }

    public function testBiaObjectivesAndExercise(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', ['scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId(), 'name' => 'Commande client', 'criticality' => 'CRITICAL', 'mtpdHours' => 24, 'rtoHours' => 4, 'rpoHours' => 1, 'dependencies' => ['ERP', 'Cloud'], 'businessImpact' => 'Perte de chiffre d’affaires', 'bcpProcedure' => 'Mode dégradé', 'drpProcedure' => 'Bascule site B', 'nextExerciseAt' => '2026-12-01']);
        self::assertResponseStatusCodeSame(201);
        $process = $this->payload();
        self::assertSame(4, $process['rtoHours']);
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$process['id'].'/exercises', ['date' => '2026-11-01', 'scenario' => 'Perte du site A', 'participants' => ['DSI', 'Métiers'], 'result' => 'RTO atteint', 'gaps' => ['Communication'], 'improvements' => ['Annuaire de crise']]);
        self::assertResponseIsSuccessful();
        self::assertCount(1, $this->payload()['exercises']);
        $this->client->jsonRequest('PUT', '/api/resilience/continuity-processes/'.$process['id'], ['scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId(), 'name' => 'Commande client prioritaire', 'criticality' => 'CRITICAL', 'mtpdHours' => 12, 'rtoHours' => 2, 'rpoHours' => 1, 'dependencies' => ['ERP'], 'businessImpact' => 'Arrêt des ventes', 'bcpProcedure' => 'Mode manuel', 'drpProcedure' => 'Bascule cloud', 'nextExerciseAt' => '2027-01-15']);
        self::assertResponseIsSuccessful();
        self::assertSame(2, $this->payload()['rtoHours']);
        $this->client->request('DELETE', '/api/resilience/continuity-processes/'.$process['id']);
        self::assertResponseStatusCodeSame(204);
    }

    /** @return array<string, mixed> */
    private function processInput(array $override = []): array
    {
        return [...['scopeId' => $this->scope->getId(), 'ownerId' => $this->manager->getId(), 'name' => 'Paie', 'criticality' => 'CRITICAL', 'mtpdHours' => 24, 'rtoHours' => 4, 'rpoHours' => 1, 'dependencies' => ['ERP'], 'businessImpact' => 'Salaires non versés', 'bcpProcedure' => 'Plan de continuité', 'drpProcedure' => 'Plan de reprise'], ...$override];
    }

    public function testExerciseRecordsAchievedObjectivesAndDrivesTheReadiness(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput());
        self::assertResponseStatusCodeSame(201);
        $process = $this->payload();
        self::assertSame('ALERT', $process['readiness']['level']);
        self::assertContains('NO_EXERCISE', array_column($process['readiness']['issues'], 'code'));

        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$process['id'].'/exercises', ['date' => '2026-11-01', 'scenario' => 'Perte du site A', 'participants' => ['DSI'], 'result' => 'Bascule réussie', 'achievedRtoHours' => 9, 'achievedRpoHours' => 0]);
        self::assertResponseIsSuccessful();
        $after = $this->payload();
        self::assertSame(9, $after['exercises'][0]['achievedRtoHours']);
        self::assertFalse($after['readiness']['rtoMet']);
        self::assertContains('RTO_NOT_MET', array_column($after['readiness']['issues'], 'code'));
        self::assertSame('2027-11-01', $after['nextExerciseAt'], 'next exercise is rescheduled one year later');

        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$process['id'].'/exercises', ['date' => '2026-11-20', 'scenario' => 'Perte du site B', 'participants' => ['DSI'], 'result' => 'Bascule en 3 h', 'achievedRtoHours' => 3, 'achievedRpoHours' => 1]);
        self::assertResponseIsSuccessful();
        $retest = $this->payload();
        self::assertTrue($retest['readiness']['rtoMet']);
        self::assertSame('OK', $retest['readiness']['level']);
        self::assertSame('2027-11-01', $retest['nextExerciseAt'], 'an already later planned date is kept');
    }

    public function testMalformedInputIsRejectedWithA422NeverA500(): void
    {
        foreach ([
            ['nextExerciseAt' => 'pas une date'],
            ['nextExerciseAt' => '2026-02-31'],
            ['rtoHours' => 'abc'],
            ['rtoHours' => -1],
            ['rtoHours' => 4.5],
            ['rpoHours' => []],
            ['mtpdHours' => 999999],
        ] as $override) {
            $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput($override));
            self::assertResponseStatusCodeSame(422, json_encode($override, JSON_THROW_ON_ERROR));
        }
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['rtoHours' => '6']));
        self::assertResponseStatusCodeSame(201);
        $process = $this->payload();
        foreach ([
            ['date' => 'hier', 'scenario' => 'S', 'participants' => ['DSI'], 'result' => 'R'],
            ['date' => '2999-01-01', 'scenario' => 'S', 'participants' => ['DSI'], 'result' => 'R'],
            ['date' => '2026-11-01', 'scenario' => 'S', 'participants' => ['DSI'], 'result' => 'R', 'achievedRtoHours' => -2],
            ['date' => '2026-11-01', 'scenario' => 'S', 'participants' => ['DSI'], 'result' => 'R', 'achievedRpoHours' => 'long'],
        ] as $exercise) {
            $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$process['id'].'/exercises', $exercise);
            self::assertResponseStatusCodeSame(422, json_encode($exercise, JSON_THROW_ON_ERROR));
        }
    }

    public function testAMalformedDateAnywhereInTheApiIsA422NotA500(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/incidents', ['ownerId' => $this->manager->getId(), 'title' => 'Indisponibilité', 'description' => 'Service arrêté', 'severity' => 'CRITICAL', 'detectedAt' => 'pas-une-date']);
        self::assertResponseStatusCodeSame(422);
        $payload = $this->payload();
        self::assertSame('INVALID_DATE', $payload['code']);
        self::assertArrayNotHasKey('trace', $payload);
    }

    public function testEveryRegisterExportsToCsvExcelAndPdfWithReadableCells(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['name' => 'Facturation']));
        $id = $this->payload()['id'];
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$id.'/exercises', ['date' => '2026-11-01', 'scenario' => 'Perte du site A', 'participants' => ['DSI'], 'result' => 'Réussi', 'gaps' => ['Annuaire'], 'improvements' => ['Mise à jour'], 'achievedRtoHours' => 9, 'achievedRpoHours' => 0]);
        self::assertResponseIsSuccessful();

        foreach (['assets', 'controls', 'continuity', 'continuity-exercises', 'incidents', 'third-parties', 'ai-systems'] as $register) {
            foreach (['csv', 'xlsx', 'pdf'] as $format) {
                $this->client->request('GET', sprintf('/api/exports/registers/%s.%s', $register, $format));
                self::assertResponseIsSuccessful(sprintf('%s.%s', $register, $format));
            }
        }
        $this->client->request('GET', '/api/exports/registers/continuity.csv');
        $csv = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('RTO atteint (h)', $csv);
        self::assertStringContainsString('Facturation', $csv);
        self::assertStringContainsString('RTO non tenu', $csv, 'Le RTO de 9 h dépasse la cible de 4 h : l’écart est écrit en clair.');
        self::assertStringNotContainsString('{"', $csv);
        $this->client->request('GET', '/api/exports/registers/continuity-exercises.csv');
        self::assertStringContainsString('Perte du site A', (string) $this->client->getResponse()->getContent());
        $this->client->request('GET', '/api/exports/registers/unknown.csv');
        self::assertResponseStatusCodeSame(404);
    }

    public function testReminderCommandAlertsOwnersOnceAWeekAndStaysSilentForHealthyPlans(): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['name' => 'Sain', 'nextExerciseAt' => '2999-01-01']));
        $healthy = $this->payload()['id'];
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes/'.$healthy.'/exercises', ['date' => (new \DateTimeImmutable('-10 days'))->format('Y-m-d'), 'scenario' => 'Bascule', 'participants' => ['DSI'], 'result' => 'OK', 'gaps' => [], 'improvements' => [], 'achievedRtoHours' => 2, 'achievedRpoHours' => 0]);
        self::assertResponseIsSuccessful();
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['name' => 'Paie en retard', 'nextExerciseAt' => '2020-01-01']));
        self::assertResponseStatusCodeSame(201);

        $application = new \Symfony\Bundle\FrameworkBundle\Console\Application(self::$kernel);
        $tester = new \Symfony\Component\Console\Tester\CommandTester($application->find('app:continuity:remind-exercises'));
        $tester->execute([]);
        self::assertStringContainsString('1 alerte(s)', $tester->getDisplay());
        $entityManager->clear();
        $notifications = $entityManager->getRepository(\App\Entity\Notification::class)->findAll();
        self::assertCount(1, $notifications);
        self::assertStringContainsString('Paie en retard', $notifications[0]->getMessage());
        self::assertStringContainsString('exercice planifié en retard', $notifications[0]->getMessage());

        $tester->execute([]);
        self::assertCount(1, $entityManager->getRepository(\App\Entity\Notification::class)->findAll(), 'Une seule relance par semaine et par processus.');
    }

    public function testCopilotContextCoversContinuityWithoutLeakingFreeText(): void
    {
        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['name' => 'Paie', 'businessImpact' => 'Texte libre confidentiel']));
        self::assertResponseStatusCodeSame(201);
        $context = self::getContainer()->get(\App\Application\RegulatoryAiContext::class);

        $minimal = $context->summary($this->manager, 'MINIMAL');
        self::assertSame(['processes' => 1, 'ready' => 0, 'toWatch' => 0, 'alert' => 1, 'rtoNotMet' => 0, 'withoutExercise' => 1], $minimal['continuity']);
        self::assertArrayNotHasKey('continuityAlerts', $minimal, 'Sans contexte autorisé, seuls des compteurs sont transmis.');

        $contextual = $context->summary($this->manager, 'CONTEXTUAL');
        self::assertSame('Paie', $contextual['continuityAlerts'][0]['process']);
        self::assertContains('NO_EXERCISE', $contextual['continuityAlerts'][0]['issues']);
        self::assertStringNotContainsString('confidentiel', json_encode($contextual, JSON_THROW_ON_ERROR));
    }

    public function testAProcessDependsOnSuppliersWhoseWeaknessesShowInItsReadiness(): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $supplier = new \App\Entity\ThirdParty($this->manager->getOrganization(), $this->manager, 'Hébergeur cloud', 'CRITICAL');
        $entityManager->persist($supplier);
        $entityManager->flush();

        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['name' => 'Commande', 'thirdPartyIds' => [$supplier->getId()]]));
        self::assertResponseStatusCodeSame(201);
        $process = $this->payload();
        self::assertSame('Hébergeur cloud', $process['thirdParties'][0]['name']);
        self::assertFalse($process['thirdParties'][0]['hasExitPlan']);
        $issues = array_column($process['readiness']['issues'], 'code');
        self::assertContains('SUPPLIER_NO_EXIT_PLAN', $issues);
        self::assertSame('Hébergeur cloud', $process['readiness']['issues'][array_search('SUPPLIER_NO_EXIT_PLAN', $issues, true)]['subject']);

        $this->client->request('GET', '/api/third-parties');
        self::assertSame('Commande', $this->payload()[0]['dependentProcesses'][0]['name'], 'Le fournisseur indique les processus qui dépendent de lui.');

        $this->client->jsonRequest('PUT', '/api/resilience/continuity-processes/'.$process['id'], $this->processInput(['name' => 'Commande', 'thirdPartyIds' => []]));
        self::assertResponseIsSuccessful();
        self::assertSame([], $this->payload()['thirdParties']);

        $this->client->jsonRequest('POST', '/api/resilience/continuity-processes', $this->processInput(['thirdPartyIds' => [999999]]));
        self::assertResponseStatusCodeSame(422);

        $this->client->request('GET', '/api/exports/registers/continuity.csv');
        self::assertStringContainsString('Fournisseurs', (string) $this->client->getResponse()->getContent());
    }

    /** @return array<mixed> */
    private function payload(): array
    {
        return json_decode((string) $this->client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
    }
}
