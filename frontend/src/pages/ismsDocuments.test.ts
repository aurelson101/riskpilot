import { describe, expect, it } from "vitest";
import type { IsmsDocument } from "../api/types";
import {
  activeFilterCount,
  categoryCounts,
  emptyFilters,
  filterDocuments,
  isReviewDue,
  paginate,
  sortDocuments,
  sortDroppedFiles,
  summarizeDocuments,
  titleFromFileName,
} from "./ismsDocuments";

const doc = (
  status: "DRAFT" | "IN_REVIEW" | "APPROVED" | "ARCHIVED",
  nextReviewAt: string | null = null,
  reviewOverdue = false,
) => ({ status, approval: { nextReviewAt, reviewOverdue } }) as never;

describe("summarizeDocuments", () => {
  const now = new Date("2026-12-07T10:00:00Z");

  it("ignores archived documents and counts the rest by state", () => {
    expect(
      summarizeDocuments(
        [doc("APPROVED"), doc("DRAFT"), doc("IN_REVIEW"), doc("ARCHIVED")],
        now,
      ),
    ).toEqual({
      total: 3,
      approved: 1,
      inProgress: 2,
      reviewOverdue: 0,
      reviewSoon: 0,
    });
  });

  it("flags overdue reviews and reviews due within 30 days, never both", () => {
    const result = summarizeDocuments(
      [
        doc("APPROVED", "2026-12-01T00:00:00Z", true),
        doc("APPROVED", "2026-12-20T00:00:00Z"),
        doc("APPROVED", "2027-06-01T00:00:00Z"),
      ],
      now,
    );
    expect(result.reviewOverdue).toBe(1);
    expect(result.reviewSoon).toBe(1);
  });
});

const entry = (
  title: string,
  extra: Record<string, unknown> = {},
): IsmsDocument =>
  ({
    title,
    category: "Politique",
    status: "DRAFT",
    classification: "INTERNAL",
    excerpt: "",
    owner: { id: 1, firstName: "Alice", lastName: "Martin" },
    approval: { nextReviewAt: null, reviewOverdue: false },
    file: null,
    updatedAt: "2026-12-01T10:00:00Z",
    ...extra,
  }) as unknown as IsmsDocument;

describe("filterDocuments", () => {
  const docs = [
    entry("Politique de sécurité", { updatedAt: "2026-12-03T10:00:00Z" }),
    entry("Procédure de sauvegarde", {
      category: "Procédure",
      status: "APPROVED",
      owner: { id: 2, firstName: "Bob", lastName: "Durand" },
      file: { name: "p.docx" },
    }),
  ];
  const now = new Date("2026-12-07T10:00:00Z");

  it("searches without regard to case or accents, across title, owner and category", () => {
    const find = (query: string) =>
      filterDocuments(docs, { ...emptyFilters, query }, 1, now).length;
    expect(find("SECURITE")).toBe(1);
    expect(find("durand")).toBe(1);
    expect(find("procedure sauvegarde")).toBe(1);
    expect(find("absent")).toBe(0);
  });

  it("combines category, status, owner and file filters", () => {
    const filter = (extra: Partial<typeof emptyFilters>) =>
      filterDocuments(docs, { ...emptyFilters, ...extra }, 1, now);
    expect(filter({ category: "Procédure" })).toHaveLength(1);
    expect(filter({ status: "APPROVED", withFile: true })).toHaveLength(1);
    expect(filter({ mine: true })).toHaveLength(1);
    expect(filter({ classification: "RESTRICTED" })).toHaveLength(0);
  });

  it("finds approved documents whose review is overdue or due within 30 days", () => {
    const due = entry("A", {
      status: "APPROVED",
      approval: { nextReviewAt: "2026-12-20T00:00:00Z", reviewOverdue: false },
    });
    const late = entry("B", {
      status: "APPROVED",
      approval: { nextReviewAt: "2026-11-01T00:00:00Z", reviewOverdue: true },
    });
    const far = entry("C", {
      status: "APPROVED",
      approval: { nextReviewAt: "2027-06-01T00:00:00Z", reviewOverdue: false },
    });
    const draft = entry("D", {
      approval: { nextReviewAt: "2026-12-10T00:00:00Z", reviewOverdue: false },
    });
    expect(
      [due, late, far, draft].map((item) => isReviewDue(item, now)),
    ).toEqual([true, true, false, false]);
  });
});

