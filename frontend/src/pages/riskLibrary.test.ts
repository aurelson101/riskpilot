import { describe, expect, it } from "vitest";
import type {
  RiskScenarioTemplate,
  Threat,
  Vulnerability,
} from "../api/types";
import { scenarioToFormPatch } from "./riskLibrary";

const template: RiskScenarioTemplate = {
  key: "ransomware",
  title: "Chiffrement par un rançongiciel",
  description: "Description",
  family: "CYBER",
  threat: "Rançongiciel",
  threatCategory: "MALWARE",
  dicp: { availability: 4, integrity: 3, confidentiality: 3, proof: 1 },
  vulnerabilities: ["Sauvegardes non isolées", "Correctifs non appliqués"],
  controls: ["A.8.13", "A.8.8"],
  likelihood: 4,
  impact: 5,
};
const threat = (id: number, name: string) =>
  ({ id, name }) as unknown as Threat;
const vulnerability = (id: number, name: string) =>
  ({ id, name }) as unknown as Vulnerability;

describe("scenarioToFormPatch", () => {
  it("copies the scenario, lowers the residual rating and keeps DICP in the method data", () => {
    const patch = scenarioToFormPatch(template, [], []);
    expect(patch.title).toBe(template.title);
    expect(patch.family).toBe("CYBER");
    expect(patch.analysisMethod).toBe("SIMPLIFIED");
    expect([patch.likelihood, patch.impact]).toEqual([4, 5]);
    expect([patch.currentLikelihood, patch.currentImpact]).toEqual([4, 5]);
    expect([patch.residualLikelihood, patch.residualImpact]).toEqual([3, 4]);
    expect(patch.methodData).toMatchObject({
      dicpAvailability: "4",
      dicpIntegrity: "3",
      dicpConfidentiality: "3",
      dicpProof: "1",
      suggestedControls: "A.8.13, A.8.8",
      libraryScenario: "ransomware",
    });
  });

  it("never lowers the residual rating below 1", () => {
    const patch = scenarioToFormPatch(
      { ...template, likelihood: 1, impact: 1 },
      [],
      [],
    );
    expect([patch.residualLikelihood, patch.residualImpact]).toEqual([1, 1]);
  });

  it("links the threat and vulnerabilities that already exist, ignoring case and spacing", () => {
    const patch = scenarioToFormPatch(
      template,
      [threat(7, "  rançongiciel "), threat(8, "Autre")],
      [
        vulnerability(1, "SAUVEGARDES NON ISOLÉES"),
        vulnerability(2, "Inconnue"),
        vulnerability(3, "Correctifs non appliqués"),
      ],
    );
    expect(patch.threatId).toBe(7);
    expect(patch.vulnerabilityIds).toEqual([1, 3]);
  });

  it("leaves the threat empty when the organization has no matching one", () => {
    expect(scenarioToFormPatch(template, [threat(8, "Autre")], []).threatId).toBe(
      "",
    );
  });
});
