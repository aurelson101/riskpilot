export type ContinuityIssue = {
  code: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  /** Fournisseur concerné, pour les écarts liés à un tiers. */
  subject?: string;
};
export type ContinuitySupplier = {
  id: number;
  name: string;
  criticality: string;
  status: string;
  hasExitPlan: boolean;
  contractEndsAt: string | null;
};
export type ContinuityReadiness = {
  level: "OK" | "WARNING" | "ALERT";
  issues: ContinuityIssue[];
  lastExerciseAt: string | null;
  lastAchievedRtoHours: number | null;
  lastAchievedRpoHours: number | null;
  rtoMet: boolean | null;
  rpoMet: boolean | null;
};

export const issueLabels: Record<string, string> = {
  NO_BCP: "PCA absent",
  NO_DRP: "PRA absent",
  NO_EXERCISE: "Aucun exercice",
  EXERCISE_STALE: "Dernier exercice de plus d’un an",
  EXERCISE_OVERDUE: "Exercice en retard",
  RTO_NOT_MET: "RTO non tenu",
  RTO_NOT_MEASURED: "RTO non mesuré",
  RPO_NOT_MET: "RPO non tenu",
  RPO_NOT_MEASURED: "RPO non mesuré",
  SUPPLIER_NO_EXIT_PLAN: "Fournisseur sans plan de sortie",
  SUPPLIER_CONTRACT_ENDING: "Contrat fournisseur échu ou proche de l’échéance",
  SUPPLIER_ASSESSMENT_OVERDUE: "Évaluation du fournisseur en retard",
  SUPPLIER_EXITING: "Fournisseur en cours de sortie",
};

/** Libellé d'un écart, avec le fournisseur concerné s'il y en a un. */
export function issueText(issue: ContinuityIssue): string {
  const label = issueLabels[issue.code] ?? issue.code;
  return issue.subject ? `${label} : ${issue.subject}` : label;
}

export const levelLabels: Record<ContinuityReadiness["level"], string> = {
  OK: "Plan éprouvé",
  WARNING: "À consolider",
  ALERT: "Alerte",
};

export function summarizeContinuity(
  processes: ReadonlyArray<{ readiness: ContinuityReadiness }>,
) {
  const has = (code: string) =>
    processes.filter((item) =>
      item.readiness.issues.some((issue) => issue.code === code),
    ).length;
  return {
    total: processes.length,
    alerts: processes.filter((item) => item.readiness.level === "ALERT").length,
    withoutPlan: processes.filter((item) =>
      item.readiness.issues.some(
        (issue) => issue.code === "NO_BCP" || issue.code === "NO_DRP",
      ),
    ).length,
    overdue: has("EXERCISE_OVERDUE"),
    rtoNotMet: has("RTO_NOT_MET"),
    rpoNotMet: has("RPO_NOT_MET"),
  };
}

/** Texte vide ou non numérique → null ; sinon entier d'heures (la validation fine reste côté serveur). */
export function optionalHours(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}
