import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "../api/client";
import type { ActionPlan, RiskScenario, User } from "../api/types";
import { averageActionProgress } from "../pages/actionProgress";

const pageSize = 3;

export function usePriorityView() {
  const [mine, setMine] = useState(false);
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(pageSize);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  return {
    mine,
    setMine,
    filter,
    setFilter,
    limit,
    setLimit,
    drafts,
    setDrafts,
  };
}

function FollowUp({
  en,
  value,
  onChange,
}: {
  en: boolean;
  value: string;
  onChange: (text: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setManual(false);
    } catch {
      field.current?.select();
      setManual(true);
    }
  }
  return (
    <Box
      component="details"
      sx={{
        mt: 1,
        "& summary": {
          cursor: "pointer",
          color: "primary.main",
          fontSize: "0.875rem",
        },
      }}
    >
      <summary>{en ? "Prepare a follow-up" : "Préparer une relance"}</summary>
      <TextField
        fullWidth
        multiline
        size="small"
        sx={{ mt: 1.5 }}
        inputRef={field}
        label={en ? "Local draft" : "Brouillon local"}
        value={value}
        onChange={(event) => {
          setCopied(null);
          setManual(false);
          onChange(event.target.value);
        }}
      />
      <Button size="small" disabled={!value.trim()} onClick={copy}>
        {en ? "Copy message" : "Copier le message"}
      </Button>
      <Typography variant="caption" role="status">
        {manual
          ? en
            ? "Copy the selected text manually."
            : "Copiez le texte sélectionné manuellement."
          : copied === value && (en ? "Copied" : "Copié")}
      </Typography>
    </Box>
  );
}

type Props = {
  user: User;
  view: ReturnType<typeof usePriorityView>;
  contextual: boolean;
  onOpen: (path: string) => void;
  onAsk?: (question: string) => void;
};

