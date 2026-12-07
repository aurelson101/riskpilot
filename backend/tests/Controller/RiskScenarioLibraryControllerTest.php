<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\Organization;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class RiskScenarioLibraryControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private User $viewer;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $organization = new Organization('Organisation');
        $this->viewer = new User('viewer@example.test', 'Victor', 'Lecture', $organization, [User::ROLE_VIEWER]);
        $manager->persist($organization);
        $manager->persist($this->viewer);
        $manager->flush();
    }

    public function testAnyAuthenticatedUserCanReadTheLibrary(): void
    {
        $token = self::getContainer()->get(JWTTokenManagerInterface::class)->create($this->viewer);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$token);
        $this->client->request('GET', '/api/risk-scenario-library');

        self::assertResponseIsSuccessful();
        $payload = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertContains('CYBER', $payload['families']);
        self::assertGreaterThanOrEqual(24, count($payload['scenarios']));
        $first = $payload['scenarios'][0];
        foreach (['key', 'title', 'description', 'family', 'threat', 'dicp', 'vulnerabilities', 'controls', 'likelihood', 'impact'] as $field) {
            self::assertArrayHasKey($field, $first);
        }
        self::assertSame(['availability', 'integrity', 'confidentiality', 'proof'], array_keys($first['dicp']));
    }

    public function testTheLibraryRequiresAuthentication(): void
    {
        $this->client->request('GET', '/api/risk-scenario-library');

        self::assertResponseStatusCodeSame(401);
    }
}
