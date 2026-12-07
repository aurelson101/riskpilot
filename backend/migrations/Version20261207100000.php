<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261207100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Lie les processus de continuité (PCA/PRA) aux fournisseurs dont ils dépendent.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE continuity_process_third_parties (continuity_process_id INT NOT NULL, third_party_id INT NOT NULL, PRIMARY KEY (continuity_process_id, third_party_id))');
        $this->addSql('CREATE INDEX IDX_45BFADCA9EF9C5BF ON continuity_process_third_parties (continuity_process_id)');
        $this->addSql('CREATE INDEX IDX_45BFADCA54C4149C ON continuity_process_third_parties (third_party_id)');
        $this->addSql('ALTER TABLE continuity_process_third_parties ADD CONSTRAINT FK_45BFADCA9EF9C5BF FOREIGN KEY (continuity_process_id) REFERENCES continuity_processes (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE continuity_process_third_parties ADD CONSTRAINT FK_45BFADCA54C4149C FOREIGN KEY (third_party_id) REFERENCES third_parties (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE continuity_process_third_parties');
    }
}
