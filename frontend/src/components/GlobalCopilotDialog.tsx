import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useState, type FormEvent } from "react";
import axios from "axios";
import { api } from "../api/client";
import type { Asset, RiskScenario, Scope, Threat, User } from "../api/types";
import { useAuth } from "../auth/useAuth";
import { useLocation, useNavigate } from "react-router-dom";
import { enumLabel } from "../i18n/enumLabel";
import { CopilotPriorities, usePriorityView } from "./CopilotPriorities";
import { GuidedPreparation } from "./GuidedPreparation";

type Message = {
  role: "user" | "assistant";
  content: string;
  /** Signature serveur d'une réponse assistant : sans elle, le tour est ignoré au rejeu. */
  signature?: string;
};
type PilotAction = {
  type:
    | "NAVIGATE"
    | "OPEN_GRC_BRIEF"
    | "OPEN_RISK_DRAFT"
    | "OPEN_COMPLIANCE_ACTION_DRAFT"
    | "OPEN_ISMS_DOCUMENT_DRAFT";
  label: string;
  path?: string;
};
type Context = {
  enabled: boolean;
  allowed: boolean;
  provider: string | null;
  model: string | null;
  dataPolicy: "MINIMAL" | "CONTEXTUAL";
  notice: string;
};
type Option = { id: number; name: string };
type RiskDraft = {
  title: string;
  description: string;
  scopeId: number;
  assetId: number;
  threatId: number;
  likelihood: number;
  impact: number;
  rationale: string;
};
type ComplianceOption = {
  id: number;
  label: string;
  status: string;
  requirementId: number;
  frameworkId: number;
};
type ComplianceActionDraft = {
  title: string;
  description: string;
  complianceResultId: number;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  actionType:
    | "TECHNICAL"
    | "ORGANIZATIONAL"
    | "HUMAN"
    | "PHYSICAL"
    | "CONTRACTUAL"
    | "OTHER";
  dueInDays: number;
  rationale: string;
};
type GrcCoverage = {
  framework: string;
  total: number;
  compliant: number;
  partial: number;
  nonCompliant: number;
  notAssessed: number;
  notApplicable: number;
};
type GrcPriority = {
  complianceResultId: number;
  title: string;
  rationale: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
};
type GrcBrief = {
  brief: { summary: string; priorities: GrcPriority[] };
  coverage: GrcCoverage[];
  automaticWrite: false;
};
type DraftRequest = { request: string; consent: boolean };

function errorMessage(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? (error.response?.data?.message ?? "L’opération a échoué.")
    : "L’opération a échoué.";
}

