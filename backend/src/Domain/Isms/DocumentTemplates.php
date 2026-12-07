<?php

declare(strict_types=1);

namespace App\Domain\Isms;

/**
 * Modèles de départ pour les informations documentées exigées par ISO/IEC 27001 (une par exigence de {@see MandatoryDocuments}).
 *
 * Textes originaux, volontairement courts : ils donnent la structure et les questions à trancher, pas le contenu. Chaque
 * zone « [À compléter] » doit être remplie, relue puis approuvée par l'organisation. Un modèle n'est pas une preuve de conformité.
 */
final class DocumentTemplates
{
    /** @var array<string, array{category: string, fr: array{title: string, body: string}, en: array{title: string, body: string}}> */
    private const TEMPLATES = [
        'SCOPE' => ['category' => 'Politique',
            'fr' => ['title' => 'Périmètre du SMSI', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Entités, sites et services couverts\n[À compléter : entités juridiques, sites, services, processus métier inclus]\n\n## Exclusions et justification\n[À compléter : ce qui est exclu et pourquoi]\n\n## Interfaces et dépendances\n[À compléter : fournisseurs, clients, systèmes partagés, exigences externes]\n\n## Parties intéressées et exigences\n[À compléter : clients, autorités, direction, collaborateurs et ce qu'ils attendent]"],
            'en' => ['title' => 'ISMS scope', 'body' => "Organization: {organization}\nDate: {date}\n\n## Entities, sites and services covered\n[To complete: legal entities, sites, services, business processes included]\n\n## Exclusions and justification\n[To complete: what is excluded and why]\n\n## Interfaces and dependencies\n[To complete: suppliers, customers, shared systems, external requirements]\n\n## Interested parties and requirements\n[To complete: customers, authorities, management, staff and what they expect]"]],
        'POLICY' => ['category' => 'Politique',
            'fr' => ['title' => 'Politique de sécurité de l’information', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Engagement de la direction\n[À compléter : la direction s'engage à protéger la confidentialité, l'intégrité et la disponibilité de l'information]\n\n## Objectifs généraux\n[À compléter : lien avec la stratégie de l'organisation]\n\n## Principes\n- Les risques sont identifiés, évalués et traités de façon continue.\n- Les accès sont limités au besoin d'en connaître.\n- Les incidents sont déclarés et traités.\n- L'amélioration continue est recherchée.\n\n## Rôles et responsabilités\n[À compléter : responsable de la sécurité, propriétaires de risques, collaborateurs]\n\n## Revue\nCette politique est revue au moins une fois par an et à chaque changement important."],
            'en' => ['title' => 'Information security policy', 'body' => "Organization: {organization}\nDate: {date}\n\n## Management commitment\n[To complete: management commits to protecting the confidentiality, integrity and availability of information]\n\n## General objectives\n[To complete: link with the organization's strategy]\n\n## Principles\n- Risks are identified, assessed and treated continuously.\n- Access is limited to what people need to know.\n- Incidents are reported and handled.\n- Continual improvement is pursued.\n\n## Roles and responsibilities\n[To complete: security lead, risk owners, staff]\n\n## Review\nThis policy is reviewed at least once a year and after any major change."]],
        'OBJECTIVES' => ['category' => 'Politique',
            'fr' => ['title' => 'Objectifs de sécurité de l’information', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Objectifs de l'année\n| Objectif | Indicateur | Cible | Responsable | Échéance |\n| --- | --- | --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] |\n\n## Moyens nécessaires\n[À compléter : budget, personnes, outils]\n\n## Suivi\nLes résultats sont examinés à chaque revue de direction."],
            'en' => ['title' => 'Information security objectives', 'body' => "Organization: {organization}\nDate: {date}\n\n## Objectives for the year\n| Objective | Indicator | Target | Owner | Due date |\n| --- | --- | --- | --- | --- |\n| [To complete] | [To complete] | [To complete] | [To complete] | [To complete] |\n\n## Resources needed\n[To complete: budget, people, tools]\n\n## Follow-up\nResults are reviewed at each management review."]],
        'RISK_METHOD' => ['category' => 'Procédure',
            'fr' => ['title' => 'Méthode d’appréciation des risques', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Critères d'acceptation\n[À compléter : niveau de risque acceptable, qui peut accepter un risque]\n\n## Échelles\nVraisemblance : [À compléter, par exemple 1 à 4]\nImpact : [À compléter, par exemple 1 à 4]\nScore : vraisemblance × impact\n\n## Étapes\n1. Identifier les actifs et leur propriétaire.\n2. Identifier menaces et vulnérabilités.\n3. Évaluer la vraisemblance et l'impact.\n4. Comparer aux critères d'acceptation.\n5. Décider du traitement (réduire, accepter, transférer, éviter).\n\n## Fréquence\nL'appréciation est refaite au moins une fois par an et après tout changement important."],
            'en' => ['title' => 'Risk assessment method', 'body' => "Organization: {organization}\nDate: {date}\n\n## Acceptance criteria\n[To complete: acceptable risk level, who may accept a risk]\n\n## Scales\nLikelihood: [To complete, e.g. 1 to 4]\nImpact: [To complete, e.g. 1 to 4]\nScore: likelihood × impact\n\n## Steps\n1. Identify assets and their owners.\n2. Identify threats and vulnerabilities.\n3. Assess likelihood and impact.\n4. Compare with the acceptance criteria.\n5. Decide the treatment (reduce, accept, transfer, avoid).\n\n## Frequency\nThe assessment is repeated at least once a year and after any major change."]],
        'TREATMENT' => ['category' => 'Procédure',
            'fr' => ['title' => 'Plan de traitement des risques', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Risques à traiter\n| Risque | Décision | Mesures | Responsable | Échéance | Risque résiduel |\n| --- | --- | --- | --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] |\n\n## Acceptation des risques résiduels\n[À compléter : qui valide, comment c'est tracé]\n\n## Suivi\nL'avancement est suivi dans les plans d'action de RiskPilot."],
            'en' => ['title' => 'Risk treatment plan', 'body' => "Organization: {organization}\nDate: {date}\n\n## Risks to treat\n| Risk | Decision | Controls | Owner | Due date | Residual risk |\n| --- | --- | --- | --- | --- | --- |\n| [To complete] | [To complete] | [To complete] | [To complete] | [To complete] | [To complete] |\n\n## Acceptance of residual risks\n[To complete: who approves, how it is recorded]\n\n## Follow-up\nProgress is tracked in the RiskPilot action plans."]],
        'SOA' => ['category' => 'Registre',
            'fr' => ['title' => 'Déclaration d’applicabilité', 'body' => "Organisation : {organization}\nDate : {date}\n\nLa déclaration d'applicabilité liste chaque mesure de l'annexe A, indique si elle est applicable, pourquoi, et si elle est mise en œuvre.\n\n## Où la tenir à jour\nLa version vivante se gère dans Conformité > SoA et contrôles. Ce document en conserve la version approuvée.\n\n## Synthèse\nMesures applicables : [À compléter]\nMesures exclues et justification : [À compléter]\nMesures mises en œuvre : [À compléter]"],
            'en' => ['title' => 'Statement of applicability', 'body' => "Organization: {organization}\nDate: {date}\n\nThe statement of applicability lists every Annex A control, whether it applies, why, and whether it is implemented.\n\n## Where to keep it up to date\nThe live version is managed in Compliance > SoA and controls. This document keeps the approved version.\n\n## Summary\nApplicable controls: [To complete]\nExcluded controls and justification: [To complete]\nImplemented controls: [To complete]"]],
        'COMPETENCE' => ['category' => 'Procédure',
            'fr' => ['title' => 'Plan de formation et de sensibilisation', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Compétences nécessaires\n| Rôle | Compétence attendue | Comment elle est démontrée |\n| --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] |\n\n## Sensibilisation de tous les collaborateurs\n[À compléter : fréquence, supports, test]\n\n## Preuves conservées\n[À compléter : feuilles de présence, attestations, résultats]"],
            'en' => ['title' => 'Training and awareness plan', 'body' => "Organization: {organization}\nDate: {date}\n\n## Competence required\n| Role | Expected competence | How it is demonstrated |\n| --- | --- | --- |\n| [To complete] | [To complete] | [To complete] |\n\n## Awareness for all staff\n[To complete: frequency, material, test]\n\n## Evidence kept\n[To complete: attendance sheets, certificates, results]"]],
        'RISK_RESULTS' => ['category' => 'Registre',
            'fr' => ['title' => 'Registre des risques : résultats de l’appréciation', 'body' => "Organisation : {organization}\nDate : {date}\n\nLe registre vivant se tient dans RiskPilot (menu Risques). Ce document en fige une version à chaque appréciation.\n\n## Date de l'appréciation\n[À compléter]\n\n## Résultats\nRisques critiques : [À compléter]\nRisques élevés : [À compléter]\nRisques acceptés et décideur : [À compléter]\n\n## Participants\n[À compléter]"],
            'en' => ['title' => 'Risk register: assessment results', 'body' => "Organization: {organization}\nDate: {date}\n\nThe live register is kept in RiskPilot (Risks menu). This document freezes a version at each assessment.\n\n## Assessment date\n[To complete]\n\n## Results\nCritical risks: [To complete]\nHigh risks: [To complete]\nAccepted risks and decision maker: [To complete]\n\n## Participants\n[To complete]"]],
        'MONITORING' => ['category' => 'Rapport',
            'fr' => ['title' => 'Tableau de bord et indicateurs de sécurité', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Ce qui est mesuré\n| Indicateur | Méthode de mesure | Fréquence | Résultat | Analyse |\n| --- | --- | --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] |\n\n## Décisions prises\n[À compléter]"],
            'en' => ['title' => 'Security monitoring and indicators', 'body' => "Organization: {organization}\nDate: {date}\n\n## What is measured\n| Indicator | Measurement method | Frequency | Result | Analysis |\n| --- | --- | --- | --- | --- |\n| [To complete] | [To complete] | [To complete] | [To complete] | [To complete] |\n\n## Decisions taken\n[To complete]"]],
        'AUDIT' => ['category' => 'Rapport',
            'fr' => ['title' => 'Programme d’audit interne', 'body' => "Organisation : {organization}\nDate : {date}\n\n## Programme de l'année\n| Domaine audité | Période | Auditeur | Critères |\n| --- | --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] | [À compléter] |\n\n## Indépendance\n[À compléter : comment l'auditeur reste indépendant de l'activité auditée]\n\n## Rapports\nChaque audit donne un rapport avec constats, écarts et actions. Les résultats sont conservés."],
            'en' => ['title' => 'Internal audit programme', 'body' => "Organization: {organization}\nDate: {date}\n\n## Programme for the year\n| Area audited | Period | Auditor | Criteria |\n| --- | --- | --- | --- |\n| [To complete] | [To complete] | [To complete] | [To complete] |\n\n## Independence\n[To complete: how the auditor stays independent of the activity audited]\n\n## Reports\nEach audit produces a report with findings, nonconformities and actions. Results are kept."]],
        'REVIEW' => ['category' => 'Rapport',
            'fr' => ['title' => 'Compte rendu de revue de direction', 'body' => "Organisation : {organization}\nDate : {date}\nParticipants : [À compléter]\n\n## Points examinés\n- Suites des revues précédentes\n- Évolutions du contexte et des exigences\n- Résultats de la surveillance et des audits\n- Non-conformités et actions correctives\n- Retours des parties intéressées\n- Risques et opportunités\n\n## Décisions et actions\n[À compléter : décisions d'amélioration, ressources, changements du SMSI]"],
            'en' => ['title' => 'Management review minutes', 'body' => "Organization: {organization}\nDate: {date}\nParticipants: [To complete]\n\n## Items reviewed\n- Follow-up of previous reviews\n- Changes in context and requirements\n- Monitoring and audit results\n- Nonconformities and corrective actions\n- Feedback from interested parties\n- Risks and opportunities\n\n## Decisions and actions\n[To complete: improvement decisions, resources, ISMS changes]"]],
        'NONCONFORMITY' => ['category' => 'Registre',
            'fr' => ['title' => 'Registre des non-conformités et actions correctives', 'body' => "Organisation : {organization}\nDate : {date}\n\n| Date | Non-conformité | Cause | Action corrective | Responsable | Efficacité vérifiée |\n| --- | --- | --- | --- | --- | --- |\n| [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] | [À compléter] |\n\nLes actions sont suivies dans les plans d'action de RiskPilot."],
            'en' => ['title' => 'Nonconformities and corrective actions register', 'body' => "Organization: {organization}\nDate: {date}\n\n| Date | Nonconformity | Cause | Corrective action | Owner | Effectiveness checked |\n| --- | --- | --- | --- | --- | --- |\n| [To complete] | [To complete] | [To complete] | [To complete] | [To complete] | [To complete] |\n\nActions are tracked in the RiskPilot action plans."]],
    ];

    /** @return list<string> */
    public function keys(): array
    {
        return array_keys(self::TEMPLATES);
    }

    /** @return array{key: string, category: string, title: string, content: string}|null */
    public function render(string $key, string $locale, string $organization, \DateTimeImmutable $date): ?array
    {
        $template = self::TEMPLATES[$key] ?? null;
        if (null === $template) {
            return null;
        }
        $language = 'en' === $locale ? 'en' : 'fr';

        return [
            'key' => $key,
            'category' => $template['category'],
            'title' => $template[$language]['title'],
            'content' => strtr($template[$language]['body'], ['{organization}' => $organization, '{date}' => $date->format('Y-m-d')]),
        ];
    }
}
