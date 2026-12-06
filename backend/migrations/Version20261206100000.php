<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Échéance cible de traitement des scénarios de risque.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE risk_scenarios ADD target_treatment_date TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE risk_scenarios DROP target_treatment_date');
    }
}
