// Only read workbook metadata, shared strings and the first worksheet. No files
// are extracted to disk and no relationship is ever resolved over the network.
const MiB = 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

function archive(buffer: ArrayBuffer) {
  const zip = new DataView(buffer);
  const u16 = (n: number) => zip.getUint16(n, true);
  const u32 = (n: number) => zip.getUint32(n, true);
  const end = buffer.byteLength - 22;
  if (buffer.byteLength > MiB || u32(end) !== 0x06054b50 || u16(end + 10) > 256)
    throw new Error("Unsupported archive");

  const entries = new Map<string, number>();
  let offset = u32(end + 16);
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(offset) !== 0x02014b50) throw new Error("Invalid ZIP index");
    const length = u16(offset + 28);
    const path = decoder.decode(new Uint8Array(buffer, offset + 46, length));
    if (
      entries.has(path) ||
      path.includes("..") ||
      /^(xl\/externalLinks\/|xl\/vbaProject\.bin)/i.test(path)
    )
      throw new Error("Unsupported workbook");
    entries.set(path, offset);
    offset += 46 + length + u16(offset + 30) + u16(offset + 32);
  }

  async function xml(path: string) {
    const entry = entries.get(path);
    if (entry === undefined) throw new Error("Missing worksheet data");
    const size = u32(entry + 24);
    const method = u16(entry + 10);
    const local = u32(entry + 42);
    if (
      size > 2 * MiB ||
      u16(entry + 8) & 1 ||
      ![0, 8].includes(method) ||
      u32(local) !== 0x04034b50
    )
      throw new Error("Unsupported ZIP entry");
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    const packed = new Uint8Array(buffer, start, u32(entry + 20));
    const bytes = new Uint8Array(size);
    if (method === 0) {
      if (packed.length !== size) throw new Error("Invalid entry size");
      bytes.set(packed);
    } else {
      // Check the actual decompressed size even when the ZIP metadata lies.
      let cursor = 0;
      const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
        pull(controller) {
          if (cursor >= packed.length) return controller.close();
          controller.enqueue(packed.subarray(cursor, cursor + 2048));
          cursor += 2048;
        },
      });
      const reader = source
        .pipeThrough(new DecompressionStream("deflate-raw"))
        .getReader();
      let written = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes.set(value, written);
          written += value.length;
        }
      } finally {
        await reader.cancel();
      }
      if (written !== size) throw new Error("Invalid decompressed size");
    }
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    if (~crc >>> 0 !== u32(entry + 16)) throw new Error("Corrupt entry");
    const text = decoder.decode(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
      throw new Error("Invalid declaration");
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid XML");
    return doc;
  }
  return { entries, xml };
}

const elements = (node: Document | Element, tag: string) =>
  Array.from(node.getElementsByTagNameNS("*", tag));
const text = (node: Element) =>
  elements(node, "t")
    .map((t) => t.textContent)
    .join("");
const normalize = (label: string) =>
  label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
const columns = [
  "reference",
  "title",
  "category",
  "description",
  "parentReference",
  "status",
];
const aliases = [
  ["reference", "ref", "code", "id"],
  ["title", "titre", "libelle", "exigence", "intitule", "requirement"],
  ["category", "categorie", "domaine", "domain", "theme"],
  ["description", "details", "detail"],
  [
    "parentreference",
    "referenceparent",
    "referenceparente",
    "parent",
    "refparent",
  ],
  ["status", "statut", "etat"],
];
const statuses = new Map([
  ["actif", "ACTIVE"],
  ["active", "ACTIVE"],
  ["inactif", "INACTIVE"],
  ["inactive", "INACTIVE"],
  ["archive", "ARCHIVED"],
  ["archivee", "ARCHIVED"],
]);

export class SpreadsheetError extends Error {}

