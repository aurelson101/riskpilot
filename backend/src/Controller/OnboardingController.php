<?php

declare(strict_types=1);

namespace App\Controller;

use App\Application\CurrentUser;
use App\Entity\ActionPlan;
use App\Entity\Asset;
use App\Entity\ComplianceAssessment;
use App\Entity\ContinuityProcess;
use App\Entity\IsmsDocument;
use App\Entity\RiskScenario;
use App\Entity\Scope;
use App\Entity\SecurityControl;
use App\Entity\ThirdParty;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Parcours de mise en route : les étapes à franchir pour disposer d'un SMSI utilisable, dans l'ordre conseillé, avec ce qui est
 * déjà fait. Rien n'est stocké : l'état se déduit de ce qui existe, donc il reste juste même si on travaille dans le désordre.
 */
final readonly class OnboardingController
{
    /** @var list<array{key: string, entity: class-string, path: string, fr: array{0: string, 1: string}, en: array{0: string, 1: string}, admin?: bool}> */
    private const STEPS = [
        ['key' => 'TEAM', 'entity' => User::class, 'path' => '/administration/users', 'admin' => true, 'fr' => ['Inviter votre équipe', 'Ajoutez les personnes qui piloteront les risques et la conformité.'], 'en' => ['Invite your team', 'Add the people who will manage risks and compliance.']],
        ['key' => 'SCOPE', 'entity' => Scope::class, 'path' => '/scopes', 'fr' => ['Définir le périmètre', 'Quels services, sites ou entités entrent dans votre SMSI ?'], 'en' => ['Define the scope', 'Which services, sites or entities are part of your ISMS?']],
        ['key' => 'ASSETS', 'entity' => Asset::class, 'path' => '/assets', 'fr' => ['Recenser les actifs', 'Applications, données, équipements : ce que vous devez protéger.'], 'en' => ['List your assets', 'Applications, data, equipment: what you have to protect.']],
        ['key' => 'CONTROLS', 'entity' => SecurityControl::class, 'path' => '/security-controls', 'fr' => ['Décrire les mesures de sécurité', 'Les protections déjà en place et leur niveau de mise en œuvre.'], 'en' => ['Describe security controls', 'Protections already in place and how well they are implemented.']],
        ['key' => 'RISKS', 'entity' => RiskScenario::class, 'path' => '/risks', 'fr' => ['Identifier les risques', 'Partez de la bibliothèque de scénarios, puis adaptez-les.'], 'en' => ['Identify risks', 'Start from the scenario library, then adapt.']],
        ['key' => 'COMPLIANCE', 'entity' => ComplianceAssessment::class, 'path' => '/compliance', 'fr' => ['Évaluer la conformité', 'NIS2, ISO 27001, RGPD, DORA… : choisissez un référentiel et évaluez-le.'], 'en' => ['Assess compliance', 'NIS2, ISO 27001, GDPR, DORA…: pick a framework and assess it.']],
        ['key' => 'SUPPLIERS', 'entity' => ThirdParty::class, 'path' => '/third-parties', 'fr' => ['Recenser les fournisseurs', 'Les tiers critiques, leur contrat et leur plan de sortie.'], 'en' => ['List your suppliers', 'Critical third parties, their contract and exit plan.']],
        ['key' => 'CONTINUITY', 'entity' => ContinuityProcess::class, 'path' => '/continuity', 'fr' => ['Préparer la continuité (PCA / PRA)', 'Processus vitaux, objectifs RTO / RPO, plans et exercices.'], 'en' => ['Prepare continuity (BCP / DRP)', 'Vital processes, RTO / RPO objectives, plans and exercises.']],
        ['key' => 'DOCUMENTS', 'entity' => IsmsDocument::class, 'path' => '/isms-documents', 'fr' => ['Rédiger les documents du SMSI', 'Politique, procédures, déclaration d’applicabilité.'], 'en' => ['Write ISMS documents', 'Policy, procedures, statement of applicability.']],
        ['key' => 'ACTIONS', 'entity' => ActionPlan::class, 'path' => '/actions', 'fr' => ['Planifier les actions', 'Transformez les écarts et les risques en actions suivies.'], 'en' => ['Plan actions', 'Turn gaps and risks into tracked actions.']],
    ];

    public function __construct(private CurrentUser $currentUser, private EntityManagerInterface $entityManager)
    {
    }

    #[Route('/api/onboarding', methods: ['GET'])]
    public function __invoke(): JsonResponse
    {
        $actor = $this->currentUser->get();
        $organization = $actor->getOrganization();
        $admin = in_array(User::ROLE_ADMIN, $actor->getRoles(), true) || in_array(User::ROLE_SUPER_ADMIN, $actor->getRoles(), true);
        $english = 'en' === $actor->getLocale();
        /** @var list<array{key: string, title: string, hint: string, path: string, done: bool, count: int}> $steps */
        $steps = [];
        foreach (self::STEPS as $step) {
            if (($step['admin'] ?? false) && !$admin) {
                continue;
            }
            $count = $this->entityManager->getRepository($step['entity'])->count(['organization' => $organization]);
            // Le compte administrateur initial est seul : « inviter l'équipe » n'est fait qu'à partir de deux utilisateurs.
            $done = User::class === $step['entity'] ? $count > 1 : $count > 0;
            [$title, $hint] = $english ? $step['en'] : $step['fr'];
            $steps[] = ['key' => $step['key'], 'title' => $title, 'hint' => $hint, 'path' => $step['path'], 'done' => $done, 'count' => $count];
        }
        $remaining = array_values(array_filter($steps, static fn (array $step): bool => !$step['done']));

        return new JsonResponse(['steps' => $steps, 'done' => count($steps) - count($remaining), 'total' => count($steps), 'next' => [] === $remaining ? null : $remaining[0]['key']], 200, ['Cache-Control' => 'private, no-store']);
    }
}
