import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportMenu } from "./ExportMenu";

const downloadApiFile = vi.fn();
let failing = false;
vi.mock("../api/download", () => ({
  downloadApiFile: (...args: unknown[]) => {
    downloadApiFile(...args);
    return failing ? Promise.reject(new Error("boom")) : Promise.resolve();
  },
}));

describe("ExportMenu", () => {
  beforeEach(() => {
    downloadApiFile.mockReset();
    failing = false;
  });
  afterEach(cleanup);

  it("offers Excel, CSV and PDF for a single register and downloads the chosen format", async () => {
    render(<ExportMenu registers={[{ id: "assets", label: "Actifs" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    expect(screen.getByText("Actifs · CSV")).toBeInTheDocument();
    expect(screen.getByText("Actifs · PDF")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Actifs · Excel"));
    await waitFor(() =>
      expect(downloadApiFile).toHaveBeenCalledWith(
        "/exports/registers/assets.xlsx",
        "assets.xlsx",
      ),
    );
  });

  it("downloads from a custom path and forwards the query", async () => {
    render(
      <ExportMenu
        registers={[
          {
            id: "risk-simulation",
            label: "Simulation",
            query: "excluded=4,5",
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    fireEvent.click(screen.getByText("Simulation · CSV"));
    await waitFor(() =>
      expect(downloadApiFile).toHaveBeenCalledWith(
        "/exports/registers/risk-simulation.csv?excluded=4,5",
        "risk-simulation.csv",
      ),
    );
    cleanup();
    render(
      <ExportMenu
        registers={[{ id: "risks", label: "Risques", path: "/exports/risks" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    fireEvent.click(screen.getByText("Risques · Excel"));
    await waitFor(() =>
      expect(downloadApiFile).toHaveBeenCalledWith(
        "/exports/risks.xlsx",
        "risks.xlsx",
      ),
    );
  });

  it("groups the formats by register when several are available", () => {
    render(
      <ExportMenu
        registers={[
          { id: "continuity", label: "PCA / PRA (RTO – RPO)" },
          { id: "incidents", label: "Incidents" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    expect(screen.getByText("PCA / PRA (RTO – RPO)")).toBeInTheDocument();
    expect(screen.getByText("Incidents")).toBeInTheDocument();
    expect(screen.getAllByText("CSV")).toHaveLength(2);
  });

  it("tells the user when the export fails", async () => {
    failing = true;
    render(<ExportMenu registers={[{ id: "assets", label: "Actifs" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    fireEvent.click(screen.getByText("Actifs · CSV"));
    expect(
      await screen.findByText("Impossible de générer l’export."),
    ).toBeInTheDocument();
  });
});
