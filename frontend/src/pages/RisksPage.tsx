import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Add,
  ArchiveOutlined,
  EditOutlined,
  LibraryBooksOutlined,
} from "@mui/icons-material";
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import axios from "axios";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type {
  RiskScenarioTemplate,
  Asset,
  Organization,
  RiskLevel,
  RiskScenario,
  Scope,
  SecurityControl,
  Threat,
  User,
  Vulnerability,
} from "../api/types";
import { useAuth } from "../auth/useAuth";
import { ExportMenu } from "../components/ExportMenu";
import { RiskGovernancePanel } from "../components/RiskGovernancePanel";
import { RiskScenarioLibraryDialog } from "../components/RiskScenarioLibraryDialog";
import { DICP_AXES, scenarioToFormPatch } from "./riskLibrary";
import { useConfirmation } from "../components/confirmation-context";
import { enumLabel } from "../i18n/enumLabel";

const levelLabels: Record<RiskLevel, string> = {
  LOW: "Faible",
  MODERATE: "Modéré",
  HIGH: "Élevé",
  CRITICAL: "Critique",
};
type RiskForm = {
  title: string;
  description: string;
  family: string;
  analysisMethod: string;
  strategic: boolean;
  methodData: Record<string, string>;
  scopeId: number | "";
  assetId: number | "";
  threatId: number | "";
  vulnerabilityIds: number[];
  currentControlIds: number[];
  riskOwnerId: number | "";
  likelihood: number;
  impact: number;
  currentLikelihood: number;
  currentImpact: number;
  residualLikelihood: number;
  residualImpact: number;
  treatmentDecision: string;
  status: string;
  reviewDate: string | null;
  targetTreatmentDate: string | null;
};
const emptyForm: RiskForm = {
  title: "",
  description: "",
  family: "GENERAL",
  analysisMethod: "SIMPLIFIED",
  strategic: false,
  methodData: {},
  scopeId: "",
  assetId: "",
  threatId: "",
  vulnerabilityIds: [],
  currentControlIds: [],
  riskOwnerId: "",
  likelihood: 3,
  impact: 3,
  currentLikelihood: 2,
  currentImpact: 3,
  residualLikelihood: 2,
  residualImpact: 2,
  treatmentDecision: "REDUCE",
  status: "DRAFT",
  reviewDate: null,
  targetTreatmentDate: null,
};

function scoreLevel(
  score: number,
  thresholds: Organization["riskThresholds"],
): RiskLevel {
  if (score <= thresholds.lowMax) return "LOW";
  if (score <= thresholds.moderateMax) return "MODERATE";
  if (score <= thresholds.highMax) return "HIGH";
  return "CRITICAL";
}
function ScoreChip({ score }: { score: number }) {
  const { user } = useAuth();
  const level = scoreLevel(score, user!.organization.riskThresholds);
  return (
    <Chip
      size="small"
      color={
        level === "LOW" ? "success" : level === "CRITICAL" ? "error" : "warning"
      }
      label={`${score} · ${levelLabels[level]}`}
    />
  );
}
function message(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? (error.response?.data?.message ?? "L’opération a échoué.")
    : "L’opération a échoué.";
}

