import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { RiskSimulationPage } from "./RiskSimulationPage";
import { coverage, needsAttention, type SimRisk } from "./riskSimulation";

const point = (score: number, level: SimRisk["before"]["level"]) => ({
  score,
  level,
});

const ransom: SimRisk = {
  id: 1,
  title: "Rançongiciel",
  before: point(20, "CRITICAL"),
  after: point(6, "MODERATE"),
  target: point(6, "MODERATE"),
  plannedReduction: 14,
  pointsGained: 14,
  remainingGap: 0,
  reachesTarget: true,
  cost: 7000,
  untreatedPriority: false,
  actions: [
    {
      id: 11,
      title: "Segmenter le réseau",
      status: "IN_PROGRESS",
      reduction: 14,
      cost: 7000,
      included: true,
    },
  ],
};
const levels = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 };
const simulation = {
  summary: {
    risks: 1,
    levelsBefore: { ...levels, CRITICAL: 1 },
    levelsAfter: { ...levels, MODERATE: 1 },
    levelsTarget: { ...levels, MODERATE: 1 },
    scoreBefore: 20,
    scoreAfter: 6,
    scoreTarget: 6,
    pointsGained: 14,
    cost: 7000,
    costPerPoint: 500,
    untreatedPriority: 0,
    notReachingTarget: 0,
  },
  risks: [ransom],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RiskSimulationPage", () => {
  it("shows the before and after levels and re-simulates without an action when it is switched off", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: simulation });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RiskSimulationPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Rançongiciel")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Exporter" }),
    ).toBeInTheDocument();
    expect(screen.getByText("20 · Critique")).toBeInTheDocument();
    expect(screen.getAllByText("6 · Modéré").length).toBeGreaterThan(0);
    expect(screen.getByText(/500 par point gagné/)).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/risk-simulation", {
      excludedActionIds: [],
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Détail des actions de Rançongiciel",
      }),
    );
    fireEvent.click(
      await screen.findByRole("switch", { name: "Segmenter le réseau" }),
    );

    await waitFor(() =>
      expect(post).toHaveBeenLastCalledWith("/risk-simulation", {
        excludedActionIds: [11],
      }),
    );
    expect(
      await screen.findByRole("button", {
        name: /Rétablir toutes les actions \(1 retirée\(s\)\)/,
      }),
    ).toBeInTheDocument();
  });

  it("explains when there is nothing to simulate", async () => {
    vi.spyOn(api, "post").mockResolvedValue({
      data: {
        summary: { ...simulation.summary, risks: 0 },
        risks: [],
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RiskSimulationPage />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/Aucun risque actif à simuler/),
    ).toBeInTheDocument();
  });
});

describe("simulation helpers", () => {
  it("measures how much of the targeted reduction the selected actions cover", () => {
    expect(coverage(ransom)).toBe(100);
    expect(
      coverage({
        before: point(20, "CRITICAL"),
        after: point(15, "HIGH"),
        target: point(10, "HIGH"),
      }),
    ).toBe(50);
    expect(
      coverage({
        before: point(4, "LOW"),
        after: point(4, "LOW"),
        target: point(9, "MODERATE"),
      }),
    ).toBe(100);
  });

  it("keeps in the watch list the high risks and those missing their target", () => {
    expect(needsAttention(ransom)).toBe(true);
    expect(
      needsAttention({
        ...ransom,
        before: point(6, "MODERATE"),
        reachesTarget: true,
      }),
    ).toBe(false);
    expect(
      needsAttention({
        ...ransom,
        before: point(6, "MODERATE"),
        reachesTarget: false,
      }),
    ).toBe(true);
  });
});
