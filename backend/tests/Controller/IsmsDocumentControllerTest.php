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
use Symfony\Component\HttpFoundation\File\UploadedFile;

final class IsmsDocumentControllerTest extends WebTestCase
{
    private KernelBrowser $client;
    private JWTTokenManagerInterface $tokens;
    private User $admin;
    private User $viewer;
    private User $foreignUser;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $metadata = $manager->getMetadataFactory()->getAllMetadata();
        $tool = new SchemaTool($manager);
        $tool->dropSchema($metadata);
        $tool->createSchema($metadata);
        $organization = new Organization('Organisation documentaire');
        $foreignOrganization = new Organization('Organisation étrangère');
        $this->admin = new User('admin-doc@example.test', 'Alice', 'Admin', $organization, [User::ROLE_ADMIN]);
        $this->viewer = new User('viewer-doc@example.test', 'Victor', 'Lecteur', $organization, [User::ROLE_VIEWER]);
        $this->foreignUser = new User('foreign-doc@example.test', 'François', 'Étranger', $foreignOrganization, [User::ROLE_ADMIN]);
        foreach ([$organization, $foreignOrganization, $this->admin, $this->viewer, $this->foreignUser] as $entity) {
            $manager->persist($entity);
        }
        $manager->flush();
        $this->tokens = self::getContainer()->get(JWTTokenManagerInterface::class);
    }

    public function testDocumentLifecycleVersionsAclAndProtectedShare(): void
    {
        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents', ['title' => 'Politique de sécurité', 'category' => 'Politique', 'status' => 'DRAFT', 'classification' => 'CONFIDENTIAL', 'visibility' => 'RESTRICTED', 'content' => '# Version initiale', 'ownerId' => $this->admin->getId()]);
        self::assertResponseStatusCodeSame(201);
        $document = $this->payload();
        self::assertSame(1, $document['currentVersion']);

        $this->authenticate($this->admin);
        $this->client->request('GET', '/api/isms-documents');
        self::assertResponseIsSuccessful();
        self::assertCount(1, $this->payload());

        $wordPath = tempnam(sys_get_temp_dir(), 'riskpilot-docx-');
        self::assertIsString($wordPath);
        $archive = new \ZipArchive();
        self::assertTrue($archive->open($wordPath, \ZipArchive::OVERWRITE));
        $archive->addFromString('[Content_Types].xml', '<Types/>');
        $archive->addFromString('word/document.xml', '<document>Politique</document>');
        $archive->close();
        $uploaded = new UploadedFile($wordPath, 'politique.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null, true);
        $this->authenticate($this->admin);
        $this->client->request('POST', '/api/isms-documents/'.$document['id'].'/file', files: ['file' => $uploaded]);
        self::assertResponseIsSuccessful();
        $uploadedDocument = $this->payload();
        self::assertSame('politique.docx', $uploadedDocument['file']['name']);
        self::assertSame(2, $uploadedDocument['currentVersion']);
        $binaryVersion = $uploadedDocument['versions'][0];
        self::assertTrue($binaryVersion['hasFile']);

        $this->authenticate($this->admin);
        $this->client->request('GET', '/api/isms-documents/'.$document['id'].'/versions/'.$binaryVersion['id'].'/file');
        self::assertResponseIsSuccessful();
        self::assertSame('attachment; filename=politique.docx', $this->client->getResponse()->headers->get('content-disposition'));

        $this->authenticate($this->admin);
        $this->client->request('GET', '/api/isms-documents/'.$document['id'].'/file');
        self::assertResponseIsSuccessful();
        self::assertSame('attachment; filename=politique.docx', $this->client->getResponse()->headers->get('content-disposition'));

        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents/'.$document['id'].'/acl', ['userId' => $this->viewer->getId(), 'permission' => 'EDIT']);
        self::assertResponseIsSuccessful();

        $this->authenticate($this->viewer);
        $this->json('PUT', '/api/isms-documents/'.$document['id'], ['title' => 'Politique de sécurité', 'category' => 'Politique', 'status' => 'APPROVED', 'classification' => 'CONFIDENTIAL', 'visibility' => 'RESTRICTED', 'content' => '# Version approuvée', 'ownerId' => $this->admin->getId(), 'versionComment' => 'Approbation']);
        self::assertResponseStatusCodeSame(422);

        $this->authenticate($this->viewer);
        $this->json('PUT', '/api/isms-documents/'.$document['id'], ['title' => 'Politique de sécurité', 'category' => 'Politique', 'status' => 'IN_REVIEW', 'classification' => 'CONFIDENTIAL', 'visibility' => 'RESTRICTED', 'content' => '# Version approuvée', 'ownerId' => $this->admin->getId(), 'versionComment' => 'Soumission pour approbation']);
        self::assertResponseIsSuccessful();
        self::assertSame(3, $this->payload()['currentVersion']);

        $this->authenticate($this->admin);
        $this->approveCurrent($document['id'], (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertResponseIsSuccessful();
        self::assertSame('APPROVED', $this->payload()['status']);
        self::assertSame($this->admin->getId(), $this->payload()['approval']['approvedBy']['id']);

        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents/'.$document['id'].'/shares', ['password' => 'Secret123!', 'expiresAt' => (new \DateTimeImmutable('+1 day'))->format(DATE_ATOM)]);
        self::assertResponseStatusCodeSame(201);
        $url = $this->payload()['url'];
        $token = basename((string) parse_url($url, PHP_URL_PATH));

        $this->client->setServerParameter('HTTP_AUTHORIZATION', '');
        $this->client->request('GET', '/api/public/documents/'.$token);
        self::assertResponseIsSuccessful();
        self::assertTrue($this->payload()['passwordRequired']);
        $this->json('POST', '/api/public/documents/'.$token, ['password' => 'incorrect']);
        self::assertResponseStatusCodeSame(403);
        $this->json('POST', '/api/public/documents/'.$token, ['password' => 'Secret123!']);
        self::assertResponseIsSuccessful();
        self::assertSame('# Version approuvée', $this->payload()['document']['content']);

        $this->json('POST', '/api/public/documents/'.$token.'/file', ['password' => 'Secret123!']);
        self::assertResponseIsSuccessful();
        self::assertSame('attachment; filename=politique.docx', $this->client->getResponse()->headers->get('content-disposition'));
    }

    public function testTenantAndRestrictedDocumentIsolation(): void
    {
        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents', ['title' => 'Document privé', 'category' => 'Preuve', 'visibility' => 'RESTRICTED', 'content' => 'secret']);
        $id = $this->payload()['id'];

        $this->authenticate($this->viewer);
        $this->client->request('GET', '/api/isms-documents/'.$id);
        self::assertResponseStatusCodeSame(404);

        $this->authenticate($this->foreignUser);
        $this->client->request('GET', '/api/isms-documents/'.$id);
        self::assertResponseStatusCodeSame(404);
    }

    public function testAclMatrixAndPublicShareRevocationAreEnforced(): void
    {
        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents', ['title' => 'Procédure ACL', 'category' => 'Procédure', 'classification' => 'INTERNAL', 'visibility' => 'RESTRICTED', 'content' => 'Version 1']);
        self::assertResponseStatusCodeSame(201);
        $createdDocument = $this->payload();
        $documentId = $createdDocument['id'];
        self::assertSame('Version 1', $createdDocument['excerpt']);

        $this->json('POST', '/api/isms-documents', ['title' => 'Catégorie invalide', 'category' => str_repeat('x', 81), 'content' => 'test']);
        self::assertResponseStatusCodeSame(422);

        $this->authenticate($this->viewer);
        $this->client->request('GET', '/api/isms-documents/'.$documentId);
        self::assertResponseStatusCodeSame(404);

        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => $this->foreignUser->getId(), 'permission' => 'READ']);
        self::assertResponseStatusCodeSame(422);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => $this->viewer->getId(), 'permission' => 'READ']);
        self::assertResponseIsSuccessful();

        $this->authenticate($this->viewer);
        $this->client->request('GET', '/api/isms-documents/'.$documentId);
        self::assertResponseIsSuccessful();
        self::assertTrue($this->payload()['permissions']['read']);
        self::assertFalse($this->payload()['permissions']['edit']);
        self::assertFalse($this->payload()['permissions']['manage']);
        $this->json('PUT', '/api/isms-documents/'.$documentId, ['title' => 'Interdit', 'category' => 'Procédure', 'content' => 'Version 2']);
        self::assertResponseStatusCodeSame(404);

        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => $this->viewer->getId(), 'permission' => 'EDIT']);
        self::assertResponseIsSuccessful();

        $this->authenticate($this->viewer);
        $this->json('PUT', '/api/isms-documents/'.$documentId, ['title' => 'Procédure ACL', 'category' => 'Procédure', 'status' => 'IN_REVIEW', 'content' => 'Version 2']);
        self::assertResponseIsSuccessful();
        self::assertSame($this->admin->getId(), $this->payload()['owner']['id']);
        self::assertTrue($this->payload()['permissions']['edit']);
        self::assertFalse($this->payload()['permissions']['manage']);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/shares', []);
        self::assertResponseStatusCodeSame(404);

        $this->authenticate($this->admin);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => $this->viewer->getId(), 'permission' => 'MANAGE']);
        self::assertResponseIsSuccessful();

        $this->authenticate($this->viewer);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/shares', []);
        self::assertResponseStatusCodeSame(422);
        $this->approveCurrent($documentId, (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertResponseIsSuccessful();
        $this->json('POST', '/api/isms-documents/'.$documentId.'/shares', []);
        self::assertResponseStatusCodeSame(201);
        $share = $this->payload();
        $token = basename((string) parse_url($share['url'], PHP_URL_PATH));

        $this->client->setServerParameter('HTTP_AUTHORIZATION', '');
        $this->client->request('GET', '/api/public/documents/'.$token);
        self::assertResponseIsSuccessful();

        $this->authenticate($this->viewer);
        $this->json('PUT', '/api/isms-documents/'.$documentId, ['title' => 'Procédure ACL', 'category' => 'Procédure', 'status' => 'APPROVED', 'content' => 'Version 3']);
        self::assertResponseIsSuccessful();
        self::assertSame('DRAFT', $this->payload()['status']);

        $this->client->setServerParameter('HTTP_AUTHORIZATION', '');
        $this->client->request('GET', '/api/public/documents/'.$token);
        self::assertResponseStatusCodeSame(404);

        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $inactiveViewer = $manager->find(User::class, $this->viewer->getId());
        self::assertInstanceOf(User::class, $inactiveViewer);
        $inactiveViewer->setStatus(User::STATUS_INACTIVE);
        $manager->flush();
        $token = $this->tokens->create($inactiveViewer);
        $manager->clear();
        $this->client->restart();
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$token);
        $this->client->request('GET', '/api/isms-documents/'.$documentId);
        self::assertResponseStatusCodeSame(401);
    }

    public function testMalformedDocumentFieldsAreRejectedWithoutServerErrors(): void
    {
        $this->authenticate($this->admin);
        $valid = [
            'title' => 'Politique de sécurité', 'category' => 'Politique', 'content' => 'Contenu contrôlé',
            'status' => 'DRAFT', 'classification' => 'INTERNAL', 'visibility' => 'ORGANIZATION',
            'versionComment' => 'Création', 'ownerId' => $this->admin->getId(),
        ];
        foreach (array_keys($valid) as $field) {
            $this->json('POST', '/api/isms-documents', [...$valid, $field => []]);
            self::assertResponseStatusCodeSame(422);
        }

        $this->json('POST', '/api/isms-documents', $valid);
        self::assertResponseStatusCodeSame(201);
        $documentId = $this->payload()['id'];

        foreach (array_keys($valid) as $field) {
            $this->json('PUT', '/api/isms-documents/'.$documentId, [...$valid, $field => []]);
            self::assertResponseStatusCodeSame(422);
        }

        $this->json('POST', '/api/isms-documents/'.$documentId.'/approve', ['nextReviewAt' => []]);
        self::assertResponseStatusCodeSame(422);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => [], 'permission' => 'READ']);
        self::assertResponseStatusCodeSame(422);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/acl', ['userId' => $this->viewer->getId(), 'permission' => []]);
        self::assertResponseStatusCodeSame(422);

        $this->approveCurrent($documentId, (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertResponseIsSuccessful();
        $this->json('POST', '/api/isms-documents/'.$documentId.'/shares', ['password' => []]);
        self::assertResponseStatusCodeSame(422);
        $this->json('POST', '/api/isms-documents/'.$documentId.'/shares', ['expiresAt' => []]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testApprovalAppliesOnlyToTheReviewedVersion(): void
    {
        $this->authenticate($this->admin);
        $document = $this->createDocument('Politique examinée');
        $url = '/api/isms-documents/'.$document['id'];
        $reviewed = $document['currentVersion'];
        $next = (new \DateTimeImmutable('+1 year'))->format('Y-m-d');

        // Le contenu change après la lecture par la personne qui approuve.
        $this->json('PUT', $url, ['title' => $document['title'], 'category' => $document['category'], 'content' => 'Contenu modifié', 'ownerId' => $this->admin->getId()]);
        self::assertResponseIsSuccessful();

        $this->json('POST', $url.'/approve', ['nextReviewAt' => $next, 'version' => $reviewed]);
        self::assertResponseStatusCodeSame(409);
        $this->json('POST', $url.'/approve', ['nextReviewAt' => $next]);
        self::assertResponseStatusCodeSame(422);
        $this->client->request('GET', $url);
        self::assertSame('DRAFT', $this->payload()['status']);

        $this->json('POST', $url.'/approve', ['nextReviewAt' => $next, 'version' => $reviewed + 1]);
        self::assertResponseIsSuccessful();
        self::assertSame('APPROVED', $this->payload()['status']);
    }

    public function testMetadataChangeInvalidatesApproval(): void
    {
        $this->authenticate($this->admin);
        $document = $this->createDocument('Politique approuvée');
        $url = '/api/isms-documents/'.$document['id'];
        $this->approveCurrent($document['id'], (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertSame('APPROVED', $this->payload()['status']);

        $this->json('PUT', $url, ['title' => 'Nouveau titre', 'category' => $document['category'], 'content' => 'Contenu', 'ownerId' => $this->admin->getId()]);
        self::assertResponseIsSuccessful();
        self::assertSame('DRAFT', $this->payload()['status']);
        self::assertNull($this->payload()['approval']['approvedBy']);
    }

    public function testConcurrentWriteIsRefused(): void
    {
        $this->authenticate($this->admin);
        $id = $this->createDocument('Politique concurrente')['id'];
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $manager->clear();
        $stale = $manager->find(\App\Entity\IsmsDocument::class, $id);
        // Une autre requête enregistre le document entre la lecture et l’écriture.
        $manager->getConnection()->executeStatement('UPDATE isms_documents SET lock_version = lock_version + 1 WHERE id = ?', [$id]);
        $stale->approve($stale->getOwner(), new \DateTimeImmutable('+1 year'));

        $this->expectException(\Doctrine\ORM\OptimisticLockException::class);
        $manager->flush();
    }

    private function approveCurrent(int $id, string $nextReviewAt): void
    {
        $this->client->request('GET', '/api/isms-documents/'.$id);
        $version = $this->payload()['currentVersion'] ?? 1;
        $this->json('POST', '/api/isms-documents/'.$id.'/approve', ['nextReviewAt' => $nextReviewAt, 'version' => $version]);
    }

    /** @return array<string, mixed> */
    private function createDocument(string $title, string $category = 'Politique'): array
    {
        $this->json('POST', '/api/isms-documents', ['title' => $title, 'category' => $category, 'content' => 'Contenu', 'ownerId' => $this->admin->getId()]);
        self::assertResponseStatusCodeSame(201);

        return $this->payload();
    }

    public function testMandatoryChecklistShowsApprovedInProgressAndMissingDocuments(): void
    {
        $this->authenticate($this->admin);
        $policy = $this->createDocument('Politique de sécurité de l’information');
        $this->approveCurrent($policy['id'], (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertResponseIsSuccessful();
        $this->createDocument('Programme d’audit interne 2026', 'Rapport');

        $this->client->request('GET', '/api/isms-documents/mandatory');
        self::assertResponseIsSuccessful();
        $checklist = $this->payload();
        $states = array_column($checklist['items'], 'state', 'key');
        self::assertSame('APPROVED', $states['POLICY']);
        self::assertSame('IN_PROGRESS', $states['AUDIT']);
        self::assertSame('MISSING', $states['SCOPE']);
        self::assertSame(['total' => 12, 'approved' => 1, 'inProgress' => 1, 'reviewOverdue' => 0, 'missing' => 10], $checklist['summary']);
        self::assertSame($policy['id'], $checklist['items'][1]['documents'][0]['id']);
    }

    public function testAnArchivedDocumentCannotBeApprovedDirectlyAndHugeContentIsRefused(): void
    {
        $this->authenticate($this->admin);
        $document = $this->createDocument('Ancienne procédure', 'Procédure');
        $this->json('PUT', '/api/isms-documents/'.$document['id'], ['title' => 'Ancienne procédure', 'category' => 'Procédure', 'status' => 'ARCHIVED', 'content' => 'Contenu']);
        self::assertResponseIsSuccessful();
        $this->approveCurrent($document['id'], (new \DateTimeImmutable('+1 year'))->format('Y-m-d'));
        self::assertResponseStatusCodeSame(422);
        self::assertStringContainsString('archivé', $this->payload()['message']);

        $this->json('PUT', '/api/isms-documents/'.$document['id'], ['title' => 'Ancienne procédure', 'category' => 'Procédure', 'status' => 'DRAFT', 'content' => str_repeat('a', 2_000_001)]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testReviewReminderAlertsOwnersOncePerWeekAndTheRegisterExportsReadably(): void
    {
        $manager = self::getContainer()->get(EntityManagerInterface::class);
        $late = new \App\Entity\IsmsDocument($this->admin->getOrganization(), $this->admin, 'Procédure de sauvegarde', 'Procédure', 'Contenu');
        $late->initializeVersion($this->admin);
        $late->approve($this->admin, new \DateTimeImmutable('-3 days'));
        $fresh = new \App\Entity\IsmsDocument($this->admin->getOrganization(), $this->admin, 'Charte d’usage', 'Politique', 'Contenu');
        $fresh->initializeVersion($this->admin);
        $fresh->approve($this->admin, new \DateTimeImmutable('+200 days'));
        $manager->persist($late);
        $manager->persist($fresh);
        $manager->flush();

        $tester = new \Symfony\Component\Console\Tester\CommandTester((new \Symfony\Bundle\FrameworkBundle\Console\Application(self::$kernel))->find('app:isms:remind-reviews'));
        $tester->execute([]);
        self::assertStringContainsString('1 rappel(s)', $tester->getDisplay());
        $tester->execute([]);
        $notifications = $manager->getRepository(\App\Entity\Notification::class)->findAll();
        self::assertCount(1, $notifications, 'Une seule relance par semaine et par document.');
        self::assertStringContainsString('Procédure de sauvegarde', $notifications[0]->getMessage());

        $this->authenticate($this->admin);
        foreach (['csv', 'xlsx', 'pdf'] as $format) {
            $this->client->request('GET', '/api/exports/registers/isms-documents.'.$format);
            self::assertResponseIsSuccessful($format);
        }
        $this->client->request('GET', '/api/exports/registers/isms-documents.csv');
        $csv = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('Procédure de sauvegarde', $csv);
        self::assertStringContainsString('Approuvé', $csv);
        self::assertStringNotContainsString('APPROVED', $csv);
    }

    public function testADraftCanBeCreatedFromATemplateOnlyOnce(): void
    {
        $this->authenticate($this->admin);
        $this->client->request('GET', '/api/isms-documents/templates');
        self::assertResponseIsSuccessful();
        $templates = $this->payload()['items'];
        self::assertCount(12, $templates);
        self::assertSame('POLICY', $templates[1]['key']);

        $this->json('POST', '/api/isms-documents/from-template', ['key' => 'POLICY']);
        self::assertResponseStatusCodeSame(201);
        $document = $this->payload();
        self::assertSame('DRAFT', $document['status']);
        self::assertSame('Politique de sécurité de l’information', $document['title']);
        self::assertStringContainsString('Organisation : Organisation documentaire', $document['content']);
        self::assertSame($this->admin->getId(), $document['owner']['id']);

        $this->json('POST', '/api/isms-documents/from-template', ['key' => 'POLICY']);
        self::assertResponseStatusCodeSame(409);
        self::assertSame($document['id'], $this->payload()['id']);

        $this->json('POST', '/api/isms-documents/from-template', ['key' => 'NOPE']);
        self::assertResponseStatusCodeSame(422);
        $this->json('POST', '/api/isms-documents/from-template', ['key' => []]);
        self::assertResponseStatusCodeSame(422);

        $this->client->request('GET', '/api/isms-documents/mandatory');
        self::assertSame('IN_PROGRESS', array_column($this->payload()['items'], 'state', 'key')['POLICY'], 'Le brouillon créé fait avancer la liste de contrôle.');
    }

    public function testBulkActionsApplyPerDocumentAndReportWhatWasSkipped(): void
    {
        $this->authenticate($this->admin);
        $a = $this->createDocument('Procédure A', 'Procédure');
        $b = $this->createDocument('Procédure B', 'Procédure');
        $this->json('PUT', '/api/isms-documents/'.$b['id'], ['title' => 'Procédure B', 'category' => 'Procédure', 'status' => 'ARCHIVED', 'content' => 'Contenu']);
        self::assertResponseIsSuccessful();

        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$a['id'], $b['id'], 999999], 'action' => 'ARCHIVE']);
        self::assertResponseIsSuccessful();
        $result = $this->payload();
        self::assertSame(1, $result['updated']);
        self::assertEqualsCanonicalizing([['id' => $b['id'], 'reason' => 'UNCHANGED'], ['id' => 999999, 'reason' => 'NOT_FOUND']], $result['skipped']);
        $this->client->request('GET', '/api/isms-documents/'.$a['id']);
        self::assertSame('ARCHIVED', $this->payload()['status']);
        self::assertSame(2, $this->payload()['currentVersion'], 'L’action groupée laisse une version dans l’historique.');

        $c = $this->createDocument('Registre C', 'Registre');
        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$c['id']], 'action' => 'CATEGORY', 'value' => '  Preuves  ']);
        self::assertSame(1, $this->payload()['updated']);
        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$c['id']], 'action' => 'CLASSIFICATION', 'value' => 'RESTRICTED']);
        self::assertSame(1, $this->payload()['updated']);
        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$c['id']], 'action' => 'OWNER', 'value' => $this->viewer->getId()]);
        self::assertSame(1, $this->payload()['updated']);
        $this->client->request('GET', '/api/isms-documents/'.$c['id']);
        $document = $this->payload();
        self::assertSame('Preuves', $document['category']);
        self::assertSame('RESTRICTED', $document['classification']);
        self::assertSame($this->viewer->getId(), $document['owner']['id']);
    }

    public function testBulkActionsRefuseMalformedRequestsAndRespectPermissionsAndTenants(): void
    {
        $this->authenticate($this->admin);
        $document = $this->createDocument('Politique X');
        foreach ([
            ['ids' => [], 'action' => 'ARCHIVE'],
            ['ids' => ['x'], 'action' => 'ARCHIVE'],
            ['ids' => range(1, 201), 'action' => 'ARCHIVE'],
            ['ids' => [$document['id']], 'action' => 'DELETE'],
            ['ids' => [$document['id']], 'action' => 'CATEGORY', 'value' => ''],
            ['ids' => [$document['id']], 'action' => 'CLASSIFICATION', 'value' => 'SECRET'],
            ['ids' => [$document['id']], 'action' => 'OWNER', 'value' => $this->foreignUser->getId()],
        ] as $body) {
            $this->json('POST', '/api/isms-documents/bulk', $body);
            self::assertResponseStatusCodeSame(422);
        }

        $this->authenticate($this->viewer);
        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$document['id']], 'action' => 'ARCHIVE']);
        self::assertSame([['id' => $document['id'], 'reason' => 'FORBIDDEN']], $this->payload()['skipped']);

        $this->authenticate($this->foreignUser);
        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$document['id']], 'action' => 'ARCHIVE']);
        self::assertSame([['id' => $document['id'], 'reason' => 'NOT_FOUND']], $this->payload()['skipped'], 'Un document d’une autre organisation reste invisible.');
    }

    public function testBulkReviewSubmitsOnlyDraftsAndTheSelectionCanBeExported(): void
    {
        $this->authenticate($this->admin);
        $draft = $this->createDocument('Politique brouillon');
        $archived = $this->createDocument('Politique archivée');
        $other = $this->createDocument('Politique hors sélection');
        $this->json('PUT', '/api/isms-documents/'.$archived['id'], ['title' => 'Politique archivée', 'category' => 'Politique', 'status' => 'ARCHIVED', 'content' => 'Contenu']);

        $this->json('POST', '/api/isms-documents/bulk', ['ids' => [$draft['id'], $archived['id']], 'action' => 'REVIEW']);
        self::assertResponseIsSuccessful();
        self::assertSame(1, $this->payload()['updated']);
        self::assertSame([['id' => $archived['id'], 'reason' => 'NOT_DRAFT']], $this->payload()['skipped']);
        $this->client->request('GET', '/api/isms-documents/'.$draft['id']);
        self::assertSame('IN_REVIEW', $this->payload()['status']);

        $this->client->request('GET', '/api/exports/registers/isms-documents.csv?ids='.$draft['id'].','.$archived['id']);
        $csv = (string) $this->client->getResponse()->getContent();
        self::assertStringContainsString('Politique brouillon', $csv);
        self::assertStringContainsString('Politique archivée', $csv);
        self::assertStringNotContainsString('hors sélection', $csv, 'Seule la sélection est exportée.');
        self::assertNotNull($other['id']);
    }

    private function authenticate(User $user): void
    {
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$this->tokens->create($user));
    }

    /** @param array<string, mixed> $data */
    private function json(string $method, string $uri, array $data): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($data, JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $payload = json_decode((string) $this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($payload);

        return $payload;
    }
}
