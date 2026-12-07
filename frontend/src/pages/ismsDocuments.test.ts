import { describe, expect, it } from "vitest";
import { summarizeDocuments } from "./ismsDocuments";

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
