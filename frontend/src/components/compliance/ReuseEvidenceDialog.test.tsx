import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ReuseEvidenceDialog } from "./ReuseEvidenceDialog";

vi.mock("../../api/client", () => ({ api: { get: vi.fn() } }));

it("ne lie que les références choisies après confirmation et conserve les liens existants", async () => {
  const existing = "https://example.org/a";
  const shared = "https://example.org/b";
  vi.mocked(api.get).mockResolvedValueOnce({
    data: [
      {
        sourceFramework: "ISO 27001",
        sourceRequirement: "A.5",
        coveragePercent: 70,
        evidence: [existing, shared],
      },
      {
        sourceFramework: "NIS2",
        sourceRequirement: "21",
        coveragePercent: 80,
        evidence: [shared, "https://example.org/c"],
      },
    ],
  });
  const onConfirm = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReuseEvidenceDialog
        result={{
          id: 8,
          requirement: { reference: "R1" },
          evidence: [existing],
        }}
        saving={false}
        english={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    </QueryClientProvider>,
  );
  const choices = await screen.findAllByRole("checkbox");
  expect(api.get).toHaveBeenCalledWith(
    "/compliance-results/8/inherited-evidence",
  );
  expect(choices).toHaveLength(2);
  expect(choices[0]).toHaveAccessibleName(/ISO 27001.*NIS2/);
  const confirm = screen.getByRole("button", { name: /Lier les références/ });
  expect(confirm).toBeDisabled();
  fireEvent.click(choices[0]);
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  expect(onConfirm).toHaveBeenCalledWith([existing, shared]);
});
