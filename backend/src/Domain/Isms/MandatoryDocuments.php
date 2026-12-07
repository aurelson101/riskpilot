<?php

declare(strict_types=1);

namespace App\Domain\Isms;

/**
 * Informations documentées que la norme ISO/IEC 27001:2022 exige de conserver (chapitres 4 à 10).
 *
 * Le rapprochement se fait par mots-clés sur le titre et la catégorie des documents : c'est un repère de pilotage qui
 * montre ce qui manque, pas une attestation. Le contenu réel des documents reste à la charge de l'organisation.
 */
final class MandatoryDocuments
{
    /** @var list<array{key: string, clause: string, fr: string, en: string, keywords: list<string>}> */
    public const REQUIRED = [
        ['key' => 'SCOPE', 'clause' => '4.3', 'fr' => 'Périmètre du SMSI', 'en' => 'ISMS scope', 'keywords' => ['périmètre', 'perimetre', 'scope', 'domaine d’application']],
        ['key' => 'POLICY', 'clause' => '5.2', 'fr' => 'Politique de sécurité de l’information', 'en' => 'Information security policy', 'keywords' => ['politique de sécurité', 'politique de securite', 'pssi', 'security policy']],
        ['key' => 'OBJECTIVES', 'clause' => '6.2', 'fr' => 'Objectifs de sécurité de l’information', 'en' => 'Information security objectives', 'keywords' => ['objectif', 'objective']],
        ['key' => 'RISK_METHOD', 'clause' => '6.1.2', 'fr' => 'Processus d’appréciation des risques', 'en' => 'Risk assessment process', 'keywords' => ['méthode', 'methode', 'méthodologie', 'appréciation des risques', 'appreciation des risques', 'analyse de risque', 'risk assessment']],
        ['key' => 'TREATMENT', 'clause' => '6.1.3', 'fr' => 'Processus et plan de traitement des risques', 'en' => 'Risk treatment process and plan', 'keywords' => ['traitement des risques', 'plan de traitement', 'risk treatment']],
        ['key' => 'SOA', 'clause' => '6.1.3 d', 'fr' => 'Déclaration d’applicabilité', 'en' => 'Statement of applicability', 'keywords' => ['applicabilité', 'applicabilite', 'soa', 'applicability']],
        ['key' => 'COMPETENCE', 'clause' => '7.2', 'fr' => 'Preuves de compétence', 'en' => 'Evidence of competence', 'keywords' => ['compétence', 'competence', 'plan de formation', 'formation du personnel', 'sensibilisation', 'training']],
        ['key' => 'RISK_RESULTS', 'clause' => '8.2', 'fr' => 'Résultats de l’appréciation des risques', 'en' => 'Risk assessment results', 'keywords' => ['registre des risques', 'risk register', 'résultats de l’appréciation', 'resultats de l’appreciation']],
        ['key' => 'MONITORING', 'clause' => '9.1', 'fr' => 'Résultats de surveillance et de mesure', 'en' => 'Monitoring and measurement results', 'keywords' => ['indicateur', 'tableau de bord', 'kpi', 'monitoring', 'mesure de performance']],
        ['key' => 'AUDIT', 'clause' => '9.2', 'fr' => 'Programme et rapports d’audit interne', 'en' => 'Internal audit programme and reports', 'keywords' => ['audit']],
        ['key' => 'REVIEW', 'clause' => '9.3', 'fr' => 'Comptes rendus de revue de direction', 'en' => 'Management review minutes', 'keywords' => ['revue de direction', 'management review']],
        ['key' => 'NONCONFORMITY', 'clause' => '10.2', 'fr' => 'Non-conformités et actions correctives', 'en' => 'Nonconformities and corrective actions', 'keywords' => ['non-conformit', 'non conformit', 'nonconformit', 'action corrective', 'actions correctives', 'corrective action']],
    ];

    /**
     * @param list<array{id: int|null, title: string, category: string, status: string, reviewOverdue: bool}> $documents
     *
     * @return array{items: list<array{key: string, clause: string, title: array{fr: string, en: string}, state: string, documents: list<array{id: int|null, title: string, status: string}>}>, summary: array{total: int, approved: int, inProgress: int, reviewOverdue: int, missing: int}}
     */
    public function evaluate(array $documents): array
    {
        $documents = array_values(array_filter($documents, static fn (array $document): bool => 'ARCHIVED' !== $document['status']));
        $items = [];
        $summary = ['total' => count(self::REQUIRED), 'approved' => 0, 'inProgress' => 0, 'reviewOverdue' => 0, 'missing' => 0];
        foreach (self::REQUIRED as $required) {
            $matches = [];
            foreach ($documents as $document) {
                $haystack = mb_strtolower($document['title'].' '.$document['category']);
                foreach ($required['keywords'] as $keyword) {
                    if (str_contains($haystack, $keyword)) {
                        $matches[] = $document;
                        break;
                    }
                }
            }
            $state = $this->state($matches);
            ++$summary[match ($state) {
                'APPROVED' => 'approved',
                'REVIEW_OVERDUE' => 'reviewOverdue',
                'IN_PROGRESS' => 'inProgress',
                default => 'missing',
            }];
            $items[] = [
                'key' => $required['key'],
                'clause' => $required['clause'],
                'title' => ['fr' => $required['fr'], 'en' => $required['en']],
                'state' => $state,
                'documents' => array_map(static fn (array $document): array => ['id' => $document['id'], 'title' => $document['title'], 'status' => $document['status']], array_slice($matches, 0, 5)),
            ];
        }

        return ['items' => $items, 'summary' => $summary];
    }

    /**
     * Le meilleur document l'emporte : un document approuvé et à jour couvre l'exigence, même si une ancienne version
     * brouillon traîne encore.
     *
     * @param list<array{status: string, reviewOverdue: bool}> $matches
     */
    private function state(array $matches): string
    {
        if ([] === $matches) {
            return 'MISSING';
        }
        $approved = array_filter($matches, static fn (array $document): bool => 'APPROVED' === $document['status']);
        if ([] === $approved) {
            return 'IN_PROGRESS';
        }

        return [] === array_filter($approved, static fn (array $document): bool => !$document['reviewOverdue']) ? 'REVIEW_OVERDUE' : 'APPROVED';
    }
}
