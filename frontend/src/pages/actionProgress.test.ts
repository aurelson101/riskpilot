import { describe, expect, it } from "vitest";
import { averageActionProgress } from "./actionProgress";

describe("averageActionProgress", () => {
  it("returns null when there is no action", () => {
    expect(averageActionProgress([])).toBeNull();
  });

  it("averages and rounds the progress", () => {
    expect(
      averageActionProgress([
        { progress: 0, status: "OPEN" },
        { progress: 50, status: "IN_PROGRESS" },
        { progress: 25, status: "IN_PROGRESS" },
      ]),
    ).toBe(25);
  });

  it("counts a completed action as 100 percent", () => {
    expect(
      averageActionProgress([
        { progress: 20, status: "COMPLETED" },
        { progress: 0, status: "OPEN" },
      ]),
    ).toBe(50);
  });

  it("clamps out-of-range values", () => {
    expect(
      averageActionProgress([
        { progress: 250, status: "OPEN" },
        { progress: -40, status: "OPEN" },
      ]),
    ).toBe(50);
  });
});
