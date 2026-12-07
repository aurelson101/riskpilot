<?php

declare(strict_types=1);

namespace App\Domain\Risk;

/**
 * Simulation « avant / après » du traitement des risques : que devient le niveau de risque si les actions prévues
 * sont menées à bien ? La réduction attendue d'une action est exprimée en points de score (0 à 25, comme sur l'action).
 *
 * C'est une projection de pilotage fondée sur les réductions que les responsables ont eux-mêmes déclarées, pas une mesure :
 * elle sert à voir où l'effort manque, pas à garantir un résultat.
 */
final readonly class TreatmentSimulation
{
    public function __construct(private RiskCalculation $calculation)
    {
    }

    /**
     * @param list<array{id: int, title: string, status: string, currentScore: int, residualScore: int, actions: list<array{id: int, title: string, status: string, reduction: int, cost: float, included: bool}>}> $risks
     * @param array{lowMax: int, moderateMax: int, highMax: int, criticalMax: int}                                                                                                                                    $thresholds
     *
     * @return array{summary: array<string, mixed>, risks: list<array<string, mixed>>}
     */
    public function evaluate(array $risks, array $thresholds): array
    {
        $levels = ['LOW' => 0, 'MODERATE' => 0, 'HIGH' => 0, 'CRITICAL' => 0];
        $summary = [
            'risks' => 0,
            'levelsBefore' => $levels, 'levelsAfter' => $levels, 'levelsTarget' => $levels,
            'scoreBefore' => 0, 'scoreAfter' => 0, 'scoreTarget' => 0,
            'pointsGained' => 0, 'cost' => 0.0, 'costPerPoint' => null,
            'untreatedPriority' => 0, 'notReachingTarget' => 0,
        ];
        $rows = [];
        foreach ($risks as $risk) {
            if (in_array($risk['status'], ['CLOSED', 'ARCHIVED'], true)) {
                continue;
            }
            $before = $risk['currentScore'];
            $planned = 0;
            $cost = 0.0;
            $included = 0;
            foreach ($risk['actions'] as $action) {
                if ($action['included']) {
                    $planned += max(0, $action['reduction']);
                    $cost += $action['cost'];
                    ++$included;
                }
            }
            $after = max(1, $before - $planned);
            $target = min($risk['residualScore'], $before);
            $levelBefore = $this->calculation->level($before, $thresholds)->value;
            $levelAfter = $this->calculation->level($after, $thresholds)->value;
            $levelTarget = $this->calculation->level($target, $thresholds)->value;
            $priority = in_array($levelBefore, ['HIGH', 'CRITICAL'], true);
            $reaches = $after <= $target;

            ++$summary['risks'];
            ++$summary['levelsBefore'][$levelBefore];
            ++$summary['levelsAfter'][$levelAfter];
            ++$summary['levelsTarget'][$levelTarget];
            $summary['scoreBefore'] += $before;
            $summary['scoreAfter'] += $after;
            $summary['scoreTarget'] += $target;
            $summary['cost'] += $cost;
            $summary['untreatedPriority'] += ($priority && 0 === $included) ? 1 : 0;
            $summary['notReachingTarget'] += (!$reaches && $before > $target) ? 1 : 0;

            $rows[] = [
                'id' => $risk['id'], 'title' => $risk['title'],
                'before' => ['score' => $before, 'level' => $levelBefore],
                'after' => ['score' => $after, 'level' => $levelAfter],
                'target' => ['score' => $target, 'level' => $levelTarget],
                'plannedReduction' => $planned, 'pointsGained' => $before - $after,
                'remainingGap' => max(0, $after - $target), 'reachesTarget' => $reaches,
                'cost' => round($cost, 2), 'untreatedPriority' => $priority && 0 === $included,
                'actions' => $risk['actions'],
            ];
        }
        $summary['pointsGained'] = $summary['scoreBefore'] - $summary['scoreAfter'];
        $summary['cost'] = round($summary['cost'], 2);
        $summary['costPerPoint'] = $summary['pointsGained'] > 0 && $summary['cost'] > 0 ? round($summary['cost'] / $summary['pointsGained'], 2) : null;
        // Les risques les plus exposés d'abord : c'est là que l'écart entre l'avant et la cible se joue.
        usort($rows, static fn (array $left, array $right): int => [$right['before']['score'], $right['remainingGap']] <=> [$left['before']['score'], $left['remainingGap']]);

        return ['summary' => $summary, 'risks' => $rows];
    }
}
