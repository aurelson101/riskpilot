import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "../api/client";
import { SignedEvidenceImport } from "./SignedEvidenceImport";

it("sends the original file to the selected analysis and confirms a replay", async () => {
  const previousBase = api.defaults.baseURL;
  api.defaults.baseURL = "https://api.example.test/riskpilot/";
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ artifactId: 7 }), { status: 200 }),
    );
  try {
    const onImported = vi.fn();
    render(
      <SignedEvidenceImport analysisId={42} english onImported={onImported} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Import signed evidence" }),
    );
    const file = new File(['{ "kind": "EVIDENCE" }\n'], "signed.json");
    const fileInput = screen.getByLabelText("Signed JSON file");
    fireEvent.change(fileInput, { target: { files: [file] } });
    const keyInput = screen.getByLabelText(/Integration API key/);
    fireEvent.change(keyInput, { target: { value: "test-service-key" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Import" }).closest("form")!,
    );

    expect(
      await screen.findByText("Evidence #7 already exists."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/riskpilot/v1/service/analyses/42/evidence",
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-RiskPilot-Key": "test-service-key",
        },
        body: file,
      }),
    );
    expect(keyInput).toHaveValue("");
    expect(onImported).toHaveBeenCalledOnce();
  } finally {
    api.defaults.baseURL = previousBase;
    fetchMock.mockRestore();
  }
});