export function GlobalCopilotDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const isEnglish = user?.locale === "en";
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const priorityView = usePriorityView();
  const [advicePrompt, setAdvicePrompt] = useState<string | null>(null);
  const [adviceConsent, setAdviceConsent] = useState(false);
  const [tab, setTab] = useState<
    | "priorities"
    | "prepare"
    | "chat"
    | "overview"
    | "risk"
    | "compliance"
    | "isms"
  >("priorities");
  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState<"ASSIST" | "PILOT">("ASSIST");
  const [pilotActions, setPilotActions] = useState<PilotAction[]>([]);
  const [lastPilotRequest, setLastPilotRequest] = useState("");
  const [guidedFromPilot, setGuidedFromPilot] = useState(false);
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [riskRequest, setRiskRequest] = useState("");
  const [riskConsent, setRiskConsent] = useState(false);
  const [riskRationale, setRiskRationale] = useState("");
  const [complianceRequest, setComplianceRequest] = useState("");
  const [complianceConsent, setComplianceConsent] = useState(false);
  const [complianceRationale, setComplianceRationale] = useState("");
  const [grcObjective, setGrcObjective] = useState("");
  const [grcConsent, setGrcConsent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [riskInteractionId, setRiskInteractionId] = useState<number | null>(
    null,
  );
  const [riskSnapshot, setRiskSnapshot] = useState("");
  const [complianceInteractionId, setComplianceInteractionId] = useState<
    number | null
  >(null);
  const [complianceSnapshot, setComplianceSnapshot] = useState("");
  const [success, setSuccess] = useState<{
    label: string;
    href: string;
  } | null>(null);
  const [risk, setRisk] = useState({
    title: "",
    description: "",
    scopeId: "",
    assetId: "",
    threatId: "",
    riskOwnerId: user?.id ? String(user.id) : "",
    likelihood: 3,
    impact: 3,
  });
  const [isms, setIsms] = useState({
    title: "Politique de sécurité du système d’information",
    category: "Gouvernance",
    content:
      "# Objet\n\nDéfinir le périmètre et les objectifs du SMSI.\n\n# Gouvernance\n\nRôles, responsabilités et instances de décision.\n\n# Gestion des risques\n\nMéthode, critères d’acceptation et plan de traitement.\n\n# Amélioration continue\n\nIndicateurs, audits, revues et actions correctives.",
  });
  const [complianceAction, setComplianceAction] = useState(() => ({
    title: "",
    description: "",
    complianceResultId: "",
    ownerId: user?.id ? String(user.id) : "",
    priority: "MEDIUM",
    actionType: "ORGANIZATIONAL",
    dueDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  }));
  const canCreateRisk = user?.roles.some((role) =>
    ["ROLE_RISK_MANAGER", "ROLE_ADMIN", "ROLE_SUPER_ADMIN"].includes(role),
  );
  const canAudit = user?.roles.some((role) =>
    ["ROLE_AUDITOR", "ROLE_ADMIN", "ROLE_SUPER_ADMIN"].includes(role),
  );
  const risks = useQuery({
    queryKey: ["risks"],
    enabled: open && tab === "compliance" && Boolean(canCreateRisk),
    queryFn: async () => (await api.get<RiskScenario[]>("/risks")).data,
  });
  const activeRisks = risks.data?.filter(
    (item) => !["CLOSED", "ARCHIVED", "ACCEPTED"].includes(item.status),
  );
  const relatedRisk = activeRisks?.find(
    (item) => `risk-${item.id}` === complianceAction.complianceResultId,
  );
  const context = useQuery({
    queryKey: ["global-copilot-context"],
    enabled: open,
    queryFn: async () => (await api.get<Context>("/copilot/context")).data,
  });
  const scopes = useQuery({
    queryKey: ["scopes"],
    enabled: open && tab === "risk" && Boolean(canCreateRisk),
    queryFn: async () => (await api.get<Scope[]>("/scopes")).data,
  });
  const assets = useQuery({
    queryKey: ["assets"],
    enabled: open && tab === "risk" && Boolean(canCreateRisk),
    queryFn: async () => (await api.get<Asset[]>("/assets")).data,
  });
  const threats = useQuery({
    queryKey: ["threats"],
    enabled: open && tab === "risk" && Boolean(canCreateRisk),
    queryFn: async () => (await api.get<Threat[]>("/threats")).data,
  });
  const complianceCatalog = useQuery({
    queryKey: ["global-copilot-compliance-catalog"],
    enabled:
      open &&
      (tab === "overview" || tab === "compliance") &&
      Boolean(canCreateRisk),
    queryFn: async () =>
      (
        await api.get<{ items: ComplianceOption[] }>(
          "/copilot/compliance-catalog",
        )
      ).data.items,
  });
  const users = useQuery({
    queryKey: ["users"],
    enabled:
      open &&
      (tab === "risk" || tab === "compliance") &&
      Boolean(canCreateRisk),
    queryFn: async () => (await api.get<User[]>("/users")).data,
  });
  const advice = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ answer: string }>("/copilot", {
          question: advicePrompt,
          consent: adviceConsent,
          history: [],
          mode: "ASSIST",
          currentPath: location.pathname,
        })
      ).data.answer,
  });
  const chat = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          answer: string;
          signature: string;
          actions: PilotAction[];
        }>("/copilot", {
          question,
          consent,
          history: messages.slice(-8),
          mode,
          currentPath: location.pathname,
        })
      ).data,
    onSuccess: (response) => {
      if (mode === "PILOT") setLastPilotRequest(question);
      setMessages((current) => [
        ...current,
        { role: "user", content: question },
        {
          role: "assistant",
          content: response.answer,
          signature: response.signature,
        },
      ]);
      setQuestion("");
      setConsent(false);
      setPilotActions(response.actions ?? []);
    },
  });
  /** Supervision humaine ISO/IEC 42001 : trace la décision prise sur un brouillon IA et relie l'objet créé. */
  const recordDecision = async (
    interactionId: number | null,
    targetType: "RISK" | "ACTION",
    targetId: number,
    edited: boolean,
  ) => {
    if (interactionId === null) return;
    try {
      await api.post(`/copilot/interactions/${interactionId}/decision`, {
        decision: edited ? "EDITED" : "ACCEPTED",
        targetType,
        targetId,
      });
    } catch {
      // La création a réussi ; l'absence de trace est visible dans le journal d'usage.
    }
  };
  const riskState = () =>
    JSON.stringify([
      risk.title,
      risk.description,
      risk.scopeId,
      risk.assetId,
      risk.threatId,
      risk.likelihood,
      risk.impact,
    ]);
  const complianceState = () =>
    JSON.stringify([
      complianceAction.title,
      complianceAction.description,
      complianceAction.complianceResultId,
      complianceAction.priority,
      complianceAction.actionType,
      complianceAction.dueDate,
    ]);
  const createRisk = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ id: number; title: string }>("/risks", {
          title: risk.title,
          description: risk.description || null,
          family: "THIRD_PARTY",
          analysisMethod: "SIMPLIFIED",
          strategic: false,
          methodData: {},
          scopeId: Number(risk.scopeId),
          assetId: Number(risk.assetId),
          threatId: Number(risk.threatId),
          vulnerabilityIds: [],
          currentControlIds: [],
          riskOwnerId: Number(risk.riskOwnerId),
          likelihood: risk.likelihood,
          impact: risk.impact,
          currentLikelihood: risk.likelihood,
          currentImpact: risk.impact,
          residualLikelihood: risk.likelihood,
          residualImpact: risk.impact,
          treatmentDecision: "REDUCE",
          status: "DRAFT",
          reviewDate: null,
          targetTreatmentDate: null,
        })
      ).data,
    onSuccess: async (created) => {
      await recordDecision(
        riskInteractionId,
        "RISK",
        created.id,
        riskState() !== riskSnapshot,
      );
      setRiskInteractionId(null);
      await queryClient.invalidateQueries({ queryKey: ["risks"] });
      setSuccess({ label: `Risque créé : ${created.title}`, href: "/risks" });
      setConfirmed(false);
    },
  });
  const generateRisk = useMutation({
    mutationFn: async ({ request, consent }: DraftRequest) =>
      (
        await api.post<{ draft: RiskDraft; interactionId: number }>(
          "/copilot/risk-draft",
          {
            prompt: request,
            consent,
          },
        )
      ).data,
    onSuccess: ({ draft, interactionId }) => {
      setRiskInteractionId(interactionId);
      setRiskSnapshot(
        JSON.stringify([
          draft.title,
          draft.description,
          String(draft.scopeId),
          String(draft.assetId),
          String(draft.threatId),
          draft.likelihood,
          draft.impact,
        ]),
      );
      setRisk((current) => ({
        ...current,
        title: draft.title,
        description: draft.description,
        scopeId: String(draft.scopeId),
        assetId: String(draft.assetId),
        threatId: String(draft.threatId),
        likelihood: draft.likelihood,
        impact: draft.impact,
      }));
      setRiskRationale(draft.rationale);
      setRiskConsent(false);
      setConfirmed(false);
    },
  });
  const generateComplianceAction = useMutation({
    mutationFn: async ({ request, consent }: DraftRequest) =>
      (
        await api.post<{
          draft: ComplianceActionDraft;
          interactionId: number;
        }>("/copilot/compliance-action-draft", { prompt: request, consent })
      ).data,
    onSuccess: ({ draft, interactionId }) => {
      const dueDate = new Date(Date.now() + draft.dueInDays * 86_400_000)
        .toISOString()
        .slice(0, 10);
      setComplianceInteractionId(interactionId);
      setComplianceSnapshot(
        JSON.stringify([
          draft.title,
          draft.description,
          String(draft.complianceResultId),
          draft.priority,
          draft.actionType,
          dueDate,
        ]),
      );
      setComplianceAction((current) => ({
        ...current,
        title: draft.title,
        description: draft.description,
        complianceResultId: String(draft.complianceResultId),
        priority: draft.priority,
        actionType: draft.actionType,
        dueDate,
      }));
      setComplianceRationale(draft.rationale);
      setComplianceConsent(false);
      setConfirmed(false);
    },
  });
  const generateGrcBrief = useMutation({
    mutationFn: async () =>
      (
        await api.post<GrcBrief>("/copilot/grc-brief", {
          objective: grcObjective,
          consent: grcConsent,
        })
      ).data,
    onSuccess: () => setGrcConsent(false),
  });
  const createComplianceAction = useMutation({
    mutationFn: async () => {
      const source = complianceCatalog.data?.find(
        (item) => item.id === Number(complianceAction.complianceResultId),
      );
      if (!source && !relatedRisk)
        throw new Error("Action source is unavailable.");

      return (
        await api.post<{ id: number; title: string }>("/actions", {
          title: complianceAction.title,
          description: complianceAction.description || null,
          relatedRiskId: relatedRisk?.id ?? null,
          relatedControlId: null,
          ownerId: Number(complianceAction.ownerId),
          priority: complianceAction.priority,
          status: "OPEN",
          startDate: new Date().toISOString().slice(0, 10),
          dueDate: complianceAction.dueDate,
          completionDate: null,
          progress: 0,
          estimatedCost: null,
          estimatedEffortDays: null,
          actualCost: null,
          expectedRiskReduction: null,
          evidence: [],
          ticketNumber: null,
          ticketUrl: null,
          origin: source ? "NON_CONFORMITY" : "RISK_ASSESSMENT",
          actionType: complianceAction.actionType,
          frameworkIds: source ? [source.frameworkId] : [],
          requirementIds: source ? [source.requirementId] : [],
          customFields: {},
          nonConformities: source
            ? [{ type: "COMPLIANCE_RESULT", id: source.id }]
            : [],
        })
      ).data;
    },
    onSuccess: async (created) => {
      await recordDecision(
        complianceInteractionId,
        "ACTION",
        created.id,
        complianceState() !== complianceSnapshot,
      );
      setComplianceInteractionId(null);
      await queryClient.invalidateQueries({ queryKey: ["actions"] });
      setSuccess({
        label: relatedRisk
          ? `Action créée : ${created.title}`
          : `Action conformité créée : ${created.title}`,
        href: `/actions?focus=${created.id}`,
      });
      setConfirmed(false);
    },
  });
  const createIsms = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ id: number; title: string }>("/isms-documents", {
          title: isms.title,
          category: isms.category,
          content: isms.content,
          classification: "INTERNAL",
          visibility: "ORGANIZATION",
          ownerId: user?.id,
          versionComment: "Brouillon créé depuis le copilote IA",
        })
      ).data,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["isms-documents"] });
      setSuccess({
        label: `Document ISMS créé : ${created.title}`,
        href: "/isms-documents",
      });
      setConfirmed(false);
    },
  });
  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (
      context.data?.enabled &&
      !chat.isPending &&
      question.trim().length >= 3 &&
      consent
    )
      chat.mutate();
  };
  const runPilotAction = (action: PilotAction) => {
    setConfirmed(false);
    if (action.type === "NAVIGATE" && action.path) {
      setPilotActions([]);
      navigate(action.path);
      onClose();
      return;
    }
    if (action.type === "OPEN_GRC_BRIEF") {
      setGrcObjective(lastPilotRequest);
      setGrcConsent(false);
      setTab("overview");
    } else if (action.type === "OPEN_RISK_DRAFT") {
      const request = lastPilotRequest;
      setRiskRequest(request);
      setRiskConsent(false);
      setGuidedFromPilot(true);
      setTab("risk");
    } else if (action.type === "OPEN_COMPLIANCE_ACTION_DRAFT") {
      const request = lastPilotRequest;
      setComplianceRequest(request);
      setComplianceConsent(false);
      setGuidedFromPilot(true);
      setTab("compliance");
    } else if (action.type === "OPEN_ISMS_DOCUMENT_DRAFT") {
      setGuidedFromPilot(false);
      setTab("isms");
    }
  };
  const options = (values: Option[] | undefined, empty: string) =>
    values?.length ? (
      values.map((item) => (
        <MenuItem key={item.id} value={String(item.id)}>
          {item.name}
        </MenuItem>
      ))
    ) : (
      <MenuItem disabled value="">
        {empty}
      </MenuItem>
    );
  const resetConversation = () => {
    setMessages([]);
    setMode("ASSIST");
    setPilotActions([]);
    setLastPilotRequest("");
    setQuestion("");
    setConsent(false);
    setGuidedFromPilot(false);
    setTab("chat");
  };
  const riskReady = Boolean(
    risk.title.trim() &&
    risk.scopeId &&
    risk.assetId &&
    risk.threatId &&
    risk.riskOwnerId,
  );
  const complianceActionReady = Boolean(
    complianceAction.title.trim() &&
    complianceAction.description.trim() &&
    (relatedRisk ||
      complianceCatalog.data?.some(
        (item) => String(item.id) === complianceAction.complianceResultId,
      )) &&
    complianceAction.ownerId &&
    complianceAction.dueDate,
  );
  const pending =
    generateGrcBrief.isPending ||
    generateRisk.isPending ||
    createRisk.isPending ||
    generateComplianceAction.isPending ||
    createComplianceAction.isPending ||
    createIsms.isPending;
  const failure =
    chat.error ||
    generateGrcBrief.error ||
    generateRisk.error ||
    createRisk.error ||
    generateComplianceAction.error ||
    createComplianceAction.error ||
    createIsms.error;

  if (advicePrompt !== null) {
    const back = () => {
      setAdvicePrompt(null);
      setAdviceConsent(false);
      advice.reset();
    };
    return (
      <Dialog key="advice" open={open} onClose={back} fullWidth maxWidth="sm">
        <DialogTitle>{isEnglish ? "Ask AI" : "Conseil IA"}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2">
              {isEnglish
                ? "Chat history is excluded. No changes will be made."
                : "L’historique de discussion est exclu de cet envoi. Aucune modification ne sera effectuée."}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {context.data?.provider} ·{" "}
              {context.data?.dataPolicy === "CONTEXTUAL"
                ? isEnglish
                  ? "Contextual data"
                  : "Données contextuelles"
                : isEnglish
                  ? "Minimal data"
                  : "Données minimales"}
            </Typography>
            <TextField
              multiline
              fullWidth
              label={isEnglish ? "Your question" : "Votre question"}
              value={advicePrompt}
              inputProps={{ maxLength: 2000 }}
              disabled={advice.isPending || advice.isSuccess}
              onChange={(event) => {
                setAdvicePrompt(event.target.value);
                setAdviceConsent(false);
              }}
            />
            {advice.isError && (
              <Alert severity="error">{errorMessage(advice.error)}</Alert>
            )}
            {advice.isSuccess ? (
              <Typography
                sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                {advice.data}
              </Typography>
            ) : (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={adviceConsent}
                    disabled={advice.isPending}
                    onChange={(event) => setAdviceConsent(event.target.checked)}
                  />
                }
                label={
                  isEnglish
                    ? "I authorize sending this question and the configured context to the AI provider."
                    : "J’autorise l’envoi de cette question et du contexte configuré au fournisseur IA."
                }
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={back}>
            {isEnglish ? "Back to priorities" : "Retour aux priorités"}
          </Button>
          {!advice.isSuccess && (
            <Button
              variant="contained"
              disabled={
                !context.data?.enabled ||
                !adviceConsent ||
                advice.isPending ||
                advicePrompt.trim().length < 3
              }
              onClick={() => advice.mutate()}
            >
              {advice.isPending
                ? isEnglish
                  ? "Sending…"
                  : "Envoi…"
                : isEnglish
                  ? "Send"
                  : "Envoyer"}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Copilote IA RiskPilot</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {tab === "priorities" ? (
            <Stack
              direction="row"
              gap={1}
              alignItems="center"
              justifyContent="space-between"
            >
              <Typography variant="body2" color="text.secondary">
                {isEnglish
                  ? "Overdue and blocked items first. No data sent to AI."
                  : "Les retards et blocages passent en premier. Aucun envoi à l’IA."}
              </Typography>
              {context.data?.enabled && (
                <Button
                  disabled={chat.isPending}
                  sx={{ flexShrink: 0 }}
                  onClick={() => {
                    setMode("PILOT");
                    setPilotActions([]);
                    setConsent(false);
                    setTab("chat");
                  }}
                >
                  {isEnglish ? "Pilot mode" : "Mode pilotage"}
                </Button>
              )}
            </Stack>
          ) : context.data?.enabled ? (
            <Stack direction="row" gap={1} flexWrap="wrap">
              <Chip color="success" label="IA activée" />
              <Chip label={context.data.provider ?? "—"} />
              <Chip label={context.data.model ?? "—"} />
              <Chip
                variant="outlined"
                label={
                  context.data.dataPolicy === "CONTEXTUAL"
                    ? isEnglish
                      ? "Contextual data"
                      : "Données contextuelles"
                    : isEnglish
                      ? "Minimal data"
                      : "Données minimales"
                }
              />
            </Stack>
          ) : (tab === "chat" || tab === "overview") && !context.isPending ? (
            <Alert severity="info">
              {isEnglish
                ? "AI is unavailable. Use My priorities or the guided forms."
                : "L’IA est indisponible. Utilisez Mes priorités ou les formulaires guidés."}
            </Alert>
          ) : null}
          <Tabs
            value={tab}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{
              "& .MuiTab-root": {
                textTransform: "none",
                px: 1.25,
                minWidth: 0,
              },
            }}
            onChange={(_, value) => {
              setTab(value);
              setConfirmed(false);
            }}
          >
            <Tab
              value="priorities"
              label={isEnglish ? "My priorities" : "Mes priorités"}
            />
            {(canCreateRisk || canAudit) && (
              <Tab value="prepare" label={isEnglish ? "Prepare" : "Préparer"} />
            )}
            <Tab value="chat" label="Discussion" />
            <Tab value="overview" label="Synthèse GRC" />
            <Tab value="risk" label="Risque tiers guidé" />
            <Tab value="compliance" label="Action conformité guidée" />
            <Tab value="isms" label="Document ISMS guidé" />
          </Tabs>
          {success && (
            <Alert
              severity="success"
              action={
                <Button color="inherit" href={success.href}>
                  Ouvrir
                </Button>
              }
            >
              {success.label}
            </Alert>
          )}
          {failure && <Alert severity="error">{errorMessage(failure)}</Alert>}
          {user && (canCreateRisk || canAudit) && (
            <GuidedPreparation
              user={user}
              active={tab === "prepare"}
              ai={Boolean(context.data?.enabled)}
              manage={Boolean(canCreateRisk)}
              audit={Boolean(canAudit)}
              pending={pending}
              riskStarted={Boolean(
                risk.title || risk.description || riskRequest,
              )}
              actionStarted={Boolean(
                complianceAction.title ||
                complianceAction.description ||
                complianceRequest,
              )}
              onPrepare={(kind, request, title) => {
                setConfirmed(false);
                setGuidedFromPilot(false);
                setSuccess(null);
                if (kind === "risk") {
                  setRiskRequest(request);
                  setRiskConsent(false);
                  setRiskRationale("");
                  setRiskInteractionId(null);
                  setRisk({
                    title,
                    description: request,
                    riskOwnerId: String(user.id),
                    scopeId: "",
                    assetId: "",
                    threatId: "",
                    likelihood: 3,
                    impact: 3,
                  });
                } else {
                  setComplianceRequest(request);
                  setComplianceConsent(false);
                  setComplianceRationale("");
                  setComplianceInteractionId(null);
                  const plan = isEnglish
                    ? "1. Confirm scope and expected outcome.\n2. Implement the change and retain evidence.\n3. Check effectiveness before closing."
                    : "1. Valider le périmètre et le résultat attendu.\n2. Réaliser la mesure et conserver une preuve.\n3. Vérifier son efficacité avant clôture.";
                  setComplianceAction({
                    title,
                    description: request + "\n" + plan,
                    complianceResultId: "",
                    ownerId: String(user.id),
                    priority: /\b(urgent[e]?|critical|critique)\b/i.test(
                      request,
                    )
                      ? "HIGH"
                      : "MEDIUM",
                    actionType: "ORGANIZATIONAL",
                    dueDate: new Date(Date.now() + 30 * 86_400_000)
                      .toISOString()
                      .slice(0, 10),
                  });
                }
                setTab(kind);
              }}
            />
          )}
          {tab === "priorities" && open && user && (
            <CopilotPriorities
              user={user}
              view={priorityView}
              contextual={context.data?.dataPolicy === "CONTEXTUAL"}
              onOpen={(path) => {
                navigate(path);
                onClose();
              }}
              onAsk={
                context.data?.enabled && !chat.isPending
                  ? setAdvicePrompt
                  : undefined
              }
            />
          )}
          {tab === "chat" && context.data?.enabled && (
            <>
              <ToggleButtonGroup
                exclusive
                fullWidth
                value={mode}
                disabled={chat.isPending}
                onChange={(_, value) => {
                  if (value) {
                    setMode(value);
                    setPilotActions([]);
                  }
                }}
                aria-label="Mode du copilote"
              >
                <ToggleButton value="ASSIST">Mode aide</ToggleButton>
                <ToggleButton value="PILOT">Mode pilotage</ToggleButton>
              </ToggleButtonGroup>
              <Alert severity={mode === "PILOT" ? "warning" : "info"}>
                {mode === "PILOT"
                  ? "L’IA connaît l’écran courant, propose la prochaine destination et ouvre les assistants adaptés. Toute écriture reste modifiable et soumise à votre confirmation et à vos droits."
                  : "L’IA répond, explique et vous aide à décider sans piloter la navigation."}
              </Alert>
              <Stack
                spacing={1}
                sx={{ minHeight: 180, maxHeight: 360, overflowY: "auto" }}
                role="log"
                aria-label="Conversation avec le copilote IA"
              >
                {messages.length === 0 && (
                  <Typography color="text.secondary">
                    Demandez par exemple : « Aide-moi à construire mon SMSI » ou
                    « Quelles questions poser pour un risque tiers ? »
                  </Typography>
                )}
                {messages.map((message, index) => (
                  <Box
                    key={`${message.role}-${index}`}
                    sx={{
                      alignSelf:
                        message.role === "user" ? "flex-end" : "flex-start",
                      bgcolor:
                        message.role === "user" ? "primary.main" : "grey.100",
                      color:
                        message.role === "user"
                          ? "primary.contrastText"
                          : "text.primary",
                      borderRadius: 2,
                      px: 2,
                      py: 1,
                      maxWidth: "85%",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {message.content}
                  </Box>
                ))}
                {mode === "PILOT" && pilotActions.length > 0 && (
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    {pilotActions.map((action, index) => (
                      <Button
                        key={`${action.type}-${action.path ?? index}`}
                        size="small"
                        variant="outlined"
                        onClick={() => runPilotAction(action)}
                      >
                        {action.label}
                      </Button>
                    ))}
                  </Stack>
                )}
              </Stack>
              <Stack component="form" spacing={1} onSubmit={ask}>
                <TextField
                  label={
                    mode === "PILOT"
                      ? "Que voulez-vous accomplir ?"
                      : "Votre question"
                  }
                  multiline
                  minRows={2}
                  value={question}
                  disabled={chat.isPending}
                  inputProps={{ maxLength: 2000 }}
                  onChange={(event) => setQuestion(event.target.value)}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={consent}
                      disabled={chat.isPending}
                      onChange={(event) => setConsent(event.target.checked)}
                    />
                  }
                  label="J’autorise l’envoi de cette conversation au fournisseur IA configuré."
                />
                <Button
                  type="submit"
                  variant="contained"
                  disabled={
                    !context.data?.enabled ||
                    !consent ||
                    question.trim().length < 3 ||
                    chat.isPending
                  }
                >
                  Envoyer
                </Button>
              </Stack>
            </>
          )}
          {tab === "overview" && context.data?.enabled && (
            <Stack spacing={2}>
              {!canCreateRisk && (
                <Alert severity="error">
                  Votre rôle ne permet pas de générer une synthèse GRC.
                </Alert>
              )}
              <Alert severity="info">
                Obtenez une vue courte de vos résultats NIS2, ISO 27001, RGPD et
                autres référentiels réellement évalués. Les chiffres sont
                calculés par RiskPilot ; l’IA formule uniquement la synthèse et
                les priorités à vérifier.
              </Alert>
              <TextField
                label="Objectif facultatif"
                placeholder="Ex. Prioriser les écarts à présenter au comité de direction ce trimestre."
                multiline
                minRows={2}
                value={grcObjective}
                inputProps={{ maxLength: 1000 }}
                onChange={(event) => setGrcObjective(event.target.value)}
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={grcConsent}
                    onChange={(event) => setGrcConsent(event.target.checked)}
                  />
                }
                label="J’autorise l’envoi des références, titres et statuts de conformité au fournisseur IA configuré."
              />
              <Button
                variant="contained"
                disabled={
                  !canCreateRisk ||
                  !context.data?.enabled ||
                  !grcConsent ||
                  !complianceCatalog.data?.length ||
                  pending
                }
                onClick={() => generateGrcBrief.mutate()}
              >
                Générer la synthèse GRC
              </Button>
              {complianceCatalog.isSuccess &&
                complianceCatalog.data.length === 0 && (
                  <Alert severity="warning">
                    Aucun écart exploitable : créez ou mettez à jour une
                    évaluation de conformité.
                  </Alert>
                )}
              {generateGrcBrief.data && (
                <Stack spacing={2} aria-live="polite">
                  <Alert severity="success">
                    <Typography fontWeight={700}>Synthèse exécutive</Typography>
                    {generateGrcBrief.data.brief.summary}
                  </Alert>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1}
                    flexWrap="wrap"
                    useFlexGap
                  >
                    {generateGrcBrief.data.coverage.map((item) => (
                      <Chip
                        key={item.framework}
                        label={
                          isEnglish
                            ? `${item.framework} · ${item.compliant}/${item.total} compliant · ${item.nonCompliant} non-compliant · ${item.notAssessed} not assessed`
                            : `${item.framework} · ${item.compliant}/${item.total} conformes · ${item.nonCompliant} non conformes · ${item.notAssessed} non évalués`
                        }
                      />
                    ))}
                  </Stack>
                  <Typography variant="h6">Priorités proposées</Typography>
                  {generateGrcBrief.data.brief.priorities.length === 0 ? (
                    <Alert severity="info">
                      Aucune priorité n’a été proposée. Vérifiez les résultats
                      évalués et les éléments non applicables.
                    </Alert>
                  ) : (
                    generateGrcBrief.data.brief.priorities.map(
                      (priority, index) => (
                        <Box
                          key={priority.complianceResultId}
                          sx={{
                            border: 1,
                            borderColor: "divider",
                            borderRadius: 2,
                            p: 2,
                          }}
                        >
                          <Stack spacing={1}>
                            <Stack
                              direction={{ xs: "column", sm: "row" }}
                              justifyContent="space-between"
                              gap={1}
                            >
                              <Typography fontWeight={700}>
                                {index + 1}. {priority.title}
                              </Typography>
                              <Chip
                                size="small"
                                label={enumLabel(priority.priority)}
                              />
                            </Stack>
                            <Typography color="text.secondary">
                              {priority.rationale}
                            </Typography>
                            <Button
                              size="small"
                              variant="outlined"
                              sx={{ alignSelf: "flex-start" }}
                              onClick={() => {
                                setComplianceRequest(
                                  `${priority.title}. ${priority.rationale}`,
                                );
                                setComplianceAction((current) => ({
                                  ...current,
                                  complianceResultId: String(
                                    priority.complianceResultId,
                                  ),
                                  priority: priority.priority,
                                }));
                                setConfirmed(false);
                                setTab("compliance");
                              }}
                            >
                              Préparer l’action
                            </Button>
                          </Stack>
                        </Box>
                      ),
                    )
                  )}
                  <Alert severity="warning">
                    Aucune conformité ni preuve n’a été créée ou modifiée.
                  </Alert>
                </Stack>
              )}
            </Stack>
          )}
          {tab === "risk" && (
            <Stack spacing={2}>
              {!canCreateRisk && (
                <Alert severity="error">
                  Votre rôle ne permet pas de créer un risque.
                </Alert>
              )}
              {context.data?.enabled && canCreateRisk && (
                <>
                  <Alert severity="info">
                    Décrivez la situation : l’IA prépare les champs et rapproche
                    la demande de vos périmètres, actifs et menaces. Relisez
                    ensuite le brouillon avant de le créer avec le traitement «
                    Réduire ».
                  </Alert>
                  {guidedFromPilot && (
                    <Alert severity="info">
                      La demande a été préremplie par le mode pilotage.
                      Vérifiez-la et donnez votre consentement avant un nouvel
                      envoi IA.
                    </Alert>
                  )}
                  <TextField
                    label="Décrivez le risque à créer"
                    placeholder="Ex. Notre prestataire de paie héberge des données personnelles. Une compromission pourrait interrompre les salaires et exposer les dossiers employés."
                    multiline
                    minRows={3}
                    value={riskRequest}
                    inputProps={{ maxLength: 2000 }}
                    onChange={(event) => setRiskRequest(event.target.value)}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={riskConsent}
                        onChange={(event) =>
                          setRiskConsent(event.target.checked)
                        }
                      />
                    }
                    label="J’autorise l’envoi de cette demande et des noms du référentiel au fournisseur IA configuré."
                  />
                  <Button
                    variant="outlined"
                    disabled={
                      !canCreateRisk ||
                      !context.data?.enabled ||
                      !riskConsent ||
                      riskRequest.trim().length < 10 ||
                      pending
                    }
                    onClick={() =>
                      generateRisk.mutate({
                        request: riskRequest,
                        consent: riskConsent,
                      })
                    }
                  >
                    Générer le brouillon avec l’IA
                  </Button>
                </>
              )}
              {riskRationale && (
                <Alert severity="warning">
                  <Typography fontWeight={600}>Justification IA</Typography>
                  {riskRationale}
                </Alert>
              )}
              <TextField
                label="Quel événement redouté souhaitez-vous traiter ?"
                value={risk.title}
                onChange={(event) =>
                  setRisk({ ...risk, title: event.target.value })
                }
              />
              <TextField
                label="Décrivez le fournisseur, le service, les données et les conséquences"
                multiline
                minRows={3}
                value={risk.description}
                onChange={(event) =>
                  setRisk({ ...risk, description: event.target.value })
                }
              />
              {[
                [
                  "Périmètre concerné",
                  "scopeId",
                  scopes.data,
                  "Créez d’abord un périmètre",
                ],
                [
                  "Actif ou service dépendant",
                  "assetId",
                  assets.data,
                  "Créez d’abord un actif",
                ],
                [
                  "Menace principale",
                  "threatId",
                  threats.data,
                  "Créez d’abord une menace",
                ],
                [
                  "Responsable du risque",
                  "riskOwnerId",
                  users.data?.map((item) => ({
                    id: item.id,
                    name: `${item.firstName} ${item.lastName}`,
                  })),
                  "Aucun responsable disponible",
                ],
              ].map(([label, key, values, empty]) => (
                <FormControl key={String(key)} fullWidth>
                  <InputLabel id={`global-copilot-${key}-label`}>
                    {String(label)}
                  </InputLabel>
                  <Select
                    labelId={`global-copilot-${key}-label`}
                    label={String(label)}
                    value={risk[key as keyof typeof risk]}
                    onChange={(event) =>
                      setRisk({ ...risk, [String(key)]: event.target.value })
                    }
                  >
                    {options(values as Option[] | undefined, String(empty))}
                  </Select>
                </FormControl>
              ))}
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                {[
                  ["Vraisemblance 1–5", "likelihood"],
                  ["Impact 1–5", "impact"],
                ].map(([label, key]) => (
                  <TextField
                    key={key}
                    fullWidth
                    type="number"
                    label={label}
                    inputProps={{ min: 1, max: 5 }}
                    value={risk[key as "likelihood" | "impact"]}
                    onChange={(event) =>
                      setRisk({
                        ...risk,
                        [key]: Math.max(
                          1,
                          Math.min(5, Number(event.target.value)),
                        ),
                      })
                    }
                  />
                ))}
              </Stack>
              <Typography>
                Aperçu : {risk.title || "Titre à compléter"} · score brut estimé{" "}
                {risk.likelihood * risk.impact}/25 · statut Brouillon
              </Typography>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                }
                label="J’ai relu le brouillon et je confirme sa création."
              />
              <Button
                variant="contained"
                disabled={!canCreateRisk || !riskReady || !confirmed || pending}
                onClick={() => createRisk.mutate()}
              >
                Confirmer et créer le risque
              </Button>
            </Stack>
          )}
          {tab === "compliance" && (
            <Stack spacing={2}>
              {!canCreateRisk && (
                <Alert severity="error">
                  Votre rôle ne permet pas de créer une action de conformité.
                </Alert>
              )}
              {context.data?.enabled && canCreateRisk && (
                <>
                  <Alert severity="info">
                    Décrivez le besoin, l’écart ou le résultat attendu. L’IA
                    formule une action mesurable et la relie uniquement à une
                    exigence partielle, non conforme ou non évaluée de votre
                    organisation.
                  </Alert>
                  {guidedFromPilot && (
                    <Alert severity="info">
                      La demande a été préremplie par le mode pilotage.
                      Vérifiez-la et donnez votre consentement avant un nouvel
                      envoi IA.
                    </Alert>
                  )}
                  <TextField
                    label="Décrivez la demande de conformité"
                    placeholder="Ex. Nous devons formaliser la revue trimestrielle des accès privilégiés et conserver les preuves de validation."
                    multiline
                    minRows={3}
                    value={complianceRequest}
                    inputProps={{ maxLength: 2000 }}
                    onChange={(event) =>
                      setComplianceRequest(event.target.value)
                    }
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={complianceConsent}
                        onChange={(event) =>
                          setComplianceConsent(event.target.checked)
                        }
                      />
                    }
                    label="J’autorise l’envoi de cette demande et du catalogue de conformité au fournisseur IA configuré."
                  />
                  <Button
                    variant="outlined"
                    disabled={
                      !canCreateRisk ||
                      !context.data?.enabled ||
                      !complianceConsent ||
                      complianceRequest.trim().length < 10 ||
                      !complianceCatalog.data?.length ||
                      pending
                    }
                    onClick={() =>
                      generateComplianceAction.mutate({
                        request: complianceRequest,
                        consent: complianceConsent,
                      })
                    }
                  >
                    Formuler l’action avec l’IA
                  </Button>
                </>
              )}
              {complianceCatalog.isSuccess &&
                complianceCatalog.data.length === 0 &&
                activeRisks?.length === 0 && (
                  <Alert severity="warning">
                    Aucun risque actif ou écart de conformité disponible.
                  </Alert>
                )}
              {complianceRationale && (
                <Alert severity="warning">
                  <Typography fontWeight={600}>Justification IA</Typography>
                  {complianceRationale}
                </Alert>
              )}
              <TextField
                label="Titre de l’action"
                value={complianceAction.title}
                inputProps={{ maxLength: 255 }}
                onChange={(event) =>
                  setComplianceAction({
                    ...complianceAction,
                    title: event.target.value,
                  })
                }
              />
              <TextField
                label="Description et résultat attendu"
                multiline
                minRows={4}
                value={complianceAction.description}
                inputProps={{ maxLength: 10000 }}
                onChange={(event) =>
                  setComplianceAction({
                    ...complianceAction,
                    description: event.target.value,
                  })
                }
              />
              <FormControl fullWidth>
                <InputLabel id="global-copilot-compliance-result-label">
                  {isEnglish
                    ? "Related requirement or gap / risk"
                    : "Exigence ou écart concerné / risque"}
                </InputLabel>
                <Select
                  labelId="global-copilot-compliance-result-label"
                  label={
                    isEnglish
                      ? "Related requirement or gap / risk"
                      : "Exigence ou écart concerné / risque"
                  }
                  value={complianceAction.complianceResultId}
                  onChange={(event) =>
                    setComplianceAction({
                      ...complianceAction,
                      complianceResultId: event.target.value,
                    })
                  }
                >
                  {complianceCatalog.data?.map((item) => (
                    <MenuItem key={item.id} value={String(item.id)}>
                      {item.label} · {item.status.replaceAll("_", " ")}
                    </MenuItem>
                  ))}
                  {activeRisks?.map((item) => (
                    <MenuItem key={`risk-${item.id}`} value={`risk-${item.id}`}>
                      {isEnglish ? "Risk" : "Risque"} · {item.title}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel id="global-copilot-compliance-owner-label">
                  Responsable de l’action
                </InputLabel>
                <Select
                  labelId="global-copilot-compliance-owner-label"
                  label="Responsable de l’action"
                  value={complianceAction.ownerId}
                  onChange={(event) =>
                    setComplianceAction({
                      ...complianceAction,
                      ownerId: event.target.value,
                    })
                  }
                >
                  {options(
                    users.data?.map((item) => ({
                      id: item.id,
                      name: `${item.firstName} ${item.lastName}`,
                    })),
                    "Aucun responsable disponible",
                  )}
                </Select>
              </FormControl>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <FormControl fullWidth>
                  <InputLabel id="global-copilot-compliance-priority-label">
                    Priorité
                  </InputLabel>
                  <Select
                    labelId="global-copilot-compliance-priority-label"
                    label="Priorité"
                    value={complianceAction.priority}
                    onChange={(event) =>
                      setComplianceAction({
                        ...complianceAction,
                        priority: event.target.value,
                      })
                    }
                  >
                    {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="global-copilot-compliance-type-label">
                    Type d’action
                  </InputLabel>
                  <Select
                    labelId="global-copilot-compliance-type-label"
                    label="Type d’action"
                    value={complianceAction.actionType}
                    onChange={(event) =>
                      setComplianceAction({
                        ...complianceAction,
                        actionType: event.target.value,
                      })
                    }
                  >
                    {[
                      "TECHNICAL",
                      "ORGANIZATIONAL",
                      "CONTRACTUAL",
                      "HUMAN",
                      "PHYSICAL",
                      "OTHER",
                    ].map((value) => (
                      <MenuItem key={value} value={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  type="date"
                  label="Échéance"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={complianceAction.dueDate}
                  onChange={(event) =>
                    setComplianceAction({
                      ...complianceAction,
                      dueDate: event.target.value,
                    })
                  }
                />
              </Stack>
              <Typography>
                {relatedRisk
                  ? isEnglish
                    ? "Open action linked to the selected risk. No evidence is added."
                    : "Action ouverte liée au risque sélectionné. Aucune preuve n’est ajoutée automatiquement."
                  : "Aperçu : action ouverte, origine Écart de conformité, progression 0 %. Aucune preuve n’est ajoutée automatiquement."}
              </Typography>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                }
                label="J’ai relu le brouillon et je confirme sa création."
              />
              <Button
                variant="contained"
                disabled={
                  !canCreateRisk ||
                  !complianceActionReady ||
                  !confirmed ||
                  pending
                }
                onClick={() => createComplianceAction.mutate()}
              >
                {relatedRisk
                  ? isEnglish
                    ? "Confirm and create action"
                    : "Confirmer et créer l’action"
                  : "Confirmer et créer l’action de conformité"}
              </Button>
            </Stack>
          )}
          {tab === "isms" && (
            <Stack spacing={2}>
              <Alert severity="info">
                Ce parcours crée un premier document gouverné, pas un SMSI
                complet. Utilisez ensuite le chatbot pour construire périmètre,
                politiques, analyse de risques, SoA, indicateurs, audits et
                amélioration continue.
              </Alert>
              <TextField
                label="Titre du document"
                value={isms.title}
                onChange={(event) =>
                  setIsms({ ...isms, title: event.target.value })
                }
              />
              <TextField
                label="Catégorie"
                value={isms.category}
                onChange={(event) =>
                  setIsms({ ...isms, category: event.target.value })
                }
              />
              <TextField
                label="Contenu du brouillon"
                multiline
                minRows={10}
                value={isms.content}
                onChange={(event) =>
                  setIsms({ ...isms, content: event.target.value })
                }
              />
              <Typography>
                Aperçu : document interne, visibilité organisation, statut
                Brouillon, propriétaire {user?.firstName} {user?.lastName}.
              </Typography>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                }
                label="J’ai relu le brouillon et je confirme sa création."
              />
              <Button
                variant="contained"
                disabled={
                  !isms.title.trim() ||
                  !isms.category.trim() ||
                  !isms.content.trim() ||
                  !confirmed ||
                  pending
                }
                onClick={() => createIsms.mutate()}
              >
                Confirmer et créer le document ISMS
              </Button>
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        {tab === "chat" && context.data?.enabled && (
          <Button disabled={chat.isPending} onClick={resetConversation}>
            Nouvelle conversation
          </Button>
        )}
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  );
}
