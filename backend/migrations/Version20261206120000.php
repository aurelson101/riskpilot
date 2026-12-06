<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206120000 extends AbstractMigration
{
    /** Corrections d'intitulés relevées lors de la validation des packs sur les textes officiels (EUR-Lex, version française). */
    private const RETITLES = [
        ['Cyber Resilience Act (CRA)', 'ART-13.6', 'Gestion des vulnérabilités pendant la période d’assistance', 'Signalement au mainteneur de toute vulnérabilité d’un composant intégré et correction conforme à l’annexe I, partie II'],
        ['Cyber Resilience Act (CRA)', 'ART-13.8', 'Détermination d’une période d’assistance d’au moins cinq ans, sauf durée d’usage plus courte', 'Gestion efficace des vulnérabilités pendant une période d’assistance d’au moins cinq ans, sauf durée d’usage plus courte'],
        ['Cyber Resilience Act (CRA)', 'ART-24', 'Obligations des gestionnaires de logiciels libres', 'Obligations des intendants de logiciels ouverts'],
        ['Règlement européen sur l’IA (AI Act)', 'ART-71', 'Base de données de l’UE pour les systèmes à haut risque', 'Base de données de l’UE pour les systèmes à haut risque énumérés à l’annexe III'],
    ];

    public function getDescription(): string
    {
        return 'Correction d’intitulés de packs après validation sur les textes officiels (ne modifie que les lignes inchangées).';
    }

    public function up(Schema $schema): void
    {
        foreach (self::RETITLES as [$framework, $reference, $old, $new]) {
            $this->addSql(
                'UPDATE requirements SET title = :new WHERE reference = :reference AND title = :old AND framework_id IN (SELECT id FROM frameworks WHERE name = :framework)',
                ['new' => $new, 'reference' => $reference, 'old' => $old, 'framework' => $framework],
            );
        }
    }

    public function down(Schema $schema): void
    {
        foreach (self::RETITLES as [$framework, $reference, $old, $new]) {
            $this->addSql(
                'UPDATE requirements SET title = :old WHERE reference = :reference AND title = :new AND framework_id IN (SELECT id FROM frameworks WHERE name = :framework)',
                ['old' => $old, 'reference' => $reference, 'new' => $new, 'framework' => $framework],
            );
        }
    }
}
