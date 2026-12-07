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

export type DocumentFilters = {
  query: string;
  category: string | null;
  status: string;
  classification: string;
  mine: boolean;
  reviewDue: boolean;
  withFile: boolean;
};

export const emptyFilters: DocumentFilters = {
  query: "",
  category: null,
  status: "",
  classification: "",
  mine: false,
  reviewDue: false,
  withFile: false,
};

export type SortKey =
  "updatedAt" | "title" | "category" | "status" | "nextReviewAt";
export type SortDirection = "asc" | "desc";

type Browsable = Pick<
  IsmsDocument,
  | "title"
  | "category"
  | "status"
  | "classification"
  | "excerpt"
  | "owner"
  | "approval"
  | "file"
  | "updatedAt"
>;

/** Un document approuvé est « à revoir » quand sa revue est en retard ou tombe dans les 30 jours. */
export function isReviewDue(item: Browsable, now: Date = new Date()): boolean {
  if (item.status !== "APPROVED") return false;
  if (item.approval.reviewOverdue) return true;
  if (!item.approval.nextReviewAt) return false;
  const limit = new Date(now);
  limit.setDate(limit.getDate() + 30);
  return new Date(item.approval.nextReviewAt) <= limit;
}

/** Normalise pour la recherche : sans casse ni accents, pour que « securite » trouve « Sécurité ». */
function fold(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function filterDocuments<T extends Browsable>(
  documents: readonly T[],
  filters: DocumentFilters,
  userId: number,
  now: Date = new Date(),
): T[] {
  const words = fold(filters.query).split(/\s+/).filter(Boolean);
  return documents.filter((item) => {
    if (filters.category && item.category !== filters.category) return false;
    if (filters.status && item.status !== filters.status) return false;
    if (
      filters.classification &&
      item.classification !== filters.classification
    )
      return false;
    if (filters.mine && item.owner.id !== userId) return false;
    if (filters.reviewDue && !isReviewDue(item, now)) return false;
    if (filters.withFile && !item.file) return false;
    if (words.length === 0) return true;
    const haystack = fold(
      `${item.title} ${item.category} ${item.excerpt} ${item.owner.firstName} ${item.owner.lastName}`,
    );
    return words.every((word) => haystack.includes(word));
  });
}

export function sortDocuments<T extends Browsable>(
  documents: readonly T[],
  key: SortKey,
  direction: SortDirection,
): T[] {
  const sign = direction === "asc" ? 1 : -1;
  const value = (item: T): string => {
    switch (key) {
      case "title":
        return fold(item.title);
      case "category":
        return fold(item.category);
      case "status":
        return item.status;
      case "nextReviewAt":
        return item.approval.nextReviewAt ?? "";
      default:
        return item.updatedAt;
    }
  };
  return [...documents].sort((left, right) => {
    const a = value(left);
    const b = value(right);
    // Les revues non planifiées passent toujours en dernier, quel que soit le sens du tri.
    if (key === "nextReviewAt" && (a === "" || b === "")) {
      return a === b ? 0 : a === "" ? 1 : -1;
    }
    return a < b ? -sign : a > b ? sign : 0;
  });
}

/** Catégories avec leur nombre de documents, triées par nom. */
export function categoryCounts(
  documents: ReadonlyArray<Pick<IsmsDocument, "category">>,
): Array<{ category: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of documents) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((left, right) => left.category.localeCompare(right.category, "fr"));
}

export function paginate<T>(items: readonly T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pages,
    total: items.length,
  };
}

export function activeFilterCount(filters: DocumentFilters): number {
  return [
    filters.query.trim() !== "",
    filters.category !== null,
    filters.status !== "",
    filters.classification !== "",
    filters.mine,
    filters.reviewDue,
    filters.withFile,
  ].filter(Boolean).length;
}

export const MAX_WORD_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_DROPPED_FILES = 20;

/** Titre proposé pour un document créé à partir d'un fichier Word : le nom sans extension, lisible. */
export function titleFromFileName(name: string): string {
  const title = name
    .replace(/\.(docx?|DOCX?)$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (title || "Document importé").slice(0, 200);
}

export type RejectedFile = { name: string; reason: "TYPE" | "SIZE" | "LIMIT" };

/** Trie les fichiers déposés : seuls les .doc/.docx de 10 Mo au plus sont acceptés, 20 fichiers par dépôt. */
export function sortDroppedFiles<T extends { name: string; size: number }>(
  files: readonly T[],
): { accepted: T[]; rejected: RejectedFile[] } {
  const accepted: T[] = [];
  const rejected: RejectedFile[] = [];
  for (const file of files) {
    if (!/\.docx?$/i.test(file.name)) {
      rejected.push({ name: file.name, reason: "TYPE" });
    } else if (file.size < 1 || file.size > MAX_WORD_FILE_BYTES) {
      rejected.push({ name: file.name, reason: "SIZE" });
    } else if (accepted.length >= MAX_DROPPED_FILES) {
      rejected.push({ name: file.name, reason: "LIMIT" });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}