export function CopilotPriorities({
  user,
  view,
  contextual,
  onOpen,
  onAsk,
}: Props) {
  const en = user.locale === "en";
  const {
    mine,
    setMine,
    filter,
    setFilter,
    limit,
    setLimit,
    drafts,
    setDrafts,
  } = view;
  const actions = useQuery({
    queryKey: ["actions"],
    queryFn: async () => (await api.get<ActionPlan[]>("/actions")).data,
  });
  const risks = useQuery({
    queryKey: ["risks"],
    queryFn: async () => (await api.get<RiskScenario[]>("/risks")).data,
  });
  if (actions.isError || risks.isError)
    return (
      <Alert
        severity="warning"
        action={
          <Button
            onClick={() => {
              if (actions.isError) void actions.refetch();
              if (risks.isError) void risks.refetch();
            }}
          >
            {en ? "Retry" : "Réessayer"}
          </Button>
        }
      >
        {en
          ? "Unable to load priorities."
          : "Impossible de charger les priorités."}
      </Alert>
    );
  if (!actions.data || !risks.data) return <LinearProgress />;

  const plan = actions.data.filter(
    (a) => a.status !== "CANCELLED" && (!mine || a.owner.id === user.id),
  );
  const progress = averageActionProgress(plan);
  const active = plan.filter((a) => a.status !== "COMPLETED");
  const pending = risks.data.filter(
    (r) =>
      !["ACCEPTED", "CLOSED", "ARCHIVED"].includes(r.status) &&
      (!mine || r.riskOwner.id === user.id),
  );
  const { highMax, moderateMax, lowMax } = user.organization.riskThresholds;
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const upcoming = nextWeek.toLocaleDateString("sv-SE");
  const items = [
    ...active.map((a) => ({
      source: a,
      path: "/actions",
      date: a.dueDate,
      overdue: a.status === "OVERDUE",
      blocked: a.storedStatus === "BLOCKED",
      level: { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 }[a.priority],
    })),
    ...pending.map((r) => ({
      source: r,
      path: "/risks",
      date: r.targetTreatmentDate,
      overdue: r.treatmentOverdue,
      blocked: false,
      level:
        r.currentRiskScore > highMax
          ? 3
          : r.currentRiskScore > moderateMax
            ? 2
            : r.currentRiskScore > lowMax
              ? 1
              : 0,
    })),
  ];
  const rank = (item: (typeof items)[number]) =>
    item.overdue
      ? 0
      : item.blocked
        ? 1
        : item.date && item.date <= upcoming
          ? 2
          : 3;
  items.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.level - a.level ||
      (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
      a.source.id - b.source.id,
  );
  const overdue = items.filter((item) => item.overdue).length;
  const matching = items.filter(
    (item) =>
      filter === "all" ||
      (filter === "late" ? item.overdue : item.path === filter),
  );

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        flexWrap="wrap"
      >
        <ToggleButtonGroup
          exclusive
          size="small"
          value={mine}
          onChange={(_, value) => {
            if (value !== null) {
              setMine(value);
              setFilter("all");
              setLimit(pageSize);
            }
          }}
          aria-label={en ? "Scope" : "Périmètre"}
        >
          <ToggleButton value={false}>{en ? "Team" : "Équipe"}</ToggleButton>
          <ToggleButton value={true}>
            {en ? "Assigned to me" : "À ma charge"}
          </ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={filter}
          aria-label={en ? "Show priorities" : "Afficher les priorités"}
          onChange={(_, value) => {
            if (value !== null) {
              setFilter(value);
              setLimit(pageSize);
            }
          }}
          sx={{
            "& .MuiToggleButton-root": {
              textTransform: "none",
              px: { xs: 0.65, sm: 1.5 },
            },
          }}
        >
          <ToggleButton value="all">{en ? "All" : "Tout"}</ToggleButton>
          <ToggleButton value="/actions" disabled={!active.length}>
            Actions · {active.length}
          </ToggleButton>
          <ToggleButton value="/risks" disabled={!pending.length}>
            {en ? "Risks" : "Risques"} · {pending.length}
          </ToggleButton>
          <ToggleButton value="late" disabled={!overdue}>
            {en ? "Overdue" : "En retard"} · {overdue}
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {filter !== "/risks" && progress !== null && (
        <Box>
          <Typography variant="body2" gutterBottom>
            {en ? "Average action progress" : "Avancement moyen des actions"} ·{" "}
            {progress} %
          </Typography>
          <LinearProgress
            variant="determinate"
            value={progress}
            aria-label={en ? "Progress" : "Avancement"}
          />
        </Box>
      )}
      {matching.length === 0 && (
        <Alert severity="info">
          {items.length
            ? en
              ? "Select All to see other items."
              : "Sélectionnez Tout pour voir les autres priorités."
            : mine
              ? en
                ? "Nothing assigned to you. Select Team to see other priorities."
                : "Rien à votre charge. Sélectionnez Équipe pour voir les autres priorités."
              : en
                ? "No active items. Start with a scenario from the risk register."
                : "Aucun élément actif. Pour démarrer, choisissez un scénario dans la bibliothèque des risques."}
        </Alert>
      )}
      {matching.slice(0, limit).map((item) => {
        const { source, date, path } = item;
        const action = "progress" in source;
        const kind = action ? "Action" : en ? "Risk" : "Risque";
        const owner = action ? source.owner : source.riskOwner;
        const reason = (() => {
          if (item.overdue) return en ? "Overdue" : "En retard";
          if (item.blocked) return en ? "Blocked" : "Bloquée";
          if (rank(item) === 2)
            return en ? "Due within 7 days" : "Sous 7 jours";
          if (item.level === 3) return en ? "Critical" : "Critique";
          if (item.level === 2) return en ? "High priority" : "Priorité haute";
          if (!date) return en ? "Set a date" : "À planifier";
          return en ? "Upcoming" : "À suivre";
        })();
        const linkedProgress = action
          ? null
          : averageActionProgress(
              actions.data.filter(
                (a) =>
                  a.relatedRisk?.id === source.id && a.status !== "CANCELLED",
              ),
            );
        const metric = action
          ? `${source.progress} %`
          : `Score ${source.currentRiskScore}/25`;
        const step = action
          ? item.blocked
            ? en
              ? "Identify the blocker and who can resolve it."
              : "Identifiez le blocage et la personne qui peut le lever."
            : en
              ? "Check progress and attach evidence."
              : "Vérifiez l’avancement et joignez un justificatif."
          : linkedProgress === null
            ? en
              ? "No linked action. Open the plan to prepare one."
              : "Aucune action active ou terminée. Ouvrez le plan pour préparer une action."
            : en
              ? "Review the treatment plan and its deadline."
              : "Vérifiez les actions de traitement et leur échéance.";
        const task = action
          ? item.blocked
            ? en
              ? "Help me unblock this action. Draft a short follow-up message."
              : "Aide-moi à débloquer cette action et rédige un court message de relance."
            : en
              ? "Suggest three steps to finish this action and the evidence to collect."
              : "Propose trois étapes pour terminer cette action et les preuves à réunir."
          : en
            ? "Suggest a treatment plan with three measures and a way to verify each one."
            : "Propose un plan de traitement avec trois mesures et un moyen de vérifier chacune.";
        const question = [
          task,
          `${kind} · ${reason}`,
          contextual
            ? `${metric}${date ? " · " + date : ""}${linkedProgress !== null ? " · Plan " + linkedProgress + " %" : ""} · ${JSON.stringify(source.title.slice(0, 180))}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");
        return (
          <Box
            key={path + source.id}
            sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5 }}
          >
            <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
              <Chip
                size="small"
                color={
                  item.overdue
                    ? "error"
                    : item.blocked || rank(item) === 2
                      ? "warning"
                      : "default"
                }
                label={reason}
              />
              <Typography variant="caption">
                {kind} · {metric}
                {linkedProgress !== null && ` · Plan ${linkedProgress} %`}
                {date &&
                  ` · ${new Date(date + "T00:00:00").toLocaleDateString(user.locale)}`}{" "}
                · {owner.firstName} {owner.lastName}
              </Typography>
            </Stack>
            <Typography
              fontWeight={650}
              sx={{ overflowWrap: "anywhere", mt: 1 }}
            >
              {source.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {step}
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => onOpen(`${path}?focus=${source.id}`)}
              >
                {action
                  ? en
                    ? "View action"
                    : "Voir l’action"
                  : en
                    ? "View risk"
                    : "Voir le risque"}
              </Button>
              {!action && (
                <Button
                  size="small"
                  onClick={() => onOpen(`/actions?risk=${source.id}`)}
                >
                  {en ? "Treatment plan" : "Plan de traitement"}
                </Button>
              )}
              {onAsk && (
                <Button size="small" onClick={() => onAsk(question)}>
                  {en ? "Ask AI" : "Conseil IA"}
                </Button>
              )}
            </Stack>
            {action && (item.overdue || item.blocked) && (
              <FollowUp
                en={en}
                onChange={(text) =>
                  setDrafts((current) => ({ ...current, [source.id]: text }))
                }
                value={
                  drafts[source.id] ??
                  (en
                    ? `Hello ${owner.firstName},\nCould you confirm progress on “${source.title}” (${metric}), any blockers and the next delivery date? Thank you.`
                    : `Bonjour ${owner.firstName},\nPouvez-vous confirmer l’avancement de « ${source.title} » (${metric}), les éventuels blocages et la prochaine échéance ? Merci.`)
                }
              />
            )}
          </Box>
        );
      })}
      {matching.length > limit && (
        <Button variant="outlined" onClick={() => setLimit(limit + pageSize)}>
          {en ? "Show more" : "Afficher plus"} ({limit}/{matching.length})
        </Button>
      )}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <Button onClick={() => onOpen("/risks")}>
          {en ? "Risk register" : "Registre des risques"}
        </Button>
        <Button onClick={() => onOpen("/actions")}>
          {en ? "All actions" : "Toutes les actions"}
        </Button>
      </Stack>
    </Stack>
  );
}
