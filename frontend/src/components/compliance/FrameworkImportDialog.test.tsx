import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FrameworkImportDialog } from "./FrameworkImportDialog";
import { crc32, deflateRawSync } from "node:zlib";
import { frameworkXlsx } from "./frameworkXlsx";

function workbook(extraRow = "") {
  const parts: Record<string, string> = {
    "xl/workbook.xml":
      '<workbook xmlns:r="urn:rels"><sheets><sheet r:id="r1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/sharedStrings.xml":
      "<sst><si><t>Référence</t></si><si><t>Catégorie</t></si><si><t>Title</t></si></sst>",
    "xl/worksheets/sheet2.xml": `<worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>0</v></c><c r="D1" t="s"><v>2</v></c></row>
      <row r="2"><c r="A2" t="inlineStr"><is><t>Accès</t></is></c><c r="B2"><v>41</v></c><c r="D2" t="inlineStr"><is><t>Revue, "RH"</t></is></c></row>
      ${extraRow}</sheetData></worksheet>`,
  };
  const files: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of Object.entries(parts)) {
    const data = deflateRawSync(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(content), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(Buffer.byteLength(content), 22);
    local.writeUInt16LE(path.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    local.copy(central, 6, 4);
    central.writeUInt32LE(offset, 42);
    files.push(local, Buffer.from(path), data);
    index.push(central, Buffer.from(path));
    offset += 30 + path.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(index.length / 2, 10);
  end.writeUInt32LE(offset, 16);
  return Uint8Array.from(Buffer.concat([...files, ...index, end])).buffer;
}

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("../../api/client", () => ({ api: { post } }));
vi.mock("../../auth/useAuth", () => ({
  useAuth: () => ({ user: { locale: "en" } }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("FrameworkImportDialog", () => {
  it("recognizes French and English Excel columns and previews only the normalized CSV", async () => {
    render(
      <FrameworkImportDialog open onClose={vi.fn()} onImported={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Framework name"), {
      target: { value: "Local" },
    });
    fireEvent.change(screen.getByLabelText("Version"), {
      target: { value: "1" },
    });
    const data = workbook();
    const file = new File([data], "test.xlsx");
    Object.defineProperty(file, "arrayBuffer", { value: async () => data });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText("File loaded: preview before confirming.");
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue({
      data: { checksum: "ok", count: 1, requirements: [] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByRole("button", { name: "Confirm creation" });
    expect(post).toHaveBeenCalledWith("/frameworks/import/preview", {
      name: "Local",
      version: "1",
      csv: 'reference,title,category,description,parentReference,status\n"41","Revue, ""RH""","Accès","","","ACTIVE"',
    });
  });
  it("rejects duplicated references, formulas and oversized workbook entries locally", async () => {
    await expect(
      frameworkXlsx(workbook('<row r="8"><c r="B8"><v>41</v></c></row>'), true),
    ).rejects.toThrow("rows 2 and 8");
    await expect(
      frameworkXlsx(
        workbook('<row r="3"><c r="D3"><f>1+2</f><v>3</v></c></row>'),
        false,
      ),
    ).rejects.toThrow("formules");
    const large = workbook();
    const view = new DataView(large);
    view.setUint32(
      view.getUint32(large.byteLength - 6, true) + 24,
      3 * 1024 * 1024,
      true,
    );
    await expect(frameworkXlsx(large, true)).rejects.toThrow(
      "Unsupported ZIP entry",
    );
    expect(post).not.toHaveBeenCalled();
  });
  it("requires preview, confirms and invalidates preview after an edit", async () => {
    const imported = vi.fn();
    const close = vi.fn();
    render(
      <FrameworkImportDialog open onClose={close} onImported={imported} />,
    );
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
    expect(
      screen.getByRole("link", { name: "Download CSV template" }),
    ).toHaveAttribute("download");
    fireEvent.change(screen.getByLabelText("Framework name"), {
      target: { value: "Local" },
    });
    fireEvent.change(screen.getByLabelText("Version"), {
      target: { value: "1" },
    });
    const csv =
      "reference,title,category,description,parentReference\nA,Root,Security,,\n";
    const file = new File([csv], "local.csv", { type: "text/csv" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new TextEncoder().encode(csv).buffer,
    });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Preview" })).toBeEnabled(),
    );
    post.mockResolvedValue({
      data: {
        checksum: "test-checksum",
        count: 1,
        requirements: [
          {
            reference: "A",
            title: "Root",
            parentReference: "",
            status: "ARCHIVED",
          },
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(
      await screen.findByRole("button", { name: "Confirm creation" }),
    ).toBeEnabled();
    expect(screen.getByText(/Archived$/)).toBeInTheDocument();
    expect(imported).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Version"), {
      target: { value: "2" },
    });
    expect(
      screen.queryByRole("button", { name: "Confirm creation" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm creation" }),
    );
    await waitFor(() => expect(imported).toHaveBeenCalledOnce());
    expect(post).toHaveBeenLastCalledWith("/frameworks/import/confirm", {
      name: "Local",
      version: "2",
      csv,
      checksum: "test-checksum",
    });
    expect(close).toHaveBeenCalledOnce();
  });

  it("rejects oversized files before any network request", () => {
    render(
      <FrameworkImportDialog open onClose={vi.fn()} onImported={vi.fn()} />,
    );
    const file = new File(["data"], "large.csv");
    Object.defineProperty(file, "size", { value: 1048577 });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    expect(screen.getByText("File exceeds 1 MiB.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
