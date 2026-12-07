import type { IsmsDocument } from "../api/types";

export const statusLabels: Record<IsmsDocument["status"], string> = {
  DRAFT: "Brouillon",
  IN_REVIEW: "En revue",
  APPROVED: "Approuvé",
  ARCHIVED: "Archivé",
};

export const classificationLabels: Record<
  IsmsDocument["classification"],
  string
> = {
  PUBLIC: "Public",
  INTERNAL: "Interne",
  CONFIDENTIAL: "Confidentiel",
  RESTRICTED: "Restreint",
};

export type MandatoryState =
  "APPROVED" | "IN_PROGRESS" | "REVIEW_OVERDUE" | "MISSING";

export type MandatoryChecklist = {
  items: Array<{
    key: string;
    clause: string;
    title: { fr: string; en: string };
    state: MandatoryState;
    documents: Array<{ id: number; title: string; status: string }>;
  }>;
  summary: {
    total: number;
    approved: number;
    inProgress: number;
    reviewOverdue: number;
    missing: number;
  };
};

export const mandatoryStateLabels: Record<
  MandatoryState,
  { label: string; color: "success" | "warning" | "error" | "default" }
> = {
  APPROVED: { label: "Couvert", color: "success" },
  IN_PROGRESS: { label: "En cours", color: "warning" },
  REVIEW_OVERDUE: { label: "Revue en retard", color: "error" },
  MISSING: { label: "Manquant", color: "error" },
};

/** Compteurs de pilotage : les documents archivés sortent du décompte, une revue sous 30 jours est signalée à l'avance. */
export function summarizeDocuments(
  documents: Array<
    Pick<IsmsDocument, "status" | "approval"> & Partial<IsmsDocument>
  >,
  now: Date = new Date(),
) {
  const limit = new Date(now);
  limit.setDate(limit.getDate() + 30);
  const active = documents.filter((item) => item.status !== "ARCHIVED");
  const soon = (item: (typeof documents)[number]) => {
    const next = item.approval.nextReviewAt;
    if (item.status !== "APPROVED" || item.approval.reviewOverdue || !next)
      return false;
    return new Date(next) <= limit;
  };

  return {
    total: active.length,
    approved: active.filter((item) => item.status === "APPROVED").length,
    inProgress: active.filter(
      (item) => item.status === "DRAFT" || item.status === "IN_REVIEW",
    ).length,
    reviewOverdue: active.filter((item) => item.approval.reviewOverdue).length,
    reviewSoon: active.filter(soon).length,
  };
}
