import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "../api/client";
import { McpConfigReview } from "./McpConfigReview";

it("keeps the file local and saves only the findings as native evidence", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { id: 8 } });
  try {
    const onSaved = vi.fn();
    render(<McpConfigReview analysisId={42} english onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: "Check MCP files" }));
    const file = new File([], "mcp.json");
    Object.defineProperty(file, "text", {
      value: async () =>
        '{"mcpServers":{"demo":{"env":{"API_KEY":"fixture-only-secret"}}}}',
    });
    fireEvent.change(screen.getByLabelText("MCP configuration files"), {
      target: { files: [file] },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Run checks" }).closest("form")!,
    );

    expect(
      await screen.findByText(/Replace the inline credential/),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save results" }));
    expect(
      await screen.findByText("Check saved as a draft."),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      "/analysis-workspace/analyses/42/artifacts",
      expect.objectContaining({
        kind: "EVIDENCE",
        payload: expect.objectContaining({ source: "riskpilot-mcp-config-v1" }),
      }),
    );
    expect(JSON.stringify(post.mock.calls)).not.toContain(
      "fixture-only-secret",
    );
    expect(onSaved).toHaveBeenCalledOnce();
  } finally {
    post.mockRestore();
  }
});
