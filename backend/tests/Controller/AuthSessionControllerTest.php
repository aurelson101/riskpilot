<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\Organization;
use App\Entity\PasswordResetToken;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class AuthSessionControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $entityManager;
    private User $user;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $tool = new SchemaTool($this->entityManager);
        $metadata = $this->entityManager->getMetadataFactory()->getAllMetadata();
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $organization = new Organization('Sessions');
        $this->user = new User('session@example.test', 'Alice', 'Session', $organization, [User::ROLE_ADMIN]);
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        $this->user->setPassword($hasher->hashPassword($this->user, 'StrongPassword123!'));
        $this->entityManager->persist($organization);
        $this->entityManager->persist($this->user);
        $this->entityManager->flush();
    }

    public function testLoginRefreshAndLogoutRevokeServerSession(): void
    {
        $this->client->setServerParameter('REMOTE_ADDR', '172.18.0.1');
        $this->client->setServerParameter('HTTP_X_FORWARDED_FOR', '198.51.100.42');
        $this->client->setServerParameter('HTTP_X_FORWARDED_PROTO', 'https');
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'StrongPassword123!']);
        self::assertResponseIsSuccessful();
        $firstToken = $this->payload()['token'];
        self::assertNotEmpty($firstToken);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$firstToken);
        $this->client->request('GET', '/api/me/sessions');
        self::assertResponseIsSuccessful();
        self::assertTrue($this->payloadList()[0]['current']);
        self::assertSame('198.51.100.42', $this->payloadList()[0]['ipAddress']);

        $this->json('POST', '/api/auth/refresh');
        self::assertResponseIsSuccessful();
        $rotatedAccessToken = $this->payload()['token'];
        self::assertNotSame($firstToken, $rotatedAccessToken);

        $this->json('POST', '/api/auth/logout');
        self::assertResponseStatusCodeSame(204);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$rotatedAccessToken);
        $this->client->request('GET', '/api/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testWrongMfaCodesLockTheAccountEvenWhenSentFromManyAddresses(): void
    {
        $this->user->enableMfa(self::getContainer()->get(\App\Security\SecretCipher::class)->encrypt('JBSWY3DPEHPK3PXP'), [password_hash('RECOVERY-OK', PASSWORD_DEFAULT)]);
        $this->entityManager->flush();
        for ($attempt = 1; $attempt <= 5; ++$attempt) {
            $this->client->setServerParameter('REMOTE_ADDR', '203.0.113.'.(10 + $attempt));
            $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'StrongPassword123!', 'mfaCode' => '000000']);
            self::assertResponseStatusCodeSame(401, 'attempt '.$attempt);
            self::assertSame('INVALID_MFA_CODE', $this->payload()['code']);
        }
        // Ni le bon mot de passe ni un code de secours valide n'ouvrent un compte verrouillé, quelle que soit l'adresse.
        $this->client->setServerParameter('REMOTE_ADDR', '203.0.113.99');
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'StrongPassword123!', 'mfaCode' => 'RECOVERY-OK']);
        self::assertResponseStatusCodeSame(429);
        self::assertSame('ACCOUNT_TEMPORARILY_LOCKED', $this->payload()['code']);
    }

    public function testUnknownAndKnownAccountsFailWithTheSameResponse(): void
    {
        $this->client->setServerParameter('REMOTE_ADDR', '203.0.113.150');
        $this->json('POST', '/api/auth/login', ['email' => 'nobody@example.test', 'password' => 'StrongPassword123!']);
        self::assertResponseStatusCodeSame(401);
        $unknown = $this->payload();
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'WrongPassword123!']);
        self::assertResponseStatusCodeSame(401);
        self::assertSame($unknown, $this->payload());
    }

    /** @return iterable<string, array{string}> */
    public static function weakPasswords(): iterable
    {
        yield 'too short' => ['Abcdef1234'];
        yield 'no digit' => ['Abcdefghijklmnop'];
        yield 'no uppercase' => ['abcdefghijk12345'];
        yield 'no lowercase' => ['ABCDEFGHIJK12345'];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('weakPasswords')]
    public function testPasswordChangeAppliesTheSamePolicyAsPasswordReset(string $weak): void
    {
        $this->client->setServerParameter('REMOTE_ADDR', '203.0.113.151');
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'StrongPassword123!']);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$this->payload()['token']);
        $this->json('PUT', '/api/me/password', ['currentPassword' => 'StrongPassword123!', 'newPassword' => $weak]);
        self::assertResponseStatusCodeSame(422);
        $this->json('PUT', '/api/me/password', ['currentPassword' => 'StrongPassword123!', 'newPassword' => 'AnotherStrong456!']);
        self::assertResponseIsSuccessful();
    }

    public function testForgotPasswordSendsAnEnglishEmailForAnEnglishProfile(): void
    {
        $this->assertResetEmailLanguage('en', 'Reset your RiskPilot password', 'single-use');
    }

    public function testForgotPasswordSendsAFrenchEmailForAFrenchProfile(): void
    {
        $this->assertResetEmailLanguage('fr', 'Réinitialisation de votre mot de passe RiskPilot', 'usage unique');
    }

    private function assertResetEmailLanguage(string $locale, string $subject, string $body): void
    {
        $this->user->setLocale($locale);
        $this->entityManager->flush();
        $mailer = $this->createMock(MailerInterface::class);
        $mailer->expects(self::once())->method('send')->willReturnCallback(
            static function (Email $email) use ($subject, $body): void {
                self::assertSame($subject, $email->getSubject());
                self::assertSame('session@example.test', $email->getTo()[0]->getAddress());
                self::assertStringContainsString($body, $email->getTextBody());
                self::assertStringContainsString('/reset-password?token=', $email->getTextBody());
                self::assertStringContainsString('30 minutes', $email->getTextBody());
            },
        );
        self::getContainer()->set('mailer.mailer', $mailer);
        $this->json('POST', '/api/auth/forgot-password', ['email' => 'session@example.test']);
        self::assertResponseIsSuccessful();
        self::assertSame(1, $this->entityManager->getRepository(PasswordResetToken::class)->count([]));
    }

    public function testPasswordResetIsSingleUseAndRevokesSessions(): void
    {
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'StrongPassword123!']);
        $accessToken = $this->payload()['token'];
        $rawResetToken = 'known-reset-token-with-enough-entropy-for-a-test';
        $this->entityManager->persist(new PasswordResetToken($this->user, hash('sha256', $rawResetToken)));
        $this->entityManager->flush();

        $this->json('POST', '/api/auth/reset-password', ['token' => $rawResetToken, 'password' => 'NewStrongPassword456!']);
        self::assertResponseIsSuccessful();
        $this->json('POST', '/api/auth/reset-password', ['token' => $rawResetToken, 'password' => 'AnotherPassword789!']);
        self::assertResponseStatusCodeSame(422);

        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$accessToken);
        $this->client->request('GET', '/api/me');
        self::assertResponseStatusCodeSame(401);
        $this->client->setServerParameter('HTTP_AUTHORIZATION', '');
        $this->json('POST', '/api/auth/login', ['email' => 'session@example.test', 'password' => 'NewStrongPassword456!']);
        self::assertResponseIsSuccessful();
    }

    public function testMalformedAuthenticationFieldsAreRejectedWithoutServerErrors(): void
    {
        foreach ([
            ['email' => [], 'password' => 'StrongPassword123!'],
            ['email' => 'session@example.test', 'password' => []],
            ['email' => 'session@example.test', 'password' => 'StrongPassword123!', 'mfaCode' => []],
        ] as $credentials) {
            $this->json('POST', '/api/auth/login', $credentials);
            self::assertResponseStatusCodeSame(401);
        }

        $this->json('POST', '/api/auth/forgot-password', ['email' => []]);
        self::assertResponseIsSuccessful();
        self::assertSame(0, $this->entityManager->getRepository(PasswordResetToken::class)->count([]));

        foreach ([['token' => [], 'password' => 'StrongPassword123!'], ['token' => 'token', 'password' => []]] as $payload) {
            $this->json('POST', '/api/auth/reset-password', $payload);
            self::assertResponseStatusCodeSame(422);
        }
    }

    /** @param array<string, mixed> $data */
    private function json(string $method, string $uri, array $data = []): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($data, JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        return json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return list<array<string, mixed>> */
    private function payloadList(): array
    {
        return json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }
}
