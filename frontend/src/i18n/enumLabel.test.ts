import { describe, expect, it } from "vitest";
import { enumLabel } from "./enumLabel";

describe("enumLabel", () => {
  it("translates known business codes", () => {
    expect(enumLabel("IN_PROGRESS")).toBe("En cours");
    expect(enumLabel("CRITICAL")).toBe("Critique");
    expect(enumLabel("NON_COMPLIANT")).toBe("Non conforme");
  });

  it("leaves free text and unknown codes untouched", () => {
    expect(enumLabel("Validé par le comité")).toBe("Validé par le comité");
    expect(enumLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });

  it("returns an empty string for missing values", () => {
    expect(enumLabel(null)).toBe("");
    expect(enumLabel(undefined)).toBe("");
  });
});
