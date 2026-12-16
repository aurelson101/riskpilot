<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\PlatformIntegrationRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: PlatformIntegrationRepository::class)]
#[ORM\Table(name: 'platform_integrations')]
#[ORM\Index(columns: ['organization_id', 'type', 'enabled'], name: 'idx_integration_tenant_type')]
class PlatformIntegration
{
    public const TYPES = ['OIDC', 'SAML', 'SCIM', 'DIRECTORY', 'API_KEY', 'WEBHOOK', 'CONNECTOR'];
    public const PROVIDERS = ['GOOGLE_WORKSPACE', 'MICROSOFT_ENTRA', 'KEYCLOAK', 'AUTHENTIK', 'ACTIVE_DIRECTORY', 'JIRA', 'SERVICENOW', 'GENERIC'];
    public const SCOPES = ['risks:read', 'controls:read', 'actions:read', 'events:write', 'scim:write', 'scim:groups', 'workspace:evidence:submit'];

    #[ORM\Id, ORM\GeneratedValue, ORM\Column] private ?int $id = null;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private Organization $organization;
    #[ORM\Column(length: 20)] private string $type;
    #[ORM\Column(length: 30)] private string $provider;
    #[ORM\Column(length: 120)] private string $name;
    /** @var array<string, mixed> */
    #[ORM\Column(type: 'json')] private array $configuration;
    #[ORM\Column(length: 16, nullable: true)] private ?string $credentialPrefix = null;
    #[ORM\Column(length: 64, nullable: true)] private ?string $secretHash = null;
    #[ORM\Column(type: 'text', nullable: true)] private ?string $encryptedCredential = null;
    #[ORM\Column] private bool $enabled;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    #[ORM\Column] private \DateTimeImmutable $updatedAt;
    #[ORM\Column(nullable: true)] private ?\DateTimeImmutable $lastUsedAt = null;
    /** @param array<string, mixed> $configuration */
    public function __construct(Organization $organization, string $type, string $provider, string $name, array $configuration, bool $enabled = false)
    {
        $type = strtoupper(trim($type));
        $provider = strtoupper(trim($provider));
        if (!in_array($type, self::TYPES, true) || !in_array($provider, self::PROVIDERS, true)) {
            throw new \InvalidArgumentException('Type, fournisseur ou nom d’intégration invalide.');
        }
        $this->validateName($name);
        $this->validateConfiguration($type, $configuration);
        $this->organization = $organization;
        $this->type = $type;
        $this->provider = $provider;
        $this->name = trim($name);
        $this->configuration = $configuration;
        $this->enabled = $enabled;
        $this->createdAt = $this->updatedAt = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getOrganization(): Organization
    {
        return $this->organization;
    }

    public function getType(): string
    {
        return $this->type;
    }

    public function getProvider(): string
    {
        return $this->provider;
    }

    public function getName(): string
    {
        return $this->name;
    }

    /** @return array<string, mixed> */
    public function getConfiguration(): array
    {
        return $this->configuration;
    }

    public function getCredentialPrefix(): ?string
    {
        return $this->credentialPrefix;
    }

    public function getEncryptedCredential(): ?string
    {
        return $this->encryptedCredential;
    }

    public function setEncryptedCredential(string $value): void
    {
        if (!in_array($this->type, ['DIRECTORY', 'OIDC', 'SAML'], true) || '' === $value) {
            throw new \LogicException('Credential annuaire invalide.');
        }
        $this->encryptedCredential = $value;
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function isEnabled(): bool
    {
        return $this->enabled;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getUpdatedAt(): \DateTimeImmutable
    {
        return $this->updatedAt;
    }

    public function getLastUsedAt(): ?\DateTimeImmutable
    {
        return $this->lastUsedAt;
    }

    public function isCredentialConfigured(): bool
    {
        if ('SAML' === $this->type) {
            return $this->hasCredentialIn($this->configuration);
        }

        return in_array($this->type, ['DIRECTORY', 'OIDC'], true) ? null !== $this->encryptedCredential : null !== $this->secretHash;
    }

    /** @param array<string, mixed> $configuration */
    private function hasCredentialIn(array $configuration): bool
    {
        // SAML : aucun secret partagé, le certificat public du fournisseur sert à vérifier les signatures.
        return 'SAML' === $this->type ? is_string($configuration['idpCertificate'] ?? null) && '' !== trim($configuration['idpCertificate']) : null !== $this->encryptedCredential;
    }

    public function getCredentialExpiresAt(): ?\DateTimeImmutable
    {
        $value = $this->configuration['expiresAt'] ?? null;
        if ('API_KEY' !== $this->type || !is_string($value) || '' === $value) {
            return null;
        }
        try {
            return new \DateTimeImmutable($value);
        } catch (\Exception) {
            return null;
        }
    }

    public function isCredentialExpired(?\DateTimeImmutable $now = null): bool
    {
        $expiresAt = $this->getCredentialExpiresAt();

        return null !== $expiresAt && $expiresAt <= ($now ?? new \DateTimeImmutable());
    }

    public function setCredential(string $plainSecret): void
    {
        if (!in_array($this->type, ['API_KEY', 'WEBHOOK', 'CONNECTOR'], true)) {
            throw new \LogicException('Cette intégration ne porte pas de secret technique.');
        }
        $this->credentialPrefix = substr($plainSecret, 0, 12);
        $this->secretHash = hash('sha256', $plainSecret);
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function verifies(string $plainSecret): bool
    {
        return null !== $this->secretHash && hash_equals($this->secretHash, hash('sha256', $plainSecret));
    }

    public function rotateCredential(string $plainSecret, \DateTimeImmutable $expiresAt): void
    {
        if ('API_KEY' !== $this->type || $expiresAt <= new \DateTimeImmutable()) {
            throw new \InvalidArgumentException('Rotation de clé API invalide.');
        }
        $this->configuration['expiresAt'] = $expiresAt->format(DATE_ATOM);
        $this->setCredential($plainSecret);
        $this->enabled = true;
    }

    public function revokeCredential(): void
    {
        if ('API_KEY' !== $this->type) {
            throw new \LogicException('Seule une clé API peut être révoquée.');
        }
        $this->credentialPrefix = null;
        $this->secretHash = null;
        $this->enabled = false;
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function sign(string $payload, int $timestamp): string
    {
        if ('WEBHOOK' !== $this->type || null === $this->secretHash) {
            throw new \LogicException('Signature indisponible pour cette intégration.');
        }

        return hash_hmac('sha256', $timestamp.'.'.$payload, $this->secretHash);
    }

    public function markUsed(): bool
    {
        $now = new \DateTimeImmutable();
        if (null !== $this->lastUsedAt && $this->lastUsedAt > $now->modify('-5 minutes')) {
            return false;
        }
        $this->lastUsedAt = $now;

        return true;
    }

    /** @param array<string, mixed> $configuration */
    public function update(string $name, array $configuration, bool $enabled): void
    {
        if ('API_KEY' === $this->type && ($configuration['expiresAt'] ?? null) !== ($this->configuration['expiresAt'] ?? null)) {
            throw new \InvalidArgumentException('Utilisez la rotation pour modifier la validité de la clé API.');
        }
        $this->validateName($name);
        if ($enabled && 'API_KEY' === $this->type && (!$this->isCredentialConfigured() || $this->isCredentialExpired())) {
            throw new \InvalidArgumentException('La clé API est révoquée ou expirée : effectuez une rotation avant de l’activer.');
        }
        $this->validateConfiguration($this->type, $configuration);
        $linkable = true === ($configuration['linkScimExternalId'] ?? false);
        if ($enabled && in_array($this->type, ['OIDC', 'SAML'], true) && (!$this->hasCredentialIn($configuration) || ([] === ($configuration['accountMappings'] ?? []) && !$linkable))) {
            throw new \InvalidArgumentException('Le SSO exige un secret (OIDC) ou un certificat (SAML) et au moins un compte associé, ou le rattachement par SCIM externalId.');
        }
        $this->name = trim($name);
        $this->configuration = $configuration;
        $this->enabled = $enabled;
        $this->updatedAt = new \DateTimeImmutable();
    }

    /** @param array<array-key, mixed> $mappings */
    private function validateAccountMappings(array $mappings): void
    {
        $subjects = [];
        $users = [];
        foreach ($mappings as $mapping) {
            if (!is_array($mapping) || !is_int($mapping['userId'] ?? null) || $mapping['userId'] < 1
                || !is_string($mapping['subject'] ?? null) || '' === trim($mapping['subject']) || strlen($mapping['subject']) > 255
                || preg_match('/[\x00-\x20\x7f]/', $mapping['subject'])
                || in_array($mapping['subject'], $subjects, true) || in_array($mapping['userId'], $users, true)) {
                throw new \InvalidArgumentException('Chaque compte doit avoir un identifiant fournisseur unique et un utilisateur unique.');
            }
            $subjects[] = $mapping['subject'];
            $users[] = $mapping['userId'];
        }
    }

    /** @param array<string, mixed> $configuration */
    private function validateSaml(array $configuration): void
    {
        $mappings = $configuration['accountMappings'] ?? [];
        if (!is_array($mappings) || !array_is_list($mappings) || count($mappings) > 200) {
            throw new \InvalidArgumentException('Les associations de comptes SAML doivent être une liste de 200 éléments au plus.');
        }
        $this->validateAccountMappings($mappings);
        $entity = $configuration['spEntityId'] ?? null;
        if (null !== $entity && (!is_string($entity) || '' === trim($entity) || strlen($entity) > 512 || preg_match('/[\x00-\x20\x7f]/', $entity))) {
            throw new \InvalidArgumentException('L’identifiant de service SAML est invalide.');
        }
        $issuer = (string) $configuration['issuer'];
        if (strlen($issuer) > 512 || preg_match('/[\x00-\x20\x7f]/', $issuer)) {
            throw new \InvalidArgumentException('L’identifiant (entityID) du fournisseur SAML est invalide.');
        }
        if (!is_string($configuration['ssoUrl'] ?? null) || !$this->validHttpsUrl($configuration['ssoUrl'])) {
            throw new \InvalidArgumentException('L’adresse de connexion SAML doit être une URL HTTPS valide.');
        }
        $certificate = $configuration['idpCertificate'] ?? '';
        if (!is_string($certificate) || strlen($certificate) > 8192 || str_contains($certificate, 'PRIVATE KEY') || false === @openssl_x509_read($certificate)) {
            throw new \InvalidArgumentException('Le certificat du fournisseur SAML doit être un certificat X.509 public au format PEM.');
        }
        $slo = $configuration['sloUrl'] ?? null;
        if (null !== $slo && '' !== $slo && (!is_string($slo) || !$this->validHttpsUrl($slo))) {
            throw new \InvalidArgumentException('L’adresse de déconnexion SAML (SingleLogoutService) doit être une URL HTTPS valide.');
        }
        if (array_key_exists('encryptAssertions', $configuration) && !is_bool($configuration['encryptAssertions'])) {
            throw new \InvalidArgumentException('encryptAssertions doit être un booléen.');
        }
        $spCertificate = $configuration['spCertificate'] ?? null;
        if (null !== $spCertificate && (!is_string($spCertificate) || strlen($spCertificate) > 8192 || str_contains($spCertificate, 'PRIVATE KEY') || false === @openssl_x509_read($spCertificate))) {
            throw new \InvalidArgumentException('Le certificat de chiffrement du service est invalide.');
        }
        $this->validateRoleMappings($configuration, true);
    }

    /** @param array<string, mixed> $configuration */
    private function validateRoleMappings(array $configuration, bool $attribute = false): void
    {
        $mappings = $configuration['roleMappings'] ?? [];
        $path = $configuration['roleClaim'] ?? null;
        if (!is_array($mappings) || !array_is_list($mappings) || count($mappings) > 50) {
            throw new \InvalidArgumentException('Les correspondances de rôles doivent être une liste de 50 éléments au plus.');
        }
        if ([] === $mappings) {
            return;
        }
        if (!is_string($path) || ($attribute ? strlen($path) > 200 || 1 === preg_match('/[\x00-\x1f\x7f]/', $path) : 1 !== preg_match('/^[A-Za-z0-9_:-]{1,80}(\.[A-Za-z0-9_:-]{1,80}){0,3}$/D', $path))) {
            throw new \InvalidArgumentException('La revendication des groupes est invalide (exemple : groups ou realm_access.roles).');
        }
        foreach ($mappings as $mapping) {
            if (!is_array($mapping) || !is_string($mapping['group'] ?? null) || '' === trim($mapping['group']) || strlen($mapping['group']) > 200
                || !in_array($mapping['role'] ?? null, \App\Security\OidcRoleMapper::ASSIGNABLE_ROLES, true)) {
                throw new \InvalidArgumentException('Chaque correspondance associe un groupe à un rôle autorisé : les rôles d’administration ne peuvent pas être attribués par le fournisseur.');
            }
        }
    }

    /** @param array<string, mixed> $configuration */
    private function validateConfiguration(string $type, array $configuration): void
    {
        $json = json_encode($configuration);
        if (false === $json || strlen($json) > 65536) {
            throw new \InvalidArgumentException('La configuration doit rester inférieure à 64 Kio et être sérialisable.');
        }
        $this->rejectPlainSecrets($configuration);
        foreach (['issuer', 'url', 'baseUrl', 'direction', 'conflictStrategy', 'host', 'baseDn', 'bindDn', 'userFilter', 'testUsername', 'caCertificate', 'idpCertificate', 'ssoUrl', 'spEntityId', 'sloUrl', 'spCertificate'] as $key) {
            if (array_key_exists($key, $configuration) && !is_string($configuration[$key])) {
                throw new \InvalidArgumentException('Un champ de configuration textuel est invalide.');
            }
        }
        if (in_array($type, ['OIDC', 'SAML'], true) && '' === trim((string) ($configuration['issuer'] ?? ''))) {
            throw new \InvalidArgumentException('L’émetteur de l’identité est obligatoire.');
        }
        if ('OIDC' === $type && !$this->validHttpsUrl($configuration['issuer'])) {
            throw new \InvalidArgumentException('L’émetteur OIDC doit être une URL HTTPS valide.');
        }
        if ('OIDC' === $type) {
            $clientId = $configuration['clientId'] ?? null;
            $mappings = $configuration['accountMappings'] ?? null;
            if (!is_string($clientId) || '' === trim($clientId) || strlen($clientId) > 512 || preg_match('/[\x00-\x20\x7f]/', $clientId)
                || !is_array($mappings) || !array_is_list($mappings) || count($mappings) > 200) {
                throw new \InvalidArgumentException('Identifiant client et associations de comptes OIDC requis.');
            }
            $this->validateAccountMappings($mappings);
            $this->validateRoleMappings($configuration);
            if (isset($configuration['hostedDomain']) && (!is_string($configuration['hostedDomain']) || false === filter_var($configuration['hostedDomain'], FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME))) {
                throw new \InvalidArgumentException('Le domaine Google Workspace est invalide.');
            }
        }
        if ('SAML' === $type) {
            $this->validateSaml($configuration);
        }
        if (array_key_exists('linkScimExternalId', $configuration) && !is_bool($configuration['linkScimExternalId'])) {
            throw new \InvalidArgumentException('linkScimExternalId doit être un booléen.');
        }
        if ('API_KEY' === $type) {
            $scopes = $configuration['scopes'] ?? [];
            if (!is_array($scopes) || !array_is_list($scopes) || count(array_filter($scopes, 'is_string')) !== count($scopes)) {
                throw new \InvalidArgumentException('Les portées doivent être une liste de chaînes.');
            }
            if ([] === $scopes || [] !== array_diff($scopes, self::SCOPES)) {
                throw new \InvalidArgumentException('Les portées de la clé API sont invalides.');
            }
            if (isset($configuration['expiresAt'])) {
                $value = $configuration['expiresAt'];
                $date = is_string($value) ? \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:sP', $value) : false;
                $errors = \DateTimeImmutable::getLastErrors();
                if (false === $date || (false !== $errors && ($errors['warning_count'] || $errors['error_count']))) {
                    throw new \InvalidArgumentException('La date d’expiration de la clé API est invalide.');
                }
            }
        }
        if ('WEBHOOK' === $type) {
            $url = (string) ($configuration['url'] ?? '');
            if (!$this->validHttpsUrl($url)) {
                throw new \InvalidArgumentException('Un webhook HTTPS est obligatoire.');
            }
        }
        if ('CONNECTOR' === $type) {
            $url = (string) ($configuration['baseUrl'] ?? '');
            $direction = strtoupper((string) ($configuration['direction'] ?? ''));
            $conflictStrategy = strtoupper((string) ($configuration['conflictStrategy'] ?? ''));
            $fieldOwnership = (array) ($configuration['fieldOwnership'] ?? []);
            foreach ($fieldOwnership as $field => $owner) {
                if (!is_string($field) || '' === trim($field) || !is_string($owner) || '' === trim($owner) || strlen($field) > 120 || strlen($owner) > 120) {
                    throw new \InvalidArgumentException('La propriété des champs doit associer des noms à des sources explicites.');
                }
            }
            if (!$this->validHttpsUrl($url) || !in_array($direction, ['IMPORT', 'EXPORT', 'BIDIRECTIONAL'], true) || !in_array($conflictStrategy, ['SOURCE_WINS', 'RISKPILOT_WINS', 'MANUAL'], true) || [] === $fieldOwnership) {
                throw new \InvalidArgumentException('Le connecteur exige une URL HTTPS, un sens, une stratégie de conflit et la propriété des champs.');
            }
        }
        if ('DIRECTORY' === $type) {
            $host = trim((string) ($configuration['host'] ?? ''));
            $port = $configuration['port'] ?? 636;
            if (!is_int($port)) {
                throw new \InvalidArgumentException('Le port LDAPS doit être un entier.');
            }
            $baseDn = trim((string) ($configuration['baseDn'] ?? ''));
            $bindDn = trim((string) ($configuration['bindDn'] ?? ''));
            $userFilter = trim((string) ($configuration['userFilter'] ?? ''));
            $testUsername = trim((string) ($configuration['testUsername'] ?? 'riskpilot-validation'));
            $groupMappings = $configuration['groupMappings'] ?? null;
            if (!is_array($groupMappings) || array_is_list($groupMappings)) {
                throw new \InvalidArgumentException('Les groupes LDAPS doivent être associés explicitement à des rôles.');
            }
            foreach ($groupMappings as $groupDn => $role) {
                if (!is_string($groupDn) || '' === trim($groupDn) || strlen($groupDn) > 1024
                    || !is_string($role) || !in_array($role, [User::ROLE_VIEWER, User::ROLE_RISK_MANAGER, User::ROLE_ADMIN], true)) {
                    throw new \InvalidArgumentException('Une association de groupe LDAPS est invalide.');
                }
            }
            $ca = trim((string) ($configuration['caCertificate'] ?? ''));
            $parts = parse_url($host);
            $validHost = is_array($parts)
                && 'ldaps' === strtolower((string) ($parts['scheme'] ?? ''))
                && '' !== (string) ($parts['host'] ?? '')
                && !isset($parts['user'])
                && !isset($parts['pass'])
                && !isset($parts['query'])
                && !isset($parts['fragment'])
                && (!isset($parts['path']) || '' === $parts['path'])
                && (!isset($parts['port']) || 636 === $parts['port']);
            $validUsername = '' !== $testUsername && 180 >= strlen($testUsername) && !preg_match('/[\x00-\x1F\x7F]/', $testUsername);
            if (!$validHost || 636 !== $port || '' === $baseDn || '' === $bindDn || !str_contains($userFilter, '{username}') || !$validUsername || ('' !== $ca && (!str_contains($ca, 'BEGIN CERTIFICATE') || !str_contains($ca, 'END CERTIFICATE')))) {
                throw new \InvalidArgumentException('LDAPS exige ldaps://, port 636, base DN, bind DN, filtre utilisateur, groupes et une CA PEM valide si fournie.');
            }
        }
    }

    private function validHttpsUrl(string $url): bool
    {
        if (false === filter_var($url, FILTER_VALIDATE_URL)) {
            return false;
        }
        $parts = parse_url($url);
        if (!is_array($parts) || 'https' !== strtolower((string) ($parts['scheme'] ?? '')) || isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])) {
            return false;
        }
        $host = (string) ($parts['host'] ?? '');
        if (false !== filter_var($host, FILTER_VALIDATE_IP)) {
            return false !== filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
        }

        return str_contains($host, '.') && false !== filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME);
    }

    private function validateName(string $name): void
    {
        if ('' === trim($name) || mb_strlen(trim($name)) > 120 || preg_match('/[\x00-\x1F\x7F]/', $name)) {
            throw new \InvalidArgumentException('Le nom doit contenir 1 à 120 caractères sans caractère de contrôle.');
        }
    }

    /** @param array<mixed> $configuration */
    private function rejectPlainSecrets(array $configuration): void
    {
        foreach ($configuration as $key => $value) {
            $normalized = strtolower(str_replace(['_', '-'], '', (string) $key));
            if (in_array($normalized, ['password', 'bindpassword', 'clientsecret', 'accesstoken', 'refreshtoken', 'apikey', 'privatekey', 'secret'], true)) {
                throw new \InvalidArgumentException('Les secrets doivent utiliser les champs sécurisés dédiés, jamais la configuration.');
            }
            if (is_array($value)) {
                $this->rejectPlainSecrets($value);
            }
        }
    }
}
