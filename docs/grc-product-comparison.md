# RiskPilot : comparaison et écarts GRC

Vérification documentaire du 2 octobre 2026. Sources publiques consultées et
lecture ciblée du code ; aucun accès aux consoles privées des produits comparés.
« Présent » signifie repéré dans le code, pas testé en production dans cette passe.
Les fonctionnalités commerciales peuvent dépendre de l'édition et du contrat.

Complément du 4 octobre 2026 : la gestion guidée des correspondances multinormes
est ajoutée dans Conformité → SoA & contrôles. Les exigences et référentiels
doivent être actifs pour créer un lien ; la proposition de preuves réutilisables
reste désactivée par défaut et nécessite un choix explicite. Ce lot n'ajoute ni
rapprochement automatique ni validation indépendante de la relation.

Complément du 1er novembre 2026 : packs ISO 27001 (93 mesures), ISO 42001 (38
mesures) et NIS2 détaillé, calendrier de notification NIS2 avec classification de
l'entité, évaluations TISAX AL2/AL3 avec maturité cible et export, registre des
systèmes d'IA avec évaluations d'impact, gestion gouvernée de l'IA du copilote
(journal des interactions, budgets, supervision humaine) et revue de direction
structurée, export PDF de la déclaration d'applicabilité et correspondances
multinormes suggérées. Limites restantes : le pack TISAX contient 58 questions de
contrôle reformulées dont la numérotation et les critères de maturité détaillés
sont à confirmer avec l'import CSV du catalogue VDA ISA officiel ; les
correspondances suggérées (27001 vers 42001, NIS2 et TISAX) sont des propositions
à valider, sans héritage de preuve, et aucune ne couvre la protection des
prototypes ; la validation des modèles de notification par autorité nationale reste
à faire ; ces fonctions n'ont pas fait l'objet d'une certification ou d'un audit
externe.

Complément du 21 novembre 2026 : trois packs réglementaires européens sont
ajoutés (`ai-act`, `dora`, `cra`) avec identifiants officiels et intitulés
reformulés, soit le règlement sur l'IA 2024/1689 (53 exigences), DORA 2022/2554
(31) et le Cyber Resilience Act 2024/2847 (40), ainsi que 105 correspondances
suggérées (ISO 42001 vers AI Act, ISO 27001 vers DORA et CRA). S'y ajoutent :
la qualification AI Act des systèmes d'IA (rôle, annexe III, modèle à usage
général, obligations déduites), un registre des notifications d'incidents DORA
(art. 19), CRA (art. 14) et AI Act (art. 73) avec calcul des échéances, un
inventaire de produits CRA avec écarts de préparation, un registre des accords
de services TIC DORA exportable en CSV, et le provisioning SCIM 2.0. Les tests
backend (471) et frontend (244) ont été exécutés sur un serveur de préproduction
isolé. Limites : numérotation des articles et dates d'application à confirmer sur
les textes officiels (reports et actes délégués possibles) ; les délais sont des
repères de pilotage et non un avis juridique ; le registre DORA ne couvre que les
champs saisis, pas le format complet des normes techniques ; aucune qualification
juridique d'un système d'IA ou d'un produit n'est réalisée ; aucune recette réelle
avec Keycloak, Authentik ou un client SCIM n'a été faite.

Correction : le SSO OIDC (Keycloak, Authentik, Entra ID, Google) est bien raccordé
de bout en bout (voir [sso.md](sso.md)). Depuis le même jour : rôles issus des
groupes du fournisseur, déconnexion côté fournisseur, groupes SCIM à portée
séparée, rappels d'échéances DORA/CRA/AI Act et banc d'évaluation du copilote IA
(`app:ai:evaluate`, 26 questions FR/EN). 

Mise à jour : SAML 2.0 (vérification de signature en mode strict, recette réelle avec Keycloak 26 le même jour), rattachement des comptes SCIM par `externalId`, journalisation SCIM dans l'audit scellé, fournisseur IA auto-hébergé (Ollama, vLLM, LiteLLM…) et contexte réglementaire du copilote.

