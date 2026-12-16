import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import { api } from "../api/client";
import type { RiskScenarioLibrary, RiskScenarioTemplate } from "../api/types";
import { DICP_AXES } from "../pages/riskLibrary";

const familyLabels: Record<string, string> = {
  CYBER: "Cyber",
  PRIVACY: "Données personnelles",
  CONTINUITY: "Continuité",
  THIRD_PARTY: "Tiers",
  PHYSICAL: "Physique",
  HUMAN: "Humain",
  COMPLIANCE: "Conformité",
  AI: "IA",
};

function matches(template: RiskScenarioTemplate, search: string) {
  const needle = search.trim().toLocaleLowerCase("fr");
  return (
    needle === "" ||
    [template.title, template.description, template.threat]
      .join(" ")
      .toLocaleLowerCase("fr")
      .includes(needle)
  );
}

export function RiskScenarioLibraryDialog({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (template: RiskScenarioTemplate) => void;
}) {
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("ALL");
  const library = useQuery({
    queryKey: ["risk-scenario-library"],
    queryFn: async () =>
      (await api.get<RiskScenarioLibrary>("/risk-scenario-library")).data,
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const visible = useMemo(
    () =>
      (library.data?.scenarios ?? []).filter(
        (template) =>
          (family === "ALL" || template.family === family) &&
          matches(template, search),
      ),
    [library.data, family, search],
  );
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Bibliothèque de scénarios de risque</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            Scénarios génériques à adapter : la cotation est indicative et vous
            restez responsable de l’évaluation. Les impacts DICP vont de 0 à 4.
          </Alert>
          <TextField
            label="Rechercher un scénario"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <ToggleButtonGroup
            exclusive
            size="small"
            value={family}
            onChange={(_, value: string | null) => setFamily(value ?? "ALL")}
            sx={{ flexWrap: "wrap" }}
          >
            <ToggleButton value="ALL">Tous</ToggleButton>
            {(library.data?.families ?? []).map((item) => (
              <ToggleButton key={item} value={item}>
                {familyLabels[item] ?? item}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          {library.isLoading && (
            <CircularProgress aria-label="Chargement de la bibliothèque" />
          )}
          {library.isError && (
            <Alert severity="error">
              La bibliothèque n’a pas pu être chargée.
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            {visible.length} scénario(s)
          </Typography>
          {visible.map((template) => (
            <Card key={template.key} variant="outlined">
              <CardContent>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="flex-start"
                  gap={2}
                >
                  <Stack spacing={0.5}>
                    <Typography fontWeight={700}>{template.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {template.description}
                    </Typography>
                    <Stack direction="row" gap={0.5} flexWrap="wrap">
                      <Chip
                        size="small"
                        label={familyLabels[template.family] ?? template.family}
                      />
                      {DICP_AXES.map(([letter, axis, label]) => (
                        <Tooltip
                          key={axis}
                          title={`${label} : ${template.dicp[axis]}/4`}
                        >
                          <Chip
                            size="small"
                            variant="outlined"
                            color={
                              template.dicp[axis] >= 3 ? "warning" : "default"
                            }
                            label={`${letter}${template.dicp[axis]}`}
                          />
                        </Tooltip>
                      ))}
                      <Chip
                        size="small"
                        variant="outlined"
                        label={`Vraisemblance ${template.likelihood} × Impact ${template.impact}`}
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Mesures ISO 27001 à envisager :{" "}
                      {template.controls.join(", ")}
                    </Typography>
                  </Stack>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => onPick(template)}
                  >
                    Utiliser
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  );
}
