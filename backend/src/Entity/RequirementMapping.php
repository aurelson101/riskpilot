<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\RequirementMappingRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: RequirementMappingRepository::class)]
#[ORM\Table(name: 'requirement_mappings')]
#[ORM\Index(name: 'idx_mapping_reviewer', columns: ['reviewed_by_id'])]
#[ORM\UniqueConstraint(name: 'uniq_requirement_mapping_org_pair', columns: ['organization_id', 'source_requirement_id', 'target_requirement_id'])]
class RequirementMapping
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column] private ?int $id = null;
    #[ORM\ManyToOne] #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private Organization $organization;
    #[ORM\ManyToOne] #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private Requirement $sourceRequirement;
    #[ORM\ManyToOne] #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private Requirement $targetRequirement;
    #[ORM\Column] private int $coveragePercent;
    #[ORM\Column] private bool $inheritEvidence;
    #[ORM\Column(type: 'text', nullable: true)] private ?string $rationale = null;
    #[ORM\ManyToOne] #[ORM\JoinColumn(nullable: false, onDelete: 'RESTRICT')] private User $createdBy;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    public const RELATION_TYPES = ['UNSPECIFIED', 'EQUIVALENT', 'PARTIAL', 'RELATED'];
    public const PROVENANCES = ['MANUAL', 'STARTER_CATALOG'];

    #[ORM\Column(length: 24, options: ['default' => 'UNSPECIFIED'])] private string $relationType;
    #[ORM\Column(length: 24, options: ['default' => 'MANUAL'])] private string $provenance;
    #[ORM\ManyToOne] #[ORM\JoinColumn(onDelete: 'RESTRICT')] private ?User $reviewedBy = null;
    #[ORM\Column(nullable: true)] private ?\DateTimeImmutable $reviewedAt = null;
    public function __construct(Organization $organization, Requirement $source, Requirement $target, int $coveragePercent, bool $inheritEvidence, User $createdBy, ?string $rationale, string $relationType = 'UNSPECIFIED', string $provenance = 'MANUAL')
    {
        if ($source === $target || $coveragePercent < 1 || $coveragePercent > 100
            || !in_array($relationType, self::RELATION_TYPES, true)
            || !in_array($provenance, self::PROVENANCES, true)) {
            throw new \InvalidArgumentException('Correspondance d’exigences invalide.');
        } $this->organization = $organization;
        $this->sourceRequirement = $source;
        $this->targetRequirement = $target;
        $this->coveragePercent = $coveragePercent;
        $this->inheritEvidence = $inheritEvidence;
        $this->createdBy = $createdBy;
        $this->rationale = null === $rationale || '' === trim($rationale) ? null : trim($rationale);
        $this->relationType = $relationType;
        $this->provenance = $provenance;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getOrganization(): Organization
    {
        return $this->organization;
    }

    public function getSourceRequirement(): Requirement
    {
        return $this->sourceRequirement;
    }

    public function getTargetRequirement(): Requirement
    {
        return $this->targetRequirement;
    }

    public function getCoveragePercent(): int
    {
        return $this->coveragePercent;
    }

    public function doesInheritEvidence(): bool
    {
        return $this->inheritEvidence;
    }

    public function getRelationType(): string
    {
        return $this->relationType;
    }

    public function getProvenance(): string
    {
        return $this->provenance;
    }

    public function getReviewedBy(): ?User
    {
        return $this->reviewedBy;
    }

    public function getReviewedAt(): ?\DateTimeImmutable
    {
        return $this->reviewedAt;
    }

    public function approve(User $reviewer, ?string $relationType = null): void
    {
        if ($reviewer->getOrganization() !== $this->organization || $reviewer->getId() === $this->createdBy->getId()) {
            throw new \DomainException('La validation exige un autre réviseur de la même organisation.');
        }

        if (null === $this->reviewedAt) {
            if ('UNSPECIFIED' === $this->relationType) {
                if (null === $relationType || 'UNSPECIFIED' === $relationType || !in_array($relationType, self::RELATION_TYPES, true)) {
                    throw new \InvalidArgumentException('Choisissez un type de correspondance avant de valider.');
                }
                $this->relationType = $relationType;
            } elseif (null !== $relationType && $relationType !== $this->relationType) {
                throw new \InvalidArgumentException('Le type proposé à la création ne peut pas être modifié pendant la validation.');
            }

            $this->reviewedBy = $reviewer;
            $this->reviewedAt = new \DateTimeImmutable();
        }
    }

    public function getRationale(): ?string
    {
        return $this->rationale;
    }

    public function getCreatedBy(): User
    {
        return $this->createdBy;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }
}
