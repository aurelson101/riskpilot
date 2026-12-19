import { expect, it } from "vitest";
import { checkMcpConfig } from "./mcpConfigCheck";

it("finds common unsafe configurations without retaining commands, endpoints, or secrets", () => {
  const report = checkMcpConfig(
    "mcp.json",
    JSON.stringify({
      mcpServers: {
        review: {
          command: "npx",
          args: ["-y", "@demo/service@latest"],
          url: "http://remote.example/mcp",
          env: { API_KEY: "fixture-only-secret" },
        },
        pinned: {
          command: "npx",
          args: ["-y", "@demo/service@1.2.3"],
          url: "http://127.0.0.1/mcp",
          env: { API_KEY: "${TEST_ENV}" },
        },
      },
    }),
  );

  expect(report).toEqual({
    file: "mcp.json",
    servers: 2,
    findings: [
      { server: "review", rule: "UNPINNED_NPX" },
      { server: "review", rule: "REMOTE_HTTP" },
      { server: "review", rule: "INLINE_CREDENTIAL" },
    ],
  });
  expect(JSON.stringify(report)).not.toMatch(
    /fixture-only-secret|remote\.example|@demo\/service/,
  );
  expect(() => checkMcpConfig("unrelated.json", '{"name":"other"}')).toThrow();
});
