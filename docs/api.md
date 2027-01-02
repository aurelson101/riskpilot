# API

## Correspondances multinormes

`GET /api/requirement-mappings` reste isolé par organisation et expose désormais
`direction=SOURCE_TO_TARGET`, `createdBy` (id/nom) et `createdAt`, en complément
des exigences source/cible, de la couverture et de la justification.

`POST /api/requirement-mappings` exige les droits de gestion existants : IDs
entiers positifs, `coveragePercent` entier entre 1 et 100, `inheritEvidence`
booléen JSON et justification textuelle de 2000 caractères maximum (ou null).
Les valeurs par défaut restent couverture 100 et héritage activé.
Une paire/configuration identique retourne l'objet existant en HTTP 200 ; une
nouvelle paire retourne 201. Une paire existante avec une configuration différente
retourne 409 (`MAPPING_CONFLICT`), sans écrasement. Une création concurrente qui
heurte l'unicité retourne aussi 409 plutôt qu'une erreur serveur.

`GET /api/compliance-results/{id}/inherited-evidence` sélectionne les sources en
SQL dans l'organisation et le périmètre exacts de l'évaluation cible, hors
évaluations archivées. Il ne copie aucune preuve, ne change aucun score et ne
réalise pas de partage implicite avec les autres périmètres. Le résultat cible
d'un autre tenant reste inaccessible (404).

L’API REST est servie sous `/api` et sa documentation OpenAPI sous `/docs`. Les réponses d’erreur métier utiliseront un code stable, un message lisible et un objet `errors` pour les violations de validation.

Le point `GET /api/health` permet de vérifier le service sans authentification. Les ressources métier sont protégées par JWT et isolées par organisation.

## Authentification

- `POST /api/auth/login` : échange email/mot de passe contre un JWT de 15 minutes ; répond `202` avec `mfaRequired` lorsqu’un second facteur est requis.
- `GET /api/me` : profil de l’utilisateur courant.
- `PUT /api/me` : modification du prénom, du nom et de l’adresse email du profil courant.
- `PUT /api/me/password` : changement du mot de passe courant.
- `POST /api/me/mfa/setup`, `/enable`, `/disable` : enrôlement et retrait du MFA après confirmation du mot de passe.

## Administration

- `GET|POST /api/users` et `GET|PUT /api/users/{id}`.
- `GET|POST /api/organizations` et `GET|PUT /api/organizations/{id}`.
- `GET /api/audit-logs` : 500 dernières mutations visibles par l’administrateur.
- `GET|PUT /api/settings/email` : configuration SMTP isolée par organisation.
- `POST /api/settings/email/test` : test immédiat vers le destinataire choisi.
- `POST /api/settings/email/oauth/{provider}/authorize` : génère l’URL de consentement Google ou Microsoft avec état anti-CSRF.
- `GET /api/settings/email/oauth/{provider}/callback` : échange le code OAuth, chiffre les jetons et reconnecte l’interface.
- `POST /api/settings/email/oauth/disconnect` : retire les jetons OAuth de l’organisation.

Les endpoints utilisateurs appliquent le tenant de l’utilisateur authentifié au niveau du repository. Une ressource d’une autre organisation est renvoyée comme inexistante.

## Inventaire et contexte de risque

- `GET|POST /api/scopes` et `GET|PUT /api/scopes/{id}` ;
- `GET|POST /api/assets` et `GET|PUT /api/assets/{id}` ;

`GET /api/assets?family=HARDWARE|SOFTWARE|INFORMATION` filtre le registre commun sans dupliquer les actifs. Les écritures portent une propriété `family` explicite.
- `GET|POST /api/threats` et `GET|PUT /api/threats/{id}` ;
- `GET|POST /api/vulnerabilities` et `GET|PUT /api/vulnerabilities/{id}`.

La lecture est ouverte aux utilisateurs authentifiés. Les mutations exigent le rôle Risk Manager ou un rôle supérieur. Les relations vers un parent, un responsable, un périmètre ou un actif sont résolues exclusivement dans l’organisation courante.

## NIS2, TISAX et gouvernance de l'IA

