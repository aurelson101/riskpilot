<?php

declare(strict_types=1);

namespace App\Application;

use App\Entity\User;
use App\Repository\ActionPlanRepository;
use App\Repository\RiskScenarioRepository;

/**
 * Prépare les données de la simulation avant / après traitement : les risques visibles et leurs actions ouvertes
 * (ni terminées, ni annulées). Partagé par l'écran, l'export et le contexte du copilote pour qu'ils racontent la même chose.
 */
final readonly class RiskSimulationInput
{
    public function __construct(private RiskScenarioRepository $risks, private ActionPlanRepository $actions)
    {
    }

    /**
     * @param list<int> $excludedActionIds actions retirées du scénario (« et si on ne faisait pas celle-ci ? »)
     *
     * @return list<array<string, mixed>>
     */
    public function build(User $actor, array $excludedActionIds = []): array
    {
        $byRisk = [];
        foreach ($this->actions->findVisibleTo($actor) as $action) {
            $risk = $action->getRelatedRisk();
            if (null === $risk || in_array($action->getStatus(), ['COMPLETED', 'CANCELLED'], true)) {
                continue;
            }
            $byRisk[$risk->getId()][] = [
                'id' => (int) $action->getId(), 'title' => $action->getTitle(), 'status' => $action->getStatus(),
                'reduction' => (int) ($action->getExpectedRiskReduction() ?? 0), 'cost' => (float) ($action->getEstimatedCost() ?? 0),
                'included' => !in_array($action->getId(), $excludedActionIds, true),
            ];
        }
        $input = [];
        foreach ($this->risks->findVisibleTo($actor) as $risk) {
            $input[] = ['id' => (int) $risk->getId(), 'title' => $risk->getTitle(), 'status' => $risk->getStatus(), 'currentScore' => $risk->getCurrentRiskScore(), 'residualScore' => $risk->getResidualRiskScore(), 'actions' => $byRisk[$risk->getId()] ?? []];
        }

        return $input;
    }
}
