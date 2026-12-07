import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Add,
  DeleteOutline,
  EditOutlined,
  HistoryOutlined,
  ScienceOutlined,
} from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../api/client";
import { hasAnyRole } from "../auth/roles";
import { useAuth } from "../auth/useAuth";
import { useInterfaceLocale } from "../i18n/InterfaceLocaleContext";
import { ExportMenu } from "../components/ExportMenu";
import { useConfirmation } from "../components/confirmation-context";
import type { Scope, User } from "../api/types";
import {
  issueText,
  levelLabels,
  optionalHours,
  summarizeContinuity,
  type ContinuityReadiness,
  type ContinuitySupplier,
} from "./continuity";
import { enumLabel } from "../i18n/enumLabel";

type TimelineEvent = { at: string; event: string; actor: string };
type Incident = {
  id: number;
  title: string;
  description: string;
  severity: string;
  status: string;
  owner: { id: number; name: string };
  detectedAt: string;
  closedAt: string | null;
  impacts: Record<string, unknown>;
  timeline: TimelineEvent[];
  evidence: string[];
  regulatoryNotificationRequired: boolean;
  notifiedAt: string | null;
  category: string;
  significant: boolean;
  earlyWarningAt: string | null;
  finalReportAt: string | null;
  lessonsLearned: string | null;
  assetIds: number[];
  thirdPartyIds: number[];
  riskIds: number[];
  actionIds: number[];
};
type Exercise = {
  date: string;
  scenario: string;
  participants: string[];
  result: string;
  gaps: string[];
  improvements: string[];
  achievedRtoHours?: number | null;
  achievedRpoHours?: number | null;
};
type Process = {
  id: number;
  name: string;
  criticality: string;
  scope: { id: number; name: string };
  owner: { id: number; name: string };
  mtpdHours: number;
  rtoHours: number;
  rpoHours: number;
  dependencies: string[];
  thirdParties: ContinuitySupplier[];
  businessImpact: string;
  bcpProcedure: string | null;
  drpProcedure: string | null;
  nextExerciseAt: string | null;
  exercises: Exercise[];
  readiness: ContinuityReadiness;
};
type DialogKind = "incident" | "process" | "timeline" | "exercise" | null;
const severities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const statuses = [
  "DETECTED",
  "QUALIFIED",
  "CONTAINED",
  "ERADICATED",
  "RECOVERED",
  "CLOSED",
];
const split = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const dateTimeLocal = (value: string | null) =>
  value ? value.slice(0, 16) : "";

