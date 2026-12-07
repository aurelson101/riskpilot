export type SimLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export type SimAction = {
  id: number;
  title: string;
  status: string;
  reduction: number;
  cost: number;
  included: boolean;
};

export type SimPoint = { score: number; level: SimLevel };

export type SimRisk = {
  id: number;
  title: string;
  before: SimPoint;
  after: SimPoint;
  target: SimPoint;
  plannedReduction: number;
  pointsGained: number;
  remainingGap: number;
  reachesTarget: boolean;
  cost: number;
  untreatedPriority: boolean;
  actions: SimAction[];
};

export type SimSummary = {
  risks: number;
  levelsBefore: Record<SimLevel, number>;
  levelsAfter: Record<SimLevel, number>;
  levelsTarget: Record<SimLevel, number>;
  scoreBefore: number;
  scoreAfter: number;
  scoreTarget: number;
  pointsGained: number;
  cost: number;
  costPerPoint: number | null;
  untreatedPriority: number;
  notReachingTarget: number;
};

export type Simulation = { summary: SimSummary; risks: SimRisk[] };

export const simLevels: SimLevel[] = ["CRITICAL", "HIGH", "MODERATE", "LOW"];

export const simLevelLabels: Record<SimLevel, string> = {
  CRITICAL: "Critique",
  HIGH: "Élevé",
  MODERATE: "Modéré",
  LOW: "Faible",
};

export const simLevelColors: Record<
  SimLevel,
  "error" | "warning" | "info" | "success"
> = {
  CRITICAL: "error",
  HIGH: "warning",
  MODERATE: "info",
  LOW: "success",
};

/** Part de la réduction visée qui est couverte par les actions retenues, de 0 à 100 %. */
export function coverage(
  risk: Pick<SimRisk, "before" | "after" | "target">,
): number {
  const needed = risk.before.score - risk.target.score;
  if (needed <= 0) return 100;
  const done = risk.before.score - risk.after.score;
  return Math.max(0, Math.min(100, Math.round((done / needed) * 100)));
}

/** Filtre de lecture : tous les risques, ou seulement ceux qui méritent l'attention (élevés ou critiques, ou cible manquée). */
export function needsAttention(risk: SimRisk): boolean {
  return (
    risk.before.level === "HIGH" ||
    risk.before.level === "CRITICAL" ||
    !risk.reachesTarget
  );
}
