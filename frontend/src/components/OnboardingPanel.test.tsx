import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingPanel, type Onboarding } from "./OnboardingPanel";

const get = vi.fn();
vi.mock("../api/client", () => ({
  api: { get: (...args: unknown[]) => get(...args) },
}));

const step = (
  key: string,
  done: boolean,
  group: "SETUP" | "ISMS" = "ISMS",
  optional = false,
) => ({
  key,
  group,
  optional,
  title: `Étape ${key}`,
  hint: `Conseil ${key}`,
  path: `/${key.toLowerCase()}`,
  done,
  count: done ? 1 : 0,
});

function renderPanel(data: Onboarding) {
  get.mockResolvedValue({ data });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <OnboardingPanel />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("OnboardingPanel", () => {
  beforeEach(() => {
    get.mockReset();
    localStorage.clear();
  });
  afterEach(cleanup);

  it("shows progress and sends the user to the next step", async () => {
    renderPanel({
      steps: [step("SCOPE", true), step("ASSETS", false), step("RISKS", false)],
      done: 1,
      total: 3,
      next: "ASSETS",
    });
    expect(await screen.findByText("Mise en route")).toBeInTheDocument();
    expect(screen.getByText(/1 étape\(s\) sur 3/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuer" })).toHaveAttribute(
      "href",
      "/assets",
    );
    expect(screen.getAllByRole("link", { name: /Ouvrir/ })).toHaveLength(2);
  });

  it("disappears once every step is done", async () => {
    renderPanel({
      steps: [step("SCOPE", true)],
      done: 1,
      total: 1,
      next: null,
    });
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByText("Mise en route")).not.toBeInTheDocument();
  });

  it("groups platform setup apart and flags optional steps", async () => {
    renderPanel({
      steps: [
        step("EMAIL", false, "SETUP"),
        step("SSO", false, "SETUP", true),
        step("SCOPE", false),
      ],
      done: 0,
      total: 2,
      next: "EMAIL",
    });
    expect(
      await screen.findByText("Configuration de la plateforme"),
    ).toBeInTheDocument();
    expect(screen.getByText("Mise en place du SMSI")).toBeInTheDocument();
    expect(screen.getAllByText("Facultatif")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Continuer" })).toHaveAttribute(
      "href",
      "/email",
    );
  });
});
