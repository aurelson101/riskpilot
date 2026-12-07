<?php

declare(strict_types=1);

namespace App\Domain\Resilience;

/**
 * Maturité du PCA (plan de continuité d'activité) et du PRA (plan de reprise d'activité) d'un processus métier.
 *
 * Elle compare les objectifs de l'analyse d'impact (RTO : durée maximale de rétablissement visée ; RPO : perte de données
 * maximale admissible) aux résultats du dernier exercice, et signale les plans manquants ou les exercices en retard.
 * Les niveaux sont des repères de pilotage : ils ne valent pas attestation de conformité (ISO 22301, DORA, NIS2).
 */
final class ContinuityReadiness
{
    /** Au-delà de ce délai sans exercice, le plan est considéré comme non éprouvé (un an, usage courant). */
    public const EXERCISE_VALIDITY_DAYS = 365;

    /** Libellés des écarts, par langue : partagés par les exports et les relances. */
    public const ISSUE_LABELS = [
        'fr' => ['NO_BCP' => 'PCA absent', 'NO_DRP' => 'PRA absent', 'NO_EXERCISE' => 'aucun exercice réalisé', 'EXERCISE_STALE' => 'dernier exercice de plus d’un an', 'EXERCISE_OVERDUE' => 'exercice planifié en retard', 'RTO_NOT_MET' => 'RTO non tenu', 'RTO_NOT_MEASURED' => 'RTO non mesuré', 'RPO_NOT_MET' => 'RPO non tenu', 'RPO_NOT_MEASURED' => 'RPO non mesuré', 'SUPPLIER_NO_EXIT_PLAN' => 'fournisseur sans plan de sortie', 'SUPPLIER_CONTRACT_ENDING' => 'contrat fournisseur échu ou proche de l’échéance', 'SUPPLIER_ASSESSMENT_OVERDUE' => 'évaluation du fournisseur en retard', 'SUPPLIER_EXITING' => 'fournisseur en cours de sortie'],
        'en' => ['NO_BCP' => 'no BCP', 'NO_DRP' => 'no DRP', 'NO_EXERCISE' => 'no exercise performed', 'EXERCISE_STALE' => 'last exercise older than one year', 'EXERCISE_OVERDUE' => 'scheduled exercise overdue', 'RTO_NOT_MET' => 'RTO not met', 'RTO_NOT_MEASURED' => 'RTO not measured', 'RPO_NOT_MET' => 'RPO not met', 'RPO_NOT_MEASURED' => 'RPO not measured', 'SUPPLIER_NO_EXIT_PLAN' => 'supplier without an exit plan', 'SUPPLIER_CONTRACT_ENDING' => 'supplier contract expired or ending soon', 'SUPPLIER_ASSESSMENT_OVERDUE' => 'supplier assessment overdue', 'SUPPLIER_EXITING' => 'supplier being exited'],
    ];

    /** Fenêtre d'alerte avant la fin d'un contrat fournisseur, en jours. */
    public const SUPPLIER_CONTRACT_WINDOW_DAYS = 90;

    private const SEVERE_CRITICALITIES = ['HIGH', 'CRITICAL'];

    /**
     * @param list<array{date: string, achievedRtoHours?: ?int, achievedRpoHours?: ?int}>                                                                                     $exercises
     * @param list<array{name: string, criticality: string, status: string, hasExitPlan: bool, contractEndsAt: ?string, nextAssessmentAt: ?string}> $suppliers Fournisseurs dont dépend le processus
     *
     * @return array{level: string, issues: list<array{code: string, severity: string, subject?: string}>, lastExerciseAt: ?string, lastAchievedRtoHours: ?int, lastAchievedRpoHours: ?int, rtoMet: ?bool, rpoMet: ?bool}
     */
    public function evaluate(string $criticality, int $rtoHours, int $rpoHours, bool $hasBcp, bool $hasDrp, ?\DateTimeImmutable $nextExerciseAt, array $exercises, \DateTimeImmutable $now, array $suppliers = []): array
    {
        $severe = in_array($criticality, self::SEVERE_CRITICALITIES, true);
        $issues = [];
        $add = static function (string $code, string $severity, ?string $subject = null) use (&$issues): void {
            $issues[] = null === $subject ? ['code' => $code, 'severity' => $severity] : ['code' => $code, 'severity' => $severity, 'subject' => $subject];
        };
        if (!$hasBcp) {
            $add('NO_BCP', $severe ? 'HIGH' : 'LOW');
        }
        if (!$hasDrp) {
            $add('NO_DRP', $severe ? 'HIGH' : 'LOW');
        }

        $last = null;
        foreach ($exercises as $exercise) {
            if (null === $last || $exercise['date'] > $last['date']) {
                $last = $exercise;
            }
        }
        $today = $now->format('Y-m-d');
        $rtoMet = $rpoMet = $achievedRto = $achievedRpo = null;
        if (null === $last) {
            $add('NO_EXERCISE', $severe ? 'HIGH' : 'MEDIUM');
        } else {
            $ageDays = (int) (new \DateTimeImmutable($last['date']))->diff(new \DateTimeImmutable($today))->format('%r%a');
            if ($ageDays > self::EXERCISE_VALIDITY_DAYS) {
                $add('EXERCISE_STALE', $severe ? 'HIGH' : 'MEDIUM');
            }
            $achievedRto = $last['achievedRtoHours'] ?? null;
            $achievedRpo = $last['achievedRpoHours'] ?? null;
            if (null === $achievedRto) {
                $add('RTO_NOT_MEASURED', 'MEDIUM');
            } else {
                $rtoMet = $achievedRto <= $rtoHours;
                if (!$rtoMet) {
                    $add('RTO_NOT_MET', 'HIGH');
                }
            }
            if (null === $achievedRpo) {
                $add('RPO_NOT_MEASURED', 'LOW');
            } else {
                $rpoMet = $achievedRpo <= $rpoHours;
                if (!$rpoMet) {
                    $add('RPO_NOT_MET', 'HIGH');
                }
            }
        }
        if (null !== $nextExerciseAt && $nextExerciseAt->format('Y-m-d') < $today) {
            $add('EXERCISE_OVERDUE', $severe ? 'HIGH' : 'MEDIUM');
        }

        $this->supplierIssues($suppliers, $today, $add);

        return [
            'level' => $this->level($issues),
            'issues' => $issues,
            'lastExerciseAt' => $last['date'] ?? null,
            'lastAchievedRtoHours' => $achievedRto,
            'lastAchievedRpoHours' => $achievedRpo,
            'rtoMet' => $rtoMet,
            'rpoMet' => $rpoMet,
        ];
    }

