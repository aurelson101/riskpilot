<?php

declare(strict_types=1);

namespace App\Controller;

use App\Application\AuditTrail;
use App\Application\ExternalEvidence;
use App\Entity\ActionPlan;
use App\Entity\AnalysisArtifact;
use App\Entity\PlatformIntegration;
use App\Entity\RiskAnalysis;
use App\Entity\RiskScenario;
use App\Entity\SecurityControl;
use App\Entity\User;
use App\Repository\ActionPlanRepository;
use App\Repository\PlatformIntegrationRepository;
use App\Repository\RiskScenarioRepository;
use App\Repository\SecurityControlRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/service')]
final readonly class ServiceApiController
{
    public function __construct(
        private PlatformIntegrationRepository $repository,
        private RiskScenarioRepository $risks,
        private SecurityControlRepository $controls,
        private ActionPlanRepository $actions,
        private EntityManagerInterface $entityManager,
        private RateLimiterFactoryInterface $serviceApiLimiter,
    ) {
    }

    /** @param array<int, array<int, array<string, string>>> $bindings */
    #[Route('/analyses/{id<\d+>}/evidence', methods: ['POST'])]
    public function submitEvidence(
        int $id,
        Request $request,
        ExternalEvidence $evidence,
        AuditTrail $audit,
        #[Autowire('%kernel.environment%')] string $environment,
        #[Autowire('%env(json:default:external_evidence_empty:EXTERNAL_EVIDENCE_BINDINGS)%')] array $bindings,
        #[Autowire('%env(bool:EXTERNAL_EVIDENCE_PRODUCTION_ENABLED)%')] bool $productionEnabled,
    ): JsonResponse {
        $allowedEnvironment = in_array($environment, ['dev', 'test'], true) || ('prod' === $environment && $productionEnabled);
        if (!$allowedEnvironment || [] === $bindings) {
            return $this->error($request, 'NOT_FOUND', 'Pilote indisponible.', 404);
        }
        $access = $this->access($request, 'workspace:evidence:submit');
        if ($access instanceof JsonResponse) {
            return $access;
        }
        $organization = $access->getOrganization();
        $keys = $bindings[$access->getId()][$id] ?? null;
        $analysis = is_array($keys) && [] !== $keys
            ? $this->entityManager->getRepository(RiskAnalysis::class)->findOneBy(['id' => $id, 'organization' => $organization])
            : null;
        if (!$analysis instanceof RiskAnalysis || 'ARCHIVED' === $analysis->getStatus()) {
            return $this->error($request, 'NOT_FOUND', 'Analyse introuvable.', 404);
        }
        if ('json' !== $request->getContentTypeFormat()) {
            return $this->error($request, 'UNSUPPORTED_MEDIA_TYPE', 'Un corps JSON est attendu.', 415);
        }
        try {
            $verified = $evidence->verify($request->getContent(), $keys);
        } catch (\InvalidArgumentException $exception) {
            $code = $exception->getMessage();
            $status = match ($code) {
                'UNTRUSTED_SIGNING_KEY' => 401,
                'EVIDENCE_TOO_LARGE' => 413,
                default => 422,
            };

            return $this->error($request, $code, 'Preuve externe refusée.', $status);
        }

        return $this->entityManager->wrapInTransaction(function () use ($request, $access, $analysis, $organization, $verified, $audit): JsonResponse {
            $this->entityManager->refresh($analysis, LockMode::PESSIMISTIC_WRITE);
            if ('ARCHIVED' === $analysis->getStatus()) {
                return $this->error($request, 'NOT_FOUND', 'Analyse introuvable.', 404);
            }
            // The existing unique index is per organization. The reserved storage key adds the analysis partition.
            $storageKey = AnalysisArtifact::EXTERNAL_KEY_PREFIX.hash('sha256', $analysis->getId().':EVIDENCE:'.$verified['key']);
            $artifact = $this->entityManager->getRepository(AnalysisArtifact::class)->findOneBy(['organization' => $organization, 'idempotencyKey' => $storageKey]);
            $deduplicated = $artifact instanceof AnalysisArtifact;
            if ($artifact instanceof AnalysisArtifact) {
                $storedDigest = $artifact->getPayload()['_external']['digest'] ?? '';
                if (!hash_equals($storedDigest, $verified['digest'])) {
                    return $this->error($request, 'IDEMPOTENCY_KEY_CONFLICT', 'Cette clé correspond déjà à un autre contenu.', 409);
                }
            } else {
                $artifact = new AnalysisArtifact($organization, $analysis, $analysis->getCreatedBy(), 'EVIDENCE', $verified['title'], $verified['payload'], $storageKey);
                $artifact->markExternalEvidencePending($verified['key'], $verified['digest'], (int) $access->getId());
                $this->entityManager->persist($artifact);
                $this->entityManager->flush();
                $audit->record($organization, null, 'POST', 'external-evidence', (string) $artifact->getId(), [
                    'analysisId' => $analysis->getId(),
                    'serviceIntegrationId' => $access->getId(),
                    'digest' => $verified['digest'],
                ], $request->getClientIp(), $request->headers->get('User-Agent'), (string) $request->attributes->get('_service_request_id'));
            }

            return $this->response($request, [
                'artifactId' => $artifact->getId(),
                'status' => $artifact->getStatus(),
                'deduplicated' => $deduplicated,
            ], $deduplicated ? 200 : 201);
        });
    }

    #[Route('/status', methods: ['GET'])]
    public function status(Request $request): JsonResponse
    {
        $access = $this->access($request);
        if ($access instanceof JsonResponse) {
            return $access;
        }

        return $this->response($request, [
            'apiVersion' => '1',
            'status' => 'ok',
            'organizationId' => $access->getOrganization()->getId(),
            'scopes' => $access->getConfiguration()['scopes'] ?? [],
        ]);
    }

    #[Route('/risks', methods: ['GET'])]
    public function risks(Request $request): JsonResponse
    {
        $access = $this->access($request, 'risks:read');
        if ($access instanceof JsonResponse) {
            return $access;
        }
        [$limit, $offset] = $this->pagination($request);
        $filters = $this->filters($request);
        if ($filters instanceof JsonResponse) {
            return $filters;
        }
        [$status, $updatedSince] = $filters;
        $organization = $access->getOrganization();
        $items = $this->risks->findForService($organization, $limit, $offset, $status, $updatedSince);

        return $this->collection($request, array_map($this->risk(...), $items), $limit, $offset, $this->risks->countForService($organization, $status, $updatedSince), $status, $updatedSince);
    }

    #[Route('/controls', methods: ['GET'])]
    public function controls(Request $request): JsonResponse
    {
        $access = $this->access($request, 'controls:read');
        if ($access instanceof JsonResponse) {
            return $access;
        }
        [$limit, $offset] = $this->pagination($request);
        $filters = $this->filters($request, false);
        if ($filters instanceof JsonResponse) {
            return $filters;
        }
        [$status] = $filters;
        $organization = $access->getOrganization();
        $items = $this->controls->findForService($organization, $limit, $offset, $status);

        return $this->collection($request, array_map($this->control(...), $items), $limit, $offset, $this->controls->countForService($organization, $status), $status, null);
    }

    #[Route('/actions', methods: ['GET'])]
    public function actions(Request $request): JsonResponse
    {
        $access = $this->access($request, 'actions:read');
        if ($access instanceof JsonResponse) {
            return $access;
        }
        [$limit, $offset] = $this->pagination($request);
        $filters = $this->filters($request);
        if ($filters instanceof JsonResponse) {
            return $filters;
        }
        [$status, $updatedSince] = $filters;
        $organization = $access->getOrganization();
        $items = $this->actions->findForService($organization, $limit, $offset, $status, $updatedSince);

        return $this->collection($request, array_map($this->action(...), $items), $limit, $offset, $this->actions->countForService($organization, $status, $updatedSince), $status, $updatedSince);
    }

    private function access(Request $request, ?string $requiredScope = null): PlatformIntegration|JsonResponse
    {
        $requestId = trim((string) $request->headers->get('X-Request-ID', ''));
        if (1 !== preg_match('/^[A-Za-z0-9._-]{8,64}$/', $requestId)) {
            $requestId = bin2hex(random_bytes(16));
        }
        $request->attributes->set('_service_request_id', $requestId);
        $plain = (string) $request->headers->get('X-RiskPilot-Key', '');
        $validInput = '' !== $plain && 256 >= strlen($plain) && 1 === preg_match('/^[A-Za-z0-9_-]+$/D', $plain);
        $item = $validInput ? $this->repository->findApiKey(hash('sha256', $plain)) : null;
        $limiterId = $item instanceof PlatformIntegration ? 'key:'.$item->getId() : 'invalid:'.($request->getClientIp() ?? 'unknown');
        $limiter = $this->serviceApiLimiter->create(hash('sha256', $limiterId))->consume();
        $request->attributes->set('_service_rate_limit', $limiter->getLimit());
        $request->attributes->set('_service_rate_remaining', $limiter->getRemainingTokens());
        if (!$limiter->isAccepted()) {
            $retryAfter = max(1, $limiter->getRetryAfter()->getTimestamp() - time());
            $response = $this->error($request, 'SERVICE_API_RATE_LIMITED', 'Trop de requêtes. Réessayez plus tard.', 429);
            $response->headers->set('Retry-After', (string) $retryAfter);

            return $response;
        }

        if (!$item instanceof PlatformIntegration || !$item->verifies($plain)) {
            return $this->error($request, 'INVALID_SERVICE_KEY', 'Clé de service invalide.', 401);
        }
        if ($item->isCredentialExpired()) {
            return $this->error($request, 'EXPIRED_SERVICE_KEY', 'La clé de service est expirée.', 401);
        }
        $scopes = array_map('strval', (array) ($item->getConfiguration()['scopes'] ?? []));
        if (null !== $requiredScope && !in_array($requiredScope, $scopes, true)) {
            return $this->error($request, 'INSUFFICIENT_SCOPE', 'La clé ne possède pas la portée requise.', 403, ['requiredScope' => $requiredScope]);
        }
        if ($item->markUsed()) {
            $this->entityManager->flush();
        }

        return $item;
    }

    /** @return array{?string, ?\DateTimeImmutable}|JsonResponse */
    private function filters(Request $request, bool $supportsUpdatedSince = true): array|JsonResponse
    {
        $status = strtoupper(trim((string) $request->query->get('status', '')));
        if ('' !== $status && (30 < strlen($status) || 1 !== preg_match('/^[A-Z][A-Z0-9_]*$/', $status))) {
            return $this->error($request, 'INVALID_FILTER', 'Le filtre status est invalide.', 422);
        }
        $raw = trim((string) $request->query->get('updatedSince', ''));
        if ('' !== $raw && !$supportsUpdatedSince) {
            return $this->error($request, 'INVALID_FILTER', 'updatedSince n’est pas disponible pour cette ressource.', 422);
        }
        $updatedSince = null;
        if ('' !== $raw) {
            try {
                if (1 !== preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/D', $raw)) {
                    throw new \Exception();
                }
                $updatedSince = new \DateTimeImmutable($raw);
                $errors = \DateTimeImmutable::getLastErrors();
                if (false !== $errors && (0 < $errors['warning_count'] || 0 < $errors['error_count'])) {
                    throw new \Exception();
                }
            } catch (\Exception) {
                return $this->error($request, 'INVALID_FILTER', 'updatedSince doit être une date ISO 8601 avec fuseau horaire.', 422);
            }
        }

        return ['' === $status ? null : $status, $updatedSince];
    }

    /** @return array{int, int} */
    private function pagination(Request $request): array
    {
        return [
            max(1, min(100, $request->query->getInt('limit', 50))),
            max(0, min(100000, $request->query->getInt('offset', 0))),
        ];
    }

    /** @param list<array<string, mixed>> $items */
    private function collection(Request $request, array $items, int $limit, int $offset, int $total, ?string $status, ?\DateTimeImmutable $updatedSince): JsonResponse
    {
        $nextOffset = $offset + count($items);

        return $this->response($request, [
            'apiVersion' => '1',
            'items' => $items,
            'filters' => ['status' => $status, 'updatedSince' => $updatedSince?->format(DATE_ATOM)],
            'pagination' => [
                'limit' => $limit,
                'offset' => $offset,
                'total' => $total,
                'nextOffset' => $nextOffset < $total ? $nextOffset : null,
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function risk(RiskScenario $risk): array
    {
        return [
            'id' => $risk->getId(),
            'title' => $risk->getTitle(),
            'family' => $risk->getFamily(),
            'status' => $risk->getStatus(),
            'currentRiskScore' => $risk->getCurrentRiskScore(),
            'residualRiskScore' => $risk->getResidualRiskScore(),
            'treatmentDecision' => $risk->getTreatmentDecision(),
            'reviewDate' => $risk->getReviewDate()?->format('Y-m-d'),
            'targetTreatmentDate' => $risk->getTargetTreatmentDate()?->format('Y-m-d'),
            'scope' => ['id' => $risk->getScope()->getId(), 'name' => $risk->getScope()->getName()],
            'owner' => $this->owner($risk->getRiskOwner()),
            'updatedAt' => $risk->getUpdatedAt()->format(DATE_ATOM),
        ];
    }

    /** @return array<string, mixed> */
    private function control(SecurityControl $control): array
    {
        return [
            'id' => $control->getId(),
            'name' => $control->getName(),
            'category' => $control->getCategory(),
            'implementationStatus' => $control->getImplementationStatus(),
            'effectiveness' => $control->getEffectiveness(),
            'owner' => $this->owner($control->getOwner()),
        ];
    }

    /** @return array<string, mixed> */
    private function action(ActionPlan $action): array
    {
        return [
            'id' => $action->getId(),
            'title' => $action->getTitle(),
            'status' => $action->getStatus(),
            'priority' => $action->getPriority(),
            'progress' => $action->getProgress(),
            'dueDate' => $action->getDueDate()->format('Y-m-d'),
            'owner' => $this->owner($action->getOwner()),
            'relatedRiskId' => $action->getRelatedRisk()?->getId(),
            'updatedAt' => $action->getUpdatedAt()->format(DATE_ATOM),
        ];
    }

    /** @return array{id: int|null, name: string}|null */
    private function owner(?User $user): ?array
    {
        if (null === $user) {
            return null;
        }

        return ['id' => $user->getId(), 'name' => trim($user->getFirstName().' '.$user->getLastName())];
    }

    /** @param array<string, mixed> $extra */
    private function error(Request $request, string $code, string $message, int $status, array $extra = []): JsonResponse
    {
        return $this->response($request, ['code' => $code, 'message' => $message, ...$extra], $status);
    }

    /** @param array<string, mixed> $payload */
    private function response(Request $request, array $payload, int $status = 200): JsonResponse
    {
        $response = new JsonResponse($payload, $status);
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Request-ID', (string) $request->attributes->get('_service_request_id'));
        $response->headers->set('X-RateLimit-Limit', (string) $request->attributes->get('_service_rate_limit'));
        $response->headers->set('X-RateLimit-Remaining', (string) $request->attributes->get('_service_rate_remaining'));

        return $response;
    }
}
