<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261130150000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Qualification et validation indépendante des correspondances entre exigences.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE requirement_mappings ADD relation_type VARCHAR(24) DEFAULT 'UNSPECIFIED' NOT NULL");
        $this->addSql("ALTER TABLE requirement_mappings ADD provenance VARCHAR(24) DEFAULT 'MANUAL' NOT NULL");
        $this->addSql("UPDATE requirement_mappings SET provenance = 'STARTER_CATALOG' WHERE rationale LIKE '[Suggestion à valider]%'");
        $this->addSql('ALTER TABLE requirement_mappings ADD reviewed_by_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE requirement_mappings ADD reviewed_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('ALTER TABLE requirement_mappings ADD CONSTRAINT fk_mapping_reviewer FOREIGN KEY (reviewed_by_id) REFERENCES users (id) ON DELETE RESTRICT');
        $this->addSql('CREATE INDEX idx_mapping_reviewer ON requirement_mappings (reviewed_by_id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE requirement_mappings DROP reviewed_by_id, DROP reviewed_at, DROP relation_type, DROP provenance');
    }
}
