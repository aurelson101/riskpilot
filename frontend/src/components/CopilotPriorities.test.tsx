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
  vi.unstubAllGlobals();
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

it("conserve la relance entre filtres et onglets et copie la version modifiée", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  openCopilot(false);
  fireEvent.click(await screen.findByText("Préparer une relance"));
  fireEvent.change(screen.getByLabelText("Brouillon local"), {
    target: { value: "Relance personnalisée" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Risques ·/ }));
  fireEvent.click(screen.getByRole("tab", { name: "Discussion" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Mes priorités" }));
  fireEvent.click(screen.getByRole("button", { name: "Tout" }));
  fireEvent.click(screen.getByText("Préparer une relance"));
  expect(screen.getByLabelText("Brouillon local")).toHaveValue(
    "Relance personnalisée",
  );
  fireEvent.click(screen.getByRole("button", { name: "Copier le message" }));
  expect(await screen.findByText("Copié")).toBeVisible();
  expect(writeText).toHaveBeenCalledWith("Relance personnalisée");
  expect(api.post).not.toHaveBeenCalled();
});

it("isole un conseil de la discussion et de sa question en cours", async () => {
  openCopilot(true);
  await screen.findByText("Site confidentiel");
  fireEvent.click(screen.getByRole("tab", { name: "Discussion" }));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Question en attente" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Mes priorités" }));
  fireEvent.click(screen.getAllByText("Conseil IA")[0]);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Que faire demain ?" },
  });
  expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { answer: "Conseil de test" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
  expect(await screen.findByText("Conseil de test")).toBeVisible();
  expect(api.post).toHaveBeenCalledWith(
    "/copilot",
    expect.objectContaining({
      history: [],
      question: "Que faire demain ?",
      consent: true,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retour aux priorités" }));
  fireEvent.click(screen.getByRole("tab", { name: "Discussion" }));
  expect(screen.getByRole("textbox")).toHaveValue("Question en attente");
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
