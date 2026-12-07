<?php

declare(strict_types=1);

namespace App\Controller;

use App\Application\CurrentUser;
use App\Domain\Risk\TreatmentSimulation;
use App\Repository\ActionPlanRepository;
use App\Repository\RiskScenarioRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

/** Simulation avant / après du traitement des risques : lecture seule, rien n'est modifié. */
final readonly class RiskSimulationController
{
    public function __construct(private CurrentUser $currentUser, private RiskScenarioRepository $risks, private ActionPlanRepository $actions, private TreatmentSimulation $simulation)
    {
    }

    /**
     * `excludedActionIds` retire des actions du scénario (« et si on ne faisait pas celle-ci ? ») sans rien modifier en base.
     */
    #[Route('/api/risk-simulation', methods: ['POST'])]
    public function __invoke(Request $request): JsonResponse
    {
        $excluded = $request->toArray()['excludedActionIds'] ?? [];
        if (!is_array($excluded) || count($excluded) > 2000 || array_filter($excluded, static fn (mixed $id): bool => !is_int($id)) !== []) {
            return new JsonResponse(['code' => 'VALIDATION_ERROR', 'message' => 'La liste des actions exclues est invalide.'], 422);
        }
        $actor = $this->currentUser->get();
        $byRisk = [];
        foreach ($this->actions->findVisibleTo($actor) as $action) {
            $risk = $action->getRelatedRisk();
            if (null === $risk || in_array($action->getStatus(), ['COMPLETED', 'CANCELLED'], true)) {
                continue;
            }
            $byRisk[$risk->getId()][] = [
                'id' => (int) $action->getId(), 'title' => $action->getTitle(), 'status' => $action->getStatus(),
                'reduction' => (int) ($action->getExpectedRiskReduction() ?? 0), 'cost' => (float) ($action->getEstimatedCost() ?? 0),
                'included' => !in_array($action->getId(), $excluded, true),
            ];
        }
        $input = [];
        foreach ($this->risks->findVisibleTo($actor) as $risk) {
            $input[] = ['id' => (int) $risk->getId(), 'title' => $risk->getTitle(), 'status' => $risk->getStatus(), 'currentScore' => $risk->getCurrentRiskScore(), 'residualScore' => $risk->getResidualRiskScore(), 'actions' => $byRisk[$risk->getId()] ?? []];
        }

        return new JsonResponse($this->simulation->evaluate($input, $actor->getOrganization()->getRiskThresholds()), 200, ['Cache-Control' => 'private, no-store']);
    }
}