export async function frameworkXlsx(buffer: ArrayBuffer, en: boolean) {
  const { entries, xml } = archive(buffer);
  const workbook = await xml("xl/workbook.xml");
  const id = elements(workbook, "sheet")[0]?.getAttribute("r:id");
  const rels = await xml("xl/_rels/workbook.xml.rels");
  const rel = elements(rels, "Relationship").find(
    (r) => r.getAttribute("Id") === id,
  );
  const target = rel?.getAttribute("Target")?.replace(/^\/xl\//, "");
  if (
    !id ||
    !target ||
    !/^worksheets\/[\w.-]+\.xml$/.test(target) ||
    rel?.getAttribute("TargetMode") === "External"
  )
    throw new Error("Missing first worksheet");
  const sheet = await xml("xl/" + target);
  if (elements(sheet, "f").length)
    throw new SpreadsheetError(
      en
        ? "Replace formulas with values before importing."
        : "Remplacez les formules par leurs valeurs avant l’import.",
    );
  const strings = entries.has("xl/sharedStrings.xml")
    ? elements(await xml("xl/sharedStrings.xml"), "si").map((si) =>
        text(si).trim(),
      )
    : [];
  const output = [columns.join(",")];
  const seen = new Map<string, string>();
  let mapping: string[] | undefined;
  let size = output[0].length;
  for (const row of elements(sheet, "row")) {
    const cells = new Map<string, string>();
    for (const cell of elements(row, "c")) {
      const key = cell.getAttribute("r")?.match(/^([A-Z]{1,3})\d+$/)?.[1];
      if (!key || cells.has(key)) throw new Error("Invalid cell");
      const type = cell.getAttribute("t") ?? "n";
      if (!["inlineStr", "s", "str", "n"].includes(type))
        throw new Error("Unsupported cell type");
      const raw = elements(cell, "v")[0]?.textContent ?? "";
      const value =
        type === "inlineStr"
          ? text(cell)
          : type === "s"
            ? strings[Number(raw)]
            : raw;
      if (
        value === undefined ||
        value.length > 20000 ||
        (type === "s" && !/^\d+$/.test(raw))
      )
        throw new Error("Invalid value");
      const trimmed = type === "s" ? value : value.trim();
      if (trimmed) cells.set(key, trimmed);
    }
    if (!cells.size) continue;
    if (!mapping) {
      mapping = Array(columns.length).fill("");
      for (const [key, value] of cells) {
        const label = normalize(value);
        const index = aliases.findIndex((group) => group.includes(label));
        if (index < 0) continue;
        if (mapping[index])
          throw new SpreadsheetError(
            en
              ? "Two columns have the same meaning."
              : "Deux colonnes correspondent au même champ.",
          );
        mapping[index] = key;
      }
      if (mapping.slice(0, 3).includes(""))
        throw new SpreadsheetError(
          en
            ? "Include Reference, Title and Category in the first row."
            : "Indiquez Référence, Titre et Catégorie sur la première ligne.",
        );
      continue;
    }
    if (output.length > 500)
      throw new SpreadsheetError(
        en ? "Maximum 500 requirements." : "Maximum 500 exigences.",
      );
    const fields = mapping.map((key) => cells.get(key) ?? "");
    const line = row.getAttribute("r") || String(output.length + 1);
    const previous = seen.get(fields[0]);
    if (fields[0] && previous)
      throw new SpreadsheetError(
        en
          ? `Duplicate reference on rows ${previous} and ${line}.`
          : `Référence en doublon aux lignes ${previous} et ${line}.`,
      );
    seen.set(fields[0], line);
    fields[5] = fields[5]
      ? (statuses.get(normalize(fields[5])) ?? fields[5].toUpperCase())
      : "ACTIVE";
    const csv = fields
      .map((field) => '"' + field.replaceAll('"', '""') + '"')
      .join(",");
    size += new TextEncoder().encode(csv).length + 1;
    if (size > MiB)
      throw new SpreadsheetError(
        en
          ? "Converted data exceeds 1 MiB."
          : "Les données converties dépassent 1 Mio.",
      );
    output.push(csv);
  }
  if (output.length === 1)
    throw new SpreadsheetError(
      en
        ? "No requirements in first worksheet."
        : "Aucune exigence sur la première feuille.",
    );
  return output.join("\n");
}
