<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261230100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute un verrou optimiste aux documents ISMS.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE isms_documents ADD lock_version INT DEFAULT 1 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE isms_documents DROP lock_version');
    }
}
