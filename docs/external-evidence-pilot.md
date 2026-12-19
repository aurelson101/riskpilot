# Pilote local des preuves externes

RiskPilot reçoit une preuve signée, l’enregistre dans l’analyse liée et présente un brouillon à un administrateur distinct de son responsable. La preuve reste dans l’espace d’analyse. Sa création figure dans le journal d’audit de l’organisation avec l’identifiant d’intégration et l’empreinte.

## Configuration locale

1. Lancez le backend en environnement `dev` sur une instance isolée et créez une analyse dans une organisation de test.
2. Dans **Paramètres → Identité et intégrations**, créez une clé API avec la portée `workspace:evidence:submit`. Relevez l’identifiant numérique de l’intégration et celui de l’analyse.
3. Définissez `EXTERNAL_EVIDENCE_BINDINGS` dans l’environnement local du backend. Le premier niveau est l’identifiant de l’intégration, le deuxième celui de l’analyse, le troisième associe chaque identifiant de signature à une clé publique Ed25519 brute de 32 octets en hexadécimal. Un binding omis retire l’autorisation. Exemple pour l’intégration 7 et l’analyse 42 avec la clé publique des fixtures.

   ```dotenv
   EXTERNAL_EVIDENCE_BINDINGS='{"7":{"42":{"test-ci-ed25519-01":"0586c72966c391447f2bcaa87252ca545e8b265a619c78577c90caab4609cc1e"}}}'
   ```

Envoyez une enveloppe JSON à `POST /api/v1/service/analyses/{id}/evidence` avec `X-RiskPilot-Key` et `Content-Type: application/json`. Le pilote accepte `ed25519-jcs-v1` et les références des catalogues ISO 27001 et 42001 intégrés. La vérification utilise le sous-ensemble JCS défini par les champs nommés du schéma et ses entiers bornés. Le serveur vérifie aussi l’appartenance au catalogue et la borne de `summary.passed`. Un constat peut inclure un champ `cwe` signé. Toute référence `rawArtifactRef` dans le bloc d’intégrité est rejetée car ce bloc est exclu de la signature.

Le dépôt renvoie `201`, le renvoi à l’identique `200` avec le même identifiant et l’état actuel, puis une requête signée différente réutilisant la même clé renvoie `409`. Dans **Analyses et capitalisation**, sélectionnez l’analyse et ouvrez **Examiner la preuve signée**. Un administrateur de l’organisation distinct du responsable de l’analyse peut l’approuver.

Le [schéma local](../backend/tests/Fixtures/external-evidence/schema.json) exige `filePath` et `recommendation` pour chaque constat, conformément au [RFC-001 v1.2.2](https://github.com/aurelson101/riskpilot/issues/1#issuecomment-7764826053). Les [requêtes de test](../backend/tests/Fixtures/external-evidence/requests.json) reprennent les exemples signés de Baran Avisat. La clé publique fournie convient aux tests synthétiques uniquement. Les services de lecture et de prévisualisation dédiés sont hors du flux pilote.

Le test HTTP `tests/Controller/ExternalEvidencePilotTest.php` s’exécute avec PHPUnit, une base PostgreSQL de test jetable et des clés JWT de test.

## Activation en production

L’import est désactivé par défaut. Créez une clé API dédiée avec la portée `workspace:evidence:submit`, puis associez son intégration à l’analyse autorisée dans `EXTERNAL_EVIDENCE_BINDINGS`. Configurez la clé publique Ed25519 de production sous l’identifiant déclaré par le signataire. Définissez ensuite `EXTERNAL_EVIDENCE_PRODUCTION_ENABLED=1` dans l’environnement du backend. La preuve reste en attente d’approbation par un administrateur distinct du responsable de l’analyse.

Remettez `EXTERNAL_EVIDENCE_PRODUCTION_ENABLED=0` pour suspendre tous les dépôts en production, ou retirez l’association d’une intégration pour révoquer son accès à l’analyse.
