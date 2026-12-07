<?php

declare(strict_types=1);

namespace App\Application;

use App\Domain\Resilience\ContinuityReadiness;
use App\Entity\Organization;
use App\Entity\User;
use App\Repository\AssetRepository;
use App\Repository\ContinuityProcessRepository;
use App\Repository\IsmsDocumentRepository;
use App\Repository\SecurityControlRepository;
use App\Repository\SecurityIncidentRepository;
use App\Repository\ThirdPartyRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Lignes des registres exportables (CSV, Excel, PDF) : actifs, mesures, continuité (PCA/PRA), exercices, incidents, tiers, systèmes d'IA.
 * Chaque cellule est lisible telle quelle : jamais de JSON brut, listes séparées par des virgules, libellés en clair.
 */
final readonly class RegisterExportRows
{
    public const REGISTERS = ['assets', 'controls', 'continuity', 'continuity-exercises', 'incidents', 'third-parties', 'ai-systems', 'isms-documents'];

    /** Intitulés des feuilles/documents, dans l'ordre du classeur Excel. */
    public const TITLES = [
        'assets' => 'Actifs', 'controls' => 'Mesures de sécurité', 'continuity' => 'PCA / PRA (RTO – RPO)', 'continuity-exercises' => 'Exercices PCA / PRA',
        'incidents' => 'Incidents', 'third-parties' => 'Tiers et fournisseurs', 'ai-systems' => 'Systèmes d’IA', 'isms-documents' => 'Documents SMSI',
    ];

    private const CRITICALITY = ['LOW' => 'Faible', 'MEDIUM' => 'Moyenne', 'HIGH' => 'Élevée', 'CRITICAL' => 'Critique'];
    private const SEVERITY = ['LOW' => 'Faible', 'MEDIUM' => 'Moyenne', 'HIGH' => 'Élevée', 'CRITICAL' => 'Critique'];
    private const READINESS = ['OK' => 'Prêt', 'WARNING' => 'À surveiller', 'ALERT' => 'Critique'];

    public function __construct(
        private AssetRepository $assets,
        private SecurityControlRepository $controls,
        private ContinuityProcessRepository $processes,
        private SecurityIncidentRepository $incidents,
        private ThirdPartyRepository $thirdParties,
        private EntityManagerInterface $entityManager,
        private ContinuityReadiness $readiness,
        private IsmsDocumentRepository $ismsDocuments,
    ) {
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    public function rows(string $register, User $actor): array
    {
        $organization = $actor->getOrganization();

        return match ($register) {
            'assets' => $this->assetRows($organization),
            'controls' => $this->controlRows($organization),
            'continuity' => $this->continuityRows($actor),
            'continuity-exercises' => $this->exerciseRows($actor),
            'incidents' => $this->incidentRows($actor),
            'third-parties' => $this->thirdPartyRows($organization),
            'ai-systems' => $this->aiSystemRows($organization),
            'isms-documents' => $this->ismsDocumentRows($actor),
            default => throw new \InvalidArgumentException('Unknown register.'),
        };
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function assetRows(Organization $organization): array
    {
        $rows = [['ID', 'Actif', 'Description', 'Type', 'Famille', 'Périmètre', 'Responsable', 'Criticité', 'Confidentialité', 'Intégrité', 'Disponibilité', 'Statut', 'Actifs liés', 'Créé le', 'Modifié le']];
        foreach ($this->assets->findBy(['organization' => $organization], ['name' => 'ASC']) as $asset) {
            $rows[] = [
                $asset->getId(), $asset->getName(), $asset->getDescription(), $asset->getType(), $asset->getFamily(), $asset->getScope()->getName(),
                $this->person($asset->getOwner()), $asset->getCriticality(), $asset->getConfidentiality(), $asset->getIntegrity(), $asset->getAvailability(),
                $asset->getStatus(), $this->names($asset->getRelatedAssets()->toArray()), $asset->getCreatedAt(), $asset->getUpdatedAt(),
            ];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function controlRows(Organization $organization): array
    {
        $rows = [['ID', 'Mesure', 'Description', 'Catégorie', 'Statut de mise en œuvre', 'Efficacité (%)', 'Responsable']];
        foreach ($this->controls->findBy(['organization' => $organization], ['name' => 'ASC']) as $control) {
            $rows[] = [$control->getId(), $control->getName(), $control->getDescription(), $control->getCategory(), $control->getImplementationStatus(), $control->getEffectiveness(), $this->person($control->getOwner())];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function continuityRows(User $actor): array
    {
        $rows = [['ID', 'Processus', 'Périmètre', 'Criticité', 'Responsable', 'MTPD (h)', 'RTO cible (h)', 'RPO cible (h)', 'RTO atteint (h)', 'RPO atteint (h)', 'RTO tenu', 'RPO tenu', 'PCA', 'PRA', 'Dernier exercice', 'Prochain exercice', 'Niveau de maturité', 'Écarts', 'Dépendances', 'Impact métier']];
        foreach ($this->processes->findVisibleTo($actor) as $process) {
            $readiness = $this->readiness->evaluate($process->getCriticality(), $process->getRtoHours(), $process->getRpoHours(), null !== $process->getBcpProcedure(), null !== $process->getDrpProcedure(), $process->getNextExerciseAt(), $process->getExercises(), new \DateTimeImmutable('today'));
            $rows[] = [
                $process->getId(), $process->getName(), $process->getScope()->getName(), self::CRITICALITY[$process->getCriticality()] ?? $process->getCriticality(), $this->person($process->getOwner()),
                $process->getMtpdHours(), $process->getRtoHours(), $process->getRpoHours(), $readiness['lastAchievedRtoHours'], $readiness['lastAchievedRpoHours'],
                $this->yesNo($readiness['rtoMet']), $this->yesNo($readiness['rpoMet']), null !== $process->getBcpProcedure() ? 'Oui' : 'Non', null !== $process->getDrpProcedure() ? 'Oui' : 'Non',
                $readiness['lastExerciseAt'], $process->getNextExerciseAt(), self::READINESS[$readiness['level']] ?? $readiness['level'],
                implode(', ', array_map(static fn (array $issue): string => ContinuityReadiness::ISSUE_LABELS['fr'][$issue['code']] ?? $issue['code'], $readiness['issues'])),
                implode(', ', $process->getDependencies()), $process->getBusinessImpact(),
            ];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function exerciseRows(User $actor): array
    {
        $rows = [['Processus', 'Date', 'Scénario', 'Participants', 'Résultat', 'RTO cible (h)', 'RTO atteint (h)', 'RPO cible (h)', 'RPO atteint (h)', 'Écarts constatés', 'Améliorations']];
        foreach ($this->processes->findVisibleTo($actor) as $process) {
            foreach ($process->getExercises() as $exercise) {
                $rows[] = [
                    $process->getName(), $exercise['date'], $exercise['scenario'], implode(', ', $exercise['participants']), $exercise['result'],
                    $process->getRtoHours(), $exercise['achievedRtoHours'] ?? null, $process->getRpoHours(), $exercise['achievedRpoHours'] ?? null,
                    implode(' ; ', $exercise['gaps']), implode(' ; ', $exercise['improvements']),
                ];
            }
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function incidentRows(User $actor): array
    {
        $rows = [['ID', 'Incident', 'Description', 'Catégorie', 'Sévérité', 'Statut', 'Significatif', 'Détecté le', 'Alerte précoce', 'Notification', 'Rapport final', 'Clos le', 'Responsable', 'Actifs', 'Tiers', 'Risques', 'Actions', 'Enseignements']];
        foreach ($this->incidents->findVisibleTo($actor) as $incident) {
            $rows[] = [
                $incident->getId(), $incident->getTitle(), $incident->getDescription(), $incident->getCategory(), self::SEVERITY[$incident->getSeverity()] ?? $incident->getSeverity(), $incident->getStatus(),
                $incident->isSignificant() ? 'Oui' : 'Non', $incident->getDetectedAt(), $incident->getEarlyWarningAt(), $incident->getNotifiedAt(), $incident->getFinalReportAt(), $incident->getClosedAt(),
                $this->person($incident->getOwner()), $this->names($incident->getAssets()->toArray()), $this->names($incident->getThirdParties()->toArray()),
                implode(', ', array_map(static fn ($risk): string => $risk->getTitle(), $incident->getRisks()->toArray())),
                implode(', ', array_map(static fn ($action): string => $action->getTitle(), $incident->getActions()->toArray())), $incident->getLessonsLearned(),
            ];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function thirdPartyRows(Organization $organization): array
    {
        $rows = [['ID', 'Tiers', 'Contact', 'Services', 'Catégories de données', 'Criticité', 'Statut', 'Responsable', 'Contrat', 'Fin de contrat', 'SLA', 'Dépendances', 'Plan de sortie', 'Prochaine évaluation', 'Score cyber', 'Certifications', 'Synthèse du risque', 'Mesures compensatoires']];
        foreach ($this->thirdParties->findBy(['organization' => $organization], ['name' => 'ASC']) as $party) {
            $rows[] = [
                $party->getId(), $party->getName(), $party->getContactEmail(), $party->getServices(), implode(', ', $party->getDataCategories()), self::CRITICALITY[$party->getCriticality()] ?? $party->getCriticality(),
                $party->getStatus(), $this->person($party->getOwner()), $party->getContractReference(), $party->getContractEndsAt(), $party->getSla(), $party->getDependencies(), $party->getExitPlan(),
                $party->getNextAssessmentAt(), $party->getCyberScore(), implode(', ', $party->getCertifications()),
                $party->getRiskSummary(), $party->getCompensatingMeasures(),
            ];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function aiSystemRows(Organization $organization): array
    {
        $rows = [['ID', 'Système d’IA', 'Finalité', 'Fournisseur', 'Modèle', 'Rôle (AI Act)', 'Catégorie annexe III', 'Usage général', 'Niveau de risque', 'Statut', 'Supervision humaine', 'Données traitées', 'Référence enregistrement UE', 'Responsable', 'Prochaine revue', 'Modifié le']];
        foreach ($this->entityManager->getRepository(\App\Entity\AiSystem::class)->findBy(['organization' => $organization], ['name' => 'ASC']) as $system) {
            $rows[] = [
                $system->getId(), $system->getName(), $system->getPurpose(), $system->getProvider(), $system->getModel(), $system->getAiActRole(), $system->getAnnexIiiCategory(),
                $system->isGeneralPurpose() ? 'Oui' : 'Non', $system->getRiskLevel(), $system->getStatus(), $system->getHumanOversight(), implode(', ', $system->getDataCategories()),
                $system->getEuRegistrationReference(), $this->person($system->getOwner()), $system->getReviewAt(), $system->getUpdatedAt(),
            ];
        }

        return $rows;
    }

    /** @return list<list<int|float|string|\DateTimeInterface|null>> */
    private function ismsDocumentRows(User $actor): array
    {
        $statuses = ['DRAFT' => 'Brouillon', 'IN_REVIEW' => 'En revue', 'APPROVED' => 'Approuvé', 'ARCHIVED' => 'Archivé'];
        $classifications = ['PUBLIC' => 'Public', 'INTERNAL' => 'Interne', 'CONFIDENTIAL' => 'Confidentiel', 'RESTRICTED' => 'Restreint'];
        $rows = [['ID', 'Document', 'Catégorie', 'Statut', 'Classification', 'Visibilité', 'Propriétaire', 'Version', 'Approuvé par', 'Approuvé le', 'Prochaine revue', 'Revue en retard', 'Fichier joint', 'Modifié le']];
        foreach ($this->ismsDocuments->findVisibleTo($actor) as $document) {
            $rows[] = [
                $document->getId(), $document->getTitle(), $document->getCategory(), $statuses[$document->getStatus()] ?? $document->getStatus(), $classifications[$document->getClassification()] ?? $document->getClassification(),
                'RESTRICTED' === $document->getVisibility() ? 'Restreinte' : 'Organisation', $this->person($document->getOwner()), $document->getCurrentVersion(), $this->person($document->getApprovedBy()),
                $document->getApprovedAt(), $document->getNextReviewAt(), $document->isReviewOverdue() ? 'Oui' : 'Non', $document->getFileName(), $document->getUpdatedAt(),
            ];
        }

        return $rows;
    }

    private function person(?User $user): ?string
    {
        return null === $user ? null : trim($user->getFirstName().' '.$user->getLastName());
    }

    /** @param list<object> $items */
    private function names(array $items): string
    {
        return implode(', ', array_map(static fn (object $item): string => (string) $item->getName(), $items));
    }

    private function yesNo(?bool $value): ?string
    {
        return null === $value ? null : ($value ? 'Oui' : 'Non');
    }
}
