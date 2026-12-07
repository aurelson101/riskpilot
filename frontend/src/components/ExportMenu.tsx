import { DownloadOutlined } from "@mui/icons-material";
import {
  Alert,
  Button,
  ListSubheader,
  Menu,
  MenuItem,
  Snackbar,
} from "@mui/material";
import { useState } from "react";
import { downloadApiFile } from "../api/download";

export type ExportFormat = "csv" | "xlsx" | "pdf";

export type ExportRegister = { id: string; label: string };

const formats: Array<{ id: ExportFormat; label: string }> = [
  { id: "xlsx", label: "Excel" },
  { id: "csv", label: "CSV" },
  { id: "pdf", label: "PDF" },
];

/**
 * Bouton « Exporter » : un menu pour obtenir un registre en Excel, CSV ou PDF, sans aucune saisie technique.
 * Avec plusieurs registres (ex. processus, exercices, incidents), chacun a sa propre section.
 */
export function ExportMenu({ registers }: { registers: ExportRegister[] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const grouped = registers.length > 1;

  const download = async (register: string, format: ExportFormat) => {
    setAnchor(null);
    setBusy(true);
    setFailed(false);
    try {
      await downloadApiFile(
        `/exports/registers/${register}.${format}`,
        `${register}.${format}`,
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        color="success"
        startIcon={<DownloadOutlined />}
        disabled={busy}
        aria-haspopup="menu"
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        {busy ? "Export en cours…" : "Exporter"}
      </Button>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
      >
        {registers.flatMap((register) => [
          ...(grouped
            ? [<ListSubheader key={`${register.id}-title`}>{register.label}</ListSubheader>]
            : []),
          ...formats.map((format) => (
            <MenuItem
              key={`${register.id}-${format.id}`}
              onClick={() => void download(register.id, format.id)}
            >
              {grouped ? format.label : `${register.label} · ${format.label}`}
            </MenuItem>
          )),
        ])}
      </Menu>
      <Snackbar
        open={failed}
        autoHideDuration={6000}
        onClose={() => setFailed(false)}
      >
        <Alert severity="error" onClose={() => setFailed(false)}>
          Impossible de générer l’export.
        </Alert>
      </Snackbar>
    </>
  );
}
