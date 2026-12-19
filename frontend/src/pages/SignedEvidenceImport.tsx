import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from "@mui/material";
import { useId, useState, type FormEvent } from "react";
import { api } from "../api/client";

const maxEvidenceBytes = 256 * 1024;

export function SignedEvidenceImport({
  analysisId,
  english,
  onImported,
}: {
  analysisId: number;
  english: boolean;
  onImported: () => void;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [receipt, setReceipt] = useState<{ id: number; replay: boolean }>();
  const title = english
    ? "Import signed evidence"
    : "Déposer une preuve signée";

  function close() {
    setOpen(false);
    setFile(undefined);
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(undefined);
    if (!file || file.size === 0 || file.size > maxEvidenceBytes) {
      setError(
        english
          ? "Choose a JSON file up to 256 KiB."
          : "Choisis un fichier JSON de 256 Kio maximum.",
      );
      return;
    }
    const keyInput = event.currentTarget.elements.namedItem(
      "serviceKey",
    ) as HTMLInputElement;
    const serviceKey = keyInput.value.trim();
    if (!serviceKey) return;
    keyInput.value = "";
    setPending(true);
    try {
      const base = (api.defaults.baseURL ?? "/api").replace(/\/+$/, "");
      const response = await fetch(
        `${base}/v1/service/analyses/${analysisId}/evidence`,
        {
          method: "POST",
          credentials: "omit",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "X-RiskPilot-Key": serviceKey,
          },
          body: file,
        },
      );
      if (response.status === 200 || response.status === 201) {
        const { artifactId } = (await response.json()) as {
          artifactId: number;
        };
        setReceipt({ id: artifactId, replay: response.status === 200 });
        close();
        onImported();
      } else if (response.status === 404) {
        setError(
          english
            ? "This integration cannot import evidence into this analysis."
            : "Cette intégration ne permet pas l’import dans cette analyse.",
        );
      } else if (response.status === 409) {
        setError(
          english
            ? "A different report already uses this import identifier."
            : "Un autre rapport utilise déjà cet identifiant d’import.",
        );
      } else if (response.status === 422) {
        setError(
          english
            ? "The report or its signature was rejected."
            : "Le rapport ou sa signature a été refusé.",
        );
      } else {
        setError(
          english
            ? "Import failed. Check the integration key and try again."
            : "Échec de l’import. Vérifie la clé de l’intégration et réessaie.",
        );
      }
    } catch {
      setError(
        english
          ? "Could not reach RiskPilot. Try again."
          : "Impossible de joindre RiskPilot. Réessaie.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack spacing={1} alignItems="flex-start">
      <Button
        onClick={() => {
          setReceipt(undefined);
          setOpen(true);
        }}
      >
        {title}
      </Button>
      {receipt && (
        <Alert severity="success">
          {receipt.replay
            ? english
              ? `Evidence #${receipt.id} already exists.`
              : `La preuve nº ${receipt.id} existe déjà.`
            : english
              ? `Evidence #${receipt.id} imported for review.`
              : `Preuve nº ${receipt.id} importée pour revue.`}
        </Alert>
      )}
      <Dialog
        open={open}
        onClose={pending ? undefined : close}
        aria-labelledby={titleId}
        fullWidth
        maxWidth="xs"
      >
        <form onSubmit={submit}>
          <DialogTitle id={titleId}>{title}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Stack component="label" spacing={1}>
                {english ? "Signed JSON file" : "Fichier JSON signé"}
                <input
                  type="file"
                  accept=".json,application/json"
                  required
                  disabled={pending}
                  onChange={(event) => setFile(event.target.files?.[0])}
                />
              </Stack>
              <TextField
                name="serviceKey"
                type="password"
                autoComplete="off"
                required
                disabled={pending}
                label={
                  english ? "Integration API key" : "Clé API de l’intégration"
                }
              />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={pending} onClick={close}>
              {english ? "Cancel" : "Annuler"}
            </Button>
            <Button type="submit" variant="contained" disabled={pending}>
              {english ? "Import" : "Déposer"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Stack>
  );
}
