<?php

declare(strict_types=1);

namespace App\Domain\Risk;

/**
 * Bibliothèque de scénarios de risque génériques : point de départ à adapter, jamais une évaluation. Chaque scénario porte
 * une menace type, des impacts DICP (Disponibilité, Intégrité, Confidentialité, Preuve, de 0 à 4), des vulnérabilités
 * habituelles, des mesures ISO/IEC 27001:2022 à envisager (références de l'annexe A) et une cotation indicative de 1 à 5.
 * Les textes sont originaux ; aucune cotation ne vaut décision : l'organisation évalue avec son contexte.
 */
final class StarterRiskScenarioCatalog
{
    public const FAMILIES = ['CYBER', 'PRIVACY', 'CONTINUITY', 'THIRD_PARTY', 'PHYSICAL', 'HUMAN', 'COMPLIANCE', 'AI'];

    /**
     * @return list<array{key: string, title: string, description: string, family: string, threat: string, threatCategory: string, dicp: array{availability: int, integrity: int, confidentiality: int, proof: int}, vulnerabilities: list<string>, controls: list<string>, likelihood: int, impact: int}>
     */
    public function scenarios(): array
    {
        $rows = [
            ['ransomware', 'Chiffrement des serveurs métier par un rançongiciel', 'Un code malveillant chiffre les serveurs et les sauvegardes accessibles, arrêtant l’activité et exposant à une extorsion.', 'CYBER', 'Rançongiciel', 'MALWARE', [4, 3, 3, 1], ['Sauvegardes non isolées ou non testées', 'Correctifs de sécurité non appliqués', 'Postes sans protection contre les codes malveillants'], ['A.8.13', 'A.8.8', 'A.8.7', 'A.5.30'], 4, 5],
            ['privileged-account-compromise', 'Compromission d’un compte à privilèges', 'Un attaquant obtient les droits d’un administrateur et prend le contrôle de l’annuaire ou des systèmes critiques.', 'CYBER', 'Usurpation de compte à privilèges', 'CREDENTIAL_THEFT', [3, 4, 4, 3], ['Absence d’authentification multifacteur', 'Comptes administrateurs partagés ou permanents'], ['A.8.2', 'A.5.17', 'A.8.5', 'A.8.15'], 3, 5],
            ['phishing', 'Hameçonnage ciblant les collaborateurs', 'Des messages frauduleux incitent des utilisateurs à livrer leurs identifiants ou à ouvrir une pièce jointe piégée.', 'CYBER', 'Hameçonnage', 'SOCIAL_ENGINEERING', [2, 2, 3, 1], ['Sensibilisation insuffisante', 'Filtrage de la messagerie limité'], ['A.6.3', 'A.8.7', 'A.8.23'], 5, 3],
            ['cloud-data-exposure', 'Exposition de données par une mauvaise configuration cloud', 'Un stockage ou une base hébergés dans le cloud sont accessibles publiquement par erreur de configuration.', 'PRIVACY', 'Mauvaise configuration d’un service cloud', 'CONFIGURATION_ERROR', [1, 2, 4, 2], ['Configurations cloud non revues', 'Droits d’accès trop larges'], ['A.8.9', 'A.5.23', 'A.8.3', 'A.5.15'], 3, 4],
            ['supply-chain-software', 'Compromission via un fournisseur ou un composant logiciel', 'Une mise à jour ou une bibliothèque tierce compromise introduit un accès malveillant chez l’organisation.', 'THIRD_PARTY', 'Compromission de la chaîne d’approvisionnement', 'SUPPLY_CHAIN', [3, 4, 3, 2], ['Composants tiers non inventoriés', 'Exigences de sécurité absentes des contrats'], ['A.5.19', 'A.5.20', 'A.5.21', 'A.8.30'], 3, 4],
            ['critical-provider-outage', 'Indisponibilité prolongée d’un prestataire critique', 'Un prestataire de service essentiel (hébergement, paie, télécoms) cesse son service sans solution de repli.', 'CONTINUITY', 'Défaillance d’un prestataire', 'SUPPLY_CHAIN', [4, 1, 1, 1], ['Dépendance à un fournisseur unique', 'Absence de stratégie de sortie'], ['A.5.29', 'A.5.30', 'A.5.22', 'A.5.23'], 3, 4],
            ['ddos', 'Déni de service distribué sur les services exposés', 'Un afflux de requêtes rend les services en ligne indisponibles pour les clients et les collaborateurs.', 'CYBER', 'Déni de service distribué', 'DENIAL_OF_SERVICE', [4, 0, 0, 0], ['Absence de protection anti-DDoS', 'Capacité non dimensionnée'], ['A.8.6', 'A.8.20', 'A.8.21'], 3, 3],
            ['mobile-device-loss', 'Perte ou vol d’un équipement nomade non chiffré', 'Un ordinateur ou un téléphone contenant des données de l’organisation est perdu ou volé.', 'PHYSICAL', 'Perte ou vol d’équipement', 'THEFT', [1, 1, 4, 1], ['Disques non chiffrés', 'Absence d’effacement à distance'], ['A.8.1', 'A.7.9', 'A.8.24', 'A.5.14'], 4, 3],
            ['unpatched-internet-exposed', 'Exploitation d’une vulnérabilité critique sur un service exposé', 'Une faille connue d’un service accessible depuis Internet est exploitée avant l’application du correctif.', 'CYBER', 'Exploitation de vulnérabilité', 'VULNERABILITY_EXPLOITATION', [3, 4, 4, 2], ['Délai de correction trop long', 'Inventaire des services exposés incomplet'], ['A.8.8', 'A.8.9', 'A.8.20', 'A.8.34'], 4, 4],
            ['insider-misuse', 'Malveillance d’un administrateur ou d’un collaborateur', 'Une personne disposant de droits légitimes détourne, modifie ou détruit des informations.', 'HUMAN', 'Malveillance interne', 'INSIDER', [2, 3, 4, 3], ['Séparation des tâches insuffisante', 'Journalisation des actions sensibles absente'], ['A.5.3', 'A.8.2', 'A.8.15', 'A.6.1'], 2, 4],
            ['human-error-deletion', 'Erreur de manipulation entraînant perte ou envoi erroné de données', 'Une suppression accidentelle ou un envoi à un mauvais destinataire provoque une perte ou une divulgation.', 'HUMAN', 'Erreur humaine', 'HUMAN_ERROR', [2, 3, 3, 1], ['Procédures de manipulation peu claires', 'Pas de corbeille ni de restauration rapide'], ['A.6.3', 'A.8.13', 'A.5.10', 'A.8.12'], 4, 2],
            ['key-people-loss', 'Indisponibilité de personnes clés', 'Le départ ou l’absence prolongée d’un expert unique bloque un processus critique faute de relais.', 'HUMAN', 'Perte de compétences clés', 'HUMAN_ERROR', [3, 1, 1, 1], ['Connaissance non documentée', 'Absence de suppléants identifiés'], ['A.5.2', 'A.6.3', 'A.5.37'], 3, 3],
            ['site-disaster', 'Sinistre physique sur le site informatique', 'Un incendie ou une inondation détruit la salle serveur ou les locaux hébergeant les systèmes.', 'PHYSICAL', 'Sinistre naturel ou accidentel', 'NATURAL_DISASTER', [4, 3, 1, 2], ['Salle technique sans détection incendie', 'Sauvegardes hébergées sur le même site'], ['A.7.5', 'A.7.8', 'A.5.30', 'A.8.13'], 2, 5],
            ['power-cooling-failure', 'Coupure d’énergie ou de refroidissement', 'Une défaillance électrique ou de climatisation interrompt les équipements informatiques.', 'PHYSICAL', 'Défaillance des services généraux', 'UTILITY_FAILURE', [4, 1, 0, 0], ['Absence d’onduleur ou de groupe électrogène testé'], ['A.7.11', 'A.7.13', 'A.5.30'], 3, 3],
            ['physical-intrusion', 'Intrusion physique dans les locaux', 'Une personne non autorisée accède à des zones sensibles et consulte ou dérobe des équipements.', 'PHYSICAL', 'Intrusion physique', 'INTRUSION', [2, 2, 3, 1], ['Contrôle d’accès aux zones sensibles insuffisant', 'Visiteurs non accompagnés'], ['A.7.1', 'A.7.2', 'A.7.4', 'A.7.6'], 2, 3],
            ['business-email-compromise', 'Fraude par usurpation de dirigeant ou de fournisseur', 'Un faux ordre de virement ou un changement frauduleux de coordonnées bancaires est obtenu par messagerie.', 'CYBER', 'Fraude par usurpation d’identité', 'SOCIAL_ENGINEERING', [1, 3, 2, 3], ['Pas de double validation des paiements', 'Messagerie sans authentification des expéditeurs'], ['A.6.3', 'A.8.5', 'A.5.14', 'A.5.1'], 4, 4],
            ['secrets-in-code', 'Fuite de secrets dans les dépôts de code', 'Des clés ou mots de passe publiés dans un dépôt permettent l’accès aux environnements.', 'CYBER', 'Divulgation d’identifiants', 'CREDENTIAL_THEFT', [2, 3, 4, 2], ['Secrets stockés en clair dans le code', 'Aucune analyse automatique des dépôts'], ['A.8.4', 'A.5.17', 'A.8.28', 'A.8.24'], 3, 4],
            ['leaver-access', 'Accès conservé par un ancien collaborateur', 'Les droits d’un salarié ou d’un prestataire parti ne sont pas retirés et servent à extraire des données.', 'HUMAN', 'Accès non révoqué', 'ACCESS_CONTROL', [1, 2, 4, 2], ['Processus de départ non outillé', 'Revue des accès irrégulière'], ['A.5.18', 'A.6.5', 'A.5.16', 'A.8.2'], 3, 3],
            ['third-country-transfer', 'Transfert de données hors Union sans garanties appropriées', 'Des données personnelles sont transmises vers un pays tiers sans base juridique ni mesures de protection suffisantes.', 'COMPLIANCE', 'Non-conformité réglementaire', 'REGULATORY', [0, 1, 3, 3], ['Cartographie des transferts absente', 'Clauses contractuelles non vérifiées'], ['A.5.34', 'A.5.31', 'A.5.20', 'A.5.14'], 3, 4],
            ['faulty-release', 'Mise en production défaillante d’un système critique', 'Une évolution déployée sans tests suffisants dégrade ou interrompt un service essentiel.', 'CONTINUITY', 'Défaillance de changement', 'CHANGE_FAILURE', [4, 3, 1, 1], ['Gestion des changements informelle', 'Environnements de test non représentatifs'], ['A.8.32', 'A.8.31', 'A.8.29', 'A.8.33'], 3, 3],
            ['application-data-fraud', 'Altération de données applicatives à des fins frauduleuses', 'Un utilisateur ou un attaquant modifie des données métier (paie, facturation) pour détourner des fonds.', 'CYBER', 'Fraude applicative', 'FRAUD', [1, 4, 2, 4], ['Contrôles d’intégrité absents', 'Traçabilité des modifications insuffisante'], ['A.8.3', 'A.8.15', 'A.5.15', 'A.8.26'], 2, 4],
            ['backup-restore-failure', 'Impossibilité de restaurer après un incident', 'Les sauvegardes sont corrompues, incomplètes ou la restauration dépasse la durée d’interruption tolérée.', 'CONTINUITY', 'Défaillance de sauvegarde', 'BACKUP_FAILURE', [4, 3, 0, 1], ['Restaurations jamais testées', 'Périmètre de sauvegarde incomplet'], ['A.8.13', 'A.5.30', 'A.8.14'], 3, 5],
            ['shadow-ai-leak', 'Fuite de données via un outil d’IA générative non maîtrisé', 'Des collaborateurs saisissent des données sensibles dans un service d’IA externe non approuvé.', 'AI', 'Usage non maîtrisé de l’IA', 'DATA_LEAKAGE', [0, 1, 4, 2], ['Aucune règle d’usage de l’IA', 'Absence de contrôle des flux sortants'], ['A.5.10', 'A.8.12', 'A.5.19', 'A.6.3'], 4, 3],
            ['late-incident-notification', 'Notification tardive d’un incident significatif à l’autorité', 'Un incident majeur n’est pas qualifié ni notifié dans les délais réglementaires (NIS2, DORA, RGPD).', 'COMPLIANCE', 'Non-respect d’une obligation de notification', 'REGULATORY', [0, 0, 1, 4], ['Processus de qualification des incidents absent', 'Contacts autorités non tenus à jour'], ['A.5.24', 'A.5.25', 'A.5.26', 'A.5.5'], 3, 4],
        ];

        return array_map(static fn (array $r): array => [
            'key' => $r[0], 'title' => $r[1], 'description' => $r[2], 'family' => $r[3], 'threat' => $r[4], 'threatCategory' => $r[5],
            'dicp' => ['availability' => $r[6][0], 'integrity' => $r[6][1], 'confidentiality' => $r[6][2], 'proof' => $r[6][3]],
            'vulnerabilities' => $r[7], 'controls' => $r[8], 'likelihood' => $r[9], 'impact' => $r[10],
        ], $rows);
    }
}
