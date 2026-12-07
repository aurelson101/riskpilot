<?php

declare(strict_types=1);

namespace App\Controller;

use App\Application\CurrentUser;
use App\Entity\ContinuityProcess;
use App\Entity\SecurityIncident;
use App\Entity\User;
use App\Repository\ActionPlanRepository;
use App\Repository\AssetRepository;
use App\Repository\ContinuityProcessRepository;
use App\Repository\RiskScenarioRepository;
use App\Domain\Resilience\ContinuityReadiness;
use App\Repository\ScopeRepository;
use App\Repository\SecurityIncidentRepository;
use App\Repository\ThirdPartyRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/resilience')]
final readonly class ResilienceController
{
    public function __construct(private SecurityIncidentRepository $incidents, private ContinuityProcessRepository $processes, private UserRepository $users, private ScopeRepository $scopes, private AssetRepository $assets, private ThirdPartyRepository $thirdParties, private RiskScenarioRepository $risks, private ActionPlanRepository $actions, private CurrentUser $currentUser, private EntityManagerInterface $entityManager, private ContinuityReadiness $readiness)
    {
    }

    #[Route('/incidents', methods: ['GET'])]
    public function incidents(): JsonResponse
    {
        return new JsonResponse(array_map($this->incidentResponse(...), $this->incidents->findVisibleTo($this->currentUser->get())));
    }

    #[Route('/incidents', methods: ['POST'])]
    public function createIncident(Request $request): JsonResponse
    {
        if (!$this->canManage()) {
            return $this->forbidden();
        } $data = $request->toArray();
        $owner = $this->users->findOneVisibleTo((int) ($data['ownerId'] ?? 0), $this->currentUser->get());
        if (null === $owner) {
            return $this->invalid('Responsable invalide.');
        } try {
            $incident = new SecurityIncident($this->currentUser->get()->getOrganization(), $owner, (string) ($data['title'] ?? ''), (string) ($data['description'] ?? ''), (string) ($data['severity'] ?? ''), new \DateTimeImmutable((string) ($data['detectedAt'] ?? 'now')));
            $incident->addTimelineEvent('Incident déclaré', $this->currentUser->get());
            $this->applyNis2($incident, $data, $this->currentUser->get());
            $this->entityManager->persist($incident);
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->incidentResponse($incident), 201);
    }

    #[Route('/incidents/{id<\d+>}', methods: ['PUT'])]
    public function updateIncident(int $id, Request $request): JsonResponse
    {
        $incident = $this->incidents->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $incident || !$this->canManage()) {
            return null === $incident ? $this->notFound() : $this->forbidden();
        } $data = $request->toArray();
        $actor = $this->currentUser->get();
        $owner = $this->users->findOneVisibleTo((int) ($data['ownerId'] ?? $incident->getOwner()->getId()), $actor);
        if (null === $owner) {
            return $this->invalid('Responsable invalide.');
        }
        $assets = $this->relations((array) ($data['assetIds'] ?? []), fn (int $relationId): mixed => $this->assets->findOneVisibleTo($relationId, $actor));
        $thirdParties = $this->relations((array) ($data['thirdPartyIds'] ?? []), fn (int $relationId): mixed => $this->thirdParties->findOneVisibleTo($relationId, $actor));
        $risks = $this->relations((array) ($data['riskIds'] ?? []), fn (int $relationId): mixed => $this->risks->findOneVisibleTo($relationId, $actor));
        $actions = $this->relations((array) ($data['actionIds'] ?? []), fn (int $relationId): mixed => $this->actions->findOneVisibleTo($relationId, $actor));
        if (null === $assets || null === $thirdParties || null === $risks || null === $actions) {
            return $this->invalid('Relation étrangère ou invalide.');
        } try {
            $incident->revise((string) ($data['title'] ?? $incident->getTitle()), (string) ($data['description'] ?? $incident->getDescription()), (string) ($data['severity'] ?? $incident->getSeverity()), $owner);
            $incident->update((string) ($data['status'] ?? 'DETECTED'), (array) ($data['impacts'] ?? []), $this->strings((array) ($data['evidence'] ?? [])), (bool) ($data['regulatoryNotificationRequired'] ?? false), empty($data['notifiedAt']) ? null : new \DateTimeImmutable((string) $data['notifiedAt']), isset($data['lessonsLearned']) ? (string) $data['lessonsLearned'] : null, $assets, $thirdParties, $risks, $actions);
            $this->applyNis2($incident, $data, $actor);
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->incidentResponse($incident));
    }

    #[Route('/incidents/{id<\d+>}', methods: ['DELETE'])]
    public function deleteIncident(int $id): JsonResponse
    {
        $incident = $this->incidents->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $incident || !$this->canManage()) {
            return null === $incident ? $this->notFound() : $this->forbidden();
        }
        $this->entityManager->remove($incident);
        $this->entityManager->flush();

        return new JsonResponse(null, 204);
    }

    #[Route('/incidents/{id<\d+>}/timeline', methods: ['POST'])]
    public function timeline(int $id, Request $request): JsonResponse
    {
        $incident = $this->incidents->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $incident || !$this->canManage()) {
            return null === $incident ? $this->notFound() : $this->forbidden();
        } try {
            $incident->addTimelineEvent((string) ($request->toArray()['event'] ?? ''), $this->currentUser->get());
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->incidentResponse($incident));
    }

    #[Route('/continuity-processes', methods: ['GET'])]
    public function processes(): JsonResponse
    {
        return new JsonResponse(array_map($this->processResponse(...), $this->processes->findVisibleTo($this->currentUser->get())));
    }

    #[Route('/continuity-processes', methods: ['POST'])]
    public function createProcess(Request $request): JsonResponse
    {
        if (!$this->canManage()) {
            return $this->forbidden();
        } $data = $request->toArray();
        $actor = $this->currentUser->get();
        $scope = $this->scopes->findOneVisibleTo((int) ($data['scopeId'] ?? 0), $actor);
        $owner = $this->users->findOneVisibleTo((int) ($data['ownerId'] ?? 0), $actor);
        $suppliers = $this->relations((array) ($data['thirdPartyIds'] ?? []), fn (int $relationId): mixed => $this->thirdParties->findOneVisibleTo($relationId, $actor));
        if (null === $scope || null === $owner || null === $suppliers) {
            return $this->invalid('Périmètre, responsable ou fournisseur invalide.');
        } try {
            $process = new ContinuityProcess($actor->getOrganization(), $scope, $owner, (string) ($data['name'] ?? ''), (string) ($data['criticality'] ?? ''), $this->hours($data['mtpdHours'] ?? 0), $this->hours($data['rtoHours'] ?? 0), $this->hours($data['rpoHours'] ?? 0), $this->strings((array) ($data['dependencies'] ?? [])), (string) ($data['businessImpact'] ?? ''));
            $process->setPlans(isset($data['bcpProcedure']) ? (string) $data['bcpProcedure'] : null, isset($data['drpProcedure']) ? (string) $data['drpProcedure'] : null, $this->date($data['nextExerciseAt'] ?? null));
            $process->setThirdParties($suppliers);
            $this->entityManager->persist($process);
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->processResponse($process), 201);
    }

    #[Route('/continuity-processes/{id<\d+>}', methods: ['PUT'])]
    public function updateProcess(int $id, Request $request): JsonResponse
    {
        $process = $this->processes->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $process || !$this->canManage()) {
            return null === $process ? $this->notFound() : $this->forbidden();
        }
        $data = $request->toArray();
        $actor = $this->currentUser->get();
        $scope = $this->scopes->findOneVisibleTo((int) ($data['scopeId'] ?? $process->getScope()->getId()), $actor);
        $owner = $this->users->findOneVisibleTo((int) ($data['ownerId'] ?? $process->getOwner()->getId()), $actor);
        $suppliers = array_key_exists('thirdPartyIds', $data) ? $this->relations((array) $data['thirdPartyIds'], fn (int $relationId): mixed => $this->thirdParties->findOneVisibleTo($relationId, $actor)) : array_values($process->getThirdParties()->toArray());
        if (null === $scope || null === $owner || null === $suppliers) {
            return $this->invalid('Périmètre, responsable ou fournisseur invalide.');
        }
        try {
            $process->setThirdParties($suppliers);
            $process->update($scope, $owner, (string) ($data['name'] ?? $process->getName()), (string) ($data['criticality'] ?? $process->getCriticality()), $this->hours($data['mtpdHours'] ?? $process->getMtpdHours()), $this->hours($data['rtoHours'] ?? $process->getRtoHours()), $this->hours($data['rpoHours'] ?? $process->getRpoHours()), $this->strings((array) ($data['dependencies'] ?? $process->getDependencies())), (string) ($data['businessImpact'] ?? $process->getBusinessImpact()));
            $process->setPlans(isset($data['bcpProcedure']) ? (string) $data['bcpProcedure'] : $process->getBcpProcedure(), isset($data['drpProcedure']) ? (string) $data['drpProcedure'] : $process->getDrpProcedure(), array_key_exists('nextExerciseAt', $data) ? ($this->date($data['nextExerciseAt'] ?? null)) : $process->getNextExerciseAt());
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->processResponse($process));
    }

    #[Route('/continuity-processes/{id<\d+>}', methods: ['DELETE'])]
    public function deleteProcess(int $id): JsonResponse
    {
        $process = $this->processes->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $process || !$this->canManage()) {
            return null === $process ? $this->notFound() : $this->forbidden();
        }
        $this->entityManager->remove($process);
        $this->entityManager->flush();

        return new JsonResponse(null, 204);
    }

    #[Route('/continuity-processes/{id<\d+>}/exercises', methods: ['POST'])]
    public function exercise(int $id, Request $request): JsonResponse
    {
        $process = $this->processes->findOneVisibleTo($id, $this->currentUser->get());
        if (null === $process || !$this->canManage()) {
            return null === $process ? $this->notFound() : $this->forbidden();
        } $data = $request->toArray();
        try {
            $exerciseDate = $this->date($data['date'] ?? null) ?? new \DateTimeImmutable('today');
            if ($exerciseDate > new \DateTimeImmutable('today')) {
                throw new \InvalidArgumentException('La date d’un exercice ne peut pas être dans le futur.');
            }
            $process->recordExercise($exerciseDate, (string) ($data['scenario'] ?? ''), $this->strings((array) ($data['participants'] ?? [])), (string) ($data['result'] ?? ''), $this->strings((array) ($data['gaps'] ?? [])), $this->strings((array) ($data['improvements'] ?? [])), $this->optionalHours($data['achievedRtoHours'] ?? null), $this->optionalHours($data['achievedRpoHours'] ?? null));
            $this->entityManager->flush();
        } catch (\InvalidArgumentException $exception) {
            return $this->invalid($exception->getMessage());
        }

        return new JsonResponse($this->processResponse($process));
    }

    /** @param array<string, mixed> $data */
    private function applyNis2(SecurityIncident $incident, array $data, User $actor): void
    {
        if ([] === array_intersect(['category', 'significant', 'earlyWarningAt', 'finalReportAt'], array_keys($data))) {
            // Sans qualification dans la requête, un incident déjà significatif doit encore respecter ses règles de clôture.
            if ($incident->isSignificant()) {
                $incident->configureNis2($incident->getCategory(), true, $incident->getEarlyWarningAt(), $incident->getFinalReportAt(), $actor);
            }

            return;
        }
        $date = static fn (mixed $value): ?\DateTimeImmutable => empty($value) ? null : new \DateTimeImmutable((string) $value);
        $incident->configureNis2(
            (string) ($data['category'] ?? $incident->getCategory()),
            array_key_exists('significant', $data) ? (bool) $data['significant'] : $incident->isSignificant(),
            array_key_exists('earlyWarningAt', $data) ? $date($data['earlyWarningAt']) : $incident->getEarlyWarningAt(),
            array_key_exists('finalReportAt', $data) ? $date($data['finalReportAt']) : $incident->getFinalReportAt(),
            $actor,
        );
    }

    /** @return array<string, mixed> */
    private function incidentResponse(SecurityIncident $item): array
    {
        return ['category' => $item->getCategory(), 'significant' => $item->isSignificant(), 'earlyWarningAt' => $item->getEarlyWarningAt()?->format(DATE_ATOM), 'finalReportAt' => $item->getFinalReportAt()?->format(DATE_ATOM), 'id' => $item->getId(), 'title' => $item->getTitle(), 'description' => $item->getDescription(), 'severity' => $item->getSeverity(), 'status' => $item->getStatus(), 'owner' => $this->user($item->getOwner()), 'detectedAt' => $item->getDetectedAt()->format(DATE_ATOM), 'closedAt' => $item->getClosedAt()?->format(DATE_ATOM), 'impacts' => $item->getImpacts(), 'timeline' => $item->getTimeline(), 'evidence' => $item->getEvidence(), 'regulatoryNotificationRequired' => $item->isRegulatoryNotificationRequired(), 'notifiedAt' => $item->getNotifiedAt()?->format(DATE_ATOM), 'lessonsLearned' => $item->getLessonsLearned(), 'assetIds' => array_map(static fn ($value): ?int => $value->getId(), $item->getAssets()->toArray()), 'thirdPartyIds' => array_map(static fn ($value): ?int => $value->getId(), $item->getThirdParties()->toArray()), 'riskIds' => array_map(static fn ($value): ?int => $value->getId(), $item->getRisks()->toArray()), 'actionIds' => array_map(static fn ($value): ?int => $value->getId(), $item->getActions()->toArray())];
    }

    /** @return array<string, mixed> */
    private function processResponse(ContinuityProcess $item): array
    {
        return ['id' => $item->getId(), 'name' => $item->getName(), 'criticality' => $item->getCriticality(), 'scope' => ['id' => $item->getScope()->getId(), 'name' => $item->getScope()->getName()], 'owner' => $this->user($item->getOwner()), 'mtpdHours' => $item->getMtpdHours(), 'rtoHours' => $item->getRtoHours(), 'rpoHours' => $item->getRpoHours(), 'dependencies' => $item->getDependencies(), 'businessImpact' => $item->getBusinessImpact(), 'bcpProcedure' => $item->getBcpProcedure(), 'drpProcedure' => $item->getDrpProcedure(), 'nextExerciseAt' => $item->getNextExerciseAt()?->format('Y-m-d'), 'thirdParties' => array_map(static fn (\App\Entity\ThirdParty $party): array => ['id' => $party->getId(), 'name' => $party->getName(), 'criticality' => $party->getCriticality(), 'status' => $party->getStatus(), 'hasExitPlan' => '' !== trim((string) $party->getExitPlan()), 'contractEndsAt' => $party->getContractEndsAt()?->format('Y-m-d')], $item->getThirdParties()->toArray()), 'exercises' => $item->getExercises(), 'readiness' => $this->readiness->forProcess($item, new \DateTimeImmutable('today'))];
    }

    /** Durée en heures : entier positif ou nul, au plus dix ans ; toute autre valeur est refusée (jamais convertie en silence). */
    private function hours(mixed $value): int
    {
        if (is_string($value) && 1 === preg_match('/^\d{1,6}$/D', $value)) {
            $value = (int) $value;
        }
        if (!is_int($value) || $value < 0 || $value > 87600) {
            throw new \InvalidArgumentException('Les durées (MTPD, RTO, RPO) doivent être des nombres entiers d’heures, de 0 à 87 600.');
        }

        return $value;
    }

    private function optionalHours(mixed $value): ?int
    {
        return null === $value || '' === $value ? null : $this->hours($value);
    }

    private function date(mixed $value): ?\DateTimeImmutable
    {
        if (null === $value || '' === $value) {
            return null;
        }
        if (!is_string($value) || 1 !== preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
            throw new \InvalidArgumentException('Date invalide : utilisez le format AAAA-MM-JJ.');
        }
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        if (false === $date || $date->format('Y-m-d') !== $value) {
            throw new \InvalidArgumentException('Date invalide : utilisez le format AAAA-MM-JJ.');
        }

        return $date;
    }

    /**
     * @param list<mixed> $ids
     *
     * @return list<object>|null
     */
    private function relations(array $ids, callable $finder): ?array
    {
        $items = [];
        foreach (array_unique(array_map('intval', $ids)) as $id) {
            $item = $finder($id);
            if (null === $item) {
                return null;
            }
            $items[] = $item;
        }

        return $items;
    }

    /**
     * @param list<mixed> $values
     *
     * @return list<string>
     */
    private function strings(array $values): array
    {
        return array_values(array_filter(array_map(static fn (mixed $value): string => trim((string) $value), $values)));
    }

    /** @return array{id: int|null, name: string} */
    private function user(User $user): array
    {
        return ['id' => $user->getId(), 'name' => trim($user->getFirstName().' '.$user->getLastName())];
    }

    private function canManage(): bool
    {
        return [] !== array_intersect([User::ROLE_SUPER_ADMIN, User::ROLE_ADMIN, User::ROLE_RISK_MANAGER, User::ROLE_AUDITOR, User::ROLE_ACTION_OWNER], $this->currentUser->get()->getRoles());
    }

    private function forbidden(): JsonResponse
    {
        return new JsonResponse(['code' => 'FORBIDDEN', 'message' => 'Droits insuffisants.'], 403);
    }

    private function invalid(string $message): JsonResponse
    {
        return new JsonResponse(['code' => 'INVALID_INPUT', 'message' => $message], 422);
    }

    private function notFound(): JsonResponse
    {
        return new JsonResponse(['code' => 'NOT_FOUND', 'message' => 'Ressource introuvable.'], 404);
    }
}
