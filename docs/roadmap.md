# Roadmap RiskPilot

Cette roadmap unique remplace toutes les roadmaps précédentes. Les fondations des quatre étapes ont été livrées le 2026-07-26. Les compléments avancés restant à industrialiser sont conservés dans les critères détaillés ci-dessous.

## Priorités réévaluées au 2026-10-02

La [comparaison EGERIE / outils GRC open source](grc-product-comparison.md) complète cette
roadmap à partir de sources publiques et du code actuel, sans annoncer de parité
produit. Les critères ci-dessous sont des travaux à réaliser, pas des livraisons.

1. **P0 — Fiabilité des emails (partiel)** : cinq tentatives maximum, annulation
   des destinataires inéligibles et code d'erreur générique implémentés ; restent
   la reprise des réservations bloquées, la supervision et l'examen des erreurs historiques.
2. **P0 — Emails FR/EN (partiel)** : reset/test bilingues et liens internes ajoutés ;
   habillage HTML ajouté (texte+HTML SMTP/Gmail, HTML Graph) ; restent la traduction
   des notifications métier et les validations de réception/rendu par fournisseur.
   Le test suit la langue de l'administrateur.
3. **P1 — Bibliothèques interopérables (partiel)** : import CSV de nouveaux
   référentiels avec modèle téléchargeable, prévisualisation, confirmation et
   validation de la hiérarchie ajouté ; voir le [guide CSV](framework-csv-import.md).
   Restent Excel/YAML, mises à jour versionnées, traductions, licences structurées
   et mappings externes ; conserver les packs gouvernés et les imports existants.
4. **P1 — Identité complète** : parcours SSO OIDC avec fournisseur open source
   de préproduction, puis SAML/SCIM selon besoin ; ne pas activer les diagnostics
   actuels comme s'ils réalisaient une connexion ou un provisioning.
5. **P1 — Collecte collaborative** : tester les questionnaires et relances de bout
   en bout ; liens limités, expiration, preuves et validation indépendante.
6. **P1 — Cartographie multinorme** : enrichir les liens existants avec direction,
   type, provenance et revue ; ne pas déduire automatiquement une conformité.
   Le lot du 4 octobre 2026 ajoute la création/suppression guidée FR/EN dans
   Conformité → SoA & contrôles, la liste complète et le consentement explicite
   aux propositions de preuves ; les types de relation et la revue indépendante restent à réaliser.
7. **P1 — Calendriers** : matrice de réception/actualisation/révocation Thunderbird,
   Outlook web/classique et Google ; synchronisation bidirectionnelle hors socle actuel.
8. **P2 — Quantification** : expliquer et tester les hypothèses du simulateur
   existant, les distributions et les comparaisons avant/après traitement.
9. **P2 — Pilotage simple** : parcours guidé périmètre → analyse → preuve → action
   → décision, avec les vues 360° existantes sans ajouter de menus doublons.
10. **P2 — IA gouvernée** : mesurer la qualité FR/EN et la couverture des assistants,
    garder consentement, contrôle tenant/RBAC et confirmation humaine avant écriture.

## Veille concurrentielle du 2026-12-06

