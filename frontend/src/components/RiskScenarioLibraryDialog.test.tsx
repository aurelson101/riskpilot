import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/client";
import type { RiskScenarioLibrary } from "../api/types";
import { RiskScenarioLibraryDialog } from "./RiskScenarioLibraryDialog";

const library: RiskScenarioLibrary = {
  families: ["CYBER", "PHYSICAL"],
  scenarios: [
    {
      key: "ransomware",
      title: "Chiffrement par un rançongiciel",
      description: "Arrêt de l’activité",
      family: "CYBER",
      threat: "Rançongiciel",
      threatCategory: "MALWARE",
      dicp: { availability: 4, integrity: 3, confidentiality: 3, proof: 1 },
      vulnerabilities: ["Sauvegardes non isolées"],
      controls: ["A.8.13", "A.8.8"],
      likelihood: 4,
      impact: 5,
    },
    {
      key: "site-disaster",
      title: "Sinistre physique sur le site",
      description: "Incendie de la salle serveur",
      family: "PHYSICAL",
      threat: "Sinistre",
      threatCategory: "NATURAL_DISASTER",
      dicp: { availability: 4, integrity: 3, confidentiality: 1, proof: 2 },
      vulnerabilities: ["Salle sans détection incendie"],
      controls: ["A.7.5"],
      likelihood: 2,
      impact: 5,
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function show(onPick = vi.fn()) {
  vi.spyOn(api, "get").mockResolvedValue({ data: library });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RiskScenarioLibraryDialog open onClose={vi.fn()} onPick={onPick} />
    </QueryClientProvider>,
  );
  return onPick;
}

it("lists the scenarios with their DICP impacts and suggested controls", async () => {
  show();
  expect(
    await screen.findByText("Chiffrement par un rançongiciel"),
  ).toBeInTheDocument();
  expect(screen.getByText("2 scénario(s)")).toBeInTheDocument();
  expect(screen.getAllByText("D4")).toHaveLength(2);
  expect(screen.getByText("P1")).toBeInTheDocument();
  expect(
    screen.getByText(/Mesures ISO 27001 à envisager : A\.8\.13, A\.8\.8/),
  ).toBeInTheDocument();
});

it("filters by family and by search text", async () => {
  show();
  await screen.findByText("Chiffrement par un rançongiciel");
  fireEvent.click(screen.getByRole("button", { name: "Physique" }));
  await waitFor(() =>
    expect(
      screen.queryByText("Chiffrement par un rançongiciel"),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Sinistre physique sur le site")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tous" }));
  fireEvent.change(screen.getByLabelText("Rechercher un scénario"), {
    target: { value: "INCENDIE" },
  });
  await waitFor(() =>
    expect(screen.getByText("1 scénario(s)")).toBeInTheDocument(),
  );
  expect(screen.getByText("Sinistre physique sur le site")).toBeInTheDocument();
});

it("hands the chosen scenario to the caller", async () => {
  const onPick = show();
  await screen.findByText("Chiffrement par un rançongiciel");
  fireEvent.click(screen.getAllByRole("button", { name: "Utiliser" })[0]);
  expect(onPick).toHaveBeenCalledWith(
    expect.objectContaining({ key: "ransomware" }),
  );
});
