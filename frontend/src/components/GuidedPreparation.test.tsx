import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { GlobalCopilotDialog } from "./GlobalCopilotDialog";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: 7,
      roles: ["ROLE_ADMIN"],
      locale: "fr",
      organization: {
        riskThresholds: { lowMax: 4, moderateMax: 9, highMax: 16 },
      },
    },
  }),
}));
vi.mock("../api/client", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function prepare(kind: string, text: string, enabled = false) {
  const data: Record<string, unknown> = {
    "/copilot/context": { enabled },
    "/audit-management/programs": [{ year: 2026, title: "Audit existant" }],
    "/copilot/compliance-catalog": { items: [] },
    "/risks": [
      {
        id: 8,
        status: "APPROVED",
        title: "Risque SI",
        riskOwner: { id: 7 },
        currentRiskScore: 9,
      },
    ],
    "/users": [{ id: 7, firstName: "Test", lastName: "Admin" }],
  };
  vi.mocked(api.get).mockImplementation(async (path) => ({
    data: data[path] ?? [],
  }));
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <GlobalCopilotDialog open onClose={() => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Préparer" }));
  fireEvent.click(screen.getByRole("button", { name: kind }));
  fireEvent.change(screen.getByLabelText("Décrivez votre besoin"), {
    target: { value: text },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Préparer le brouillon" }),
  );
  expect(api.post).not.toHaveBeenCalled();
}

it("prépare un risque tiers sans écriture ni service IA", async () => {
  await prepare(
    "Risque tiers",
    "Panne du service de paie. Retard des salaires.",
  );
  expect(await screen.findByLabelText(/Quel événement/)).toHaveValue(
    "Panne du service de paie",
  );
  expect(screen.getByText("Confirmer et créer le risque")).toBeDisabled();
});

it("rattache une action au risque choisi après confirmation", async () => {
  await prepare(
    "Plan d’action",
    "Revoir les accès privilégiés. Contrôle urgent.",
  );
  expect(screen.getByLabelText("Titre de l’action")).toHaveValue(
    "Revoir les accès privilégiés",
  );
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: /Exigence ou écart/ }),
  );
  fireEvent.click(await screen.findByRole("option", { name: /Risque SI/ }));
  expect(screen.getByText("Confirmer et créer l’action")).toBeDisabled();
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { id: 15, title: "Action" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /J’ai relu/ }));
  fireEvent.click(screen.getByText("Confirmer et créer l’action"));
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      "/actions",
      expect.objectContaining({
        priority: "HIGH",
        relatedRiskId: 8,
        origin: "RISK_ASSESSMENT",
        nonConformities: [],
      }),
    ),
  );
});

it("bloque une année d’audit occupée et sépare consentement et enregistrement", async () => {
  await prepare("Audit", "Vérifier nos sauvegardes en 2026.", true);
  expect(await screen.findByText(/Un programme existe déjà/)).toBeVisible();
  const save = screen.getByText("Enregistrer le brouillon d’audit");
  const generate = screen.getByText("Réécrire les objectifs avec l’IA");
  expect(generate).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /J’ai relu/ }));
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Année"), {
    target: { value: "2027" },
  });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /J’autorise/ }));
  vi.mocked(api.post)
    .mockResolvedValueOnce({ data: { answer: "Objectifs révisés" } })
    .mockResolvedValueOnce({ data: {} });
  fireEvent.click(generate);
  await screen.findByDisplayValue("Objectifs révisés");
  expect(api.post).toHaveBeenCalledWith(
    "/copilot",
    expect.objectContaining({ history: [], consent: true, mode: "ASSIST" }),
  );
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /J’ai relu/ }));
  fireEvent.click(save);
  await screen.findByText("Programme d’audit enregistré en brouillon.");
  expect(api.post).toHaveBeenCalledWith(
    "/audit-management/programs",
    expect.objectContaining({
      year: 2027,
      ownerId: 7,
      status: "DRAFT",
      objectives: "Objectifs révisés",
    }),
  );
});
