<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\AiSettings;
use App\Entity\AuditLog;
use App\Entity\Organization;
use App\Entity\User;
use App\Security\SecretCipher;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class AiSettingsControllerTest extends WebTestCase
{
    public function testSettingsAreEncryptedAdminOnlyAndTenantScoped(): void
    {
        $client = self::createClient();
        $client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $tool = new SchemaTool($manager);
        $tool->dropSchema($manager->getMetadataFactory()->getAllMetadata());
        $tool->createSchema($manager->getMetadataFactory()->getAllMetadata());
        $first = new Organization('Primary');
        $second = new Organization('Other');
        $admin = new User('admin@example.test', 'Alice', 'Admin', $first, [User::ROLE_ADMIN]);
        $viewer = new User('viewer@example.test', 'Victor', 'Viewer', $first, [User::ROLE_VIEWER]);
        $otherAdmin = new User('other@example.test', 'Other', 'Admin', $second, [User::ROLE_ADMIN]);
        foreach ([$first, $second, $admin, $viewer, $otherAdmin] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();
        $tokens = self::getContainer()->get(JWTTokenManagerInterface::class);

        $client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$tokens->create($viewer));
        $client->request('GET', '/api/settings/ai');
        self::assertResponseStatusCodeSame(403);

        $client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$tokens->create($admin));
        $validInput = [
            'provider' => 'OPENAI', 'baseUrl' => 'https://api.openai.com/v1', 'model' => 'gpt-5-mini',
            'apiKey' => 'test-key', 'dataPolicy' => 'MINIMAL', 'systemPrompt' => '', 'enabled' => false,
        ];
        foreach (['provider', 'baseUrl', 'model', 'apiKey', 'dataPolicy', 'systemPrompt'] as $field) {
            $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, $field => []]);
            self::assertResponseStatusCodeSame(422);
        }
        $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'enabled' => 'false']);
        self::assertResponseStatusCodeSame(422);
        foreach ([str_repeat('x', 4097), 'key with spaces', "key\nwith-newline", "key\0with-null"] as $apiKey) {
            $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'apiKey' => $apiKey]);
            self::assertResponseStatusCodeSame(422);
        }
        $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'provider' => 'OPENAI', 'model' => 'gpt-test-unknown']);
        self::assertResponseStatusCodeSame(422, 'A model outside the server allowlist must be refused.');
        $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'enabled' => true]);
        self::assertResponseStatusCodeSame(422, 'Enabling requires the organisation-level terms acknowledgement.');
        $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'acknowledgeTerms' => true, 'monthlyTokenBudget' => 5]);
        self::assertResponseStatusCodeSame(422, 'The monthly token budget has a lower bound.');
        $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'acknowledgeTerms' => true]);
        self::assertResponseIsSuccessful();
        self::assertTrue(json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR)['termsAcknowledged']);

        $client->jsonRequest('PUT', '/api/settings/ai', [
            'provider' => 'MISTRAL', 'model' => 'codestrale', 'apiKey' => 'test-key',
            'dataPolicy' => 'MINIMAL', 'enabled' => true,
        ]);
        self::assertResponseStatusCodeSame(422);
        $invalidModel = json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
        self::assertStringContainsString('modèle pris en charge', $invalidModel['message']);

        foreach (['mistral-medium-latest', 'mistral-medium-3-5', 'mistral-small-latest', 'mistral-small-2603', 'ministral-14b-2512'] as $model) {
            $client->jsonRequest('PUT', '/api/settings/ai', [...$validInput, 'provider' => 'MISTRAL', 'model' => $model]);
            self::assertResponseIsSuccessful();
            self::assertSame($model, json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR)['model']);
        }

        $client->jsonRequest('PUT', '/api/settings/ai', [
            'provider' => 'OPENAI', 'model' => 'gpt-5-mini', 'apiKey' => 'sk-test-not-a-real-key',
            'dataPolicy' => 'MINIMAL', 'systemPrompt' => 'Toujours citer les sources.', 'enabled' => true,
            'metadata' => ['api_key' => 'nested-test-only', 'X-API-Key' => 'header-test-only'],
        ]);
        self::assertResponseIsSuccessful();
        $payload = json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
        self::assertTrue($payload['apiKeyConfigured']);
        self::assertArrayNotHasKey('apiKey', $payload);
        self::assertSame('https://api.openai.com/v1', $payload['baseUrl']);
        $audit = $manager->getRepository(AuditLog::class)->findOneBy([], ['id' => 'DESC']);
        self::assertInstanceOf(AuditLog::class, $audit);
        $values = $audit->getNewValues();
        $requestValues = $values['request'] ?? $values;
        self::assertSame('[REDACTED]', $requestValues['apiKey']);
        self::assertSame('[REDACTED]', $requestValues['metadata']['api_key']);
        self::assertSame('[REDACTED]', $requestValues['metadata']['X-API-Key']);
        self::assertSame('OPENAI', $requestValues['provider']);
        self::assertContains('[REDACTED]', array_column($values['entities'], 'encryptedApiKey'));
        self::assertContains('[REDACTED]', array_column($audit->getOldValues(), 'encryptedApiKey'));
        self::assertTrue($audit->verify($audit->getPreviousHash()));

        foreach ([
            ['MISTRAL', 'mistral-small-latest', true],
            ['MISTRAL', 'mistral-small-latest', false],
            ['GEMINI', 'gemini-3.5-flash-lite', true],
            ['GEMINI', 'gemini-3.5-flash-lite', false],
            ['CUSTOM', 'local-model', false],
        ] as [$provider, $model, $enabled]) {
            $client->jsonRequest('PUT', '/api/settings/ai', [
                'provider' => $provider, 'model' => $model, 'baseUrl' => 'https://custom.example.test/v1',
                'dataPolicy' => 'MINIMAL', 'enabled' => $enabled,
            ]);
            self::assertResponseStatusCodeSame(422);
            $client->request('GET', '/api/settings/ai');
            self::assertResponseIsSuccessful();
            self::assertSame('OPENAI', json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR)['provider']);
        }
        $client->jsonRequest('PUT', '/api/settings/ai', [
            'provider' => 'OPENAI', 'model' => 'gpt-4.1-mini', 'enabled' => true,
        ]);
        self::assertResponseIsSuccessful();

        $client->jsonRequest('PUT', '/api/settings/ai', [
            'provider' => 'CUSTOM', 'baseUrl' => 'https://127.0.0.1/internal', 'model' => 'local-model',
            'apiKey' => 'custom-test-key', 'dataPolicy' => 'MINIMAL', 'enabled' => true,
        ]);
        self::assertResponseStatusCodeSame(422);
        $customError = json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
        self::assertStringContainsString('fournisseur IA sélectionné est invalide', $customError['message']);

        $stored = $manager->getRepository(AiSettings::class)->findOneBy(['organization' => $first]);
        self::assertInstanceOf(AiSettings::class, $stored);
        self::assertNotSame('sk-test-not-a-real-key', $stored->getEncryptedApiKey());
        self::assertSame('sk-test-not-a-real-key', self::getContainer()->get(SecretCipher::class)->decrypt((string) $stored->getEncryptedApiKey()));

        $client->jsonRequest('PUT', '/api/settings/ai', ['provider' => 'GEMINI', 'apiKey' => 'gemini-test-only', 'enabled' => true]);
        self::assertResponseIsSuccessful();
        $gemini = json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('gemini-4-hydrogen', $gemini['model']);
        self::assertTrue($gemini['apiKeyConfigured']);
        self::assertArrayNotHasKey('apiKey', $gemini);
        $client->jsonRequest('PUT', '/api/settings/ai', ['provider' => 'ANTHROPIC', 'apiKey' => 'sk-ant-test-only', 'enabled' => true]);
        self::assertResponseIsSuccessful();
        $anthropic = json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('claude-sonnet-5-5', $anthropic['model']);
        self::assertSame('https://api.anthropic.com/v1', $anthropic['baseUrl']);
        self::assertTrue($anthropic['apiKeyConfigured']);
        $client->jsonRequest('PUT', '/api/settings/ai', ['provider' => 'ANTHROPIC', 'model' => 'claude-inconnu', 'enabled' => false]);
        self::assertResponseStatusCodeSame(422);
        foreach (['claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'] as $model) {
            $client->jsonRequest('PUT', '/api/settings/ai', ['provider' => 'ANTHROPIC', 'model' => $model, 'enabled' => true]);
            self::assertResponseIsSuccessful();
        }
        foreach (['OPENAI', 'MISTRAL'] as $provider) {
            $client->jsonRequest('PUT', '/api/settings/ai', ['provider' => $provider, 'enabled' => true]);
            self::assertResponseStatusCodeSame(422);
        }

        $client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$tokens->create($otherAdmin));
        $client->request('GET', '/api/settings/ai');
        self::assertResponseIsSuccessful();
        self::assertFalse(json_decode((string) $client->getResponse()->getContent(), true, 512, JSON_THROW_ON_ERROR)['apiKeyConfigured']);
    }
}
