import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { GlobalCopilotDialog } from "./GlobalCopilotDialog";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: 1,
      locale: "fr",
      roles: ["ROLE_VIEWER"],
      organization: {
        riskThresholds: { lowMax: 4, moderateMax: 9, highMax: 15 },
      },
    },
  }),
}));
vi.mock("../api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function openCopilot(enabled: boolean, dataPolicy = "MINIMAL") {
  const data: Record<string, unknown> = {
    "/copilot/context": { enabled, dataPolicy },
    "/actions": [
      {
        id: 1,
        title: "Relance du fournisseur",
        owner: { id: 1 },
        progress: 20,
        status: "BLOCKED",
        storedStatus: "BLOCKED",
        priority: "HIGH",
        dueDate: "2099-02-01",
      },
      {
        id: 2,
        title: "Clôturée",
        owner: { id: 1 },
        progress: 0,
        status: "COMPLETED",
      },
      {
        id: 3,
        title: "Annulée",
        owner: { id: 1 },
        progress: 0,
        status: "CANCELLED",
      },
    ],
    "/risks": [
      {
        id: 1,
        title: "Site confidentiel",
        status: "APPROVED",
        riskOwner: { id: 2 },
        treatmentOverdue: true,
        targetTreatmentDate: "2020-05-01",
        currentRiskScore: 18,
      },
      { id: 2, title: "Accepté", status: "ACCEPTED", riskOwner: { id: 1 } },
    ],
  };
  vi.mocked(api.get).mockImplementation(async (path) => ({ data: data[path] }));
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <GlobalCopilotDialog open onClose={() => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

it("classe les retards avant les blocages et filtre par responsable sans IA", async () => {
  openCopilot(false);
  await screen.findByText("Site confidentiel");
  expect(
    screen.getAllByRole("button", { name: /^Voir/ }).map((b) => b.textContent),
  ).toEqual(["Voir le risque", "Voir l’action"]);
  expect(screen.getByText(/Avancement moyen des actions/)).toHaveTextContent(
    "60 %",
  );
  expect(screen.queryByText("Conseil IA")).toBeNull();
  fireEvent.click(screen.getByText("À ma charge"));
  expect(screen.queryByText("Site confidentiel")).toBeNull();
  expect(screen.getByText("Relance du fournisseur")).toBeVisible();
  expect(api.post).not.toHaveBeenCalled();
});

it.each(["MINIMAL", "CONTEXTUAL"])(
  "prépare un conseil %s sans envoi et exige le consentement",
  async (policy) => {
    openCopilot(true, policy);
    fireEvent.click((await screen.findAllByText("Conseil IA"))[0]);
    const question = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(question.value).toContain("plan de traitement");
    expect(question.value.includes("Site confidentiel")).toBe(
      policy === "CONTEXTUAL",
    );
    const send = screen.getByRole("button", { name: "Envoyer" });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(send).toBeEnabled();
    expect(api.post).not.toHaveBeenCalled();
  },
);