export function RisksPage() {
  const [params, setParams] = useSearchParams();
  const focus = params.get("focus");
  const confirm = useConfirmation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [editing, setEditing] = useState<RiskScenario | null>(null);
  const [form, setForm] = useState<RiskForm>(emptyForm);
  const [error, setError] = useState("");
  const canManage = user?.roles.some((role) =>
    ["ROLE_SUPER_ADMIN", "ROLE_ADMIN", "ROLE_RISK_MANAGER"].includes(role),
  );
  const query = useQuery({
    queryKey: ["risks"],
    queryFn: async () => (await api.get<RiskScenario[]>("/risks")).data,
  });
  const scopes = useQuery({
    queryKey: ["scopes"],
    queryFn: async () => (await api.get<Scope[]>("/scopes")).data,
  });
  const assets = useQuery({
    queryKey: ["assets"],
    queryFn: async () => (await api.get<Asset[]>("/assets")).data,
  });
  const threats = useQuery({
    queryKey: ["threats"],
    queryFn: async () => (await api.get<Threat[]>("/threats")).data,
  });
  const vulnerabilities = useQuery({
    queryKey: ["vulnerabilities"],
    queryFn: async () =>
      (await api.get<Vulnerability[]>("/vulnerabilities")).data,
  });
  const controls = useQuery({
    queryKey: ["security-controls"],
    queryFn: async () =>
      (await api.get<SecurityControl[]>("/security-controls")).data,
  });
  const users = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<User[]>("/users")).data,
    enabled: Boolean(canManage),
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/risks/${editing.id}`, form)
        : api.post("/risks", form),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["risks"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (caught) => setError(message(caught)),
  });
  const archive = useMutation({
    mutationFn: (id: number) => api.delete(`/risks/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["risks"] }),
    onError: (caught) => setError(message(caught)),
  });
  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, riskOwnerId: user?.id ?? "" });
    setError("");
    setDialogOpen(true);
  }
  function openFromLibrary(template: RiskScenarioTemplate) {
    setEditing(null);
    setForm({
      ...emptyForm,
      riskOwnerId: user?.id ?? "",
      ...scenarioToFormPatch(
        template,
        threats.data ?? [],
        vulnerabilities.data ?? [],
      ),
    });
    setError("");
    setLibraryOpen(false);
    setDialogOpen(true);
  }
  function openEdit(risk: RiskScenario) {
    setEditing(risk);
    setForm({
      title: risk.title,
      description: risk.description ?? "",
      family: risk.family,
      analysisMethod: risk.analysisMethod,
      strategic: risk.strategic,
      methodData: risk.methodData,
      scopeId: risk.scope.id,
      assetId: risk.asset.id,
      threatId: risk.threat.id,
      vulnerabilityIds: risk.vulnerabilities.map((item) => item.id),
      currentControlIds: risk.currentControls.map((item) => item.id),
      riskOwnerId: risk.riskOwner.id,
      likelihood: risk.likelihood,
      impact: risk.impact,
      currentLikelihood: risk.currentLikelihood,
      currentImpact: risk.currentImpact,
      residualLikelihood: risk.residualLikelihood,
      residualImpact: risk.residualImpact,
      treatmentDecision: risk.treatmentDecision,
      status: risk.status,
      reviewDate: risk.reviewDate,
      targetTreatmentDate: risk.targetTreatmentDate,
    });
    setError("");
    setDialogOpen(true);
  }
  const update = <K extends keyof RiskForm>(key: K, value: RiskForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateMethodData = (key: string, value: string) =>
    setForm((current) => ({
      ...current,
      methodData: { ...current.methodData, [key]: value },
    }));
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    save.mutate();
  }
  if (query.isError)
    return (
      <Alert severity="error">
        Impossible de charger le registre des risques.
      </Alert>
    );
  const visibleRisks = focus
    ? query.data?.filter((risk) => String(risk.id) === focus)
    : query.data;
  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", sm: "center" }}
        gap={2}
      >
        <Stack>
          <Typography variant="h4" fontWeight={750}>
            Registre des risques
          </Typography>
          <Typography color="text.secondary">
            Scénarios évalués · {query.data?.length ?? 0} risque(s)
          </Typography>
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <ExportMenu
            registers={[
              {
                id: "risks",
                label: "Registre des risques",
                path: "/exports/risks",
              },
            ]}
          />
          {canManage && (
            <>
              <Button
                variant="outlined"
                startIcon={<LibraryBooksOutlined />}
                onClick={() => setLibraryOpen(true)}
              >
                Bibliothèque de scénarios
              </Button>
              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={openCreate}
              >
                Créer un risque
              </Button>
            </>
          )}
        </Stack>
      </Stack>
      {error && !dialogOpen && <Alert severity="error">{error}</Alert>}
      <RiskScenarioLibraryDialog
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onPick={openFromLibrary}
      />
      {focus ? (
        <Alert
          severity="info"
          action={
            <Button onClick={() => setParams({})}>
              {user?.locale === "en" ? "All risks" : "Tous les risques"}
            </Button>
          }
        >
          {visibleRisks?.length === 0
            ? user?.locale === "en"
              ? "Risk unavailable"
              : "Risque indisponible"
            : user?.locale === "en"
              ? "Selected risk"
              : "Risque sélectionné"}
        </Alert>
      ) : (
        <RiskGovernancePanel risks={query.data ?? []} />
      )}
      <Card variant="outlined">
        <CardContent>
          <Table aria-label="Registre des risques">
            <TableHead>
              <TableRow>
                <TableCell>Scénario</TableCell>
                <TableCell>Actif / menace</TableCell>
                <TableCell>Brut</TableCell>
                <TableCell>Actuel</TableCell>
                <TableCell>Résiduel</TableCell>
                <TableCell>Traitement</TableCell>
                <TableCell>Statut</TableCell>
                {canManage && <TableCell align="right">Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleRisks?.map((risk) => (
                <TableRow key={risk.id} hover>
                  <TableCell>
                    <Typography fontWeight={650}>{risk.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {risk.scope.name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {risk.asset.name}
                    <Typography
                      display="block"
                      variant="caption"
                      color="text.secondary"
                    >
                      {risk.threat.name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <ScoreChip score={risk.grossRiskScore} />
                  </TableCell>
                  <TableCell>
                    <ScoreChip score={risk.currentRiskScore} />
                  </TableCell>
                  <TableCell>
                    <ScoreChip score={risk.residualRiskScore} />
                  </TableCell>
                  <TableCell>
                    {enumLabel(risk.treatmentDecision)}
                    {risk.targetTreatmentDate && (
                      <Typography
                        display="block"
                        variant="caption"
                        color={
                          risk.treatmentOverdue ? "error" : "text.secondary"
                        }
                      >
                        {risk.treatmentOverdue
                          ? `Traitement en retard · ${risk.targetTreatmentDate}`
                          : risk.targetTreatmentDate}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={enumLabel(risk.status)}
                      color={
                        risk.status === "APPROVED" ||
                        risk.status === "TREATMENT_IN_PROGRESS"
                          ? "primary"
                          : "default"
                      }
                    />
                  </TableCell>
                  {canManage && (
                    <TableCell align="right">
                      <IconButton
                        aria-label="Modifier"
                        onClick={() => openEdit(risk)}
                      >
                        <EditOutlined />
                      </IconButton>
                      <IconButton
                        aria-label="Archiver"
                        color="warning"
                        disabled={risk.status === "ARCHIVED"}
                        onClick={async () => {
                          if (
                            await confirm({
                              message: "confirmation.archiveRisk",
                              values: { name: risk.title },
                            })
                          )
                            archive.mutate(risk.id);
                        }}
                      >
                        <ArchiveOutlined />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <Stack component="form" onSubmit={submit}>
          <DialogTitle>
            {editing ? "Modifier le risque" : "Créer un risque"}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              {form.methodData.libraryScenario && (
                <Alert severity="info">
                  <span>Scénario issu de la bibliothèque</span>
                  {" : "}
                  {DICP_AXES.map(
                    ([letter, axis]) =>
                      `${letter}${form.methodData[`dicp${axis[0].toUpperCase()}${axis.slice(1)}`] ?? "0"}`,
                  ).join(" ")}
                  {form.methodData.suggestedControls
                    ? ` · ${form.methodData.suggestedControls}`
                    : ""}
                </Alert>
              )}
              <TextField
                required
                label="Titre"
                value={form.title}
                onChange={(e) => update("title", e.target.value)}
              />
              <TextField
                multiline
                minRows={2}
                label="Description"
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  required
                  fullWidth
                  label="Famille de risque"
                  value={form.family}
                  onChange={(e) => update("family", e.target.value)}
                />
                <FormControl fullWidth>
                  <InputLabel>Méthode d’analyse</InputLabel>
                  <Select
                    label="Méthode d’analyse"
                    value={form.analysisMethod}
                    onChange={(e) => update("analysisMethod", e.target.value)}
                  >
                    {["SIMPLIFIED", "ISO_27005", "EBIOS_RM"].map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Portée</InputLabel>
                  <Select
                    label="Portée"
                    value={form.strategic ? "STRATEGIC" : "OPERATIONAL"}
                    onChange={(e) =>
                      update("strategic", e.target.value === "STRATEGIC")
                    }
                  >
                    <MenuItem value="OPERATIONAL">Opérationnel</MenuItem>
                    <MenuItem value="STRATEGIC">Stratégique</MenuItem>
                  </Select>
                </FormControl>
              </Stack>
              {form.analysisMethod === "ISO_27005" && (
                <Stack spacing={2}>
                  <Alert severity="info">
                    ISO 27005 : documentez les critères qui justifient
                    l’évaluation.
                  </Alert>
                  {[
                    [
                      "Justification de la vraisemblance",
                      "likelihoodRationale",
                    ],
                    ["Justification de l’impact", "impactRationale"],
                    ["Efficacité des mesures existantes", "controlRationale"],
                  ].map(([label, key]) => (
                    <TextField
                      key={key}
                      required
                      multiline
                      label={label}
                      value={form.methodData[key] ?? ""}
                      onChange={(event) =>
                        updateMethodData(key, event.target.value)
                      }
                    />
                  ))}
                </Stack>
              )}
              {form.analysisMethod === "EBIOS_RM" && (
                <Stack spacing={2}>
                  <Alert severity="info">
                    EBIOS RM : reliez valeur métier, événement redouté, source
                    et scénarios.
                  </Alert>
                  {[
                    ["Valeur métier", "businessValue"],
                    ["Événement redouté", "fearedEvent"],
                    ["Source de risque", "threatSource"],
                    ["Scénario stratégique", "strategicScenario"],
                    ["Scénario opérationnel", "operationalScenario"],
                  ].map(([label, key]) => (
                    <TextField
                      key={key}
                      required
                      multiline
                      label={label}
                      value={form.methodData[key] ?? ""}
                      onChange={(event) =>
                        updateMethodData(key, event.target.value)
                      }
                    />
                  ))}
                </Stack>
              )}
              {[
                ["Périmètre", "scopeId", scopes.data],
                ["Actif", "assetId", assets.data],
                ["Menace", "threatId", threats.data],
                ["Responsable", "riskOwnerId", users.data],
              ].map(([label, key, items]) => (
                <FormControl required key={String(key)}>
                  <InputLabel>{String(label)}</InputLabel>
                  <Select
                    label={String(label)}
                    value={form[key as keyof RiskForm] as number | ""}
                    onChange={(e) =>
                      update(key as "scopeId", Number(e.target.value))
                    }
                  >
                    {(
                      items as
                        | Array<{
                            id: number;
                            name?: string;
                            firstName?: string;
                            lastName?: string;
                          }>
                        | undefined
                    )?.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.name ?? `${item.firstName} ${item.lastName}`}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              ))}
              <FormControl>
                <InputLabel>Vulnérabilités</InputLabel>
                <Select
                  multiple
                  label="Vulnérabilités"
                  value={form.vulnerabilityIds}
                  onChange={(e) =>
                    update(
                      "vulnerabilityIds",
                      typeof e.target.value === "string" ? [] : e.target.value,
                    )
                  }
                >
                  {vulnerabilities.data?.map((item) => (
                    <MenuItem key={item.id} value={item.id}>
                      {item.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl>
                <InputLabel>Mesures existantes</InputLabel>
                <Select
                  multiple
                  label="Mesures existantes"
                  value={form.currentControlIds}
                  onChange={(e) =>
                    update(
                      "currentControlIds",
                      typeof e.target.value === "string" ? [] : e.target.value,
                    )
                  }
                >
                  {controls.data?.map((item) => (
                    <MenuItem key={item.id} value={item.id}>
                      {item.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                {[
                  ["Vraisemblance brute", "likelihood"],
                  ["Impact brut", "impact"],
                  ["Vraisemblance actuelle", "currentLikelihood"],
                  ["Impact actuel", "currentImpact"],
                  ["Vraisemblance résiduelle", "residualLikelihood"],
                  ["Impact résiduel", "residualImpact"],
                ].map(([label, key]) => (
                  <TextField
                    key={key}
                    fullWidth
                    type="number"
                    label={label}
                    inputProps={{ min: 1, max: 5 }}
                    value={form[key as keyof RiskForm]}
                    onChange={(e) =>
                      update(key as "likelihood", Number(e.target.value))
                    }
                  />
                ))}
              </Stack>
              <FormControl>
                <InputLabel>Traitement</InputLabel>
                <Select
                  label="Traitement"
                  value={form.treatmentDecision}
                  onChange={(e) => update("treatmentDecision", e.target.value)}
                >
                  {["REDUCE", "ACCEPT", "TRANSFER", "AVOID"].map((value) => (
                    <MenuItem key={value} value={value}>
                      {value}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl>
                <InputLabel>Statut</InputLabel>
                <Select
                  label="Statut"
                  value={form.status}
                  onChange={(e) => update("status", e.target.value)}
                >
                  {[
                    "DRAFT",
                    "IN_REVIEW",
                    "APPROVED",
                    "TREATMENT_IN_PROGRESS",
                    "ACCEPTED",
                    "CLOSED",
                    "ARCHIVED",
                  ].map((value) => (
                    <MenuItem key={value} value={value}>
                      {value}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                type="date"
                label="Date de révision"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.reviewDate ?? ""}
                onChange={(e) => update("reviewDate", e.target.value || null)}
              />
              <TextField
                type="date"
                label="Échéance de traitement"
                helperText="Date visée pour que le traitement décidé soit effectif."
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.targetTreatmentDate ?? ""}
                onChange={(e) =>
                  update("targetTreatmentDate", e.target.value || null)
                }
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialogOpen(false)}>Annuler</Button>
            <Button type="submit" variant="contained" disabled={save.isPending}>
              Enregistrer
            </Button>
          </DialogActions>
        </Stack>
      </Dialog>
    </Stack>
  );
}
