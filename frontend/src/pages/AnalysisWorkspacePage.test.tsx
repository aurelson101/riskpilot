import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AnalysisWorkspacePage } from "./AnalysisWorkspacePage";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({ user: { id: 2, locale: "en", roles: ["ROLE_ADMIN"] } }),
}));

vi.mock("../components/confirmation-context", () => ({
  useConfirmation: () => vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("keeps older external evidence reachable when the first page contains only manual evidence", async () => {
  const analysis = {
    id: 1,
    key: "pilot",
    version: 1,
    method: "SIMPLIFIED",
    title: "Pilot analysis",
    status: "APPROVED",
    completeness: 100,
    qualityFindings: [],
    createdById: 1,
  };
  const olderEvidence = {
    id: 1,
    title: "Older signed evidence",
    status: "PENDING_REVIEW",
    ownerId: 1,
    idempotencyKey: "external-evidence:fixture",
    payload: { _external: { digest: "synthetic" } },
  };
  const artifactsUrl = "/analysis-workspace/analyses/1/artifacts";
  const get = vi
    .spyOn(api, "get")
    .mockResolvedValueOnce({ data: { items: [analysis] } })
    .mockResolvedValueOnce({
      data: {
        items: Array.from({ length: 100 }, (_, index) => ({
          id: index + 2,
          payload: {},
        })),
      },
    })
    .mockResolvedValueOnce({ data: { items: [olderEvidence] } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AnalysisWorkspacePage />
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByText("Pilot analysis"));
  fireEvent.click(
    await screen.findByRole("button", { name: "Load older evidence" }),
  );

  expect(
    await screen.findByText("Older signed evidence · Pending review"),
  ).toBeInTheDocument();
  expect(get).toHaveBeenCalledWith(
    artifactsUrl,
    expect.objectContaining({
      params: expect.objectContaining({ kind: "EVIDENCE", page: 2 }),
    }),
  );
  expect(
    screen.queryByRole("button", { name: "Load older evidence" }),
  ).not.toBeInTheDocument();
});