- **Livré** : échéance cible de traitement des scénarios de risque, avec mise en évidence des traitements en retard.
- **Vérifié, aucun écart** : protection SSRF des appels sortants déjà en place (OIDC via `NoPrivateNetworkHttpClient`, qui contrôle l'IP résolue et couvre le DNS rebinding ; hôtes Gmail/Graph fixes ; IA auto-hébergée limitée à la liste de l'exploitant).
- **P1 — Sécurité** : vérifier la portée des répondants tiers (exigences non assignées).
- **Livré** : packs NIS2 (30), AI Act (69) et ISO 27001 (amendement climat 2024) complétés, contrôles de couverture automatisés, limitation de débit des questionnaires fournisseurs publics.
- **Livré** : progression moyenne des actions affichées (plans d'action).
- **Livré (sécurité)** : Symfony 7.4.24/25 (18 avis sur 9 paquets) et correctifs npm (`react-router-dom` 7.18.7) ; `composer audit` et `npm audit` sans avis.
- **Corrigé** : échéance « un mois après » des rapports finaux NIS2, DORA et CRA (le 31 janvier débordait au 3 mars au lieu du 28 février).
- **Livré** : fournisseur IA Anthropic (Claude), listes de modèles actualisées (OpenAI, Gemini), validation des packs sur EUR-Lex (migration d'intitulés, NIS2 23.4-E).
- **Livré (sécurité, 7 décembre)** : un code MFA erroné compte désormais comme un échec de connexion (le verrouillage du compte n'était pas déclenché, donc contournable en changeant d'adresse) ; le temps de réponse d'une connexion ne révèle plus si un compte existe (hachage factice) ; le changement de mot de passe applique la même politique que la réinitialisation (12 caractères, majuscule, minuscule, chiffre) ; l'en-tête `X-Powered-By` n'annonce plus la version de PHP.
- **Livré (IA)** : le banc d'évaluation du copilote passe de 18 à 26 questions (RGPD 72 h, 93 mesures ISO 27001, tentative d'exfiltration de secrets, isolation entre organisations).
- **Audit sans écart** : envoi de fichiers (liste blanche, taille, archives piégées, nom aléatoire), flux calendrier (échappement iCal), rendu des réponses IA (aucun HTML injecté), navigation proposée par l'IA (liste blanche par rôle), prompts (contexte déclaré non fiable, balises neutralisées).
- **Livré (scénarios de risque)** : bibliothèque de 24 scénarios génériques (cyber, données personnelles, continuité, tiers, physique, humain, conformité, IA) avec menace type, impacts DICP (disponibilité, intégrité, confidentialité, preuve, de 0 à 4), vulnérabilités habituelles, mesures ISO 27001 à envisager et cotation indicative ; `GET /api/risk-scenario-library` et bouton « Bibliothèque de scénarios » du registre des risques, qui préremplit le formulaire (la menace et les vulnérabilités sont rattachées si elles existent déjà). Les mesures suggérées sont vérifiées par un test contre l'annexe A du pack ISO 27001. Limites : textes en français uniquement, cotation à valider par l'organisation, pas de cartographie des valeurs métier (la simulation avant/après traitement existe depuis le 7 décembre).
- **Livré (simulation avant / après et actions groupées, 7 décembre)** : page « Simulation de traitement » (menu Risques) qui projette l'effet des actions ouvertes sur chaque risque : score et niveau avant, après et cible, couverture de la cible, coût des actions et coût par point gagné, avertissements pour les risques élevés ou critiques sans action et pour ceux qui n'atteignent pas leur cible. Un interrupteur par action permet de la retirer du scénario pour voir ce qu'on perdrait, sans rien enregistrer. La projection repose sur les réductions déclarées par les responsables : c'est un outil de pilotage, pas une mesure. Dans les documents du SMSI, la sélection multiple (cartes ou liste, page entière ou tous les résultats) ouvre des actions groupées : archiver (avec confirmation), changer de catégorie, de classification ou de propriétaire ; chaque document est contrôlé séparément, le résultat dit combien ont été mis à jour, ignorés faute de droits ou déjà dans l'état demandé.
- **Livré (navigation des documents façon GED, 7 décembre)** : la page Documents du SMSI devient un vrai navigateur de documents : catégories avec compteurs (colonne latérale, défilement horizontal sur mobile), recherche plein texte sans casse ni accents (titre, catégorie, propriétaire, extrait), filtres combinables (statut, classification, mes documents, revue à faire, avec fichier Word), tri (modification, titre, catégorie, statut, prochaine revue ; revues non planifiées toujours en dernier), pagination (12, 24 ou 48) et deux présentations, cartes ou liste (tableau triable), mémorisées d'une visite à l'autre. L'ancienne limite à 10 documents disparaît. Corrections : le lien de partage, la date de revue, le mot de passe, l'expiration et l'utilisateur d'ACL saisis pour un document ne restent plus affichés quand on ouvre un autre document ; un nouveau document est classé d'office dans la catégorie consultée ; une erreur à l'ouverture de l'édition est affichée au lieu d'être ignorée ; l'entrée de menu « Documents du SMSI » reste sélectionnée quand une catégorie est choisie.
- **Livré (modèles de documents SMSI, 7 décembre)** : douze modèles originaux (périmètre, politique, objectifs, méthode et plan de traitement des risques, déclaration d'applicabilité, formation, registre des risques, indicateurs, audit interne, revue de direction, non-conformités), en français et en anglais, créés en un clic depuis la liste de contrôle (« Créer depuis un modèle » sur chaque exigence manquante). Chaque modèle donne la structure et des zones « À compléter » ; son titre est reconnu par la liste de contrôle (vérifié par test dans les deux langues). Un second clic ouvre le document existant au lieu d'en créer un doublon. Ce sont des points de départ, pas des preuves de conformité.
- **Livré (continuité et fournisseurs, mise en route, 7 décembre)** : un processus de continuité peut désigner les fournisseurs dont il dépend (`thirdPartyIds`) ; la maturité PCA/PRA intègre alors leurs faiblesses (plan de sortie absent, contrat échu ou à moins de 90 jours, évaluation en retard, sortie en cours ; tiers résilié ignoré), nommées dans les écarts, les exports et les relances hebdomadaires. La fiche d'un fournisseur liste les processus qui en dépendent. Un parcours de mise en route (10 étapes, déduit des données existantes, jamais stocké) s'affiche en tête du tableau de bord jusqu'à son terme, avec un bouton « Continuer » vers l'étape suivante. Pour les administrateurs, un assistant de configuration y ajoute quatre étapes de plateforme : double authentification du compte, envoi d'e-mails, SSO et assistant IA (ces deux derniers facultatifs et hors progression), déduites de la configuration réelle.
- **Livré (gestion du SMSI, 7 décembre)** : liste de contrôle des 12 informations documentées exigées par ISO/IEC 27001 (périmètre, politique, objectifs, appréciation et traitement des risques, déclaration d'applicabilité, compétences, résultats, surveillance, audit interne, revue de direction, non-conformités) avec état couvert, en cours, revue en retard ou manquant ; relance hebdomadaire des propriétaires de documents à revoir ; export du registre des documents (Excel, CSV, PDF) ; compteurs, filtre par statut et affichage complet dans la page Documents. Corrections : un document archivé ne peut plus être approuvé directement, le contenu est plafonné à 2 000 000 caractères, les statuts et classifications s'affichent en clair, la liste d'états du formulaire inclut toujours l'état courant, et le rapprochement des documents obligatoires IA ne confond plus « information » avec « formation » ni « capacité » avec « CAPA ».
- **Livré (exports, relances PCA/PRA et IA, 7 décembre)** : sept registres exportables en Excel, CSV et PDF depuis un bouton « Exporter » (actifs, mesures, PCA/PRA avec RTO/RPO cibles et atteints, exercices, incidents, tiers, systèmes d'IA) et repris dans le classeur de synthèse ; les champs personnalisés des actions s'exportent en clair. Le planificateur relance chaque semaine les responsables de processus dont l'exercice PCA/PRA est en retard ou périmé ou dont le RTO/RPO n'est pas tenu. Le copilote IA connaît désormais la continuité (compteurs seulement en mode minimal, processus en alerte nommés en mode contextuel, sans texte libre).
- **Livré (PCA/PRA et RTO, 7 décembre)** : le module de continuité (MTPD, RTO, RPO, procédures PCA et PRA, exercices) gagne la mesure des **RTO et RPO réellement atteints** lors des exercices, un verdict de maturité par processus (`readiness` : PCA ou PRA absent, aucun exercice, exercice de plus d'un an ou en retard, RTO ou RPO non tenu ou non mesuré ; niveaux OK, À consolider, Alerte, plus sévères pour les processus HIGH et CRITICAL), la replanification automatique du prochain exercice (un an après, sans écraser une date déjà ultérieure) et un bandeau de synthèse dans la page Résilience. Le calcul est un repère de pilotage, pas une attestation ISO 22301.
- **Corrigé (bugs)** : une date mal formée dans n'importe quel endpoint de l'API provoquait une erreur 500 (filet central : 422 `INVALID_DATE`) ; le module continuité accepte désormais uniquement des durées entières de 0 à 87 600 h et des dates AAAA-MM-JJ valides, refuse un exercice daté du futur ; le prochain exercice n'était jamais replanifié après un exercice.
- **Code mort** : recherche faite sur le frontend (exports, fichiers orphelins, dépendances) et le backend (classes, méthodes, dépendances Composer) ; un seul type TypeScript inutilisé retiré (`IndicatorValue`). Les accesseurs d'entités non appelés (journal d'interactions IA, etc.) sont conservés volontairement comme données d'audit.
- **P2** : filtres de widgets du tableau de bord, option de réinitialisation des statuts lors de la création d'une évaluation depuis une base.

## Ajouts du 2026-11-21

- **Livré** : packs AI Act, DORA et CRA ; qualification AI Act des systèmes d'IA ; registre des notifications DORA/CRA/AI Act avec échéances ; inventaire de produits CRA ; registre des accords TIC DORA ; provisioning SCIM 2.0 ; correction du test de délégation dépendant de la date.
- **Livré ensuite** : rappels quotidiens DORA/CRA/AI Act, rôles issus des groupes OIDC, déconnexion côté fournisseur, groupes SCIM (portée `scim:groups`), banc d'évaluation du copilote (`app:ai:evaluate`).
- **Livré le même jour** : SAML 2.0, rattachement SCIM par `externalId`, audit des écritures SCIM, fournisseur IA auto-hébergé, contexte réglementaire du copilote ; recette réelle SAML et SCIM avec Keycloak 26 (`scripts/recette-saml/`).
- **Livré ensuite** : SAML SLO et assertions chiffrées (recette Keycloak 10/10), audit et limitation des exports, classeur Excel multi-feuilles, preuve d'audit CSV/Excel/PDF, champs contractuels DORA, lien vulnérabilité ↔ signalement CRA, jeu d'évaluation du copilote à 18 questions.
- **P1 — Recette OIDC** : valider OIDC et rôles par groupes avec un Keycloak ou Authentik HTTPS public de préproduction ; refaire la recette SAML avec Authentik.
- **P2 — Exports** : planification d'exports par email, en-têtes localisés, export par lots pour les très grands tenants.
- **P2 — Registre DORA** : aligner les champs sur les normes techniques d'exécution.
- **P2 — CRA** : relier vulnérabilités, produits et signalements.
- **P2 — IA** : élargir le jeu d'évaluation et l'exécuter régulièrement sur la configuration réelle.

## Statut au 2026-07-26

- **Étape 1 — livrée** : famille explicite, migration de reprise, filtre API et trois vues anglaises spécialisées.
- **Étape 2 — livrée (socle)** : ticket, origine, type, référentiels, exigences et valeurs personnalisées dans le modèle et l’API ; formulaire anglais pour les champs principaux.
- **Étape 3 — livrée** : relations SQL bidirectionnelles vers constats d’audit et résultats de conformité, avec validation stricte de l’organisation.
- **Étape 4 — livrée (socle)** : définitions KPI/KRI, historique horodaté, clé d’idempotence, isolation tenant et interface anglaise de saisie.

Restent des incréments d’industrialisation : administration graphique des définitions de colonnes, clés de service à portée fine, alertes et graphiques de tendance.

## Règles communes de livraison

Chaque étape comprend : migration réversible et reprise des données existantes, isolation stricte par organisation, RBAC, journal d’audit, validations côté serveur, interface responsive, exports, tests automatisés backend/frontend, documentation API, analyse statique, contrôle du code mort, rebuild Docker et smoke tests.

## Étape 1 — séparer les familles d’actifs

Créer trois entrées distinctes dans le menu **Actifs** :

- **Actifs Matériel** : serveurs, postes de travail, équipements réseau, équipements mobiles, supports et autres matériels ;
- **Actifs Logiciel** : applications, systèmes, services cloud, composants, licences et autres logiciels ;
- **Actifs Informationnel** : données, documents, bases, flux d’information, archives et autres informations.

Le modèle conserve un registre d’actifs commun afin de préserver les relations existantes avec risques, incidents, continuité et dépendances. Une propriété de famille explicite (`HARDWARE`, `SOFTWARE`, `INFORMATION`) remplace toute déduction fragile faite depuis le libellé. Les types deviennent configurables par organisation au sein de chaque famille.

Livrables et critères d’acceptation :

1. migrer et classer les actifs existants sans perte, avec rapport des types ambigus à corriger ;
2. afficher les trois sous-menus, compteurs, listes, filtres et formulaires spécialisés ;
3. permettre création, modification, import/export et archivage dans chaque famille selon les droits ;
4. conserver une recherche transversale et les relations entre actifs de familles différentes ;
5. adapter tableaux de bord, API, fixtures et documentation sans dupliquer les actifs.

## Étape 2 — personnaliser et enrichir le plan d’action

Étendre le plan d’action avec des colonnes configurables et des champs GRC structurés :

- numéro du ticket de suivi et URL du ticket ;
- origine de l’action : audit, analyse de risques, non-conformité, incident, contrôle, revue de direction, demande réglementaire ou autre ;
- type de l’action : technique, organisationnelle, humaine, physique, contractuelle ou autre ;
- liens vers un ou plusieurs référentiels et, si nécessaire, leurs exigences ;
- colonnes personnalisées définies par l’administrateur : texte, nombre, date, booléen, liste ou URL, avec ordre, visibilité et caractère obligatoire ;
- affichage et filtrage de ces champs dans la liste, le Kanban, le calendrier et les exports.

Le risque lié, actuellement obligatoire, devient facultatif. Une action doit toutefois posséder au moins une source métier valide : risque, non-conformité, audit, incident, exigence, contrôle ou origine documentée.

Livrables et critères d’acceptation :

1. valider les URL de ticket et empêcher les références vers une autre organisation ;
2. proposer des valeurs d’origine et de type administrables sans casser les valeurs historiques ;
3. gérer les relations multinormes sans dupliquer les référentiels ni les exigences ;
4. permettre à chaque utilisateur de choisir les colonnes visibles, tout en réservant leur définition aux administrateurs ;
5. inclure les nouveaux champs dans l’API, les recherches, les exports CSV et le rapport d’avancement.

## Étape 3 — relier les actions aux non-conformités

Unifier le suivi correctif en reliant explicitement un plan d’action à une ou plusieurs non-conformités issues :

- des constats d’audit internes ou externes ;
- des résultats d’évaluation de conformité ;
- des contrôles ou tests d’efficacité en échec ;
- des écarts réglementaires enregistrés.

La relation est bidirectionnelle : une non-conformité présente ses actions, responsables, échéances, preuves et avancement ; une action présente toutes les non-conformités qu’elle traite. La CAPA reste le workflow de la non-conformité, tandis que le plan d’action porte l’exécution opérationnelle.

Livrables et critères d’acceptation :

1. créer une action depuis une non-conformité en préremplissant origine, responsable, échéance et contexte ;
2. autoriser plusieurs actions par non-conformité et une action mutualisée entre plusieurs écarts ;
3. interdire la clôture d’une non-conformité tant que ses actions obligatoires ne sont pas terminées et que l’efficacité n’est pas validée indépendamment ;
4. synchroniser l’avancement sans clôture automatique irréversible et conserver l’historique des décisions ;
5. afficher les liens dans conformité, audits, plans d’action, tableaux de bord et exports.

## Étape 4 — API de saisie des valeurs d’indicateurs

Le type `INDICATOR` existe dans la gouvernance exécutive, avec une valeur courante,
une cible, des seuils et une période. Le socle `Indicator`/`IndicatorValue` et son
API ont été livrés à l'étape 4 ; les critères ci-dessous décrivent la cible complète,
notamment les alertes et tendances restant à industrialiser.

Créer une API versionnée pour :

- définir un indicateur KPI ou KRI, son unité, sa fréquence, sa formule, sa source, sa cible et ses seuils ;
- enregistrer une valeur horodatée avec période, commentaire, preuve, source et clé d’idempotence ;
- saisir une valeur manuellement ou via une clé de service limitée à des indicateurs autorisés ;
- importer des valeurs par lot et retourner les erreurs ligne par ligne ;
- consulter l’historique, la tendance, le respect des seuils et les valeurs agrégées ;
- corriger une mesure par version/audit, sans effacement silencieux de l’historique ;
- déclencher les alertes et notifications lors d’un franchissement de seuil.

Livrables et critères d’acceptation :

1. endpoints sous `/api/v1/indicators` et `/api/v1/indicators/{id}/values`, documentés avec exemples ;
2. idempotence, pagination, filtres temporels, fuseaux horaires, unités et précision décimale maîtrisés ;
3. portées de clés de service séparant lecture, saisie et administration ;
4. tableaux et graphiques accessibles avec export CSV des séries ;
5. tests de concurrence, doublons, valeurs tardives, franchissements de seuil et isolation tenant.

## Ordre d’exécution

1. Actifs Matériel, Logiciel et Informationnel.
2. Champs GRC et colonnes personnalisées du plan d’action.
3. Plans d’action liés aux non-conformités.
4. API et historique des valeurs d’indicateurs.
- **Livré (exports complets et GED, 7 décembre)** : bouton « Exporter » (Excel, CSV, PDF) sur le registre des risques, les plans d'action, la simulation de traitement (en tenant compte des actions retirées), les audits (constats et non-conformités) et, pour la sélection en cours, sur les documents du SMSI ; le classeur de synthèse reprend aussi les constats d'audit et la simulation. Le copilote connaît la simulation avant / après (compteurs seulement en mode minimal). Documents du SMSI : action groupée « Envoyer en revue » (brouillons seulement), export de la sélection, dépôt de fichiers Word par glisser-déposer (un document créé par fichier, dans la catégorie consultée, 20 fichiers et 10 Mo par fichier au plus). Traductions anglaises ajoutées pour l'écran des documents et ses actions groupées.
