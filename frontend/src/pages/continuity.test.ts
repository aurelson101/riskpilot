import { describe, expect, it } from "vitest";
import {
  issueLabels,
  issueText,
  optionalHours,
  summarizeContinuity,
  type ContinuityReadiness,
} from "./continuity";

const readiness = (
  level: ContinuityReadiness["level"],
  codes: string[],
): ContinuityReadiness => ({
  level,
  issues: codes.map((code) => ({ code, severity: "HIGH" as const })),
  lastExerciseAt: null,
  lastAchievedRtoHours: null,
  lastAchievedRpoHours: null,
  rtoMet: null,
  rpoMet: null,
});

describe("summarizeContinuity", () => {
  it("counts alerts, missing plans, overdue exercises and missed objectives", () => {
    const summary = summarizeContinuity([
      { readiness: readiness("OK", []) },
      { readiness: readiness("ALERT", ["NO_BCP", "RTO_NOT_MET"]) },
      {
        readiness: readiness("ALERT", ["NO_BCP", "NO_DRP", "EXERCISE_OVERDUE"]),
      },
      { readiness: readiness("WARNING", ["RPO_NOT_MET"]) },
    ]);
    expect(summary).toEqual({
      total: 4,
      alerts: 2,
      withoutPlan: 2,
      overdue: 1,
      rtoNotMet: 1,
      rpoNotMet: 1,
    });
  });

  it("returns zeros for an empty portfolio", () => {
    expect(summarizeContinuity([])).toEqual({
      total: 0,
      alerts: 0,
      withoutPlan: 0,
      overdue: 0,
      rtoNotMet: 0,
      rpoNotMet: 0,
    });
  });
});

describe("optionalHours", () => {
  it("returns null for an empty field and a number otherwise", () => {
    expect(optionalHours("")).toBeNull();
    expect(optionalHours("  ")).toBeNull();
    expect(optionalHours("6")).toBe(6);
    expect(optionalHours("0")).toBe(0);
  });
});

describe("issueLabels", () => {
  it("names every issue code produced by the server", () => {
    for (const code of [
      "NO_BCP",
      "NO_DRP",
      "NO_EXERCISE",
      "EXERCISE_STALE",
      "EXERCISE_OVERDUE",
      "RTO_NOT_MET",
      "RTO_NOT_MEASURED",
      "RPO_NOT_MET",
      "RPO_NOT_MEASURED",
    ]) {
      expect(issueLabels[code]).toBeTruthy();
    }
  });
});

describe("issueText", () => {
  it("names the supplier behind a supplier issue", () => {
    expect(
      issueText({
        code: "SUPPLIER_NO_EXIT_PLAN",
        severity: "HIGH",
        subject: "Hébergeur cloud",
      }),
    ).toBe("Fournisseur sans plan de sortie : Hébergeur cloud");
  });

  it("keeps plain labels for issues without a supplier and falls back to the code", () => {
    expect(issueText({ code: "NO_BCP", severity: "HIGH" })).toBe("PCA absent");
    expect(issueText({ code: "UNKNOWN", severity: "LOW" })).toBe("UNKNOWN");
  });
});
