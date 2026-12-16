<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Entity\AnalysisArtifact;
use App\Entity\AuditLog;
use App\Entity\Organization;
use App\Entity\PlatformIntegration;
use App\Entity\RiskAnalysis;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Lexik\Bundle\JWTAuthenticationBundle\Services\JWTTokenManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final class ExternalEvidencePilotTest extends WebTestCase
{
    public function testSignedIntakeAndIndependentApproval(): void
    {
        $client = self::createClient();
        $client->disableReboot();
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $tool = new SchemaTool($em);
        $metadata = $em->getMetadataFactory()->getAllMetadata();
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);

        $tenant = new Organization('Synthetic pilot');
        $other = new Organization('Other tenant');
        $owner = new User('owner@example.test', 'Risk', 'Owner', $tenant, [User::ROLE_ADMIN]);
        $approver = new User('approver@example.test', 'Evidence', 'Reviewer', $tenant, [User::ROLE_ADMIN]);
        $outsider = new User('other@example.test', 'Other', 'Reviewer', $other, [User::ROLE_ADMIN]);
        $analysis = new RiskAnalysis($tenant, $owner, 'pilot', 1, 'SIMPLIFIED', 'Evidence pilot');
        $foreign = new RiskAnalysis($other, $outsider, 'other', 1, 'SIMPLIFIED', 'Other analysis');
        $bindingDenied = new RiskAnalysis($tenant, $owner, 'unbound', 1, 'SIMPLIFIED', 'Unbound analysis');
        $service = new PlatformIntegration($tenant, 'API_KEY', 'GENERIC', 'Pilot Scanner', ['scopes' => ['workspace:evidence:submit']], true);
        $reader = new PlatformIntegration($tenant, 'API_KEY', 'GENERIC', 'Read only', ['scopes' => ['risks:read']], true);
        $service->setCredential('synthetic-service-key-for-evidence');
        $reader->setCredential('synthetic-read-only-key');
        foreach ([$tenant, $other, $owner, $approver, $outsider, $analysis, $foreign, $bindingDenied, $service, $reader] as $entity) {
            $em->persist($entity);
        }
        $em->flush();
        $rateLimiter = self::getContainer()->get('limiter.service_api');
        self::assertInstanceOf(RateLimiterFactoryInterface::class, $rateLimiter);
        // SchemaTool reuses integration IDs, while the Symfony limiter cache survives the schema reset.
        $serviceLimiters = [
            $rateLimiter->create(hash('sha256', 'key:'.$service->getId())),
            $rateLimiter->create(hash('sha256', 'key:'.$reader->getId())),
        ];
        foreach ($serviceLimiters as $limiter) {
            $limiter->reset();
        }
        $keys = ['test-ci-ed25519-01' => '0586c72966c391447f2bcaa87252ca545e8b265a619c78577c90caab4609cc1e'];
        // Even a mistaken binding to a foreign analysis must fail the organization lookup.
        $prior = $_ENV['EXTERNAL_EVIDENCE_BINDINGS'] ?? null;
        $_ENV['EXTERNAL_EVIDENCE_BINDINGS'] = json_encode([$service->getId() => [$analysis->getId() => $keys, $foreign->getId() => $keys]], JSON_THROW_ON_ERROR);
        try {
            [$first, $changed] = json_decode(file_get_contents(__DIR__.'/../Fixtures/external-evidence/requests.json'), true, flags: JSON_THROW_ON_ERROR);
            $base = '/api/v1/service/analyses/';
            $path = $base.$analysis->getId().'/evidence';
            $header = ['HTTP_X_RISKPILOT_KEY' => 'synthetic-service-key-for-evidence'];
            $client->jsonRequest('POST', $path, $first, ['HTTP_X_RISKPILOT_KEY' => 'synthetic-read-only-key']);
            self::assertResponseStatusCodeSame(403);
            foreach ([$foreign, $bindingDenied] as $denied) {
                $client->jsonRequest('POST', $base.$denied->getId().'/evidence', $first, $header);
                self::assertResponseStatusCodeSame(404);
            }
            $tampered = $first;
            $tampered['title'] = 'Unsigned modification';
            $client->jsonRequest('POST', $path, $tampered, $header);
            self::assertResponseStatusCodeSame(422);
            foreach (['filePath', 'recommendation'] as $requiredField) {
                $incomplete = $first;
                unset($incomplete['payload']['findings'][0][$requiredField]);
                $client->jsonRequest('POST', $path, $incomplete, $header);
                self::assertResponseStatusCodeSame(422);
                self::assertSame('INVALID_EVIDENCE', json_decode($client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR)['code']);
            }
            $body = '{"title":"Duplicate",'.substr(json_encode($first, JSON_THROW_ON_ERROR), 1);
            $client->request('POST', $path, server: [...$header, 'CONTENT_TYPE' => 'application/json'], content: $body);
            self::assertResponseStatusCodeSame(422);
            $client->jsonRequest('POST', $path, $first, $header);
            self::assertResponseStatusCodeSame(201);
            $receipt = json_decode($client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
            self::assertSame('PENDING_REVIEW', $receipt['status']);
            $id = $receipt['artifactId'];

            $client->jsonRequest('POST', $path, $first, $header);
            self::assertResponseStatusCodeSame(200);
            self::assertSame(['artifactId' => $id, 'status' => 'PENDING_REVIEW', 'deduplicated' => true], json_decode($client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR));
            $client->jsonRequest('POST', $path, $changed, $header);
            self::assertResponseStatusCodeSame(409);
            self::assertStringContainsString('IDEMPOTENCY_KEY_CONFLICT', $client->getResponse()->getContent());
            self::assertSame(1, $em->getRepository(AnalysisArtifact::class)->count([]));
            self::assertSame(1, $em->getRepository(AuditLog::class)->count(['entityType' => 'external-evidence']));

            $approve = '/api/analysis-workspace/artifacts/'.$id.'/approve';
            $client->jsonRequest('POST', $approve, [], $header);
            self::assertResponseStatusCodeSame(401);
            $tokens = self::getContainer()->get(JWTTokenManagerInterface::class);
            $review = '/api/analysis-workspace/analyses/'.$analysis->getId().'/artifacts?kind=EVIDENCE';
            $approverHeader = ['HTTP_AUTHORIZATION' => 'Bearer '.$tokens->create($approver)];
            $client->request('GET', $review, server: ['HTTP_AUTHORIZATION' => 'Bearer '.$tokens->create($outsider)]);
            self::assertResponseStatusCodeSame(404);
            $client->request('GET', $review, server: $approverHeader);
            self::assertResponseStatusCodeSame(200);
            self::assertReviewContains($client->getResponse(), $id, 'PENDING_REVIEW');
            foreach ([[$outsider, 404], [$owner, 422], [$approver, 200]] as [$actor, $status]) {
                $client->jsonRequest('POST', $approve, [], ['HTTP_AUTHORIZATION' => 'Bearer '.$tokens->create($actor)]);
                self::assertResponseStatusCodeSame($status);
            }
            self::assertStringContainsString('APPROVED', $client->getResponse()->getContent());
            $client->request('GET', $review, server: $approverHeader);
            self::assertResponseStatusCodeSame(200);
            self::assertReviewContains($client->getResponse(), $id, 'APPROVED');
            $client->jsonRequest('POST', $approve, [], ['HTTP_AUTHORIZATION' => 'Bearer '.$tokens->create($approver)]);
            self::assertResponseStatusCodeSame(422);
        } finally {
            foreach ($serviceLimiters as $limiter) {
                $limiter->reset();
            }
            if (null === $prior) {
                unset($_ENV['EXTERNAL_EVIDENCE_BINDINGS']);
            } else {
                $_ENV['EXTERNAL_EVIDENCE_BINDINGS'] = $prior;
            }
        }
    }

    private static function assertReviewContains(Response $response, int $id, string $status): void
    {
        $items = json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR)['items'];
        self::assertSame([$id], array_column($items, 'id'));
        self::assertSame($status, $items[0]['status']);
    }
}
