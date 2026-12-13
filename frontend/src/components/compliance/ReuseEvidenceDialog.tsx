import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { api } from "../../api/client";
import type { ComplianceResult } from "../../api/types";

type Source = {
  sourceFramework: string;
  sourceRequirement: string;
  coveragePercent: number;
  evidence: string[];
};

export function ReuseEvidenceDialog({
  result,
  english,
  saving,
  onClose,
  onConfirm,
}: {
  result: Pick<ComplianceResult, "id" | "evidence"> & {
    requirement: { reference: string };
  };
  english: boolean;
  saving: boolean;
  onClose: () => void;
  onConfirm: (evidence: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const sources = useQuery({
    queryKey: ["inherited-evidence", result.id],
    gcTime: 0,
    queryFn: async () =>
      (
        await api.get<Source[]>(
          `/compliance-results/${result.id}/inherited-evidence`,
        )
      ).data,
  });
  const available = new Map<string, Set<string>>();
  for (const source of sources.data ?? []) {
    for (const url of source.evidence) {
      if (result.evidence.includes(url)) continue;
      const labels = available.get(url) ?? new Set<string>();
      labels.add(
        `${source.sourceFramework} · ${source.sourceRequirement} (${source.coveragePercent} %)`,
      );
      available.set(url, labels);
    }
  }
  const additions = selected.filter((url) => available.has(url));
  const full = result.evidence.length + additions.length >= 100;
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={saving ? undefined : onClose}>
      <DialogTitle>
        {english ? "Reuse evidence" : "Réutiliser des preuves"} ·{" "}
        {result.requirement.reference}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1} sx={{ overflowWrap: "anywhere" }}>
          <Typography variant="body2">
            {english
              ? "Select references from approved mappings in this scope. Files are not copied and the compliance status stays unchanged."
              : "Sélectionnez les références issues de correspondances validées sur ce périmètre. Les fichiers restent à leur emplacement et le statut de conformité ne change pas."}
          </Typography>
          {sources.isFetching && <LinearProgress />}
          {sources.isError && (
            <Alert
              severity="error"
              action={
                <Button onClick={() => void sources.refetch()}>
                  {english ? "Retry" : "Réessayer"}
                </Button>
              }
            >
              {english
                ? "Could not load references."
                : "Impossible de charger les références."}
            </Alert>
          )}
          {sources.isSuccess && !available.size && !saving && (
            <Alert severity="info">
              {english
                ? "No new references. Check the approved mappings and their evidence sharing settings."
                : "Aucune nouvelle référence. Vérifiez les correspondances validées et leur option de partage des preuves."}
            </Alert>
          )}
          {Array.from(available, ([url, labels]) => (
            <FormControlLabel
              key={url}
              control={
                <Checkbox
                  checked={selected.includes(url)}
                  disabled={saving || (full && !selected.includes(url))}
                  onChange={(_, checked) =>
                    setSelected((current) =>
                      checked
                        ? [...current, url]
                        : current.filter((value) => value !== url),
                    )
                  }
                />
              }
              label={
                <>
                  <Typography component="span" variant="body2" display="block">
                    {url}
                  </Typography>
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                  >
                    {[...labels].join(" · ")}
                  </Typography>
                </>
              }
            />
          ))}
          {full && (
            <Alert severity="info">
              {english
                ? "Limit of 100 references reached."
                : "Limite de 100 références atteinte."}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          {english ? "Cancel" : "Annuler"}
        </Button>
        <Button
          variant="contained"
          disabled={
            saving ||
            !sources.isSuccess ||
            sources.isFetching ||
            !additions.length ||
            result.evidence.length + additions.length > 100
          }
          onClick={() => onConfirm([...result.evidence, ...additions])}
        >
          {english ? "Link references" : "Lier les références"} (
          {additions.length})
        </Button>
      </DialogActions>
    </Dialog>
  );
}
