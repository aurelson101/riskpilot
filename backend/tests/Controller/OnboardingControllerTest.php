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
        self::assertSame(12, $fresh['total'], 'Dix étapes SMSI et deux étapes de configuration obligatoires ; SSO et IA sont facultatives.');
        self::assertSame('MFA', $fresh['next'], 'La sécurité du compte administrateur vient en premier.');
        self::assertSame(['SETUP', 'SETUP', 'SETUP', 'SETUP', 'ISMS'], array_slice(array_column($fresh['steps'], 'group'), 0, 5));

        $this->manager->persist(new User('colleague@example.test', 'Bob', 'Collègue', $this->organization, [User::ROLE_RISK_MANAGER]));
        $this->manager->persist(new Scope('Production', 'DEPARTMENT', $this->organization));
        $this->manager->flush();
        $progress = $this->onboarding();
        self::assertSame(2, $progress['done']);
        self::assertSame('MFA', $progress['next']);
        $done = array_column($progress['steps'], 'done', 'key');
        self::assertTrue($done['TEAM']);
        self::assertTrue($done['SCOPE']);
        self::assertFalse($done['ASSETS']);
    }

    public function testPlatformSetupStepsFollowTheRealConfiguration(): void
    {
        $this->as($this->admin);
        $steps = array_column($this->onboarding()['steps'], null, 'key');
        self::assertFalse($steps['EMAIL']['done']);
        self::assertTrue($steps['SSO']['optional']);
        self::assertTrue($steps['AI']['optional']);
        self::assertFalse($steps['MFA']['optional']);

        $this->admin->enableMfa('JBSWY3DPEHPK3PXP', ['code-1']);
        $email = new \App\Entity\EmailSettings($this->organization);
        $email->configure('SMTP2GO', 'mail.smtp2go.com', 587, 'tls', 'user', 'noreply@example.test', 'RiskPilot', null, true);
        $this->manager->persist($email);
        $this->manager->flush();

        $result = $this->onboarding();
        $done = array_column($result['steps'], 'done', 'key');
        self::assertTrue($done['MFA']);
        self::assertTrue($done['EMAIL']);
        self::assertFalse($done['SSO']);
        self::assertSame(2, $result['done'], 'Seules les étapes obligatoires comptent dans la progression.');
        self::assertSame('TEAM', $result['next']);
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
        self::assertNotContains('MFA', array_column($result['steps'], 'key'), 'La configuration de la plateforme est réservée aux administrateurs.');
        self::assertSame(9, $result['total']);
        self::assertSame('SCOPE', $result['next'], 'Le périmètre d’une autre organisation ne compte pas.');
    }
}