Veille concurrentielle du 6 décembre 2026 (notes de version publiques d'un
produit GRC open source, trois mois d'évolutions ; aucun code ni catalogue tiers repris) : la **date cible de
traitement** des scénarios de risque est ajoutée (champ `targetTreatmentDate`,
formulaire « Échéance de traitement », mention « Traitement en retard » dans le
registre et indicateur `treatmentOverdue` dans l'API ; un risque accepté, clos ou
archivé n'est jamais en retard). Points relevés mais non repris : l'exigence
`email_verified` en OIDC ne s'applique pas, RiskPilot rattachant les comptes par
`sub` et non par email ; la protection contre les adresses privées (SSRF),
vérifiée comme déjà en place pour les appels sortants (voir la roadmap) ; le retrait de l'accès des répondants tiers aux exigences non
assignées et la progression moyenne des plans d'action restent à évaluer.
Candidats pour la suite : module de préparation d'audit, score de fiabilité des
contrôles, bibliothèques CRA↔ISO 27001 déjà couvertes par les correspondances
suggérées.

Complément du 6 décembre 2026 (préparation NIS2, ISO 27001, AI Act) : le pack
NIS2 passe de 18 à 30 exigences (qualification de l'entité, art. 20.1/20.2,
21.1, 21.4, 23.1 à 23.3, 24, 27, 29, 30), le pack AI Act de 53 à 69 (art. 8,
21 à 24, 26.8, 26.9, 26.12, 44, 52, 54, 56, 71, 99, 111, 113) et ISO 27001 reçoit
deux exigences d'amendement 1:2024 (changement climatique, clauses 4.1 et 4.2).
Une suite de 186 contrôles de couverture (`RegulatoryReadinessTest`) verrouille
les 93 mesures de l'annexe A, les clauses 4 à 10 et les références NIS2 et AI Act
clés. Les installations existantes reçoivent les nouvelles exigences par la
commande d'installation des packs, sans réécrire l'existant. Les endpoints
publics des questionnaires fournisseurs sont désormais limités à 30 requêtes par
minute et par adresse. Limites : numérotation des articles à confirmer sur les
textes officiels, calendrier d'application de l'AI Act susceptible d'évoluer ;
préparation à la conformité, pas une certification ni un avis juridique.

Finalisation des packs du 6 décembre 2026 : RGPD de 11 à 43 exigences (principes
de l'art. 5, consentement, données sensibles, détail des droits 13 à 22,
notification des violations, DPO, transferts), DORA de 31 à 41 (art. 4, 15, 20,
22, 23, 27, 28.4, 28.7, 30.2, 30.3) et CRA de 40 à 49 (art. 15, 18, 19, 20, 24,
30, annexes III à V). Le test de couverture compte désormais plus de 300
références vérifiées. Les packs TISAX (questions reformulées, à confirmer avec
l'import CSV du catalogue officiel) et les numérotations d'articles restent à
valider sur les textes officiels.

Validation sur les textes officiels du 6 décembre 2026 : les packs NIS2
(2022/2555), AI Act (2024/1689), DORA (2022/2554), CRA (2024/2847) et RGPD
(2016/679) ont été comparés aux versions françaises publiées sur EUR-Lex. Les
130 références d'articles (numéros et intitulés) existent et correspondent ; les
paragraphes cités ont été relus (NIS2 20, 21, 23 ; AI Act 26, 50, 53, 73 ; DORA
19, 28, 30 ; CRA 13, 14 et annexe I). Corrections : CRA 13.6 et 13.8 (intitulés
inversés), CRA 24 (« intendants de logiciels ouverts »), AI Act 71 (annexe III)
et ajout de NIS2 23.4-E (rapport d'avancement) ; une migration applique ces
intitulés aux installations existantes sans toucher aux lignes déjà modifiées.
Le pack NIS2 compte maintenant 31 exigences. Non validables ici : ISO/IEC 27001
et 42001 (normes payantes, structure reprise de la table des matières publique)
et le catalogue TISAX/VDA ISA (import CSV officiel à faire). Ce contrôle porte
sur la structure et l'intitulé, pas sur une qualification juridique.

IA : le copilote prend en charge Anthropic (Claude, API Messages) en plus de
Mistral, OpenAI, Gemini et des modèles auto-hébergés. Listes de modèles mises à
jour d'après les pages officielles des fournisseurs (OpenAI GPT-6.x, Gemini 4,
Claude 5.x) ; les anciens modèles restent acceptés pour ne désactiver aucune
organisation. Les identifiants doivent être confirmés avec votre contrat.

### Écarts fonctionnels restants pour un GRC multi-réglementaire

- **Notifications** : rappels quotidiens en place ; pas de dépôt direct auprès des autorités.
- **DORA** : registre d'informations incomplet par rapport au format réglementaire.
- **CRA** : pas de rapprochement entre les vulnérabilités du registre et les
  signalements de vulnérabilités activement exploitées, ni de génération de SBOM.
- **Bibliothèques** : import Excel/YAML et mises à jour versionnées toujours absents.
- **Identité** : SAML (SLO et assertions chiffrées livrés, SLO initié par RiskPilot non signé) ;
  recette réelle avec Keycloak ou Authentik à faire.
- **IA** : le banc d'évaluation donne un indicateur de non-régression sur 26 questions,
  pas une garantie d'exactitude réglementaire ; il consomme des appels du fournisseur.

## Parcours de référence

EGERIE présente des bibliothèques, des questionnaires collaboratifs, des vues
risques/mesures/traitement, la quantification financière et des rapports.
Le parcours à adapter est : choisir le périmètre, collecter, analyser, traiter,
puis rendre compte. Ces éléments sont annoncés par l'éditeur, non testés ici.
Source : [plateforme EGERIE](https://www.egerie.com/plateforme).

Un outil GRC open source relie risques, contrôles, exigences et remédiations, avec une
approche API et des bibliothèques personnalisables. Sa documentation distingue
les objets de référence des objets d'évaluation ; les identifiants des bibliothèques
restent stables lors des mises à jour. Sources :
présentation du projet,
modèle de données.

## Écarts par rapport au code RiskPilot

| Domaine | Présent dans RiskPilot | Complément ou validation nécessaire |
| --- | --- | --- |
| Analyse et EBIOS RM | `RiskScenario`, `AnalysisWorkspaceController`, cinq ateliers et validation indépendante | Tester un parcours complet et réduire les doubles saisies ; ne pas recréer un moteur déjà présent. |
| Bibliothèques | `StarterFrameworkCatalog`, packs adoptés/hachés, bibliothèque gouvernée et imports d'analyse | Adaptateur aux bibliothèques externes Excel/YAML non établi ; ajouter prévisualisation, versions, traductions et rapport d'erreurs. |
| Contrôles multinormes | `RequirementMapping`, SoA versionnées, direction/auteur/date dans l'API, création idempotente, formulaire FR/EN sans JSON et preuves filtrées par périmètre | Types de relations et validation indépendante à compléter ; aucun rapprochement ne vaut conformité automatique. |
| Collecte et tiers | Questionnaires, campagnes, TPRM et relances dans le module opérationnel | Vérifier l'expérience répondant, expiration des accès, réception des relances et validation des preuves. |
| Traitement et décision | Actions, Kanban/calendrier, portefeuille et rapports décisionnels | Unifier le parcours guidé et tester les vues 360° plutôt que multiplier les menus. |
| Quantification | `DecisionWorkspaceController::quantify`, pertes annuelles et percentiles | Méthode locale à expliquer/valider ; ne pas annoncer une équivalence avec un moteur éditeur ou une estimation financière garantie. |
| Identité | JWT/MFA/session, clés de service, LDAPS, SSO OIDC (Keycloak, Authentik, Entra, Google) et SAML 2.0, rôles par groupes, déconnexion fournisseur OIDC, SCIM 2.0 (utilisateurs, groupes, rattachement par externalId, audit) | Recette réelle faite pour SAML et SCIM avec Keycloak ; recette OIDC avec un émetteur HTTPS public et recette Authentik à faire ; SLO SAML. |
| Messagerie | SMTP, Gmail et Graph délégués, OAuth/PKCE, reset/test FR/EN, HTML, liens internes, tentatives bornées et contrôle du destinataire | Traduction des notifications et rendu dans les clients mail à valider ; réservations bloquées et supervision à traiter. |
| Agenda | Abonnement privé `.ics`, rotation/révocation, actions affectées | Pas de CalDAV ni d'API calendrier Graph/Google ; tests Thunderbird/Outlook à réaliser. |
| IA | Copilote FR/EN, contexte consenti, brouillons gouvernés et RBAC | Évaluer couverture, qualité et réponses hors contexte ; aucun accès fournisseur direct et illimité aux API. |

Ce tableau est une analyse d'écarts ciblée, pas un inventaire exhaustif de tous
les produits. L'ordre d'exécution et les critères sont dans la [roadmap](roadmap.md).

## Modèles à adapter

La documentation de cet outil open source décrit un format de bibliothèque avec métadonnées,
hiérarchie, exigences évaluables, traductions et mappings directionnels typés.
Excel est un support d'édition documenté, avec conversion YAML. Il faut traduire
ce format vers les entités RiskPilot, pas transmettre son YAML à une API qui ne
l'accepte pas. Source :
bibliothèques personnalisées.

Les [modèles et configurations RiskPilot](grc-models-configuration.md) proposent
un contrat original et des paramètres correspondant au code existant. Les
versions publiées des références externes devront être figées avant un import
reproductible ; les liens `main` sont des références de consultation mobiles.

## Réutilisation et limites

Cette passe n'importe aucun code ni catalogue tiers. Pour l'outil open source étudié,
la licence publiée distingue le code communautaire et le répertoire commercial
`enterprise` ; toute reprise effective nécessite de conserver les notices et
de vérifier les obligations applicables au fichier et à son contenu.
Source : licences du dépôt.

Pour EGERIE, seuls les parcours publics sont utilisés comme inspiration ; aucune
configuration privée ou bibliothèque propriétaire n'est disponible ici. Les
textes de normes, notamment ISO, ne doivent pas être redistribués sans droits.
