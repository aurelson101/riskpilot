<?php

declare(strict_types=1);

namespace App\Controller;

use App\Application\CurrentUser;
use App\Entity\ActionPlan;
use App\Entity\AiSettings;
use App\Entity\Asset;
use App\Entity\ComplianceAssessment;
use App\Entity\ContinuityProcess;
use App\Entity\EmailSettings;
use App\Entity\IsmsDocument;
use App\Entity\PlatformIntegration;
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

    /**
     * Configuration de la plateforme, réservée aux administrateurs. Les étapes facultatives ne bloquent pas la progression :
     * on peut très bien démarrer sans SSO ni IA.
     *
     * @var list<array{key: string, path: string, optional: bool, fr: array{0: string, 1: string}, en: array{0: string, 1: string}}>
     */
    private const SETUP = [
        ['key' => 'MFA', 'path' => '/profile', 'optional' => false, 'fr' => ['Activer l’authentification à deux facteurs', 'Protégez votre compte administrateur avec une application d’authentification.'], 'en' => ['Enable two-factor authentication', 'Protect your administrator account with an authenticator app.']],
        ['key' => 'EMAIL', 'path' => '/administration/email-settings', 'optional' => false, 'fr' => ['Configurer l’envoi d’e-mails', 'Pour les invitations, les relances et les notifications.'], 'en' => ['Configure email sending', 'For invitations, reminders and notifications.']],
        ['key' => 'SSO', 'path' => '/administration/integrations', 'optional' => true, 'fr' => ['Connecter la connexion unique (SSO)', 'Facultatif : OIDC ou SAML avec Entra, Google, Keycloak, Authentik.'], 'en' => ['Connect single sign-on (SSO)', 'Optional: OIDC or SAML with Entra, Google, Keycloak, Authentik.']],
        ['key' => 'AI', 'path' => '/administration/ai-settings', 'optional' => true, 'fr' => ['Activer l’assistant IA', 'Facultatif : choisissez un fournisseur, une clé et une politique de données.'], 'en' => ['Enable the AI assistant', 'Optional: choose a provider, a key and a data policy.']],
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
        /** @var list<array{key: string, group: string, optional: bool, title: string, hint: string, path: string, done: bool, count: int}> $steps */
        $steps = [];
        if ($admin) {
            $setupDone = [
                'MFA' => $actor->isMfaEnabled(),
                'EMAIL' => $this->entityManager->getRepository(EmailSettings::class)->findOneBy(['organization' => $organization])?->isEnabled() ?? false,
                'SSO' => [] !== array_filter($this->entityManager->getRepository(PlatformIntegration::class)->findBy(['organization' => $organization, 'enabled' => true]), static fn (PlatformIntegration $integration): bool => in_array($integration->getType(), ['OIDC', 'SAML'], true)),
                'AI' => $this->entityManager->getRepository(AiSettings::class)->findOneBy(['organization' => $organization])?->isEnabled() ?? false,
            ];
            foreach (self::SETUP as $step) {
                [$title, $hint] = $english ? $step['en'] : $step['fr'];
                $steps[] = ['key' => $step['key'], 'group' => 'SETUP', 'optional' => $step['optional'], 'title' => $title, 'hint' => $hint, 'path' => $step['path'], 'done' => $setupDone[$step['key']], 'count' => (int) $setupDone[$step['key']]];
            }
        }
        foreach (self::STEPS as $step) {
            if (($step['admin'] ?? false) && !$admin) {
                continue;
            }
            $count = $this->entityManager->getRepository($step['entity'])->count(['organization' => $organization]);
            // Le compte administrateur initial est seul : « inviter l'équipe » n'est fait qu'à partir de deux utilisateurs.
            $done = User::class === $step['entity'] ? $count > 1 : $count > 0;
            [$title, $hint] = $english ? $step['en'] : $step['fr'];
            $steps[] = ['key' => $step['key'], 'group' => 'ISMS', 'optional' => false, 'title' => $title, 'hint' => $hint, 'path' => $step['path'], 'done' => $done, 'count' => $count];
        }
        $required = array_values(array_filter($steps, static fn (array $step): bool => !$step['optional']));
        $remaining = array_values(array_filter($required, static fn (array $step): bool => !$step['done']));

        return new JsonResponse(['steps' => $steps, 'done' => count($required) - count($remaining), 'total' => count($required), 'next' => [] === $remaining ? null : $remaining[0]['key']], 200, ['Cache-Control' => 'private, no-store']);
    }
}
