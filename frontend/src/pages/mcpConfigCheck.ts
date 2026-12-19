export const mcpReviewSource = "riskpilot-mcp-config-v1";

const rules = {
  UNPINNED_NPX: {
    fr: "Indiquer une version exacte du paquet npx.",
    en: "Pin the npx package to an exact version.",
  },
  REMOTE_HTTP: {
    fr: "Utiliser HTTPS pour ce serveur MCP distant.",
    en: "Use HTTPS for this remote MCP server.",
  },
  INLINE_CREDENTIAL: {
    fr: "Remplacer la valeur sensible en clair par une référence à un secret.",
    en: "Replace the inline credential with a secret reference.",
  },
} as const;

export type McpFinding = { rule: keyof typeof rules; server: string };

export type McpCheck = {
  file: string;
  servers: number;
  findings: McpFinding[];
};

function record(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

export function mcpRecommendation(finding: McpFinding, english: boolean) {
  return rules[finding.rule]?.[english ? "en" : "fr"] ?? finding.rule;
}

export function checkMcpConfig(file: string, text: string): McpCheck {
  const config = record(JSON.parse(text.replace(/^\uFEFF/, "")));
  const servers = record(config?.mcpServers ?? config?.servers);
  if (!servers) throw new Error("Unrecognized MCP configuration");
  if (Object.keys(servers).length > 100)
    throw new Error("Too many MCP servers");

  const findings: McpFinding[] = [];
  for (const [name, rawConfig] of Object.entries(servers)) {
    const server = record(rawConfig);
    if (!server) throw new Error("Invalid MCP server configuration");
    const label = name.slice(0, 100);
    const command =
      typeof server.command === "string" &&
      server.command.split(/[\\/]/).at(-1);
    if (
      command &&
      /^npx(?:\.cmd)?$/i.test(command) &&
      Array.isArray(server.args)
    ) {
      const arg = server.args.find(
        (value) => !["-y", "--yes", "--no-install", "--"].includes(value),
      );
      const pkg =
        typeof arg === "string" &&
        /^(?:@[\w.-]+\/)?\w[\w.-]*(?:@([^\s]+))?$/.exec(arg);
      if (
        pkg &&
        !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(pkg[1] ?? "")
      ) {
        findings.push({ rule: "UNPINNED_NPX", server: label });
      }
    }

    if (typeof server.url === "string") {
      try {
        const url = new URL(server.url);
        if (
          url.protocol === "http:" &&
          !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        ) {
          findings.push({ rule: "REMOTE_HTTP", server: label });
        }
      } catch {
        // A runtime-resolved endpoint is outside this static check.
      }
    }

    if (
      Object.entries(record(server.env) ?? {}).some(
        ([key, value]) =>
          /(?:TOKEN|API_?KEY|SECRET|PASSWORD|PRIVATE_?KEY)$/i.test(key) &&
          typeof value === "string" &&
          Boolean(value.trim()) &&
          !/^(?:\$|\{\{|%)/.test(value.trim()),
      )
    ) {
      findings.push({ rule: "INLINE_CREDENTIAL", server: label });
    }
  }
  return {
    file: file.slice(0, 160),
    servers: Object.keys(servers).length,
    findings,
  };
}
