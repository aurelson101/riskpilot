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

final class OnboardingControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $manager;
    private Organization $organization;
    private User $admin;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $this->manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($this->manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $this->organization = new Organization('Mise en route');
        $this->admin = new User('admin-onboarding@example.test', 'Alice', 'Admin', $this->organization, [User::ROLE_ADMIN]);
        $this->manager->persist($this->organization);
        $this->manager->persist($this->admin);
        $this->manager->flush();
    }

    private function as(User $user): void
    {
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.self::getContainer()->get(JWTTokenManagerInterface::class)->create($user));
    }

    /** @return array<string, mixed> */
    private function onboarding(): array
    {
        $this->client->request('GET', '/api/onboarding');
        self::assertResponseIsSuccessful();

        return json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    public function testAFreshOrganizationStartsAtTheTeamStepAndProgressesAsDataAppears(): void
    {
        $this->as($this->admin);
        $fresh = $this->onboarding();
        self::assertSame(0, $fresh['done']);
        self::assertSame(10, $fresh['total']);
        self::assertSame('TEAM', $fresh['next'], 'L’administrateur initial est seul : inviter l’équipe vient en premier.');

        $this->manager->persist(new User('colleague@example.test', 'Bob', 'Collègue', $this->organization, [User::ROLE_RISK_MANAGER]));
        $this->manager->persist(new Scope('Production', 'DEPARTMENT', $this->organization));
        $this->manager->flush();
        $progress = $this->onboarding();
        self::assertSame(2, $progress['done']);
        self::assertSame('ASSETS', $progress['next']);
        self::assertSame(['TEAM' => true, 'SCOPE' => true, 'ASSETS' => false], array_slice(array_column($progress['steps'], 'done', 'key'), 0, 3));
    }

    public function testNonAdministratorsDoNotSeeTheTeamStepAndOtherOrganizationsDataIsIgnored(): void
    {
        $foreign = new Organization('Autre');
        $this->manager->persist($foreign);
        $this->manager->persist(new Scope('Étranger', 'DEPARTMENT', $foreign));
        $viewer = new User('viewer-onboarding@example.test', 'Vic', 'Lecteur', $this->organization, [User::ROLE_RISK_MANAGER]);
        $this->manager->persist($viewer);
        $this->manager->flush();

        $this->as($viewer);
        $result = $this->onboarding();
        self::assertNotContains('TEAM', array_column($result['steps'], 'key'));
        self::assertSame(9, $result['total']);
        self::assertSame('SCOPE', $result['next'], 'Le périmètre d’une autre organisation ne compte pas.');
    }
}
