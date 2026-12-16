<?php

declare(strict_types=1);

namespace App\Application;

final class ExternalEvidence
{
    /**
     * @param array<string, mixed> $publicKeys
     *
     * @return array{title: string, key: string, payload: array<string, mixed>, digest: string}
     */
    public function verify(string $body, array $publicKeys): array
    {
        if (strlen($body) > 262144) {
            throw new \InvalidArgumentException('EVIDENCE_TOO_LARGE');
        }
        try {
            $envelope = self::object(json_decode($body, false, 16, JSON_THROW_ON_ERROR), ['kind', 'title', 'idempotencyKey', 'payload']);
        } catch (\JsonException $error) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE', previous: $error);
        }
        // PHP collapses duplicate JSON members. Count the raw member names before trusting the decoded object.
        $matched = preg_match_all('~"(?:[^"\\\\]++|\\\\.)*"\\s*(:)?~s', $body, $tokens, PREG_SET_ORDER);
        if (false === $matched || count(array_filter($tokens, static fn (array $token): bool => isset($token[1]))) !== self::memberCount($envelope)) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }
        self::oneOf($envelope->kind, ['EVIDENCE']);
        $title = self::label($envelope->title, 160);
        if (trim($title) !== $title || !is_string($envelope->idempotencyKey) || 1 !== preg_match('/^[a-z0-9:._-]{1,128}$/D', $envelope->idempotencyKey)) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }
        $payload = self::object($envelope->payload, ['schemaVersion', 'scanner', 'target', 'summary', 'controlMappings', 'findings', 'evidenceIntegrity']);
        self::oneOf($payload->schemaVersion, ['1.0.0']);
        $scanner = self::object($payload->scanner, ['name', 'version', 'executionMode', 'executedAt']);
        self::labels($scanner, 100);
        $target = self::object($payload->target, ['assetRef', 'commitSha'], ['branch', 'environment']);
        self::labels($target, 512);
        if (1 !== preg_match('/^[a-fA-F0-9]{7,64}$/D', $target->commitSha)) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }

        $summary = self::object($payload->summary, ['status', 'totalChecks', 'passed', 'findingsCount']);
        self::oneOf($summary->status, ['PASS', 'WARN', 'FAIL']);
        self::integer($summary->totalChecks, 1000000);
        self::integer($summary->passed, $summary->totalChecks);
        $counts = self::object($summary->findingsCount, ['critical', 'high', 'medium', 'low']);
        foreach (get_object_vars($counts) as $count) {
            self::integer($count, 200);
        }
        foreach (self::items($payload->findings, 200) as $finding) {
            $finding = self::object($finding, ['findingId', 'severity', 'category', 'filePath', 'description', 'recommendation'], ['line', 'cwe']);
            foreach (get_object_vars($finding) as $field => $value) {
                if ('line' === $field) {
                    self::integer($value, 10000000);
                } else {
                    self::label($value, 4000);
                }
            }
            if (property_exists($finding, 'cwe') && 1 !== preg_match('/^CWE-[0-9]+$/D', $finding->cwe)) {
                throw new \InvalidArgumentException('INVALID_EVIDENCE');
            }
            self::oneOf($finding->severity, ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']);
        }
        $catalogs = [
            'ISO_27001_2022' => array_column((require __DIR__.'/../Domain/Compliance/Catalog/iso27001.php')['requirements'], 0),
            'ISO_42001_2023' => array_column((require __DIR__.'/../Domain/Compliance/Catalog/iso42001.php')['requirements'], 0),
        ];
        foreach (self::items($payload->controlMappings, 100, 1) as $mapping) {
            $mapping = self::object($mapping, ['framework', 'controlId', 'relevance']);
            self::oneOf($mapping->framework, array_keys($catalogs));
            self::oneOf($mapping->controlId, $catalogs[$mapping->framework]);
            self::oneOf($mapping->relevance, ['DIRECT', 'SUPPORTING']);
        }
        $integrity = self::object($payload->evidenceIntegrity, ['digestAlgorithm', 'reportDigest', 'signatureFormat', 'keyId', 'signature']);
        self::oneOf($integrity->digestAlgorithm, ['SHA-256']);
        self::oneOf($integrity->signatureFormat, ['ed25519-jcs-v1']);
        $keyId = self::label($integrity->keyId, 100);
        $hex = $publicKeys[$keyId] ?? null;
        if (!is_string($hex) || 1 !== preg_match('/^[a-fA-F0-9]{64}$/D', $hex)) {
            throw new \InvalidArgumentException('UNTRUSTED_SIGNING_KEY');
        }
        $signature = is_string($integrity->signature) && 88 === strlen($integrity->signature) ? base64_decode($integrity->signature, true) : false;
        unset($payload->evidenceIntegrity);
        $bytes = self::canonical($envelope);
        $digest = hash('sha256', $bytes);
        if (!is_string($integrity->reportDigest) || !hash_equals($digest, $integrity->reportDigest)
            || false === $signature || 64 !== strlen($signature) || base64_encode($signature) !== $integrity->signature
            || !sodium_crypto_sign_verify_detached($signature, $bytes, sodium_hex2bin($hex))) {
            throw new \InvalidArgumentException('INVALID_SIGNATURE');
        }
        $payload->evidenceIntegrity = $integrity;

        return ['title' => $title, 'key' => $envelope->idempotencyKey, 'payload' => get_object_vars($payload), 'digest' => $digest];
    }

    /**
     * @param list<string> $required
     * @param list<string> $optional
     */
    private static function object(mixed $value, array $required, array $optional = []): \stdClass
    {
        if (!$value instanceof \stdClass) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }
        $keys = array_keys(get_object_vars($value));
        if ([] !== array_diff($required, $keys) || [] !== array_diff($keys, [...$required, ...$optional])) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }

        return $value;
    }

    private static function label(mixed $value, int $max): string
    {
        if (!is_string($value) || '' === trim($value) || mb_strlen($value) > $max || str_contains($value, "\0")) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }

        return $value;
    }

    private static function labels(\stdClass $values, int $max): void
    {
        foreach (get_object_vars($values) as $value) {
            self::label($value, $max);
        }
    }

    /** @param list<string> $choices */
    private static function oneOf(mixed $value, array $choices): void
    {
        if (!in_array($value, $choices, true)) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }
    }

    private static function integer(mixed $value, int $max): void
    {
        if (!is_int($value) || $value < 0 || $value > $max) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }
    }

    /** @return list<mixed> */
    private static function items(mixed $value, int $max, int $min = 0): array
    {
        if (!is_array($value) || count($value) < $min || count($value) > $max) {
            throw new \InvalidArgumentException('INVALID_EVIDENCE');
        }

        return $value;
    }

    private static function memberCount(mixed $value): int
    {
        if ($value instanceof \stdClass) {
            return count(get_object_vars($value)) + array_sum(array_map(self::memberCount(...), get_object_vars($value)));
        }

        return is_array($value) ? array_sum(array_map(self::memberCount(...), $value)) : 0;
    }

    // Only admitted values reach this function. Object names are fixed ASCII and numbers are bounded integers.
    private static function canonical(mixed $value): string
    {
        if ($value instanceof \stdClass) {
            $fields = get_object_vars($value);
            ksort($fields, SORT_STRING);
            $pairs = [];
            foreach ($fields as $key => $field) {
                $pairs[] = self::canonical($key).':'.self::canonical($field);
            }

            return '{'.implode(',', $pairs).'}';
        }
        if (is_array($value)) {
            return '['.implode(',', array_map(self::canonical(...), $value)).']';
        }

        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS);
    }
}
