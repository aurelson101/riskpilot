import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from "@mui/material";
import {
  Add,
  CalendarMonthOutlined,
  ChevronLeft,
  ChevronRight,
  ContentCopyOutlined,
  DeleteOutline,
  EditOutlined,
  ExpandMore,
  PersonOutline,
  TodayOutlined,
  SyncOutlined,
  TableRowsOutlined,
  ViewKanbanOutlined,
} from "@mui/icons-material";
import { useState, type DragEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type {
  ActionPlan,
  RiskScenario,
  SecurityControl,
  StoredActionStatus,
  User,
} from "../api/types";
import { useAuth } from "../auth/useAuth";
import { useInterfaceLocale } from "../i18n/InterfaceLocaleContext";
import { ExportMenu } from "../components/ExportMenu";
import { useConfirmation } from "../components/confirmation-context";
import axios from "axios";
import { averageActionProgress } from "./actionProgress";
import { enumLabel } from "../i18n/enumLabel";

const statuses = [
  "OPEN",
  "PLANNED",
  "IN_PROGRESS",
  "BLOCKED",
  "OVERDUE",
  "COMPLETED",
] as const;
const statusLabels: Record<string, string> = {
  OPEN: "Ouvert",
  PLANNED: "Planifié",
  IN_PROGRESS: "En cours",
  BLOCKED: "Bloqué",
  OVERDUE: "En retard",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
};
const priorityColors: Record<
  ActionPlan["priority"],
  "default" | "info" | "warning" | "error"
> = { LOW: "default", MEDIUM: "info", HIGH: "warning", CRITICAL: "error" };
const priorityLabels: Record<ActionPlan["priority"], string> = {
  LOW: "Faible",
  MEDIUM: "Modérée",
  HIGH: "Haute",
  CRITICAL: "Critique",
};
const kanbanColors: Record<(typeof statuses)[number], string> = {
  OPEN: "#64748b",
  PLANNED: "#2563eb",
  IN_PROGRESS: "#f59e0b",
  BLOCKED: "#7c3aed",
  OVERDUE: "#dc2626",
  COMPLETED: "#16a34a",
};
const weekDays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function toLocalDate(value: string) {
  return new Date(`${value}T00:00:00`);
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function actionPayload(
  action: ActionPlan,
  status: StoredActionStatus = action.storedStatus,
) {
  return {
    title: action.title,
    description: action.description ?? "",
    relatedRiskId: action.relatedRisk?.id ?? null,
    relatedControlId: action.relatedControl?.id ?? null,
    ownerId: action.owner.id,
    priority: action.priority,
    status,
    startDate: action.startDate,
    dueDate: action.dueDate,
    completionDate: status === "COMPLETED" ? dateKey(new Date()) : null,
    progress: status === "COMPLETED" ? 100 : action.progress,
    estimatedCost:
      action.estimatedCost === null ? null : Number(action.estimatedCost),
    estimatedEffortDays:
      action.estimatedEffortDays === null
        ? null
        : Number(action.estimatedEffortDays),
    actualCost: action.actualCost === null ? null : Number(action.actualCost),
    expectedRiskReduction: action.expectedRiskReduction,
    evidence: action.evidence,
    ticketNumber: action.ticketNumber,
    ticketUrl: action.ticketUrl,
    origin: action.origin,
    actionType: action.actionType,
    frameworkIds: action.frameworkIds,
    requirementIds: action.requirementIds,
    customFields: action.customFields,
    nonConformities: action.nonConformities,
  };
}

type ActionForm = {
  title: string;
  description: string;
  relatedRiskId: number | "";
  relatedControlId: number | null;
  ownerId: number | "";
  priority: ActionPlan["priority"];
  status: StoredActionStatus;
  startDate: string | null;
  dueDate: string;
  completionDate: string | null;
  progress: number;
  estimatedCost: number | null;
  estimatedEffortDays: number | null;
  actualCost: number | null;
  expectedRiskReduction: number | null;
  evidence: string[];
  ticketNumber: string;
  ticketUrl: string;
  origin: string;
  actionType: string;
  frameworkIds: number[];
  requirementIds: number[];
  customFields: Record<string, string | number | boolean | null>;
  nonConformities: ActionPlan["nonConformities"];
};
type CalendarSubscription = {
  enabled: boolean;
  createdAt: string | null;
  url?: string;
};
type QuickFilter = "ALL" | "TO_DO" | "OVERDUE" | "MINE" | "CRITICAL";
const emptyForm: ActionForm = {
  title: "",
  description: "",
  relatedRiskId: "",
  relatedControlId: null,
  ownerId: "",
  priority: "MEDIUM",
  status: "OPEN",
  startDate: null,
  dueDate: "",
  completionDate: null,
  progress: 0,
  estimatedCost: null,
  estimatedEffortDays: null,
  actualCost: null,
  expectedRiskReduction: null,
  evidence: [],
  ticketNumber: "",
  ticketUrl: "",
  origin: "RISK_ASSESSMENT",
  actionType: "TECHNICAL",
  frameworkIds: [],
  requirementIds: [],
  customFields: {},
  nonConformities: [],
};
function apiMessage(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? (error.response?.data?.message ?? "L’opération a échoué.")
    : "L’opération a échoué.";
}

function ActionCard({
  action,
  canManage,
  onEdit,
}: {
  action: ActionPlan;
  canManage: boolean;
  onEdit: (action: ActionPlan) => void;
}) {
  const locale = useInterfaceLocale();
  return (
    <Card
      variant="outlined"
      draggable={canManage}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/action-id", String(action.id));
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => canManage && onEdit(action)}
      sx={{
        cursor: canManage ? "grab" : "default",
        transition: "transform .15s ease, box-shadow .15s ease",
        "&:hover": { transform: "translateY(-2px)", boxShadow: 3 },
      }}
    >
      <CardContent sx={{ "&:last-child": { pb: 2 } }}>
        <Stack spacing={1.2}>
          <Stack direction="row" justifyContent="space-between" gap={1}>
            <Typography fontWeight={700}>{action.title}</Typography>
            <Chip
              size="small"
              label={priorityLabels[action.priority]}
              color={priorityColors[action.priority]}
            />
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {action.relatedRisk?.title ?? "No linked risk"}
          </Typography>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <PersonOutline sx={{ fontSize: 15, color: "text.secondary" }} />
            <Typography variant="caption" color="text.secondary" noWrap>
              {action.owner.firstName} {action.owner.lastName}
            </Typography>
          </Stack>
          <LinearProgress
            aria-label={`Progression ${action.title} : ${action.progress}%`}
            variant="determinate"
            value={action.progress}
          />
          <Typography variant="caption">
            {action.progress}% · échéance{" "}
            {toLocalDate(action.dueDate).toLocaleDateString(locale)}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

export function ActionsPage() {
  const [params, setParams] = useSearchParams();
  const focus = params.get("focus");
  const riskId = params.get("risk");
  return (
    <ActionRegister
      key={focus || riskId ? params.toString() : ""}
      focus={focus}
      riskId={riskId}
      clear={() => setParams({})}
    />
  );
}

function ActionRegister({
  focus,
  riskId,
  clear,
}: {
  focus: string | null;
  riskId: string | null;
  clear: () => void;
}) {
  const locale = useInterfaceLocale();
  const confirm = useConfirmation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [view, setView] = useState<"table" | "kanban" | "calendar">("table");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ActionPlan | null>(null);
  const [form, setForm] = useState<ActionForm>(emptyForm);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [ownerFilter, setOwnerFilter] = useState("ALL");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [subscriptionUrl, setSubscriptionUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const canManage = user?.roles.some((role) =>
    ["ROLE_SUPER_ADMIN", "ROLE_ADMIN", "ROLE_RISK_MANAGER"].includes(role),
  );
  const query = useQuery({
    queryKey: ["actions"],
    queryFn: async () => (await api.get<ActionPlan[]>("/actions")).data,
  });
  const risks = useQuery({
    queryKey: ["risks"],
    queryFn: async () => (await api.get<RiskScenario[]>("/risks")).data,
  });
  const selectedRisk = risks.data?.find(
    (risk) => risk.status !== "ARCHIVED" && String(risk.id) === riskId,
  );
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
  const calendarSubscription = useQuery({
    queryKey: ["calendar-subscription"],
    queryFn: async () =>
      (await api.get<CalendarSubscription>("/me/calendar")).data,
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/actions/${editing.id}`, form)
        : api.post("/actions", form),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["actions"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDialogOpen(false);
    },
    onError: (caught) => setError(apiMessage(caught)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/actions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["actions"] }),
    onError: (caught) => setError(apiMessage(caught)),
  });
  const moveAction = useMutation({
    mutationFn: ({
      action,
      status,
    }: {
      action: ActionPlan;
      status: StoredActionStatus;
    }) => api.put(`/actions/${action.id}`, actionPayload(action, status)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["actions"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (caught) => setError(apiMessage(caught)),
  });
  const createSubscription = useMutation({
    mutationFn: async () =>
      (await api.post<CalendarSubscription>("/me/calendar")).data,
    onSuccess: async (data) => {
      setSubscriptionUrl(data.url ?? "");
      setCopied(false);
      await queryClient.invalidateQueries({
        queryKey: ["calendar-subscription"],
      });
    },
    onError: (caught) => setError(apiMessage(caught)),
  });
  const revokeSubscription = useMutation({
    mutationFn: () => api.delete("/me/calendar"),
    onSuccess: async () => {
      setSubscriptionUrl("");
      setCopied(false);
      await queryClient.invalidateQueries({
        queryKey: ["calendar-subscription"],
      });
    },
    onError: (caught) => setError(apiMessage(caught)),
  });
  const update = <K extends keyof ActionForm>(key: K, value: ActionForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  function openCreate() {
    const today = new Date();
    const dueDate = new Date(today);
    dueDate.setDate(dueDate.getDate() + 30);
    setEditing(null);
    setForm({
      ...emptyForm,
      relatedRiskId: selectedRisk?.id ?? "",
      ownerId: user?.id ?? "",
      startDate: dateKey(today),
      dueDate:
        selectedRisk?.targetTreatmentDate &&
        selectedRisk.targetTreatmentDate >= dateKey(today)
          ? selectedRisk.targetTreatmentDate
          : dateKey(dueDate),
    });
    setError("");
    setDialogOpen(true);
  }
  function openEdit(action: ActionPlan) {
    setEditing(action);
    setForm({
      title: action.title,
      description: action.description ?? "",
      relatedRiskId: action.relatedRisk?.id ?? "",
      relatedControlId: action.relatedControl?.id ?? null,
      ownerId: action.owner.id,
      priority: action.priority,
      status: action.storedStatus,
      startDate: action.startDate,
      dueDate: action.dueDate,
      completionDate: action.completionDate,
      progress: action.progress,
      estimatedCost:
        action.estimatedCost === null ? null : Number(action.estimatedCost),
      estimatedEffortDays:
        action.estimatedEffortDays === null
          ? null
          : Number(action.estimatedEffortDays),
      actualCost: action.actualCost === null ? null : Number(action.actualCost),
      expectedRiskReduction: action.expectedRiskReduction,
      evidence: action.evidence,
      ticketNumber: action.ticketNumber ?? "",
      ticketUrl: action.ticketUrl ?? "",
      origin: action.origin,
      actionType: action.actionType,
      frameworkIds: action.frameworkIds,
      requirementIds: action.requirementIds,
      customFields: action.customFields,
      nonConformities: action.nonConformities,
    });
    setError("");
    setDialogOpen(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    save.mutate();
  }
  if (query.isLoading)
    return <CircularProgress aria-label="Chargement de la page" />;
  if (query.isError)
    return (
      <Alert severity="error">Impossible de charger les plans d’action.</Alert>
    );
  const actions = (query.data ?? []).filter(
    (action) =>
      (!focus || String(action.id) === focus) &&
      (!riskId ||
        (action.relatedRisk && String(action.relatedRisk.id) === riskId)),
  );
  const quickCounts = {
    toDo: actions.filter(
      (action) => !["COMPLETED", "CANCELLED"].includes(action.status),
    ).length,
    overdue: actions.filter((action) => action.status === "OVERDUE").length,
    mine: actions.filter((action) => action.owner.id === user?.id).length,
    critical: actions.filter((action) => action.priority === "CRITICAL").length,
  };
  const filteredActions = actions.filter((action) => {
    const term = search.trim().toLocaleLowerCase(locale);
    const matchesSearch =
      !term ||
      action.title.toLocaleLowerCase(locale).includes(term) ||
      (action.relatedRisk?.title ?? "")
        .toLocaleLowerCase(locale)
        .includes(term) ||
      `${action.owner.firstName} ${action.owner.lastName}`
        .toLocaleLowerCase(locale)
        .includes(term);
    return (
      matchesSearch &&
      (priorityFilter === "ALL" || action.priority === priorityFilter) &&
      (ownerFilter === "ALL" || String(action.owner.id) === ownerFilter) &&
      (quickFilter === "ALL" ||
        (quickFilter === "TO_DO" &&
          !["COMPLETED", "CANCELLED"].includes(action.status)) ||
        (quickFilter === "OVERDUE" && action.status === "OVERDUE") ||
        (quickFilter === "MINE" && action.owner.id === user?.id) ||
        (quickFilter === "CRITICAL" && action.priority === "CRITICAL"))
    );
  });
  const availableOwners = Array.from(
    new Map(actions.map((action) => [action.owner.id, action.owner])).values(),
  ).sort((left, right) => left.lastName.localeCompare(right.lastName, "fr"));
  const calendarDays = (() => {
    const first = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth(),
      1,
    );
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  })();
  function dropAction(event: DragEvent, status: ActionPlan["status"]) {
    event.preventDefault();
    if (!canManage || status === "OVERDUE") return;
    const id = Number(event.dataTransfer.getData("text/action-id"));
    const action = actions.find((item) => item.id === id);
    if (action && action.status !== status)
      moveAction.mutate({ action, status });
  }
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
            Plans d’action
          </Typography>
          <Typography color="text.secondary">
            Pilotage des traitements · {actions.length} action(s)
          </Typography>
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
          <ExportMenu
            registers={[
              {
                id: "actions",
                label: "Plans d’action",
                path: "/exports/actions",
              },
            ]}
          />
          <ToggleButtonGroup
            exclusive
            size="small"
            value={view}
            onChange={(_, value) => value && setView(value)}
            aria-label="Mode d’affichage"
            sx={{
              width: { xs: "100%", sm: "auto" },
              "& .MuiToggleButton-root": {
                flex: { xs: 1, sm: "initial" },
                minHeight: 44,
                px: { xs: 1, sm: 1.5 },
              },
              "& .MuiToggleButton-root.Mui-selected": {
                bgcolor: "primary.main",
                color: "primary.contrastText",
                "&:hover": { bgcolor: "primary.dark" },
              },
            }}
          >
            <ToggleButton value="table">
              <TableRowsOutlined sx={{ mr: 1 }} />
              Tableau
            </ToggleButton>
            <ToggleButton value="kanban">
              <ViewKanbanOutlined sx={{ mr: 1 }} />
              Kanban
            </ToggleButton>
            <ToggleButton value="calendar">
              <CalendarMonthOutlined sx={{ mr: 1 }} />
              Calendrier
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>
        {canManage && (!riskId || selectedRisk) && (
          <Button
            aria-label="Créer une action"
            variant="contained"
            startIcon={<Add />}
            onClick={openCreate}
          >
            Créer une action
          </Button>
        )}
      </Stack>
      {(focus || riskId) && (
        <Alert
          severity="info"
          action={
            <Button onClick={clear}>
              {locale === "en" ? "All actions" : "Toutes les actions"}
            </Button>
          }
        >
          {riskId
            ? (selectedRisk?.title ??
              (risks.isPending
                ? "…"
                : locale === "en"
                  ? "Risk unavailable"
                  : "Risque indisponible"))
            : actions.length
              ? locale === "en"
                ? "Selected action"
                : "Action sélectionnée"
              : locale === "en"
                ? "Action unavailable"
                : "Action indisponible"}
        </Alert>
      )}
      {error && !dialogOpen && <Alert severity="error">{error}</Alert>}
      <Card variant="outlined">
        <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
            <TextField
              size="small"
              fullWidth
              label="Rechercher une action, un risque ou un responsable"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel id="action-priority-filter-label">
                Priorité
              </InputLabel>
              <Select
                labelId="action-priority-filter-label"
                inputProps={{ "aria-label": "Priorité" }}
                label="Priorité"
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value)}
              >
                <MenuItem value="ALL">Toutes</MenuItem>
                {Object.entries(priorityLabels).map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 190 }}>
              <InputLabel id="action-owner-filter-label">
                Responsable
              </InputLabel>
              <Select
                labelId="action-owner-filter-label"
                inputProps={{ "aria-label": "Responsable" }}
                label="Responsable"
                value={ownerFilter}
                onChange={(event) => setOwnerFilter(event.target.value)}
              >
                <MenuItem value="ALL">Tous</MenuItem>
                {availableOwners.map((owner) => (
                  <MenuItem key={owner.id} value={String(owner.id)}>
                    {owner.firstName} {owner.lastName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
          {(search ||
            priorityFilter !== "ALL" ||
            ownerFilter !== "ALL" ||
            quickFilter !== "ALL") && (
            <Button
              size="small"
              sx={{ mt: 1 }}
              onClick={() => {
                setSearch("");
                setPriorityFilter("ALL");
                setOwnerFilter("ALL");
                setQuickFilter("ALL");
              }}
            >
              Réinitialiser les filtres
            </Button>
          )}
          <ToggleButtonGroup
            exclusive
            size="small"
            value={quickFilter}
            onChange={(_, value) => value && setQuickFilter(value)}
            aria-label="Filtres rapides des actions"
            sx={{ mt: 1.5, flexWrap: "wrap" }}
          >
            <ToggleButton value="ALL">Toutes · {actions.length}</ToggleButton>
            <ToggleButton value="TO_DO">
              À traiter · {quickCounts.toDo}
            </ToggleButton>
            <ToggleButton value="OVERDUE" color="error">
              En retard · {quickCounts.overdue}
            </ToggleButton>
            <ToggleButton value="MINE">
              Mes actions · {quickCounts.mine}
            </ToggleButton>
            <ToggleButton value="CRITICAL" color="error">
              Critiques · {quickCounts.critical}
            </ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {filteredActions.length} action(s) affichée(s)
          </Typography>
          {averageActionProgress(filteredActions) !== null && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                <span>Progression moyenne des actions affichées</span>
                {" : "}
                {averageActionProgress(filteredActions)} %
              </Typography>
              <LinearProgress
                aria-label="Progression moyenne des actions affichées"
                variant="determinate"
                value={averageActionProgress(filteredActions) ?? 0}
                sx={{ mt: 0.5, height: 6, borderRadius: 3 }}
              />
            </Box>
          )}
        </CardContent>
      </Card>
      {view === "table" && (
        <Card variant="outlined">
          <CardContent sx={{ overflowX: "auto" }}>
            <Table aria-label="Plans d’action" sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Action</TableCell>
                  <TableCell>Risque</TableCell>
                  <TableCell>Responsable</TableCell>
                  <TableCell>Priorité</TableCell>
                  <TableCell>Progression</TableCell>
                  <TableCell>Échéance</TableCell>
                  <TableCell>Statut</TableCell>
                  {canManage && <TableCell align="right">Actions</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredActions.map((action) => (
                  <TableRow key={action.id} hover>
                    <TableCell>
                      <Typography fontWeight={650}>{action.title}</Typography>
                    </TableCell>
                    <TableCell>{action.relatedRisk?.title ?? "—"}</TableCell>
                    <TableCell>
                      {action.owner.firstName} {action.owner.lastName}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={enumLabel(action.priority)}
                        color={priorityColors[action.priority]}
                      />
                    </TableCell>
                    <TableCell sx={{ minWidth: 130 }}>
                      <LinearProgress
                        aria-label={`Progression ${action.title} : ${action.progress}%`}
                        variant="determinate"
                        value={action.progress}
                      />
                      <Typography variant="caption">
                        {action.progress}%
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {new Date(
                        `${action.dueDate}T00:00:00`,
                      ).toLocaleDateString(locale)}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={statusLabels[action.status]}
                        color={
                          action.status === "OVERDUE"
                            ? "error"
                            : action.status === "COMPLETED"
                              ? "success"
                              : "default"
                        }
                      />
                    </TableCell>
                    {canManage && (
                      <TableCell align="right">
                        <IconButton
                          aria-label="Modifier"
                          onClick={() => openEdit(action)}
                        >
                          <EditOutlined />
                        </IconButton>
                        <IconButton
                          aria-label="Annuler"
                          color="error"
                          disabled={action.status === "CANCELLED"}
                          onClick={async () => {
                            if (
                              await confirm({
                                message: "confirmation.cancelAction",
                                values: { name: action.title },
                              })
                            )
                              remove.mutate(action.id);
                          }}
                        >
                          <DeleteOutline />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      {view === "kanban" && (
        <Box
          sx={{
            display: "flex",
            overflowX: "auto",
            gap: 2,
            pb: 1,
            scrollSnapType: { xs: "x mandatory", lg: "none" },
          }}
        >
          {statuses.map((status) => (
            <Stack
              key={status}
              spacing={1.5}
              onDragOver={(event) => {
                if (canManage && status !== "OVERDUE") event.preventDefault();
              }}
              onDrop={(event) => dropAction(event, status)}
              sx={{
                bgcolor: "#eef2f7",
                p: 1.5,
                borderRadius: 2,
                minHeight: 300,
                minWidth: { xs: 280, md: 300 },
                flex: "1 0 280px",
                borderTop: `4px solid ${kanbanColors[status]}`,
                scrollSnapAlign: "start",
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <Typography fontWeight={750}>{statusLabels[status]}</Typography>
                <Chip
                  size="small"
                  label={
                    filteredActions.filter((item) => item.status === status)
                      .length
                  }
                />
              </Stack>
              {filteredActions
                .filter((item) => item.status === status)
                .map((action) => (
                  <ActionCard
                    key={action.id}
                    action={action}
                    canManage={Boolean(canManage)}
                    onEdit={openEdit}
                  />
                ))}
              {!filteredActions.some((item) => item.status === status) && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  textAlign="center"
                  sx={{ py: 4 }}
                >
                  Aucune action
                </Typography>
              )}
            </Stack>
          ))}
        </Box>
      )}
      {view === "calendar" && (
        <Card variant="outlined">
          <CardContent>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              mb={2}
              gap={1}
            >
              <IconButton
                aria-label="Mois précédent"
                onClick={() =>
                  setCalendarMonth(
                    new Date(
                      calendarMonth.getFullYear(),
                      calendarMonth.getMonth() - 1,
                      1,
                    ),
                  )
                }
              >
                <ChevronLeft />
              </IconButton>
              <Typography
                variant="h6"
                fontWeight={750}
                textTransform="capitalize"
              >
                {calendarMonth.toLocaleDateString(locale, {
                  month: "long",
                  year: "numeric",
                })}
              </Typography>
              <Stack direction="row">
                <Button
                  size="small"
                  startIcon={<SyncOutlined />}
                  onClick={() => setSubscriptionOpen(true)}
                >
                  Synchroniser
                </Button>
                <Button
                  size="small"
                  startIcon={<TodayOutlined />}
                  onClick={() =>
                    setCalendarMonth(
                      new Date(
                        new Date().getFullYear(),
                        new Date().getMonth(),
                        1,
                      ),
                    )
                  }
                  sx={{ display: { xs: "none", sm: "inline-flex" } }}
                >
                  Aujourd’hui
                </Button>
                <IconButton
                  aria-label="Mois suivant"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() + 1,
                        1,
                      ),
                    )
                  }
                >
                  <ChevronRight />
                </IconButton>
              </Stack>
            </Stack>
            <Box sx={{ overflowX: "auto" }}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, minmax(100px, 1fr))",
                  minWidth: 700,
                }}
              >
                {weekDays.map((day) => (
                  <Typography
                    key={day}
                    variant="caption"
                    fontWeight={750}
                    textAlign="center"
                    color="text.secondary"
                    sx={{ py: 1 }}
                  >
                    {day}
                  </Typography>
                ))}
                {calendarDays.map((day) => {
                  const key = dateKey(day);
                  const dayActions = filteredActions.filter(
                    (action) => action.dueDate === key,
                  );
                  const isToday = key === dateKey(new Date());
                  const inMonth = day.getMonth() === calendarMonth.getMonth();
                  return (
                    <Box
                      key={key}
                      sx={{
                        minHeight: 112,
                        border: "1px solid",
                        borderColor: "divider",
                        p: 0.75,
                        bgcolor: inMonth ? "background.paper" : "action.hover",
                      }}
                    >
                      <Typography
                        variant="caption"
                        fontWeight={isToday ? 800 : 500}
                        sx={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 26,
                          height: 26,
                          borderRadius: "50%",
                          bgcolor: isToday ? "primary.main" : "transparent",
                          color: isToday
                            ? "primary.contrastText"
                            : inMonth
                              ? "text.primary"
                              : "text.disabled",
                        }}
                      >
                        {day.getDate()}
                      </Typography>
                      <Stack spacing={0.5} mt={0.5}>
                        {dayActions.slice(0, 3).map((action) => (
                          <Box
                            key={action.id}
                            onClick={() => canManage && openEdit(action)}
                            title={`${action.title} — ${action.owner.firstName} ${action.owner.lastName}`}
                            sx={{
                              px: 0.75,
                              py: 0.4,
                              borderRadius: 1,
                              bgcolor:
                                action.status === "OVERDUE"
                                  ? "error.light"
                                  : action.status === "COMPLETED"
                                    ? "success.light"
                                    : "primary.light",
                              color:
                                action.status === "OVERDUE"
                                  ? "error.contrastText"
                                  : "primary.contrastText",
                              cursor: canManage ? "pointer" : "default",
                            }}
                          >
                            <Typography
                              variant="caption"
                              fontWeight={650}
                              noWrap
                              display="block"
                            >
                              {action.title}
                            </Typography>
                          </Box>
                        ))}
                        {dayActions.length > 3 && (
                          <Typography variant="caption" color="text.secondary">
                            + {dayActions.length - 3} autre(s)
                          </Typography>
                        )}
                      </Stack>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}
      <Dialog
        open={subscriptionOpen}
        onClose={() => setSubscriptionOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Synchroniser mon calendrier</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography color="text.secondary">
              Abonnez Apple Calendar, Google Calendar ou Outlook aux actions qui
              vous sont affectées. Les changements seront récupérés
              automatiquement par votre application de calendrier.
            </Typography>
            <Alert severity="warning">
              Ce lien donne accès à vos échéances sans connexion. Gardez-le
              privé et révoquez-le immédiatement s’il est partagé par erreur.
            </Alert>
            {calendarSubscription.data?.enabled && !subscriptionUrl && (
              <Alert severity="info">
                Un abonnement est actif depuis le{" "}
                {calendarSubscription.data.createdAt
                  ? new Date(
                      calendarSubscription.data.createdAt,
                    ).toLocaleDateString(locale)
                  : "une date inconnue"}
                . Pour des raisons de sécurité, son adresse n’est affichée qu’à
                sa création. Régénérez-la pour obtenir un nouveau lien.
              </Alert>
            )}
            {subscriptionUrl && (
              <>
                <TextField
                  label="Adresse d’abonnement iCalendar"
                  value={subscriptionUrl}
                  fullWidth
                  InputProps={{ readOnly: true }}
                />
                <Button
                  variant="contained"
                  startIcon={<ContentCopyOutlined />}
                  onClick={async () => {
                    await navigator.clipboard.writeText(subscriptionUrl);
                    setCopied(true);
                  }}
                >
                  {copied ? "Lien copié" : "Copier le lien"}
                </Button>
              </>
            )}
            <Box>
              <Typography fontWeight={700} gutterBottom>
                Ajouter l’abonnement
              </Typography>
              <Typography variant="body2" color="text.secondary">
                iPhone/iPad : Réglages → Apps → Calendrier → Comptes → Ajouter
                un calendrier avec abonnement. Android/Google : Google Agenda
                sur le web → Autres agendas → À partir de l’URL. Outlook :
                Ajouter un calendrier → S’abonner à partir du web.
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between" }}>
          {calendarSubscription.data?.enabled ? (
            <Button
              color="error"
              onClick={() => revokeSubscription.mutate()}
              disabled={revokeSubscription.isPending}
            >
              Révoquer
            </Button>
          ) : (
            <Box />
          )}
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setSubscriptionOpen(false)}>Fermer</Button>
            <Button
              variant="contained"
              onClick={() => createSubscription.mutate()}
              disabled={createSubscription.isPending}
            >
              {calendarSubscription.data?.enabled
                ? "Régénérer le lien"
                : "Créer le lien"}
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <Stack component="form" onSubmit={submit}>
          <DialogTitle>
            {editing ? "Modifier l’action" : "Créer une action"}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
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
              <FormControl>
                <InputLabel>Risque lié</InputLabel>
                <Select
                  label="Risque lié"
                  value={form.relatedRiskId}
                  onChange={(e) =>
                    update(
                      "relatedRiskId",
                      String(e.target.value) === ""
                        ? ""
                        : Number(e.target.value),
                    )
                  }
                >
                  <MenuItem value="">Aucun</MenuItem>
                  {risks.data
                    ?.filter((risk) => risk.status !== "ARCHIVED")
                    .map((risk) => (
                      <MenuItem key={risk.id} value={risk.id}>
                        {risk.title}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
              <Accordion
                disableGutters
                elevation={0}
                sx={{ border: "1px solid", borderColor: "divider" }}
              >
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Typography fontWeight={700}>
                    Informations complémentaires
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <Stack spacing={2}>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <TextField
                        fullWidth
                        label="Référence du ticket"
                        value={form.ticketNumber}
                        onChange={(e) => update("ticketNumber", e.target.value)}
                      />
                      <TextField
                        fullWidth
                        type="url"
                        label="Lien du ticket"
                        value={form.ticketUrl}
                        onChange={(e) => update("ticketUrl", e.target.value)}
                      />
                    </Stack>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <TextField
                        select
                        fullWidth
                        label="Origine"
                        value={form.origin}
                        onChange={(e) => update("origin", e.target.value)}
                      >
                        {[
                          "AUDIT",
                          "RISK_ASSESSMENT",
                          "NON_CONFORMITY",
                          "INCIDENT",
                          "CONTROL",
                          "MANAGEMENT_REVIEW",
                          "REGULATORY_REQUEST",
                          "OTHER",
                        ].map((value) => (
                          <MenuItem key={value} value={value}>
                            {value.replaceAll("_", " ")}
                          </MenuItem>
                        ))}
                      </TextField>
                      <TextField
                        select
                        fullWidth
                        label="Type d’action"
                        value={form.actionType}
                        onChange={(e) => update("actionType", e.target.value)}
                      >
                        {[
                          "TECHNICAL",
                          "ORGANIZATIONAL",
                          "HUMAN",
                          "PHYSICAL",
                          "CONTRACTUAL",
                          "OTHER",
                        ].map((value) => (
                          <MenuItem key={value} value={value}>
                            {value}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Stack>
                    <FormControl>
                      <InputLabel>Mesure liée</InputLabel>
                      <Select
                        label="Mesure liée"
                        value={form.relatedControlId ?? ""}
                        onChange={(e) =>
                          update(
                            "relatedControlId",
                            String(e.target.value) === ""
                              ? null
                              : Number(e.target.value),
                          )
                        }
                      >
                        <MenuItem value="">Aucune</MenuItem>
                        {controls.data?.map((control) => (
                          <MenuItem key={control.id} value={control.id}>
                            {control.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                </AccordionDetails>
              </Accordion>
              <FormControl required>
                <InputLabel>Responsable</InputLabel>
                <Select
                  label="Responsable"
                  value={form.ownerId}
                  onChange={(e) => update("ownerId", Number(e.target.value))}
                >
                  {users.data?.map((owner) => (
                    <MenuItem key={owner.id} value={owner.id}>
                      {owner.firstName} {owner.lastName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <FormControl fullWidth>
                  <InputLabel>Priorité</InputLabel>
                  <Select
                    label="Priorité"
                    value={form.priority}
                    onChange={(e) =>
                      update(
                        "priority",
                        e.target.value as ActionPlan["priority"],
                      )
                    }
                  >
                    {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((value) => (
                      <MenuItem key={value} value={value}>
                        {priorityLabels[value as ActionPlan["priority"]]}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Statut</InputLabel>
                  <Select
                    label="Statut"
                    value={form.status}
                    onChange={(e) =>
                      update("status", e.target.value as StoredActionStatus)
                    }
                  >
                    {[
                      "OPEN",
                      "PLANNED",
                      "IN_PROGRESS",
                      "BLOCKED",
                      "COMPLETED",
                      "CANCELLED",
                    ].map((value) => (
                      <MenuItem key={value} value={value}>
                        {statusLabels[value]}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  fullWidth
                  type="date"
                  label="Début"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.startDate ?? ""}
                  onChange={(e) => update("startDate", e.target.value || null)}
                />
                <TextField
                  required
                  fullWidth
                  type="date"
                  label="Échéance"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.dueDate}
                  onChange={(e) => update("dueDate", e.target.value)}
                />
                <TextField
                  fullWidth
                  type="date"
                  label="Achèvement"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.completionDate ?? ""}
                  onChange={(e) =>
                    update("completionDate", e.target.value || null)
                  }
                />
              </Stack>
              <TextField
                type="number"
                label="Progression (%)"
                inputProps={{ min: 0, max: 100 }}
                value={form.progress}
                onChange={(e) => update("progress", Number(e.target.value))}
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  fullWidth
                  type="number"
                  label="Coût estimé"
                  value={form.estimatedCost ?? ""}
                  onChange={(e) =>
                    update(
                      "estimatedCost",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
                <TextField
                  fullWidth
                  type="number"
                  label="Coût réel"
                  value={form.actualCost ?? ""}
                  onChange={(e) =>
                    update(
                      "actualCost",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
                <TextField
                  fullWidth
                  type="number"
                  label="Charge estimée (jours)"
                  inputProps={{ min: 0, step: 0.5 }}
                  value={form.estimatedEffortDays ?? ""}
                  onChange={(e) =>
                    update(
                      "estimatedEffortDays",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
                <TextField
                  fullWidth
                  type="number"
                  label="Réduction attendue"
                  inputProps={{ min: 0, max: 25 }}
                  value={form.expectedRiskReduction ?? ""}
                  onChange={(e) =>
                    update(
                      "expectedRiskReduction",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
              </Stack>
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