describe("sortDocuments", () => {
  it("sorts by title ignoring accents and by most recent first", () => {
    const docs = [
      entry("Étude", { updatedAt: "2026-12-01T00:00:00Z" }),
      entry("Audit", { updatedAt: "2026-12-05T00:00:00Z" }),
      entry("Zèbre", { updatedAt: "2026-12-03T00:00:00Z" }),
    ];
    expect(
      sortDocuments(docs, "title", "asc").map((item) => item.title),
    ).toEqual(["Audit", "Étude", "Zèbre"]);
    expect(
      sortDocuments(docs, "updatedAt", "desc").map((item) => item.title),
    ).toEqual(["Audit", "Zèbre", "Étude"]);
  });

  it("keeps unscheduled reviews last in both directions", () => {
    const docs = [
      entry("Sans date"),
      entry("Tôt", {
        approval: { nextReviewAt: "2026-12-10", reviewOverdue: false },
      }),
      entry("Tard", {
        approval: { nextReviewAt: "2027-03-10", reviewOverdue: false },
      }),
    ];
    for (const direction of ["asc", "desc"] as const) {
      expect(sortDocuments(docs, "nextReviewAt", direction).at(-1)?.title).toBe(
        "Sans date",
      );
    }
  });
});

describe("categoryCounts, paginate and activeFilterCount", () => {
  it("counts documents per category in alphabetical order", () => {
    expect(
      categoryCounts([
        { category: "Registre" },
        { category: "Politique" },
        { category: "Politique" },
      ]),
    ).toEqual([
      { category: "Politique", count: 2 },
      { category: "Registre", count: 1 },
    ]);
  });

  it("paginates and clamps an out-of-range page", () => {
    const items = Array.from({ length: 30 }, (_, index) => index);
    expect(paginate(items, 2, 12).items).toHaveLength(12);
    const last = paginate(items, 9, 12);
    expect(last.page).toBe(3);
    expect(last.items).toHaveLength(6);
    expect(paginate([], 1, 12)).toMatchObject({ pages: 1, total: 0 });
  });

  it("counts the active filters", () => {
    expect(activeFilterCount(emptyFilters)).toBe(0);
    expect(
      activeFilterCount({
        ...emptyFilters,
        query: "x",
        mine: true,
        category: "A",
      }),
    ).toBe(3);
  });
});

describe("dropped Word files", () => {
  it("proposes a readable title from the file name", () => {
    expect(titleFromFileName("Politique_de_sauvegarde.docx")).toBe(
      "Politique de sauvegarde",
    );
    expect(titleFromFileName("PSSI  v2.DOC")).toBe("PSSI v2");
    expect(titleFromFileName(".docx")).toBe("Document importé");
  });

  it("keeps only Word files of a reasonable size, 20 per drop", () => {
    const word = (name: string, size = 1000) => ({ name, size });
    const { accepted, rejected } = sortDroppedFiles([
      word("a.docx"),
      word("b.pdf"),
      word("c.doc", 11 * 1024 * 1024),
      word("vide.docx", 0),
      ...Array.from({ length: 21 }, (_, index) => word(`n${index}.docx`)),
    ]);
    expect(accepted).toHaveLength(20);
    expect(rejected.filter((item) => item.reason === "TYPE")).toEqual([
      { name: "b.pdf", reason: "TYPE" },
    ]);
    expect(rejected.filter((item) => item.reason === "SIZE")).toHaveLength(2);
    expect(rejected.filter((item) => item.reason === "LIMIT")).toHaveLength(2);
  });
});
