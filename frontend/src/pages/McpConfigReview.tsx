import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";
import { useId, useState, type FormEvent } from "react";
import { api } from "../api/client";
import {
  checkMcpConfig,
  mcpRecommendation,
  mcpReviewSource,
  type McpCheck,
} from "./mcpConfigCheck";

export function McpConfigReview({
  analysisId,
  english,
  onSaved,
}: {
  analysisId: number;
  english: boolean;
  onSaved: () => void;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<{ checks: McpCheck[]; key: string }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const label = english ? "Check MCP files" : "Analyser des fichiers MCP";

  function close() {
    setOpen(false);
    setFiles([]);
    setReport(undefined);
    setError(undefined);
  }

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReport(undefined);
    setError(undefined);
    if (
      !files.length ||
      files.length > 10 ||
      files.some((file) => file.size > 256 * 1024)
    ) {
      setError(
        english
          ? "Select up to 10 JSON files of 256 KiB each."
          : "Sélectionne jusqu’à 10 fichiers JSON de 256 Kio chacun.",
      );
      return;
    }
    setBusy(true);
    try {
      const checks = [];
      for (const file of files) {
        try {
          checks.push(checkMcpConfig(file.name, await file.text()));
        } catch {
          setError(
            english
              ? `Unsupported MCP configuration: ${file.name}`
              : `Configuration MCP non reconnue dans ${file.name}.`,
          );
          return;
        }
      }
      setReport({ checks, key: crypto.randomUUID() });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!report || busy) return;
    setBusy(true);
    setError(undefined);
    const title = english
      ? "MCP configuration check"
      : "Contrôle des configurations MCP";
    const summary = report.checks
      .map((check) =>
        [
          `${check.file} · ${check.servers} ${english ? "servers" : "serveurs"}`,
          ...check.findings.map(
            (finding) =>
              `${finding.server} · ${mcpRecommendation(finding, english)}`,
          ),
        ].join("\n"),
      )
      .join("\n\n");
    try {
      await api.post(`/analysis-workspace/analyses/${analysisId}/artifacts`, {
        kind: "EVIDENCE",
        title,
        payload: { source: mcpReviewSource, summary, checks: report.checks },
        idempotencyKey: report.key,
      });
      close();
      setSaved(true);
      onSaved();
    } catch {
      setError(
        english
          ? "Could not save this check."
          : "Impossible d’enregistrer ce contrôle.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack spacing={1} alignItems="flex-start">
      <Button
        onClick={() => {
          setOpen(true);
          setSaved(false);
        }}
      >
        {label}
      </Button>
      {saved && (
        <Alert severity="success">
          {english
            ? "Check saved as a draft."
            : "Contrôle enregistré en brouillon."}
        </Alert>
      )}
      <Dialog
        open={open}
        onClose={busy ? undefined : close}
        aria-labelledby={titleId}
        fullWidth
        maxWidth="sm"
      >
        <form onSubmit={check}>
          <DialogTitle id={titleId}>{label}</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <Typography>
                {english
                  ? "Files are read in this browser. Saving sends only the check results."
                  : "Les fichiers sont lus dans ce navigateur. Seuls les résultats sont envoyés si tu les enregistres."}
              </Typography>
              <Stack component="label" spacing={1}>
                {english
                  ? "MCP configuration files"
                  : "Fichiers de configuration MCP"}
                <input
                  type="file"
                  accept=".json,application/json"
                  multiple
                  required
                  disabled={busy}
                  onChange={(event) => {
                    setFiles(Array.from(event.target.files ?? []));
                    setReport(undefined);
                    setError(undefined);
                  }}
                />
              </Stack>
              {report?.checks.map((check, index) => (
                <Stack key={index} spacing={0.5}>
                  <Typography fontWeight={650}>
                    {check.file} · {check.servers}{" "}
                    {english ? "servers" : "serveurs"}
                  </Typography>
                  {check.findings.length > 0 ? (
                    check.findings.map((finding, i) => (
                      <Typography key={i}>
                        {finding.server} · {mcpRecommendation(finding, english)}
                      </Typography>
                    ))
                  ) : (
                    <Typography>
                      {english
                        ? "No findings from these checks."
                        : "Aucun constat pour les contrôles exécutés."}
                    </Typography>
                  )}
                </Stack>
              ))}
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={busy} onClick={close}>
              {english ? "Close" : "Fermer"}
            </Button>
            {report ? (
              <Button
                variant="contained"
                disabled={busy}
                onClick={() => void save()}
              >
                {english ? "Save results" : "Enregistrer les résultats"}
              </Button>
            ) : (
              <Button type="submit" variant="contained" disabled={busy}>
                {english ? "Run checks" : "Lancer les contrôles"}
              </Button>
            )}
          </DialogActions>
        </form>
      </Dialog>
    </Stack>
  );
}
