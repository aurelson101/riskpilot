import type {
  RiskScenarioTemplate,
  Threat,
  Vulnerability,
} from "../api/types";

export const DICP_AXES = [
  ["D", "availability", "Disponibilité"],
  ["I", "integrity", "Intégrité"],
  ["C", "confidentiality", "Confidentialité"],
  ["P", "proof", "Preuve"],
] as const;

const normalize = (value: string) => value.trim().toLocaleLowerCase("fr");

/**
 * Valeurs de formulaire proposées pour un scénario de la bibliothèque. La cotation est indicative : le risque actuel
 * reprend le brut et le résiduel est abaissé d'un cran, à ajuster par l'organisation. La menace et les vulnérabilités
 * sont rattachées seulement si elles existent déjà (même nom) dans le registre de l'organisation.
 */
export function scenarioToFormPatch(
  template: RiskScenarioTemplate,
  threats: readonly Threat[],
  vulnerabilities: readonly Vulnerability[],
) {
  const threat = threats.find(
    (item) => normalize(item.name) === normalize(template.threat),
  );
  const wanted = new Set(template.vulnerabilities.map(normalize));
  return {
    title: template.title,
    description: template.description,
    family: template.family,
    analysisMethod: "SIMPLIFIED",
    strategic: false,
    threatId: threat?.id ?? ("" as const),
    vulnerabilityIds: vulnerabilities
      .filter((item) => wanted.has(normalize(item.name)))
      .map((item) => item.id),
    likelihood: template.likelihood,
    impact: template.impact,
    currentLikelihood: template.likelihood,
    currentImpact: template.impact,
    residualLikelihood: Math.max(1, template.likelihood - 1),
    residualImpact: Math.max(1, template.impact - 1),
    treatmentDecision: "REDUCE",
    methodData: {
      dicpAvailability: String(template.dicp.availability),
      dicpIntegrity: String(template.dicp.integrity),
      dicpConfidentiality: String(template.dicp.confidentiality),
      dicpProof: String(template.dicp.proof),
      suggestedControls: template.controls.join(", "),
      typicalVulnerabilities: template.vulnerabilities.join("; "),
      libraryScenario: template.key,
    },
  };
}