- `GET /api/nis2/overview` : classification de l'entité, incidents avec leurs trois échéances (`EARLY_WARNING`, `NOTIFICATION`, `FINAL_REPORT` ; statuts `DONE`, `PENDING`, `DUE_SOON`, `OVERDUE`, `NOT_APPLICABLE`) et fournisseurs critiques ;
- `PUT /api/nis2/entity` (administrateur) : `type` (`ESSENTIAL`, `IMPORTANT`, `NOT_IN_SCOPE`), `sector`, `authority` ;
- `GET /api/nis2/incidents/{id}/report` : trame de notification au format Markdown ;
- `POST|PUT /api/resilience/incidents` acceptent `category` (`SECURITY`, `AI`, `PRIVACY`, `OTHER`), `significant`, `earlyWarningAt` et `finalReportAt` ; un incident significatif impose la notification réglementaire, le rapport final suppose la notification, et la clôture exige les trois déclarations ;
- `POST|PUT /api/compliance-assessments` acceptent `tisaxLevel` (`AL2`, `AL3`), `tisaxObjectives`, `siteScope` et `participantId` (conservés si absents d'une mise à jour) ; `PUT /api/compliance-results/{id}` accepte `targetMaturity` (0 à 5) ;
- `GET /api/statements-of-applicability/{id}/export.pdf` : déclaration d’applicabilité en PDF (langue du profil, empreinte SHA-256 en en-tête) ;
- `POST /api/requirement-mappings/suggested` : crée, pour l’organisation, les correspondances suggérées entre les packs installés (droits de gestion) ; idempotent, sans héritage de preuve, rationale préfixée « [Suggestion à valider] » ; renvoie `created`, `skipped`, `installedPacks` ;
- `GET /api/compliance-assessments/{id}/tisax` : synthèse par module, écarts bloquants et exigences incomplètes ; `GET …/tisax.xlsx` : export Excel ;
- `GET|POST /api/ai-governance/systems`, `PUT …/systems/{id}` : registre des systèmes d'IA (niveau de risque `MINIMAL`, `LIMITED`, `HIGH`, `PROHIBITED` ; un système interdit ne peut être actif, un système à haut risque actif exige une supervision humaine) ;
- `GET|POST /api/ai-governance/systems/{id}/impact-assessments`, `PUT …/impact-assessments/{id}`, `POST …/submit` et `POST …/approve` (administrateur distinct de l'auteur) ; une évaluation approuvée est immuable ;
- `GET /api/ai-governance/overview` et `GET …/mandatory-documents` ;
- les éléments de pilotage `/api/executive-governance/records` acceptent les types `CONTEXT_ISSUE`, `INTERESTED_PARTY`, `COMPETENCE_RECORD` et `AWARENESS_CAMPAIGN`, et une `MANAGEMENT_REVIEW` n'est approuvée qu'avec les entrées 9.3.2 (`previousActions`, `contextChanges`, `auditResults`, `nonconformities`, `monitoringResults`, `interestedPartyFeedback`, `riskResults`, `improvementOpportunities`).

## DORA, CRA, AI Act et provisioning SCIM

Notifications réglementaires (lecture pour tout utilisateur, écriture pour les gestionnaires de risques et plus) :

- `GET /api/regulatory-incidents?regime=` : dossiers avec leurs échéances. Régimes : `DORA_MAJOR_INCIDENT` (art. 19 : `INITIAL`, `INTERMEDIATE`, `FINAL`), `CRA_VULNERABILITY` et `CRA_INCIDENT` (art. 14 : `EARLY_WARNING`, `NOTIFICATION`, `FINAL`), `AI_ACT_SERIOUS_INCIDENT` (art. 73 : `REPORT`, 15 jours, 10 jours en cas de décès, 2 jours si infraction généralisée ou infrastructure critique) ;
- `POST /api/regulatory-incidents`, `PUT /api/regulatory-incidents/{id}` : `title`, `description`, `awareAt` (ISO 8601 explicite, jamais dans le futur), faits propres au régime (`classifiedAt` DORA, `correctiveAvailableAt` CRA vulnérabilité, `widespread`, `criticalInfrastructure`, `death` AI Act), `completed` (objet étape → date, `null` pour retirer), `status` (`CLOSED` exige toutes les étapes applicables déposées), liens `aiSystemId` ou `productId` de la même organisation ;
- `GET /api/regulatory-incidents/{id}/report` : trame Markdown à adapter au formulaire de l'autorité.

Autres registres :

- `GET|POST /api/cra/products`, `PUT /api/cra/products/{id}` : produits comportant des éléments numériques (catégorie, rôle, statut, mise sur le marché, fin de support, SBOM, contact de divulgation, voie de conformité) et `gaps` de préparation (`SBOM_MISSING`, `SUPPORT_PERIOD_UNDER_FIVE_YEARS`, `THIRD_PARTY_ASSESSMENT_REQUIRED`…) ;
- `GET|POST /api/dora/arrangements`, `PUT /api/dora/arrangements/{id}` : accords de services TIC par prestataire (LEI validé, fonction critique, localisation, sous-traitants, substituabilité, test du plan de sortie) avec `gaps` ; `GET /api/dora/register.csv` exporte le registre en neutralisant les formules ;
- `POST|PUT /api/ai-governance/systems` acceptent `aiActRole`, `annexIiiCategory` (réservé au haut risque), `generalPurpose`, `systemicRisk` (exige un modèle à usage général) et `euRegistrationReference` ; la réponse inclut `aiAct.obligations`, références du pack `ai-act` déduites de la qualification.

SCIM 2.0 (`/api/scim/v2`, clé de service avec la portée `scim:write`, en `Authorization: Bearer` ou `X-RiskPilot-Key`) : `GET /ServiceProviderConfig`, `GET /Users` (filtre `userName eq "…"` uniquement, 100 résultats maximum), `GET|PUT|PATCH|DELETE /Users/{id}`, `POST /Users`. Les comptes créés reçoivent le seul rôle lecteur ; l'adresse email n'est jamais modifiée par SCIM et les rôles ne le sont que par `/Groups` avec la portée `scim:groups` (trois groupes fixes, administration exclue) ; `DELETE` et `active=false` désactivent le compte et révoquent ses sessions ; le dernier administrateur actif ne peut pas être désactivé ; un compte verrouillé par RiskPilot n'est pas réactivé. `externalId` est accepté à la création, au remplacement et au `PATCH` (unique dans l'organisation, 409 sinon) et permet le rattachement SSO sans association manuelle lorsque `linkScimExternalId` est activé ; les écritures SCIM sont journalisées dans l'audit scellé. Le registre DORA porte aussi droit applicable, préavis de résiliation et dernier audit du prestataire (`governingLaw`, `terminationNoticeDays`, `lastAuditedAt`) ; un signalement CRA de vulnérabilité peut être rattaché à une vulnérabilité (`vulnerabilityId`) et `GET /api/regulatory-incidents/vulnerability-coverage` liste les vulnérabilités ouvertes élevées ou critiques sans signalement. SAML : `GET /api/auth/sso/{id}/start` (OIDC ou SAML), `POST /api/auth/sso/saml/{id}/acs`, `GET /api/auth/sso/saml/{id}/metadata`, `GET /api/auth/sso/saml/{id}/sls` (déconnexion unique). `app:regulatory:remind-deadlines` (planifiée avec les autres rappels) notifie chaque jour les responsables des dossiers dont une échéance approche ou est dépassée. `php bin/console app:ai:evaluate <organisation> --yes` note le copilote IA sur 18 questions françaises et anglaises (dont DORA, CRA et incidents AI Act) (langue, notions attendues, garde-fous) et échoue sous `--min-score`.

## Simulation de traitement des risques

`POST /api/risk-simulation` (`{"excludedActionIds": [11]}`) projette le score et le niveau de chaque risque actif si les actions ouvertes liées (statut hors terminé et annulé) sont menées à bien. La réduction de chaque action est celle que son responsable a déclarée (« réduction attendue », en points de score, de 0 à 25), le score ne descend jamais sous 1 et la cible est le risque résiduel. La réponse donne, par risque, l'avant, l'après, la cible, l'écart restant, le coût des actions retenues et ses actions (avec leur état retenu ou non), puis une synthèse : niveaux avant, après et cible, points gagnés, coût et coût par point gagné, risques élevés ou critiques sans action, risques qui n'atteignent pas leur cible. Les actions listées dans `excludedActionIds` sont écartées du scénario (« et si on ne faisait pas celle-ci ? ») ; l'appel est en lecture seule. C'est une projection de pilotage fondée sur des estimations, pas une mesure. Le copilote en reçoit une synthèse (compteurs en mode minimal, cinq risques hors cible nommés en mode contextuel).

## Exports

`GET /api/exports/{risks|actions}.{csv|xlsx|pdf}`, `/api/exports/compliance/{id}.{csv|xlsx|pdf}`, `/api/exports/registers/{assets|controls|continuity|continuity-exercises|incidents|third-parties|ai-systems|isms-documents|audit-findings|risk-simulation}.{csv|xlsx|pdf}` (registres complets, cellules lisibles : jamais de JSON brut ; `?ids=1,2` limite les documents du SMSI à une sélection, `?excluded=3,4` retire des actions de la simulation avant / après) et `/api/exports/workbook.xlsx` (classeur multi-feuilles : risques, actions, tous les registres et, avec `?assessment=ID`, conformité) et `/api/audit-logs/export.{csv|xlsx|pdf}` (preuve d'audit avec verdict d'intégrité de la chaîne). Tous les CSV passent par un exporteur unique (UTF-8 avec BOM, `;`, CRLF, nombres et dates conservés, injection de formules neutralisée). Les classeurs Excel contiennent de vraies cellules date et une feuille « Informations » ; les PDF d'export ouvrent sur un tableau de synthèse. Chaque téléchargement (réponse en pièce jointe) est inscrit dans l'audit scellé (action `EXPORT` : chemin, fichier, taille) et limité à 20 par minute et par utilisateur (HTTP 429, `Retry-After`) ; les exports ne comptent pas comme activité dans le rapport annuel.

## Bibliothèque de scénarios de risque

`GET /api/risk-scenario-library` (tout utilisateur authentifié) renvoie `families` et
`scenarios` : clé stable, titre, description, famille, menace type, impacts `dicp`
(`availability`, `integrity`, `confidentiality`, `proof`, de 0 à 4), vulnérabilités
habituelles, références de mesures ISO/IEC 27001:2022 à envisager et cotation indicative
(`likelihood`, `impact`, de 1 à 5). Le contenu est commun à toutes les organisations et en
lecture seule ; la création d'un risque passe par `POST /api/risks`.

## Copilote IA et brouillon de risque

`PUT /api/settings/ai` n'accepte que les fournisseurs `MISTRAL`, `OPENAI`, `GEMINI` et
`ANTHROPIC` (API Messages), sur leur URL officielle, et uniquement les modèles de la liste blanche
serveur (`AiSettingsController::MODELS`, renvoyée dans le champ `models`). Il
accepte aussi `monthlyTokenBudget`, `dailyCallLimit` et `acknowledgeTerms` ;
l'activation exige l'acquittement préalable de l'avis d'usage IA.
`GET /api/settings/ai/usage` (administrateur) renvoie la consommation du mois.

- Le copilote reçoit, selon la politique de données, une synthèse des notifications DORA/CRA/AI Act, systèmes d'IA, produits CRA et accords TIC DORA (compteurs en mode minimal, quelques échéances nommées en mode contextuel, jamais de texte libre) ;
- `AI_SELF_HOSTED_ENDPOINTS` (JSON, ex. `["http://ollama:11434/v1"]`) déclare les points d'accès auto-hébergés compatibles « chat completions » (Ollama, vLLM, LiteLLM, LocalAI…) que les administrateurs d'organisation peuvent choisir avec le fournisseur `SELF_HOSTED` ; seul le choix dans cette liste est accepté, la clé est facultative et n'est jamais reprise d'un autre fournisseur ;
- `GET /api/copilot/context` expose l'état et les capacités du copilote sans secret ;
- `POST /api/copilot` répond à une question après consentement explicite. Le mode `ASSIST` conseille sans action ; le mode `PILOT` reçoit le chemin courant et peut proposer jusqu'à trois actions applicatives strictement inscrites sur liste blanche ;
- `POST /api/copilot/grc-brief` produit une synthèse multinorme et jusqu’à cinq priorités à partir des résultats de conformité actifs du tenant ;
- `POST /api/copilot/risk-draft` transforme une demande de 10 à 2 000 caractères en proposition de risque structurée ;
- `POST /api/copilot/compliance-action-draft` propose une action corrective liée à un résultat de conformité ;
- `GET /api/copilot/compliance-catalog` liste les résultats actionnables (gestionnaire des risques) ;
- `POST /api/copilot/interactions/{id}/decision` enregistre la décision humaine (`ACCEPTED`, `EDITED`, `REJECTED`) sur un brouillon et relie le risque (`RISK`) ou l'action (`ACTION`) créé.

Les appels de chat et de pilotage exigent un rôle capable d'agir ; un lecteur reçoit
`403 AI_ROLE_REQUIRED`. Les refus de quota renvoient `429` avec `AI_RATE_LIMIT`,
`AI_DAILY_LIMIT` ou `AI_BUDGET_EXCEEDED`. Chaque réponse contient `interactionId`
et, pour le chat, une `signature` serveur à renvoyer avec le tour assistant dans
`history` : un tour assistant sans signature valide est ignoré.

Dans l'interface, l'action `OPEN_RISK_DRAFT` réutilise automatiquement la
demande pilotée pour appeler `POST /api/copilot/risk-draft` et préremplir le
formulaire. Elle ne déclenche jamais `POST /api/risks`, qui reste réservé à la
confirmation explicite du brouillon par un utilisateur autorisé.

La génération de risque exige `ROLE_RISK_MANAGER`, consomme le quota partagé du
copilote et transmet uniquement la demande ainsi que les noms et identifiants
des périmètres, actifs et menaces visibles dans le tenant. La réponse contient
`title`, `description`, `scopeId`, `assetId`, `threatId`, `likelihood`, `impact`
et `rationale`. Les relations et les notes sont revalidées côté serveur. Cette
route n'écrit aucune entité (`automaticWrite: false`) ; l'interface affiche un
brouillon modifiable, puis appelle séparément `POST /api/risks` après relecture
et confirmation humaine. Le texte du prompt n'est pas conservé dans l'audit.

En mode `PILOT`, la réponse ajoute `mode` et `actions`. Les actions autorisées
sont la navigation interne et l'ouverture des assistants de risque, d'action de
conformité ou de document ISMS. Le serveur revalide chaque type, chemin et rôle :
une URL externe, une capacité inventée ou une action interdite est supprimée.
Le fournisseur ne reçoit aucun jeton applicatif et ne peut appeler directement
une API métier. La langue de réponse est celle du profil (`fr` ou `en`).

La synthèse GRC exige `ROLE_RISK_MANAGER`, un consentement explicite et partage
uniquement les agrégats et, au maximum, les 120 écarts non archivés les plus
récents avec noms de référentiels, références, titres et statuts. Le serveur
calcule `coverage`, refuse les identifiants absents,
étrangers, conformes ou dupliqués dans les priorités IA, limite celles-ci à cinq
et retourne toujours `automaticWrite: false`. L’objectif facultatif est limité à
1 000 caractères et expurgé du journal d’audit.

## Plans d’action et notifications

- `GET|POST /api/actions` et `GET|PUT /api/actions/{id}` ;
- `GET|POST /api/actions/{id}/comments` ;
- `GET /api/notifications` et `PUT /api/notifications/{id}/read`.

Les actions et toutes leurs relations sont limitées au tenant courant. Les notifications ne sont visibles que par leur destinataire.

## Pilotage opérationnel P1

- `GET /api/operations/my-tasks` : tâches personnelles consolidées depuis les tâches opérationnelles, plans d’action et évaluations de conformité ;
- `GET|POST /api/operations/records` : liste ou création d’un objet opérationnel, filtrable par `type` ; les types gérés par le système ne peuvent pas être créés par cette route générique ;
- `PUT /api/operations/records/{id}` : modification tenant-scoped d’un objet, sauf les instantanés et autres objets système immuables ;
- `GET /api/operations/compliance-trajectory` : trajectoires calculées vers la date cible.

Les types disponibles sont `TASK`, `RESPONSIBILITY_RULE`, `COMPLIANCE_PROGRAM`, `QUESTIONNAIRE_TEMPLATE`, `QUESTIONNAIRE_CAMPAIGN` et `REFERENCE_PACK`. Les écritures exigent au minimum `ROLE_RISK_MANAGER`. Les règles, modèles, campagnes et packs conservent leur configuration versionnée dans `details`; un pack doit référencer sa source, sa licence et sa version sans reproduire le texte protégé d’une norme.

## Rapports annuels

- `GET /api/annual-reports/years` liste les années connues et les instantanés conservés ;
- `GET /api/annual-reports/{year}` produit la vue annuelle courante depuis le journal d’audit du tenant ;
- `GET|PUT /api/annual-reports/{year}/maturity` consulte ou met à jour l'évaluation annuelle de maturité cyber sur dix services, de 0 à 5 par pas de 0,5 ;
- `POST /api/annual-reports/{year}/generate` crée une nouvelle version immuable (`ROLE_RISK_MANAGER` minimum) ;
- `GET /api/annual-reports/saved/{id}/export?format=json|pdf` exporte un instantané reproductible en JSON ou en PDF gouverné.
- `GET /api/dashboard/export` génère le rapport exécutif gouverné au format PDF dans la langue du profil.

La classification agrège les changements par mois, domaine, action et contributeur. Le journal complet des activités mutantes de la période est inclus, sans exposer les anciennes/nouvelles valeurs ni les données techniques du client.

Le radar de maturité est indépendant du volume d'activité. Un domaine est explicitement évalué ou non évalué ; toute note évaluée, y compris 0, exige une justification. Les scores inférieurs ou égaux à 2 sont signalés comme faiblesses prioritaires et les domaines non évalués sont exclus de la moyenne. La mise à jour exige `ROLE_RISK_MANAGER`, tandis que la lecture suit les droits du rapport annuel. L'instantané annuel incorpore l'évaluation en vigueur afin de conserver la situation observée au moment de la génération. Les instantanés `ANNUAL_REPORT` ne sont ni créables ni modifiables par les endpoints opérationnels génériques.

Le scheduler exécute `app:continuity:remind-exercises` (PCA/PRA : exercice en retard ou de plus d'un an, RTO/RPO non tenu, fournisseur critique sans plan de sortie ou au contrat échu ; une relance par semaine et par processus) et `app:operations:remind`. Une tâche active attribuée et arrivée dans sa fenêtre de rappel produit au plus une relance par jour via la file transactionnelle de notifications.

## Décision et différenciation P2

Les objets `SECURITY_PROJECT`, `SAVED_VIEW`, `REPORT_TEMPLATE`, `REPORT_RUN`,
`CONNECTOR_SYNC` et `TPRM_PROGRAM` utilisent les endpoints tenant-scoped du
pilotage opérationnel. Les traitements spécialisés sont exposés sous
`/api/decision` :

- `POST /api/decision/projects/{id}/transition` : workflow Security by Design avec transitions contrôlées, validation tenant des actifs, risques et actions, puis portes d'avis et de mise en production ;
- `POST /api/decision/financial-scenarios/{id}/simulate` : simulation déterministe de 1 000 observations, percentiles, intervalle à 90 % et sensibilité, uniquement après approbation finance ;
- `GET /api/decision/views/{id}/snapshot` : exécution d'une vue enregistrée personnelle ou partagée sans copie des données sources ;
- `GET /api/decision/platform-vision` : consolidation multi-organisations réservée au super-administrateur ;
- `POST /api/decision/reports/{id}/run` et `GET /api/decision/reports/{runId}/export?format=json|pdf` : instantané reproductible d'un modèle versionné et export JSON ou PDF gouverné ;
- `POST /api/decision/connectors/{id}/reconcile` : rapprochement Jira ou ServiceNow idempotent, journalisé et exécutable en simulation ;
- `GET /api/decision/tprm/portfolio` : segmentation légère, standard ou approfondie, cyberscores, réévaluations, échéances contractuelles, dépendances et plans de sortie.

Les connecteurs se configurent avec `type=CONNECTOR` dans `/api/v1/integrations`.
Ils exigent une URL HTTPS, un sens de synchronisation, une stratégie de conflit
et la propriété explicite des champs. Le secret généré n'est retourné qu'à la
création ; seules son empreinte et son préfixe sont conservés.

## Expérimentations contrôlées P3

- `GET|PUT /api/experiments/settings` : activation complète par tenant et liste
  blanche des usages de l'assistant ; l'écriture est réservée aux administrateurs ;
- `GET|POST /api/experiments/assistant/proposals` : historique et génération
  déterministe de propositions sourcées ; la liste accepte `page` et `limit`
  (maximum 100) et retourne `total` et `pages` ;
- `POST /api/experiments/assistant/proposals/{id}/validate` : approbation ou
  rejet humain avec commentaire obligatoire ;
- `GET /api/experiments/assistant/evaluation` : couverture des sources, taux de
  rejet humain et compteur de décisions automatiques, toujours égal à zéro ;
- `GET|POST /api/experiments/library` : recherche paginée et création d'une
  ressource interne ;
- `POST /api/experiments/library/{id}/revisions` : nouvelle version liée sans
  modifier la version précédente ;
- `POST /api/experiments/library/{id}/submit|approve|retire` : workflow avec
  approbateur différent du propriétaire ;
- `GET /api/experiments/library/export` : export JSON des versions approuvées.
- `POST /api/experiments/library/import` : validation puis import atomique d'un
  lot JSON versionné de 100 éléments maximum. Sans `commit: true`, l'endpoint
  effectue uniquement une prévisualisation ligne par ligne. Toute ligne invalide
  bloque le lot ; une clé existante ou une dépendance non approuvée est refusée.

Les propositions possibles sont les mappings exigence-contrôle, résumés
d'écarts, brouillons de rapports et propositions de questions. Chaque réponse
contient ses sources visibles et `appliedAutomatically=false`. Elle ne modifie
jamais un risque, un contrôle, une évaluation ou une décision. La bibliothèque
accepte scénarios, actifs, menaces, vulnérabilités, contrôles, questionnaires et
modèles de rapports, avec clé stable, version, propriétaire, source, licence,
dépendances et chaîne de remplacement.

Les écritures P3 sont journalisées par le subscriber d'audit commun. Les
imports, exports, listes et transitions appliquent tous l'organisation de
l'utilisateur authentifié ; aucune organisation ne peut être fournie dans le
payload.

## Analyses et capitalisation

Le préfixe `/api/analysis-workspace` expose les améliorations structurelles 17 à
31 : analyses versionnées (`GET|POST /analyses`), révisions, contrôle qualité,
approbation indépendante, comparaison de baselines, artefacts gouvernés,
prévisualisation d'import et métriques agrégées. Les artefacts typés représentent
les étapes de méthode, preuves, efficacité des contrôles, simulations avant/après,
options de roadmap, ACL, activité métier, imports, mises à jour de bibliothèque,
niveaux fournisseurs et métriques produit. Toutes les recherches sont paginées
et tenant-scoped ; aucun payload ne choisit l'organisation.

## Conformité

- `GET|POST /api/frameworks` et `GET|PUT /api/frameworks/{id}` ;
- `GET|POST /api/frameworks/{id}/requirements` et `PUT /api/requirements/{id}` ;

Les packs RGPD, NIS2, ISO/IEC 27001:2022 (126 exigences : clauses et 93 mesures),
ISO/IEC 42001:2023 (73 exigences : clauses et 38 mesures), TISAX / VDA ISA 6
(structure des chapitres) et EBIOS Risk Manager peuvent être installés avec
`php bin/console app:compliance:install-starter-packs`. La commande est
idempotente : elle crée les référentiels absents et ajoute à ceux déjà installés
les exigences manquantes, identifiées par leur référence, sans modifier les
existantes. Les données sont dans `backend/src/Domain/Compliance/Catalog/`. Sources de référence :
[RGPD 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj),
[directive NIS2 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj),
[guide EBIOS Risk Manager](https://www.ssi.gouv.fr/guide/la-methode-ebios-risk-manager-le-guide/)

## Ateliers EBIOS RM et RBAC

`GET /api/v1/ebios/analyses` retourne les analyses EBIOS visibles et l'état de
leurs cinq ateliers. `GET|PUT /api/v1/ebios/analyses/{id}/workshops/{1..5}` lit
ou enregistre le contenu structuré d'un atelier. La route
`POST .../validate` contrôle les champs requis, l'ordre des ateliers et la
séparation rédacteur/validateur.

`GET /api/settings/rbac` retourne le catalogue des permissions et leur matrice
effective. `PUT /api/settings/rbac` remplace les surcharges de l'organisation ;
la route est réservée aux administrateurs et refuse toute permission inconnue.
et [ISO/IEC 27001:2022](https://www.iso.org/standard/27001). Le pack ISO ne
reproduit pas le texte protégé et ne remplace pas une licence.
- `GET|POST /api/compliance-assessments` et `GET|PUT /api/compliance-assessments/{id}` ;
- `GET /api/compliance-assessments/{id}/results` et `PUT /api/compliance-results/{id}`.

Les référentiels sont partagés, tandis que les évaluations, résultats et actions correctives sont systématiquement résolus dans l’organisation courante.

## Tableau de bord et exports

- `GET /api/dashboard` : indicateurs consolidés, niveaux de risque, actions à échéance, principaux risques et conformité par référentiel ;

## Indicateurs versionnés

- `GET|POST /api/v1/indicators` : liste et création des définitions KPI/KRI de l’organisation ;
- `GET /api/v1/indicators/{id}/values?limit=100` : historique antéchronologique ;
- `POST /api/v1/indicators/{id}/values` : enregistrement d’une mesure.
- `POST /api/v1/indicators/{id}/values/batch` : import de 1 000 mesures maximum avec résultat ligne par ligne ;
- `GET /api/v1/indicators/{id}/values/export` : export CSV chronologique.

Les administrateurs définissent les colonnes personnalisées du plan d’action avec `GET|POST /api/action-custom-fields`. Les types acceptés sont `TEXT`, `NUMBER`, `DATE`, `BOOLEAN`, `SELECT` et `URL`.

Une mesure exige `value`, `measuredAt` au format ISO 8601 et `idempotencyKey`. Une nouvelle soumission de la même clé pour le même indicateur retourne la mesure existante sans doublon. Les champs optionnels sont `period`, `comment`, `evidence` (URL) et `source`.

```json
{
  "value": 98.75,
  "measuredAt": "2026-07-26T10:00:00+02:00",
  "period": "2026-07",
  "source": "SIEM",
  "idempotencyKey": "siem-availability-2026-07"
}
```
- `GET /api/exports/risks.csv|xlsx` : registre des risques ;
- `GET /api/exports/actions.csv|xlsx` : plans d’action, y compris les actions sans risque lié et leurs champs GRC ;
- `GET /api/exports/compliance/{id}.csv|xlsx` : résultats d’une évaluation.

Les exports sont encodés en UTF-8 avec séparateur point-virgule. Ils neutralisent les cellules susceptibles d’être interprétées comme des formules par un tableur et appliquent les mêmes contrôles JWT et tenant que les écrans.

Les noms de fichiers incluent l’organisation et la date d’extraction. Les exports CSV conservent un format brut interopérable. Les classeurs Excel utilisent un titre et une identité d’organisation, un en-tête contrasté, des lignes alternées, des largeurs adaptées, le gel des trois premières lignes et les filtres automatiques. Les deux formats neutralisent les cellules commençant par un marqueur de formule.

Les exports PDF gouvernés (annuel, décision et exécutif) sont générés côté serveur. Ils indiquent leur classification, leur identifiant documentaire et exposent leur empreinte via `Digest`, `ETag` et `X-RiskPilot-Document-SHA256`. Un instantané annuel ou décisionnel inchangé produit un fichier PDF identique octet par octet.

## Résilience et continuité

- `GET|POST /api/resilience/incidents` et `PUT|DELETE /api/resilience/incidents/{id}` : cycle complet des incidents ;
- `POST /api/resilience/incidents/{id}/timeline` : événement horodaté et nominatif ;
- `GET|POST /api/resilience/continuity-processes` et `PUT|DELETE /api/resilience/continuity-processes/{id}` : BIA, objectifs et PCA/PRA ;
- `POST /api/resilience/continuity-processes/{id}/exercises` : exercice, participants, résultat, écarts et améliorations.

Les relations reçues lors de la qualification d’un incident sont toutes résolues dans le tenant courant. Une clôture exige une date de notification lorsqu’une notification réglementaire est requise, et un BIA refuse un RTO supérieur au MTPD.

## Vie privée et obligations

- `GET|POST /api/regulatory-records` et `PUT|DELETE /api/regulatory-records/{id}` ;
- `POST /api/regulatory-records/{id}/approve` : approbation indépendante d’une dérogation par un administrateur.

Les schémas obligatoires varient selon le type : traitement RGPD, AIPD, violation de données, obligation ou dérogation. Les dérogations doivent expirer et ne peuvent pas être approuvées par leur responsable. L’approbation s’obtient uniquement par `/approve` : tout `PUT` l’efface, et un `PUT` demandant le statut `APPROVED` sur une dérogation est refusé (422). Aucun rédacteur (création ou modification) ne peut approuver la dérogation, même après avoir désigné un autre responsable ; les fiches antérieures au suivi des rédacteurs ne sont protégées que par le contrôle sur le responsable.

## Documents ISMS

- `GET|POST /api/isms-documents` : registre visible et création ;
- `GET /api/onboarding` : parcours de mise en route. Dix étapes de mise en place du SMSI (équipe, périmètre, actifs, mesures, risques, conformité, fournisseurs, continuité, documents, actions) et, pour les administrateurs, quatre étapes de configuration de la plateforme (double authentification, e-mail, SSO et IA facultatifs). L'état est déduit de la configuration réelle, la progression ne compte que les étapes obligatoires, et l'étape suivante est conseillée ;
- `POST /api/isms-documents/bulk` : action groupée sur 200 documents au plus (`{"ids": [1, 2], "action": "ARCHIVE|CATEGORY|CLASSIFICATION|OWNER|REVIEW", "value": …}`). Chaque document est contrôlé séparément : changer la catégorie ou envoyer un brouillon en revue (`REVIEW`, brouillons seulement) demande le droit d'édition, le reste le droit de gestion. La réponse liste ce qui a été mis à jour et ce qui a été ignoré (`NOT_FOUND`, `FORBIDDEN`, `UNCHANGED`, `NOT_DRAFT`) sans bloquer les autres ; chaque changement laisse une version dans l'historique et l'archivage révoque les partages ;
- `GET /api/isms-documents/templates` et `POST /api/isms-documents/from-template` (`{"key": "POLICY"}`) : douze modèles de départ, un par information documentée exigée par ISO/IEC 27001, dans la langue de l'utilisateur ; l'appel crée un brouillon prérempli (organisation, date, zones « À compléter »), refusé avec 409 et l'identifiant du document existant si le titre existe déjà ;
- `GET /api/isms-documents/mandatory` : informations documentées exigées par ISO/IEC 27001 (chapitres 4.3 à 10.2) rapprochées des documents par titre et catégorie : couvert (approuvé et à jour), en cours, revue en retard ou manquant ;
- `GET /api/isms-documents/collaborators` : utilisateurs actifs sélectionnables comme propriétaire ou ACL ;
- `GET|PUT|DELETE /api/isms-documents/{id}` : détail, nouvelle version et suppression ;
- `POST|GET|DELETE /api/isms-documents/{id}/file` : ajout, téléchargement et retrait d’un fichier Word ;
- `POST /api/isms-documents/{id}/approve` : approbation nominative avec date obligatoire de prochaine revue (refusée pour un document archivé) ; le corps doit contenir `version`, la `currentVersion` examinée : `422` si absente, `409 VERSION_CHANGED` si le document a changé depuis ; une écriture concurrente sur le même document est aussi refusée par `409` ; le scheduler exécute `app:isms:remind-reviews` (une relance par semaine et par document dont la revue est en retard ou due sous 30 jours) ;
- `POST /api/isms-documents/{id}/versions/{versionId}/restore` : restauration sous forme d’une nouvelle version ;
- `POST /api/isms-documents/{id}/acl` et `DELETE /api/isms-documents/{id}/acl/{aclId}` : ACL nominatives ;
- `POST /api/isms-documents/{id}/shares` et `DELETE /api/isms-documents/{id}/shares/{shareId}` : création et révocation d’un partage ;
- `GET|POST /api/public/documents/{token}` : ouverture publique, avec mot de passe en `POST` lorsque requis.
- `GET|POST /api/public/documents/{token}/file` : téléchargement du fichier Word partagé, avec mot de passe en `POST` lorsque requis.

La liste et les accès directs sont filtrés par organisation. Une visibilité `RESTRICTED` limite la lecture au propriétaire, aux administrateurs et aux ACL. `EDIT` permet de produire une version et de soumettre à revue ; `MANAGE` permet d’approuver, d’archiver et de gérer ACL, propriétaire et partages. Le jeton public n’est retourné qu’une fois.
