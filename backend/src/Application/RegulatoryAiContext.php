<?php

declare(strict_types=1);

namespace App\Application;

use App\Domain\Regulatory\CraProductReadiness;
use App\Domain\Regulatory\DoraRegisterCompleteness;
use App\Domain\Regulatory\RegulatoryDeadlines;
use App\Domain\Resilience\ContinuityReadiness;
use App\Domain\Risk\TreatmentSimulation;
use App\Entity\IctArrangement;
use App\Entity\User;
use App\Repository\AiSystemRepository;
use App\Repository\ContinuityProcessRepository;
use App\Repository\DigitalProductRepository;
use App\Repository\IctArrangementRepository;
use App\Repository\RegulatoryIncidentRepository;

/**
 * Synthèse des volets réglementaires (DORA, CRA, AI Act), de la continuité (PCA/PRA, RTO/RPO) et de la simulation de traitement des risques transmise au copilote. Elle suit la politique de données de
 * l'organisation : des compteurs seulement en mode MINIMAL, quelques échéances nommées en mode CONTEXTUAL. Aucune
 * description libre d'incident ni de produit n'est transmise.
 */
final readonly class RegulatoryAiContext
{
    public function __construct(
        private RegulatoryIncidentRepository $incidents,
        private DigitalProductRepository $products,
        private IctArrangementRepository $arrangements,
        private AiSystemRepository $aiSystems,
        private RegulatoryDeadlines $deadlines,
        private CraProductReadiness $craReadiness,
        private DoraRegisterCompleteness $doraCompleteness,
        private ContinuityProcessRepository $processes,
        private ContinuityReadiness $continuityReadiness,
        private RiskSimulationInput $simulationInput,
        private TreatmentSimulation $simulation,
    ) {
    }

    /** @return array<string, mixed> */
    public function summary(User $actor, string $dataPolicy, \DateTimeImmutable $now = new \DateTimeImmutable()): array
    {
        $open = [];
        $overdue = 0;
        $dueSoon = 0;
        $urgent = [];
        foreach ($this->incidents->findVisibleTo($actor) as $incident) {
            if (in_array($incident->getStatus(), ['CLOSED'], true)) {
                continue;
            }
            $steps = $this->deadlines->steps($incident->getRegime(), $incident->getAwareAt(), $incident->isApplicable(), $incident->deadlineFacts(), $incident->completedDates(), $now);
            $worst = $this->deadlines->worstStatus($steps);
            $open[] = $incident;
            $overdue += 'OVERDUE' === $worst ? 1 : 0;
            $dueSoon += 'DUE_SOON' === $worst ? 1 : 0;
            foreach ($steps as $step) {
                if (in_array($step['status'], ['OVERDUE', 'DUE_SOON'], true)) {
                    $urgent[] = ['regime' => $incident->getRegime(), 'title' => mb_substr($incident->getTitle(), 0, 120), 'step' => $step['key'], 'dueAt' => $step['dueAt'], 'status' => $step['status']];
                }
            }
        }
        $systems = $this->aiSystems->findVisibleTo($actor);
        $products = array_filter($this->products->findVisibleTo($actor), static fn ($product): bool => !in_array($product->getStatus(), ['WITHDRAWN', 'SUPPORT_ENDED'], true));
        $arrangements = $this->arrangements->findVisibleTo($actor);
        $context = [
            'regulatoryIncidents' => ['open' => count($open), 'overdue' => $overdue, 'dueSoon' => $dueSoon],
            'aiAct' => [
                'systems' => count($systems),
                'highRisk' => count(array_filter($systems, static fn ($system): bool => 'HIGH' === $system->getRiskLevel())),
                'prohibited' => count(array_filter($systems, static fn ($system): bool => 'PROHIBITED' === $system->getRiskLevel())),
            ],
            'cra' => ['products' => count($products), 'withGaps' => count(array_filter($products, fn ($product): bool => [] !== $this->craReadiness->gaps($product, $now)))],
            'dora' => [
                'ictArrangements' => count($arrangements),
                'supportingCriticalFunctions' => count(array_filter($arrangements, static fn (IctArrangement $item): bool => $item->supportsCriticalFunction())),
                'withRegisterGaps' => count(array_filter($arrangements, fn (IctArrangement $item): bool => [] !== $this->doraCompleteness->gaps($item, $now))),
            ],
        ];
        $levels = ['OK' => 0, 'WARNING' => 0, 'ALERT' => 0];
        $rtoNotMet = 0;
        $withoutExercise = 0;
        $attention = [];
        foreach ($this->processes->findVisibleTo($actor) as $process) {
            $readiness = $this->continuityReadiness->forProcess($process, $now);
            ++$levels[$readiness['level']];
            $codes = array_column($readiness['issues'], 'code');
            $rtoNotMet += in_array('RTO_NOT_MET', $codes, true) ? 1 : 0;
            $withoutExercise += in_array('NO_EXERCISE', $codes, true) ? 1 : 0;
            if ('ALERT' === $readiness['level']) {
                $attention[] = ['process' => mb_substr($process->getName(), 0, 120), 'criticality' => $process->getCriticality(), 'rtoHours' => $process->getRtoHours(), 'issues' => $codes];
            }
        }
        $context['continuity'] = ['processes' => array_sum($levels), 'ready' => $levels['OK'], 'toWatch' => $levels['WARNING'], 'alert' => $levels['ALERT'], 'rtoNotMet' => $rtoNotMet, 'withoutExercise' => $withoutExercise];
        $simulation = $this->simulation->evaluate($this->simulationInput->build($actor), $actor->getOrganization()->getRiskThresholds());
        $context['riskTreatment'] = [
            'risks' => $simulation['summary']['risks'], 'scoreBefore' => $simulation['summary']['scoreBefore'], 'scoreAfterPlannedActions' => $simulation['summary']['scoreAfter'],
            'pointsGained' => $simulation['summary']['pointsGained'], 'plannedCost' => $simulation['summary']['cost'],
            'highOrCriticalWithoutAction' => $simulation['summary']['untreatedPriority'], 'notReachingTarget' => $simulation['summary']['notReachingTarget'],
        ];
        if ('CONTEXTUAL' === $dataPolicy) {
            $context['riskTreatmentAlerts'] = array_slice(array_map(
                static fn (array $risk): array => ['risk' => mb_substr($risk['title'], 0, 120), 'scoreBefore' => $risk['before']['score'], 'scoreAfter' => $risk['after']['score'], 'targetScore' => $risk['target']['score']],
                array_values(array_filter($simulation['risks'], static fn (array $risk): bool => !$risk['reachesTarget'])),
            ), 0, 5);
        }
        if ('CONTEXTUAL' === $dataPolicy) {
            $context['continuityAlerts'] = array_slice($attention, 0, 5);
        }
        if ('CONTEXTUAL' === $dataPolicy) {
            usort($urgent, static fn (array $left, array $right): int => $left['dueAt'] <=> $right['dueAt']);
            $context['urgentRegulatoryDeadlines'] = array_slice($urgent, 0, 5);
        }

        return $context;
    }
}