    /**
     * Un processus ne tient que si ses fournisseurs tiennent : plan de sortie, contrat et évaluation à jour (DORA art. 28, NIS2 art. 21).
     *
     * @param list<array{name: string, criticality: string, status: string, hasExitPlan: bool, contractEndsAt: ?string, nextAssessmentAt: ?string}> $suppliers
     * @param callable(string, string, ?string): void                                                                                              $add
     */
    private function supplierIssues(array $suppliers, string $today, callable $add): void
    {
        $limit = (new \DateTimeImmutable($today))->modify(sprintf('+%d days', self::SUPPLIER_CONTRACT_WINDOW_DAYS))->format('Y-m-d');
        foreach ($suppliers as $supplier) {
            if ('TERMINATED' === $supplier['status']) {
                continue;
            }
            $critical = in_array($supplier['criticality'], self::SEVERE_CRITICALITIES, true);
            if (!$supplier['hasExitPlan']) {
                $add('SUPPLIER_NO_EXIT_PLAN', $critical ? 'HIGH' : 'MEDIUM', $supplier['name']);
            }
            if (null !== $supplier['contractEndsAt'] && $supplier['contractEndsAt'] <= $limit) {
                $add('SUPPLIER_CONTRACT_ENDING', $critical && $supplier['contractEndsAt'] < $today ? 'HIGH' : 'MEDIUM', $supplier['name']);
            }
            if (null !== $supplier['nextAssessmentAt'] && $supplier['nextAssessmentAt'] < $today) {
                $add('SUPPLIER_ASSESSMENT_OVERDUE', 'MEDIUM', $supplier['name']);
            }
            if ('EXIT_PLANNED' === $supplier['status']) {
                $add('SUPPLIER_EXITING', 'MEDIUM', $supplier['name']);
            }
        }
    }

    /**
     * Évalue un processus complet, fournisseurs compris : point d'entrée unique pour l'API, les exports, les relances et l'IA.
     *
     * @return array{level: string, issues: list<array{code: string, severity: string, subject?: string}>, lastExerciseAt: ?string, lastAchievedRtoHours: ?int, lastAchievedRpoHours: ?int, rtoMet: ?bool, rpoMet: ?bool}
     */
    public function forProcess(\App\Entity\ContinuityProcess $process, \DateTimeImmutable $now): array
    {
        $suppliers = [];
        foreach ($process->getThirdParties() as $thirdParty) {
            $suppliers[] = [
                'name' => $thirdParty->getName(),
                'criticality' => $thirdParty->getCriticality(),
                'status' => $thirdParty->getStatus(),
                'hasExitPlan' => '' !== trim((string) $thirdParty->getExitPlan()),
                'contractEndsAt' => $thirdParty->getContractEndsAt()?->format('Y-m-d'),
                'nextAssessmentAt' => $thirdParty->getNextAssessmentAt()?->format('Y-m-d'),
            ];
        }

        return $this->evaluate($process->getCriticality(), $process->getRtoHours(), $process->getRpoHours(), null !== $process->getBcpProcedure(), null !== $process->getDrpProcedure(), $process->getNextExerciseAt(), $process->getExercises(), $now, $suppliers);
    }

    /** @param list<array{code: string, severity: string}> $issues */
    private function level(array $issues): string
    {
        $severities = array_column($issues, 'severity');
        if (in_array('HIGH', $severities, true)) {
            return 'ALERT';
        }

        return [] === $issues ? 'OK' : 'WARNING';
    }
}
