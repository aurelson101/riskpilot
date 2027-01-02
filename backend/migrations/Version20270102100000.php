<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20270102100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Trace les rédacteurs des enregistrements réglementaires.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE regulatory_records ADD contributor_ids JSON DEFAULT '[]' NOT NULL");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE regulatory_records DROP contributor_ids');
    }
}