/** `incidents` : gestion de crise ; `continuity` : analyse d'impact (BIA), PCA/PRA, RTO/RPO et exercices. */
export function ResiliencePage({
  view = "incidents",
}: {
  view?: "incidents" | "continuity";
}) {
  const showIncidents = view === "incidents";
  const locale = useInterfaceLocale();
  const confirm = useConfirmation();
  const { user } = useAuth();
  const cache = useQueryClient();
  const incidents = useQuery({
    queryKey: ["incidents"],
    queryFn: async () =>
      (await api.get<Incident[]>("/resilience/incidents")).data,
  });
  const processes = useQuery({
    queryKey: ["continuity-processes"],
    queryFn: async () =>
      (await api.get<Process[]>("/resilience/continuity-processes")).data,
  });
  const users = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<User[]>("/users")).data,
  });
  const suppliers = useQuery({
    queryKey: ["third-parties", "continuity-selector"],
    queryFn: async () =>
      (await api.get<Array<{ id: number; name: string }>>("/third-parties"))
        .data,
  });
  const scopes = useQuery({
    queryKey: ["scopes"],
    queryFn: async () => (await api.get<Scope[]>("/scopes")).data,
  });
  const canManage = hasAnyRole(user?.roles, [
    "ROLE_SUPER_ADMIN",
    "ROLE_ADMIN",
    "ROLE_RISK_MANAGER",
    "ROLE_AUDITOR",
    "ROLE_ACTION_OWNER",
  ]);
  const [kind, setKind] = useState<DialogKind>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(
    null,
  );
  const [selectedProcess, setSelectedProcess] = useState<Process | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [incidentForm, setIncidentForm] = useState({
    title: "",
    description: "",
    severity: "HIGH",
    status: "DETECTED",
    ownerId: "",
    detectedAt: new Date().toISOString().slice(0, 16),
    availabilityHours: "",
    affectedPeople: "",
    evidence: "",
    regulatoryNotificationRequired: false,
    notifiedAt: "",
    category: "SECURITY",
    significant: false,
    earlyWarningAt: "",
    finalReportAt: "",
    lessonsLearned: "",
  });
  const [processForm, setProcessForm] = useState({
    name: "",
    criticality: "HIGH",
    scopeId: "",
    ownerId: "",
    mtpdHours: "24",
    rtoHours: "4",
    rpoHours: "1",
    dependencies: "",
    thirdPartyIds: [] as number[],
    businessImpact: "",
    bcpProcedure: "",
    drpProcedure: "",
    nextExerciseAt: "",
  });
  const [event, setEvent] = useState("");
  const [exercise, setExercise] = useState({
    date: new Date().toISOString().slice(0, 10),
    scenario: "",
    participants: "",
    result: "",
    gaps: "",
    improvements: "",
    achievedRtoHours: "",
    achievedRpoHours: "",
  });

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["incidents"] }),
      cache.invalidateQueries({ queryKey: ["continuity-processes"] }),
    ]);
  };
  const save = useMutation({
    mutationFn: async () => {
      if (kind === "incident") {
        const payload = {
          ...incidentForm,
          ownerId: Number(incidentForm.ownerId),
          impacts: {
            availabilityHours: Number(incidentForm.availabilityHours || 0),
            affectedPeople: Number(incidentForm.affectedPeople || 0),
          },
          evidence: split(incidentForm.evidence),
          notifiedAt: incidentForm.notifiedAt || null,
          earlyWarningAt: incidentForm.earlyWarningAt || null,
          finalReportAt: incidentForm.finalReportAt || null,
          lessonsLearned: incidentForm.lessonsLearned || null,
          assetIds: selectedIncident?.assetIds ?? [],
          thirdPartyIds: selectedIncident?.thirdPartyIds ?? [],
          riskIds: selectedIncident?.riskIds ?? [],
          actionIds: selectedIncident?.actionIds ?? [],
        };
        return selectedIncident
          ? api.put(`/resilience/incidents/${selectedIncident.id}`, payload)
          : api.post("/resilience/incidents", payload);
      }
      if (kind === "process") {
        const payload = {
          ...processForm,
          ownerId: Number(processForm.ownerId),
          scopeId: Number(processForm.scopeId),
          mtpdHours: Number(processForm.mtpdHours),
          rtoHours: Number(processForm.rtoHours),
          rpoHours: Number(processForm.rpoHours),
          dependencies: split(processForm.dependencies),
          thirdPartyIds: processForm.thirdPartyIds,
          nextExerciseAt: processForm.nextExerciseAt || null,
        };
        return selectedProcess
          ? api.put(
              `/resilience/continuity-processes/${selectedProcess.id}`,
              payload,
            )
          : api.post("/resilience/continuity-processes", payload);
      }
      if (kind === "timeline" && selectedIncident)
        return api.post(
          `/resilience/incidents/${selectedIncident.id}/timeline`,
          { event },
        );
      if (kind === "exercise" && selectedProcess)
        return api.post(
          `/resilience/continuity-processes/${selectedProcess.id}/exercises`,
          {
            ...exercise,
            participants: split(exercise.participants),
            gaps: split(exercise.gaps),
            improvements: split(exercise.improvements),
            achievedRtoHours: optionalHours(exercise.achievedRtoHours),
            achievedRpoHours: optionalHours(exercise.achievedRpoHours),
          },
        );
      throw new Error("Action invalide");
    },
    onSuccess: async () => {
      setKind(null);
      setMessage("Enregistrement effectué.");
      await refresh();
    },
  });

  const openIncident = (item?: Incident) => {
    setSelectedIncident(item ?? null);
    setIncidentForm(
      item
        ? {
            title: item.title,
            description: item.description,
            severity: item.severity,
            status: item.status,
            ownerId: String(item.owner.id),
            detectedAt: dateTimeLocal(item.detectedAt),
            availabilityHours: String(item.impacts.availabilityHours ?? ""),
            affectedPeople: String(item.impacts.affectedPeople ?? ""),
            evidence: item.evidence.join(", "),
            regulatoryNotificationRequired: item.regulatoryNotificationRequired,
            notifiedAt: dateTimeLocal(item.notifiedAt),
            category: item.category ?? "SECURITY",
            significant: item.significant ?? false,
            earlyWarningAt: dateTimeLocal(item.earlyWarningAt),
            finalReportAt: dateTimeLocal(item.finalReportAt),
            lessonsLearned: item.lessonsLearned ?? "",
          }
        : {
            title: "",
            description: "",
            severity: "HIGH",
            status: "DETECTED",
            ownerId: String(user?.id ?? ""),
            detectedAt: new Date().toISOString().slice(0, 16),
            availabilityHours: "",
            affectedPeople: "",
            evidence: "",
            regulatoryNotificationRequired: false,
            notifiedAt: "",
            category: "SECURITY",
            significant: false,
            earlyWarningAt: "",
            finalReportAt: "",
            lessonsLearned: "",
          },
    );
    setKind("incident");
  };
  const openProcess = (item?: Process) => {
    setSelectedProcess(item ?? null);
    setProcessForm(
      item
        ? {
            name: item.name,
            criticality: item.criticality,
            scopeId: String(item.scope.id),
            ownerId: String(item.owner.id),
            mtpdHours: String(item.mtpdHours),
            rtoHours: String(item.rtoHours),
            rpoHours: String(item.rpoHours),
            dependencies: item.dependencies.join(", "),
            thirdPartyIds: item.thirdParties.map((party) => party.id),
            businessImpact: item.businessImpact,
            bcpProcedure: item.bcpProcedure ?? "",
            drpProcedure: item.drpProcedure ?? "",
            nextExerciseAt: item.nextExerciseAt ?? "",
          }
        : {
            name: "",
            criticality: "HIGH",
            scopeId: String(scopes.data?.[0]?.id ?? ""),
            ownerId: String(user?.id ?? ""),
            mtpdHours: "24",
            rtoHours: "4",
            rpoHours: "1",
            dependencies: "",
            thirdPartyIds: [],
            businessImpact: "",
            bcpProcedure: "",
            drpProcedure: "",
            nextExerciseAt: "",
          },
    );
    setKind("process");
  };
  const deleteItem = async (type: "incident" | "process", id: number) => {
    if (!(await confirm({ message: "confirmation.deleteRecord" }))) return;
    await api.delete(
      type === "incident"
        ? `/resilience/incidents/${id}`
        : `/resilience/continuity-processes/${id}`,
    );
    await refresh();
  };
  const summary = useMemo(
    () => ({
      open:
        incidents.data?.filter((item) => item.status !== "CLOSED").length ?? 0,
      critical:
        incidents.data?.filter(
          (item) => item.severity === "CRITICAL" && item.status !== "CLOSED",
        ).length ?? 0,
      overdueExercises:
        processes.data?.filter(
          (item) =>
            item.nextExerciseAt &&
            item.nextExerciseAt < new Date().toISOString().slice(0, 10),
        ).length ?? 0,
    }),
    [incidents.data, processes.data],
  );
  if (incidents.isLoading || processes.isLoading)
    return <CircularProgress aria-label="Chargement de la résilience" />;
  if (incidents.isError || processes.isError)
    return (
      <Alert severity="error">
        Impossible de charger le module résilience.
      </Alert>
    );

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        gap={2}
      >
        <div>
          <Typography variant="h4" fontWeight={750}>
            {showIncidents ? "Incidents" : "Continuité PCA / PRA"}
          </Typography>
          <Typography color="text.secondary">
            {showIncidents
              ? "Déclaration, chronologie de crise et clôture des incidents"
              : "Analyse d’impact (BIA), objectifs RTO / RPO, plans PCA et PRA, exercices"}
          </Typography>
        </div>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <ExportMenu
            registers={
              showIncidents
                ? [{ id: "incidents", label: "Incidents" }]
                : [
                    { id: "continuity", label: "PCA / PRA (RTO – RPO)" },
                    {
                      id: "continuity-exercises",
                      label: "Exercices PCA / PRA",
                    },
                  ]
            }
          />
          {canManage && (
            <>
              {showIncidents ? (
                <Button
                  startIcon={<Add />}
                  variant="contained"
                  onClick={() => openIncident()}
                >
                  Incident
                </Button>
              ) : (
                <Button
                  startIcon={<Add />}
                  variant="contained"
                  onClick={() => openProcess()}
                >
                  Processus BIA
                </Button>
              )}
            </>
          )}
        </Stack>
      </Stack>
      {message && (
        <Alert severity="success" onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
        {showIncidents ? (
          <>
            <Chip label={`${summary.open} incident(s) ouvert(s)`} />
            <Chip
              color={summary.critical ? "error" : "default"}
              label={`${summary.critical} critique(s)`}
            />
          </>
        ) : (
          <Chip
            color={summary.overdueExercises ? "warning" : "default"}
            label={`${summary.overdueExercises} exercice(s) en retard`}
          />
        )}
      </Stack>
      <Stack
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 2,
        }}
      >
        {showIncidents && (
          <Stack spacing={1.5}>
            <Typography variant="h6" fontWeight={750}>
              Incidents
            </Typography>
            {incidents.data?.length === 0 && (
              <Alert severity="info">Aucun incident déclaré.</Alert>
            )}
            {incidents.data?.map((item) => (
              <Card variant="outlined" key={item.id}>
                <CardContent>
                  <Stack spacing={1}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography fontWeight={700}>{item.title}</Typography>
                      <Chip
                        size="small"
                        label={enumLabel(item.severity)}
                        color={
                          item.severity === "CRITICAL"
                            ? "error"
                            : item.severity === "HIGH"
                              ? "warning"
                              : "default"
                        }
                      />
                    </Stack>
                    <Typography variant="body2">
                      {enumLabel(item.status)} · {item.owner.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {item.description}
                    </Typography>
                    <Typography variant="caption">
                      {item.timeline.length} événement(s) ·{" "}
                      {item.evidence.length} preuve(s)
                      {item.closedAt
                        ? ` · Clos le ${new Date(item.closedAt).toLocaleDateString(locale)}`
                        : ""}
                    </Typography>
                  </Stack>
                </CardContent>
                {canManage && (
                  <CardActions>
                    <Button
                      size="small"
                      startIcon={<EditOutlined />}
                      onClick={() => openIncident(item)}
                    >
                      Modifier
                    </Button>
                    <Button
                      size="small"
                      startIcon={<HistoryOutlined />}
                      onClick={() => {
                        setSelectedIncident(item);
                        setEvent("");
                        setKind("timeline");
                      }}
                    >
                      Chronologie
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      startIcon={<DeleteOutline />}
                      onClick={() => void deleteItem("incident", item.id)}
                    >
                      Supprimer
                    </Button>
                  </CardActions>
                )}
              </Card>
            ))}
          </Stack>
        )}
        {!showIncidents && (
          <Stack spacing={1.5}>
            <Typography variant="h6" fontWeight={750}>
              BIA et continuité
            </Typography>
            {processes.data && processes.data.length > 0 && (
              <ContinuitySummary processes={processes.data} />
            )}
            {processes.data?.length === 0 && (
              <Alert severity="info">Aucun processus métier analysé.</Alert>
            )}
            {processes.data?.map((item) => (
              <Card variant="outlined" key={item.id}>
                <CardContent>
                  <Stack spacing={1}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography fontWeight={700}>{item.name}</Typography>
                      <Stack direction="row" gap={0.5}>
                        <Chip
                          size="small"
                          color={
                            item.readiness.level === "OK"
                              ? "success"
                              : item.readiness.level === "ALERT"
                                ? "error"
                                : "warning"
                          }
                          label={levelLabels[item.readiness.level]}
                        />
                        <Chip
                          size="small"
                          label={enumLabel(item.criticality)}
                        />
                      </Stack>
                    </Stack>
                    <Typography variant="body2">
                      {item.scope.name} · {item.owner.name}
                    </Typography>
                    <Typography variant="body2">
                      MTPD {item.mtpdHours}h · RTO {item.rtoHours}h · RPO{" "}
                      {item.rpoHours}h
                    </Typography>
                    {item.readiness.lastExerciseAt && (
                      <Typography variant="body2">
                        Dernier exercice {item.readiness.lastExerciseAt} · RTO
                        atteint{" "}
                        {item.readiness.lastAchievedRtoHours === null
                          ? "non mesuré"
                          : `${item.readiness.lastAchievedRtoHours}h`}{" "}
                        (objectif {item.rtoHours}h) · RPO atteint{" "}
                        {item.readiness.lastAchievedRpoHours === null
                          ? "non mesuré"
                          : `${item.readiness.lastAchievedRpoHours}h`}{" "}
                        (objectif {item.rpoHours}h)
                      </Typography>
                    )}
                    {item.readiness.issues.length > 0 && (
                      <Stack direction="row" gap={0.5} flexWrap="wrap">
                        {item.readiness.issues.map((issue) => (
                          <Chip
                            key={`${issue.code}-${issue.subject ?? ""}`}
                            size="small"
                            variant="outlined"
                            color={
                              issue.severity === "HIGH" ? "error" : "warning"
                            }
                            label={issueText(issue)}
                          />
                        ))}
                      </Stack>
                    )}
                    {item.thirdParties.length > 0 && (
                      <Stack direction="row" gap={0.5} flexWrap="wrap">
                        <Typography variant="caption" color="text.secondary">
                          Fournisseurs :
                        </Typography>
                        {item.thirdParties.map((party) => (
                          <Chip
                            key={party.id}
                            size="small"
                            label={`${party.name} · ${enumLabel(party.criticality)}`}
                            color={party.hasExitPlan ? "default" : "warning"}
                          />
                        ))}
                      </Stack>
                    )}
                    <Typography variant="caption" color="text.secondary">
                      {item.dependencies.join(", ") || "Aucune dépendance"} ·{" "}
                      {item.exercises.length} exercice(s) · prochain :{" "}
                      {item.nextExerciseAt ?? "non planifié"}
                    </Typography>
                  </Stack>
                </CardContent>
                {canManage && (
                  <CardActions>
                    <Button
                      size="small"
                      startIcon={<EditOutlined />}
                      onClick={() => openProcess(item)}
                    >
                      Modifier
                    </Button>
                    <Button
                      size="small"
                      startIcon={<ScienceOutlined />}
                      onClick={() => {
                        setSelectedProcess(item);
                        setExercise({
                          date: new Date().toISOString().slice(0, 10),
                          scenario: "",
                          participants: "",
                          result: "",
                          gaps: "",
                          improvements: "",
                          achievedRtoHours: "",
                          achievedRpoHours: "",
                        });
                        setKind("exercise");
                      }}
                    >
                      Exercice
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      startIcon={<DeleteOutline />}
                      onClick={() => void deleteItem("process", item.id)}
                    >
                      Supprimer
                    </Button>
                  </CardActions>
                )}
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
      <Dialog
        open={kind !== null}
        onClose={() => setKind(null)}
        fullWidth
        maxWidth="md"
        component="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <DialogTitle>
          {kind === "incident"
            ? `${selectedIncident ? "Modifier" : "Déclarer"} un incident`
            : kind === "process"
              ? `${selectedProcess ? "Modifier" : "Créer"} un BIA/PCA`
              : kind === "timeline"
                ? "Ajouter à la chronologie"
                : "Enregistrer un exercice"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {save.isError && (
              <Alert severity="error">
                L’opération a échoué. Vérifiez les champs et les règles métier.
              </Alert>
            )}
            {kind === "incident" && (
              <>
                <TextField
                  required
                  label="Titre"
                  value={incidentForm.title}
                  onChange={(e) =>
                    setIncidentForm({ ...incidentForm, title: e.target.value })
                  }
                />
                <TextField
                  required
                  multiline
                  minRows={2}
                  label="Description"
                  value={incidentForm.description}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      description: e.target.value,
                    })
                  }
                />
                <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                  <TextField
                    select
                    fullWidth
                    label="Sévérité"
                    value={incidentForm.severity}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        severity: e.target.value,
                      })
                    }
                  >
                    {severities.map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    fullWidth
                    label="Statut"
                    value={incidentForm.status}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        status: e.target.value,
                      })
                    }
                  >
                    {statuses.map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    required
                    fullWidth
                    label="Responsable"
                    value={incidentForm.ownerId}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        ownerId: e.target.value,
                      })
                    }
                  >
                    {users.data?.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.firstName} {item.lastName}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
                <TextField
                  type="datetime-local"
                  label="Détecté le"
                  value={incidentForm.detectedAt}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      detectedAt: e.target.value,
                    })
                  }
                  slotProps={{ inputLabel: { shrink: true } }}
                  disabled={Boolean(selectedIncident)}
                />
                <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                  <TextField
                    type="number"
                    fullWidth
                    label="Indisponibilité (heures)"
                    value={incidentForm.availabilityHours}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        availabilityHours: e.target.value,
                      })
                    }
                  />
                  <TextField
                    type="number"
                    fullWidth
                    label="Personnes affectées"
                    value={incidentForm.affectedPeople}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        affectedPeople: e.target.value,
                      })
                    }
                  />
                </Stack>
                <TextField
                  label="Références de preuves (virgules)"
                  value={incidentForm.evidence}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      evidence: e.target.value,
                    })
                  }
                />
                <TextField
                  select
                  label="Catégorie d’incident"
                  value={incidentForm.category}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      category: e.target.value,
                    })
                  }
                >
                  <MenuItem value="SECURITY">
                    Sécurité de l’information
                  </MenuItem>
                  <MenuItem value="AI">Système d’IA</MenuItem>
                  <MenuItem value="PRIVACY">Données personnelles</MenuItem>
                  <MenuItem value="OTHER">Autre</MenuItem>
                </TextField>
                <FormControlLabel
                  control={
                    <Switch
                      checked={incidentForm.significant}
                      onChange={(e) =>
                        setIncidentForm({
                          ...incidentForm,
                          significant: e.target.checked,
                          regulatoryNotificationRequired:
                            e.target.checked ||
                            incidentForm.regulatoryNotificationRequired,
                        })
                      }
                    />
                  }
                  label="Incident significatif (NIS2, article 23)"
                />
                {incidentForm.significant && (
                  <>
                    <TextField
                      type="datetime-local"
                      label="Alerte précoce déposée le (sous 24 h)"
                      value={incidentForm.earlyWarningAt}
                      onChange={(e) =>
                        setIncidentForm({
                          ...incidentForm,
                          earlyWarningAt: e.target.value,
                        })
                      }
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      type="datetime-local"
                      label="Rapport final déposé le (un mois après la notification)"
                      value={incidentForm.finalReportAt}
                      onChange={(e) =>
                        setIncidentForm({
                          ...incidentForm,
                          finalReportAt: e.target.value,
                        })
                      }
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </>
                )}
                <FormControlLabel
                  control={
                    <Switch
                      checked={incidentForm.regulatoryNotificationRequired}
                      onChange={(e) =>
                        setIncidentForm({
                          ...incidentForm,
                          regulatoryNotificationRequired: e.target.checked,
                        })
                      }
                    />
                  }
                  label="Notification réglementaire requise"
                />
                {incidentForm.regulatoryNotificationRequired && (
                  <TextField
                    type="datetime-local"
                    label="Notifié le"
                    value={incidentForm.notifiedAt}
                    onChange={(e) =>
                      setIncidentForm({
                        ...incidentForm,
                        notifiedAt: e.target.value,
                      })
                    }
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                )}
                <TextField
                  multiline
                  minRows={2}
                  label="Retour d’expérience"
                  value={incidentForm.lessonsLearned}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      lessonsLearned: e.target.value,
                    })
                  }
                />
              </>
            )}
            {kind === "process" && (
              <>
                <TextField
                  required
                  label="Processus métier"
                  value={processForm.name}
                  onChange={(e) =>
                    setProcessForm({ ...processForm, name: e.target.value })
                  }
                />
                <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                  <TextField
                    select
                    fullWidth
                    label="Criticité"
                    value={processForm.criticality}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        criticality: e.target.value,
                      })
                    }
                  >
                    {severities.map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    required
                    fullWidth
                    label="Périmètre"
                    value={processForm.scopeId}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        scopeId: e.target.value,
                      })
                    }
                  >
                    {scopes.data?.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    required
                    fullWidth
                    label="Responsable"
                    value={processForm.ownerId}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        ownerId: e.target.value,
                      })
                    }
                  >
                    {users.data?.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.firstName} {item.lastName}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                  <TextField
                    required
                    type="number"
                    label="MTPD (h)"
                    value={processForm.mtpdHours}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        mtpdHours: e.target.value,
                      })
                    }
                  />
                  <TextField
                    required
                    type="number"
                    label="RTO (h)"
                    value={processForm.rtoHours}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        rtoHours: e.target.value,
                      })
                    }
                  />
                  <TextField
                    required
                    type="number"
                    label="RPO (h)"
                    value={processForm.rpoHours}
                    onChange={(e) =>
                      setProcessForm({
                        ...processForm,
                        rpoHours: e.target.value,
                      })
                    }
                  />
                </Stack>
                <TextField
                  required
                  multiline
                  label="Impacts métier"
                  value={processForm.businessImpact}
                  onChange={(e) =>
                    setProcessForm({
                      ...processForm,
                      businessImpact: e.target.value,
                    })
                  }
                />
                <TextField
                  label="Dépendances (virgules)"
                  value={processForm.dependencies}
                  onChange={(e) =>
                    setProcessForm({
                      ...processForm,
                      dependencies: e.target.value,
                    })
                  }
                />
                <Autocomplete
                  multiple
                  options={suppliers.data ?? []}
                  getOptionLabel={(option) => option.name}
                  isOptionEqualToValue={(option, value) =>
                    option.id === value.id
                  }
                  value={(suppliers.data ?? []).filter((party) =>
                    processForm.thirdPartyIds.includes(party.id),
                  )}
                  onChange={(_, selected) =>
                    setProcessForm({
                      ...processForm,
                      thirdPartyIds: selected.map((party) => party.id),
                    })
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Fournisseurs dont dépend ce processus"
                      helperText="Leur plan de sortie, leur contrat et leur évaluation conditionnent la reprise d’activité."
                    />
                  )}
                />
                <TextField
                  multiline
                  label="Procédure PCA"
                  value={processForm.bcpProcedure}
                  onChange={(e) =>
                    setProcessForm({
                      ...processForm,
                      bcpProcedure: e.target.value,
                    })
                  }
                />
                <TextField
                  multiline
                  label="Procédure PRA"
                  value={processForm.drpProcedure}
                  onChange={(e) =>
                    setProcessForm({
                      ...processForm,
                      drpProcedure: e.target.value,
                    })
                  }
                />
                <TextField
                  type="date"
                  label="Prochain exercice"
                  value={processForm.nextExerciseAt}
                  onChange={(e) =>
                    setProcessForm({
                      ...processForm,
                      nextExerciseAt: e.target.value,
                    })
                  }
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </>
            )}
            {kind === "timeline" && (
              <TextField
                required
                autoFocus
                multiline
                minRows={3}
                label="Événement horodaté"
                value={event}
                onChange={(e) => setEvent(e.target.value)}
              />
            )}
            {kind === "exercise" && (
              <>
                <TextField
                  required
                  type="date"
                  label="Date"
                  value={exercise.date}
                  onChange={(e) =>
                    setExercise({ ...exercise, date: e.target.value })
                  }
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                  required
                  label="Scénario"
                  value={exercise.scenario}
                  onChange={(e) =>
                    setExercise({ ...exercise, scenario: e.target.value })
                  }
                />
                <TextField
                  required
                  label="Participants (virgules)"
                  value={exercise.participants}
                  onChange={(e) =>
                    setExercise({ ...exercise, participants: e.target.value })
                  }
                />
                <TextField
                  required
                  multiline
                  label="Résultat"
                  value={exercise.result}
                  onChange={(e) =>
                    setExercise({ ...exercise, result: e.target.value })
                  }
                />
                <Stack direction="row" gap={2}>
                  <TextField
                    fullWidth
                    type="number"
                    label="RTO atteint (heures)"
                    helperText={`Objectif : ${selectedProcess?.rtoHours ?? "—"} h`}
                    slotProps={{ htmlInput: { min: 0, step: 1 } }}
                    value={exercise.achievedRtoHours}
                    onChange={(e) =>
                      setExercise({
                        ...exercise,
                        achievedRtoHours: e.target.value,
                      })
                    }
                  />
                  <TextField
                    fullWidth
                    type="number"
                    label="RPO atteint (heures)"
                    helperText={`Objectif : ${selectedProcess?.rpoHours ?? "—"} h`}
                    slotProps={{ htmlInput: { min: 0, step: 1 } }}
                    value={exercise.achievedRpoHours}
                    onChange={(e) =>
                      setExercise({
                        ...exercise,
                        achievedRpoHours: e.target.value,
                      })
                    }
                  />
                </Stack>
                <TextField
                  label="Écarts (virgules)"
                  value={exercise.gaps}
                  onChange={(e) =>
                    setExercise({ ...exercise, gaps: e.target.value })
                  }
                />
                <TextField
                  label="Améliorations (virgules)"
                  value={exercise.improvements}
                  onChange={(e) =>
                    setExercise({ ...exercise, improvements: e.target.value })
                  }
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setKind(null)}>Annuler</Button>
          <Button type="submit" variant="contained" disabled={save.isPending}>
            Enregistrer
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function ContinuitySummary({ processes }: { processes: Process[] }) {
  const summary = summarizeContinuity(processes);
  const tiles: Array<[string, number, boolean]> = [
    ["Processus analysés", summary.total, false],
    ["En alerte", summary.alerts, summary.alerts > 0],
    ["Sans PCA ou PRA", summary.withoutPlan, summary.withoutPlan > 0],
    ["Exercices en retard", summary.overdue, summary.overdue > 0],
    ["RTO non tenus", summary.rtoNotMet, summary.rtoNotMet > 0],
    ["RPO non tenus", summary.rpoNotMet, summary.rpoNotMet > 0],
  ];
  return (
    <Stack direction="row" gap={1} flexWrap="wrap">
      {tiles.map(([label, value, problem]) => (
        <Chip
          key={label}
          variant="outlined"
          color={problem ? "error" : "default"}
          label={
            <>
              <span>{label}</span>
              {` : ${value}`}
            </>
          }
        />
      ))}
    </Stack>
  );
}
