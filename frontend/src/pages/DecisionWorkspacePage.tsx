import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AddOutlined,
  ArrowDownwardOutlined,
  ArrowUpwardOutlined,
  VisibilityOutlined,
  DownloadOutlined,
  PlayArrowOutlined,
} from "@mui/icons-material";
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
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import axios from "axios";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { hasAnyRole } from "../auth/roles";
import { RecordDetails } from "../components/RecordDetails";

type Section =
  | "SECURITY_PROJECT"
  | "FINANCIAL_SCENARIO"
  | "SAVED_VIEW"
  | "REPORT_TEMPLATE"
  | "CONNECTOR_SYNC"
  | "TPRM_PROGRAM";
type Item = {
  id: number;
  type: string;
  title: string;
  status: string;
  details: Record<string, unknown>;
  dueAt?: string | null;
};
type Portfolio = {
  summary: { total: number; averageCyberScore: number; critical: number };
  items: Array<{
    id: number;
    name: string;
    segment: string;
    criticality: string;
    cyberScore: number;
    alerts: string[];
  }>;
};

const sections: Array<{
  type: Section;
  label: string;
  description: string;
  createLabel: string;
}> = [
  {
    type: "SECURITY_PROJECT",
    label: "Projets sécurité",
    description:
      "Préparez l’avis sécurité, le jalon de validation et la décision de mise en production.",
    createLabel: "Nouveau projet",
  },
  {
    type: "FINANCIAL_SCENARIO",
    label: "Risques financiers",
    description:
      "Estimez les pertes annuelles à partir d’hypothèses simples, puis faites valider le modèle.",
    createLabel: "Nouveau scénario",
  },
  {
    type: "REPORT_TEMPLATE",
    label: "Rapports",
    description:
      "Choisissez les informations utiles à la direction, prévisualisez, approuvez puis générez.",
    createLabel: "Nouveau rapport",
  },
  {
    type: "TPRM_PROGRAM",
    label: "Fournisseurs",
    description:
      "Suivez les tiers critiques, les évaluations en retard et les plans de sortie manquants.",
    createLabel: "Nouvelle politique tiers",
  },
  {
    type: "SAVED_VIEW",
    label: "Vues enregistrées",
    description:
      "Mémorisez une vue de pilotage privée ou partagée sans dupliquer les données.",
    createLabel: "Nouvelle vue",
  },
  {
    type: "CONNECTOR_SYNC",
    label: "Connecteurs",
    description:
      "Définissez la source de référence avant de tester un rapprochement Jira ou ServiceNow.",
    createLabel: "Nouveau connecteur",
  },
];

const defaults: Record<Section, Record<string, unknown>> = {
  SECURITY_PROJECT: {
    version: "1.0",
    criticality: "MEDIUM",
    qualification: {},
    assetIds: [],
    dataCategories: [],
    requirementIds: [],
    riskIds: [],
    actionIds: [],
    deviations: [],
    milestones: [],
    securityOpinion: "",
    productionDecision: "",
  },
  FINANCIAL_SCENARIO: {
    frequencyMin: 0.2,
    frequencyMax: 1,
    lossMin: 10000,
    lossMostLikely: 50000,
    lossMax: 250000,
    indirectLossFactor: 0.2,
    currency: "EUR",
    modelVersion: "1.0",
    financeApproval: { approved: false },
  },
  SAVED_VIEW: {
    version: "1.0",
    shared: false,
    filters: {},
    columns: [],
    groupBy: null,
    period: null,
    comparison: null,
  },
  REPORT_TEMPLATE: {
    version: "1.0",
    reportType: "MANAGEMENT_COMMITTEE",
    blocks: ["risks", "actions", "compliance"],
    period: { mode: "ROLLING_MONTHS", months: 12 },
    classification: "CONFIDENTIAL",
    approved: false,
  },
  CONNECTOR_SYNC: {
    provider: "JIRA",
    baseUrl: "https://",
    direction: "BIDIRECTIONAL",
    conflictStrategy: "MANUAL",
    fieldOwnership: { status: "RISKPILOT" },
  },
  TPRM_PROGRAM: {
    version: "1.0",
    segments: {
      LIGHT: ["LOW", "MEDIUM"],
      STANDARD: ["HIGH"],
      DEEP: ["CRITICAL"],
    },
    reassessmentMonths: { LIGHT: 24, STANDARD: 12, DEEP: 6 },
    reminders: [30, 14, 7],
  },
};

const statusLabels: Record<string, string> = {
  DRAFT: "Brouillon",
  ACTIVE: "Actif",
  IN_PROGRESS: "En cours",
  AT_RISK: "À risque",
  COMPLETED: "Terminé",
  APPROVED: "Approuvé",
  ARCHIVED: "Archivé",
};
const criticalityLabels: Record<string, string> = {
  LOW: "Faible",
  MEDIUM: "Modérée",
  HIGH: "Élevée",
  CRITICAL: "Critique",
};
const alertLabels: Record<string, string> = {
  ASSESSMENT_OVERDUE: "Évaluation en retard",
  CONTRACT_EXPIRING: "Contrat à renouveler",
  EXIT_PLAN_MISSING: "Plan de sortie manquant",
};

const detailFields: Record<Section, string[]> = {
  SECURITY_PROJECT: [
    "criticality",
    "milestones",
    "securityOpinion",
    "productionDecision",
  ],
  FINANCIAL_SCENARIO: [
    "frequencyMin",
    "frequencyMax",
    "lossMin",
    "lossMostLikely",
    "lossMax",
    "currency",
  ],
  SAVED_VIEW: ["shared", "groupBy", "period"],
  REPORT_TEMPLATE: [
    "reportType",
    "blocks",
    "period",
    "classification",
    "approved",
  ],
  CONNECTOR_SYNC: [
    "provider",
    "baseUrl",
    "direction",
    "conflictStrategy",
    "fieldOwnership",
  ],
  TPRM_PROGRAM: ["reassessmentMonths", "reminders"],
};

function visibleDetails(
  section: Section,
  details: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    detailFields[section]
      .filter((key) => key in details)
      .map((key) => [key, details[key]]),
  );
}

function mutationError(error: unknown): string {
  return axios.isAxiosError<{ message?: string }>(error)
    ? (error.response?.data?.message ?? "L’opération n’a pas pu être terminée.")
    : "L’opération n’a pas pu être terminée.";
}

export function DecisionWorkspacePage() {
  const { user } = useAuth();
  const isAdmin = hasAnyRole(user?.roles, ["ROLE_SUPER_ADMIN", "ROLE_ADMIN"]);
  const canContribute = hasAnyRole(user?.roles, [
    "ROLE_SUPER_ADMIN",
    "ROLE_ADMIN",
    "ROLE_RISK_MANAGER",
  ]);
  const client = useQueryClient();
  const [section, setSection] = useState<Section>("SECURITY_PROJECT");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [simulation, setSimulation] = useState<Record<string, unknown> | null>(
    null,
  );
  const [reportPreview, setReportPreview] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [form, setForm] = useState({
    title: "",
    dueAt: "",
    details: JSON.stringify(defaults.SECURITY_PROJECT, null, 2),
  });
  const selectedSection = sections.find((item) => item.type === section)!;
  const isFinancial = section === "FINANCIAL_SCENARIO";
  const isConnector = section === "CONNECTOR_SYNC";
  const canCreate = isConnector ? isAdmin : canContribute;
  const parsedDetails = useMemo(
    () => JSON.parse(form.details) as Record<string, unknown>,
    [form.details],
  );
  const setDetail = (key: string, value: unknown) =>
    setForm({
      ...form,
      details: JSON.stringify({ ...parsedDetails, [key]: value }, null, 2),
    });
  const portfolio = useQuery({
    queryKey: ["decision-tprm"],
    enabled: section === "TPRM_PROGRAM",
    queryFn: async () =>
      (await api.get<Portfolio>("/decision/tprm/portfolio")).data,
  });
  const records = useQuery({
    queryKey: ["decision-records", section],
    enabled: !isFinancial && !isConnector,
    queryFn: async () =>
      (await api.get<Item[]>(`/operations/records?type=${section}`)).data,
  });
  const connectors = useQuery({
    queryKey: ["decision-connectors"],
    enabled: isConnector,
    queryFn: async () => {
      const response = await api.get<{
        items: Array<{
          id: number;
          type: string;
          provider: string;
          name: string;
          enabled: boolean;
          configuration: Record<string, unknown>;
        }>;
      }>("/v1/integrations");
      return response.data.items
        .filter((item) => item.type === "CONNECTOR")
        .map((item) => ({
          id: item.id,
          type: item.type,
          title: item.name,
          status: item.enabled ? "ACTIVE" : "DRAFT",
          details: {
            provider: item.provider,
            ...item.configuration,
          } as Record<string, unknown>,
        }));
    },
  });
  const finance = useQuery({
    queryKey: ["decision-finance"],
    enabled: isFinancial,
    queryFn: async () =>
      (await api.get<Item[]>("/executive-governance/records")).data.filter(
        (item) => item.type === "FINANCIAL_SCENARIO",
      ),
  });
  const create = useMutation({
    mutationFn: async (details: Record<string, unknown>) => {
      if (isFinancial) {
        return (
          await api.post<Item>("/executive-governance/records", {
            type: section,
            title: form.title,
            ownerId: user?.id,
            status: "DRAFT",
            details,
          })
        ).data;
      }
      if (isConnector) {
        return (
          await api.post<{ secret: string | null }>("/v1/integrations", {
            type: "CONNECTOR",
            provider: details.provider,
            name: form.title,
            enabled: true,
            configuration: details,
          })
        ).data;
      }
      return (
        await api.post<Item>("/operations/records", {
          type: section,
          title: form.title,
          ownerId: user?.id,
          status: "ACTIVE",
          dueAt: form.dueAt || null,
          details,
        })
      ).data;
    },
    onSuccess: async (data) => {
      await client.invalidateQueries({ queryKey: ["decision-records"] });
      await client.invalidateQueries({ queryKey: ["decision-finance"] });
      await client.invalidateQueries({ queryKey: ["decision-connectors"] });
      setCreatedSecret("secret" in data ? (data.secret ?? null) : null);
      setForm({
        title: "",
        dueAt: "",
        details: JSON.stringify(defaults[section], null, 2),
      });
      setOpen(false);
    },
  });
  const runReport = useMutation({
    mutationFn: async (id: number) =>
      (await api.post<Item>(`/decision/reports/${id}/run`)).data,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["decision-records"] });
    },
  });
  const previewReport = useMutation({
    mutationFn: async (id: number) =>
      (
        await api.get<Record<string, unknown>>(
          `/decision/reports/${id}/preview`,
        )
      ).data,
    onSuccess: setReportPreview,
  });
  const snapshotView = useMutation({
    mutationFn: async (id: number) =>
      (await api.get<Record<string, unknown>>(`/decision/views/${id}/snapshot`))
        .data,
    onSuccess: setSimulation,
  });
  const downloadReport = useMutation({
    mutationFn: async ({
      id,
      format,
    }: {
      id: number;
      format: "json" | "pdf";
    }) => {
      const response = await api.get<Blob>(
        `/decision/reports/${id}/export?format=${format}`,
        { responseType: "blob" },
      );
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `riskpilot-report-${id}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const approveFinance = useMutation({
    mutationFn: (item: Item) =>
      api.put(`/executive-governance/records/${item.id}`, {
        status: "APPROVED",
        details: {
          ...item.details,
          modelVersion: item.details.modelVersion || "1.0",
          financeApproval: {
            approved: true,
            approvedAt: new Date().toISOString(),
            approvedBy: user?.email,
          },
        },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["decision-finance"] }),
  });
  const simulate = useMutation({
    mutationFn: async (id: number) =>
      (
        await api.post<Record<string, unknown>>(
          `/decision/financial-scenarios/${id}/simulate`,
        )
      ).data,
    onSuccess: (data) => setSimulation(data),
  });
  const reconcile = useMutation({
    mutationFn: async (id: number) =>
      (
        await api.post<Record<string, unknown>>(
          `/decision/connectors/${id}/reconcile`,
          {
            dryRun: true,
            idempotencyKey: crypto.randomUUID(),
            items: [],
          },
        )
      ).data,
    onSuccess: (data) => setSimulation(data),
  });
  const transitionProject = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.post(`/decision/projects/${id}/transition`, {
        status,
        comment: "Transition validée depuis l’espace de décision",
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["decision-records"] }),
  });
  const approveReport = useMutation({
    mutationFn: (item: Item) =>
      api.put(`/operations/records/${item.id}`, {
        details: {
          ...item.details,
          approved: true,
          approvedAt: new Date().toISOString(),
          approvedBy: user?.email,
        },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["decision-records"] }),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      const details = JSON.parse(form.details) as Record<string, unknown>;
      setError(null);
      create.mutate(details);
    } catch {
      setError("La configuration JSON n’est pas valide.");
    }
  };
  const items = isFinancial
    ? finance.data
    : isConnector
      ? connectors.data
      : records.data;
  const operationError = [
    create.error,
    runReport.error,
    downloadReport.error,
    approveFinance.error,
    simulate.error,
    reconcile.error,
    transitionProject.error,
    approveReport.error,
    previewReport.error,
    snapshotView.error,
  ].find(Boolean);
  const resetFeedback = () => {
    create.reset();
    runReport.reset();
    downloadReport.reset();
    approveFinance.reset();
    simulate.reset();
    reconcile.reset();
    transitionProject.reset();
    approveReport.reset();
    previewReport.reset();
    snapshotView.reset();
  };

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" fontWeight={800}>
          Pilotage et décisions
        </Typography>
        <Typography color="text.secondary">
          Un espace simple pour préparer, valider et tracer les décisions GRC.
        </Typography>
      </div>
      <Card>
        <Tabs
          value={section}
          onChange={(_, value: Section) => {
            resetFeedback();
            setSection(value);
            setOpen(false);
            setError(null);
            setCreatedSecret(null);
            setSimulation(null);
            setReportPreview(null);
            setForm({
              title: "",
              dueAt: "",
              details: JSON.stringify(defaults[value], null, 2),
            });
          }}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Pilotage et décisions"
        >
          {sections.map((item) => (
            <Tab key={item.type} value={item.type} label={item.label} />
          ))}
        </Tabs>
      </Card>
      <Alert severity="info">{selectedSection.description}</Alert>
      {createdSecret && (
        <Alert severity="warning">
          Copiez ce secret maintenant, il ne sera plus affiché :{" "}
          <strong>{createdSecret}</strong>
        </Alert>
      )}
      {(records.isError ||
        finance.isError ||
        connectors.isError ||
        portfolio.isError ||
        create.isError ||
        runReport.isError ||
        downloadReport.isError ||
        approveFinance.isError ||
        simulate.isError ||
        reconcile.isError ||
        transitionProject.isError ||
        approveReport.isError ||
        previewReport.isError ||
        snapshotView.isError ||
        error) && (
        <Alert severity="error">{error ?? mutationError(operationError)}</Alert>
      )}
      {runReport.data && (
        <Alert
          severity={runReport.data.status === "COMPLETED" ? "success" : "info"}
          action={
            runReport.data.status === "COMPLETED" ? (
              <Stack direction="row" spacing={1}>
                <Button
                  color="inherit"
                  size="small"
                  aria-label="Télécharger JSON"
                  startIcon={<DownloadOutlined />}
                  disabled={downloadReport.isPending}
                  onClick={() =>
                    downloadReport.mutate({
                      id: runReport.data.id,
                      format: "json",
                    })
                  }
                >
                  Télécharger JSON
                </Button>
                <Button
                  color="inherit"
                  size="small"
                  startIcon={<DownloadOutlined />}
                  disabled={downloadReport.isPending}
                  onClick={() =>
                    downloadReport.mutate({
                      id: runReport.data.id,
                      format: "pdf",
                    })
                  }
                >
                  Télécharger PDF
                </Button>
              </Stack>
            ) : undefined
          }
        >
          {runReport.data.status === "COMPLETED"
            ? "Rapport généré"
            : "Rapport placé en file de génération"}{" "}
          : {runReport.data.title}
        </Alert>
      )}
      {(records.isLoading ||
        finance.isLoading ||
        connectors.isLoading ||
        portfolio.isLoading) && (
        <Stack alignItems="center" py={4}>
          <CircularProgress aria-label="Chargement de l’espace décision" />
        </Stack>
      )}
      {section === "TPRM_PROGRAM" && portfolio.data && (
        <Stack spacing={2}>
          <Alert severity="info">
            {portfolio.data.summary.total} tiers · cyberscore moyen{" "}
            {portfolio.data.summary.averageCyberScore}% ·{" "}
            {portfolio.data.summary.critical} critiques
          </Alert>
          {portfolio.data.items.map((item) => (
            <Card key={item.id}>
              <CardContent>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  gap={1}
                >
                  <div>
                    <Typography fontWeight={750}>{item.name}</Typography>
                    <Typography variant="body2">
                      Segment {item.segment} · score {item.cyberScore}%
                    </Typography>
                  </div>
                  <Stack direction="row" gap={1} flexWrap="wrap">
                    <Chip
                      label={
                        criticalityLabels[item.criticality] ?? item.criticality
                      }
                    />
                    {item.alerts.map((alert) => (
                      <Chip
                        key={alert}
                        color="warning"
                        label={alertLabels[alert] ?? alert}
                      />
                    ))}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
      {canCreate && (
        <Button
          variant="contained"
          startIcon={<AddOutlined />}
          sx={{ alignSelf: "flex-start" }}
          onClick={() => {
            create.reset();
            setError(null);
            setOpen(true);
          }}
        >
          {selectedSection.createLabel}
        </Button>
      )}
      {!records.isLoading &&
        !finance.isLoading &&
        !connectors.isLoading &&
        items?.length === 0 && (
          <Alert severity="info">Aucun élément pour cette rubrique.</Alert>
        )}
      <Stack spacing={2}>
        {items?.map((item) => (
          <Card key={item.id}>
            <CardContent>
              <Stack spacing={1}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  alignItems={{ sm: "center" }}
                  gap={1}
                >
                  <Typography fontWeight={750}>{item.title}</Typography>
                  <Chip label={statusLabels[item.status] ?? item.status} />
                </Stack>
                <RecordDetails
                  details={visibleDetails(section, item.details)}
                />
                {section === "SAVED_VIEW" && (
                  <Button
                    startIcon={<VisibilityOutlined />}
                    disabled={snapshotView.isPending}
                    onClick={() => snapshotView.mutate(item.id)}
                  >
                    Afficher la vue
                  </Button>
                )}
                {section === "REPORT_TEMPLATE" && (
                  <Button
                    startIcon={<VisibilityOutlined />}
                    disabled={previewReport.isPending}
                    onClick={() => previewReport.mutate(item.id)}
                  >
                    Aperçu métier
                  </Button>
                )}
                {section === "REPORT_TEMPLATE" &&
                  item.details.approved !== true &&
                  isAdmin && (
                    <Button onClick={() => approveReport.mutate(item)}>
                      Approuver le modèle de rapport
                    </Button>
                  )}
                {section === "REPORT_TEMPLATE" &&
                  item.status === "ACTIVE" &&
                  item.details.approved === true &&
                  canContribute && (
                    <Button
                      aria-label="Générer le rapport"
                      startIcon={<PlayArrowOutlined />}
                      disabled={runReport.isPending}
                      onClick={() => runReport.mutate(item.id)}
                    >
                      {runReport.isPending
                        ? "Génération du rapport…"
                        : "Générer le rapport"}
                    </Button>
                  )}
                {section === "FINANCIAL_SCENARIO" &&
                  item.status !== "APPROVED" &&
                  isAdmin && (
                    <Button onClick={() => approveFinance.mutate(item)}>
                      Approuver le modèle financier
                    </Button>
                  )}
                {section === "CONNECTOR_SYNC" &&
                  item.status === "ACTIVE" &&
                  isAdmin && (
                    <Button onClick={() => reconcile.mutate(item.id)}>
                      Tester le rapprochement
                    </Button>
                  )}
                {section === "SECURITY_PROJECT" &&
                  item.status === "ACTIVE" &&
                  canContribute && (
                    <Button
                      onClick={() =>
                        transitionProject.mutate({
                          id: item.id,
                          status: "IN_PROGRESS",
                        })
                      }
                    >
                      Démarrer la revue sécurité
                    </Button>
                  )}
                {section === "SECURITY_PROJECT" &&
                  ["IN_PROGRESS", "AT_RISK"].includes(item.status) &&
                  canContribute && (
                    <Button
                      onClick={() =>
                        transitionProject.mutate({
                          id: item.id,
                          status: "COMPLETED",
                        })
                      }
                    >
                      Décider la mise en production
                    </Button>
                  )}
                {section === "FINANCIAL_SCENARIO" &&
                  item.status === "APPROVED" && (
                    <Button
                      startIcon={<PlayArrowOutlined />}
                      onClick={() => simulate.mutate(item.id)}
                    >
                      Lancer la simulation
                    </Button>
                  )}
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
      {simulation && (
        <Card>
          <CardContent>
            <Typography fontWeight={750}>Résultat</Typography>
            <RecordDetails details={simulation} />
          </CardContent>
        </Card>
      )}
      {reportPreview && (
        <Card>
          <CardContent>
            <Typography fontWeight={750}>Aperçu du rapport</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Aperçu tenant-scoped sans création d’une version officielle.
            </Typography>
            <RecordDetails details={reportPreview} />
          </CardContent>
        </Card>
      )}
      <Dialog
        open={canCreate && open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <form onSubmit={submit}>
          <DialogTitle>Créer — {selectedSection.label}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                required
                label="Titre"
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
              />
              {section === "SECURITY_PROJECT" && (
                <TextField
                  type="date"
                  label="Échéance"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.dueAt}
                  onChange={(event) =>
                    setForm({ ...form, dueAt: event.target.value })
                  }
                />
              )}
              {"version" in parsedDetails && (
                <TextField
                  required
                  label="Version"
                  value={String(parsedDetails.version ?? "")}
                  onChange={(event) => setDetail("version", event.target.value)}
                />
              )}
              {section === "SECURITY_PROJECT" && (
                <>
                  <TextField
                    select
                    label="Criticité"
                    value={String(parsedDetails.criticality ?? "MEDIUM")}
                    onChange={(event) =>
                      setDetail("criticality", event.target.value)
                    }
                  >
                    <MenuItem value="LOW">Faible</MenuItem>
                    <MenuItem value="MEDIUM">Modérée</MenuItem>
                    <MenuItem value="HIGH">Élevée</MenuItem>
                    <MenuItem value="CRITICAL">Critique</MenuItem>
                  </TextField>
                  <TextField
                    required
                    label="Jalon de validation"
                    helperText="Exemple : revue d’architecture validée"
                    value={String(
                      ((parsedDetails.milestones as string[]) ?? [])[0] ?? "",
                    )}
                    onChange={(event) =>
                      setDetail(
                        "milestones",
                        event.target.value.trim() ? [event.target.value] : [],
                      )
                    }
                  />
                  <TextField
                    required
                    multiline
                    minRows={2}
                    label="Avis sécurité"
                    helperText="Résumez les risques résiduels et conditions éventuelles."
                    value={String(parsedDetails.securityOpinion ?? "")}
                    onChange={(event) =>
                      setDetail("securityOpinion", event.target.value)
                    }
                  />
                  <TextField
                    required
                    select
                    label="Décision de mise en production"
                    value={String(parsedDetails.productionDecision ?? "")}
                    onChange={(event) =>
                      setDetail("productionDecision", event.target.value)
                    }
                  >
                    <MenuItem value="GO">Autoriser</MenuItem>
                    <MenuItem value="GO_WITH_CONDITIONS">
                      Autoriser sous conditions
                    </MenuItem>
                    <MenuItem value="NO_GO">Refuser</MenuItem>
                  </TextField>
                </>
              )}
              {section === "FINANCIAL_SCENARIO" && (
                <>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                    <TextField
                      required
                      fullWidth
                      type="number"
                      label="Incidents/an — minimum"
                      inputProps={{ min: 0, step: 0.1 }}
                      value={Number(parsedDetails.frequencyMin ?? 0)}
                      onChange={(event) =>
                        setDetail("frequencyMin", Number(event.target.value))
                      }
                    />
                    <TextField
                      required
                      fullWidth
                      type="number"
                      label="Incidents/an — maximum"
                      inputProps={{ min: 0, step: 0.1 }}
                      value={Number(parsedDetails.frequencyMax ?? 0)}
                      onChange={(event) =>
                        setDetail("frequencyMax", Number(event.target.value))
                      }
                    />
                  </Stack>
                  <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                    {[
                      ["lossMin", "Perte minimale"],
                      ["lossMostLikely", "Perte probable"],
                      ["lossMax", "Perte maximale"],
                    ].map(([key, label]) => (
                      <TextField
                        key={key}
                        required
                        fullWidth
                        type="number"
                        label={label}
                        inputProps={{ min: 0, step: 1000 }}
                        value={Number(parsedDetails[key] ?? 0)}
                        onChange={(event) =>
                          setDetail(key, Number(event.target.value))
                        }
                      />
                    ))}
                  </Stack>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                    <TextField
                      fullWidth
                      type="number"
                      label="Pertes indirectes (%)"
                      inputProps={{ min: 0, max: 500, step: 1 }}
                      value={Math.round(
                        Number(parsedDetails.indirectLossFactor ?? 0) * 100,
                      )}
                      onChange={(event) =>
                        setDetail(
                          "indirectLossFactor",
                          Number(event.target.value) / 100,
                        )
                      }
                    />
                    <TextField
                      select
                      fullWidth
                      label="Devise"
                      value={String(parsedDetails.currency ?? "EUR")}
                      onChange={(event) =>
                        setDetail("currency", event.target.value)
                      }
                    >
                      <MenuItem value="EUR">EUR</MenuItem>
                      <MenuItem value="USD">USD</MenuItem>
                      <MenuItem value="GBP">GBP</MenuItem>
                    </TextField>
                  </Stack>
                </>
              )}
              {section === "SAVED_VIEW" && (
                <>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={parsedDetails.shared === true}
                        onChange={(event) =>
                          setDetail("shared", event.target.checked)
                        }
                      />
                    }
                    label="Partager avec l’organisation"
                  />
                  <TextField
                    select
                    label="Regrouper par"
                    value={String(parsedDetails.groupBy ?? "")}
                    onChange={(event) =>
                      setDetail("groupBy", event.target.value || null)
                    }
                  >
                    <MenuItem value="">Aucun regroupement</MenuItem>
                    <MenuItem value="riskOwner">
                      Propriétaire du risque
                    </MenuItem>
                    <MenuItem value="status">Statut</MenuItem>
                    <MenuItem value="priority">Priorité</MenuItem>
                  </TextField>
                </>
              )}
              {"reportType" in parsedDetails && (
                <TextField
                  select
                  label="Type de rapport"
                  value={String(parsedDetails.reportType)}
                  onChange={(event) =>
                    setDetail("reportType", event.target.value)
                  }
                >
                  {[
                    "MANAGEMENT_COMMITTEE",
                    "ISMS_REVIEW",
                    "COMPLIANCE",
                    "RISK_ANALYSIS",
                    "TREATMENT_PLAN",
                    "THIRD_PARTY",
                  ].map((value) => (
                    <MenuItem key={value} value={value}>
                      {value}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              {section === "REPORT_TEMPLATE" &&
                (() => {
                  const blocks =
                    (parsedDetails.blocks as string[] | undefined) ?? [];
                  const period = (parsedDetails.period as
                    Record<string, unknown> | undefined) ?? {
                    mode: "ALL_TIME",
                  };
                  const moveBlock = (index: number, offset: number) => {
                    const next = [...blocks];
                    const target = index + offset;
                    if (target < 0 || target >= next.length) return;
                    [next[index], next[target]] = [next[target], next[index]];
                    setDetail("blocks", next);
                  };
                  const updatePeriod = (key: string, value: unknown) =>
                    setDetail("period", { ...period, [key]: value });
                  return (
                    <Stack spacing={2}>
                      <Typography fontWeight={700}>
                        Blocs et ordre d’affichage
                      </Typography>
                      {(["risks", "actions", "compliance"] as const).map(
                        (block) => {
                          const index = blocks.indexOf(block);
                          return (
                            <Stack
                              key={block}
                              direction="row"
                              spacing={1}
                              alignItems="center"
                            >
                              <Button
                                variant={index >= 0 ? "contained" : "outlined"}
                                onClick={() =>
                                  setDetail(
                                    "blocks",
                                    index >= 0
                                      ? blocks.filter((item) => item !== block)
                                      : [...blocks, block],
                                  )
                                }
                              >
                                {block}
                              </Button>
                              {index >= 0 && (
                                <>
                                  <Button
                                    aria-label={`Monter ${block}`}
                                    disabled={index === 0}
                                    onClick={() => moveBlock(index, -1)}
                                  >
                                    <ArrowUpwardOutlined />
                                  </Button>
                                  <Button
                                    aria-label={`Descendre ${block}`}
                                    disabled={index === blocks.length - 1}
                                    onClick={() => moveBlock(index, 1)}
                                  >
                                    <ArrowDownwardOutlined />
                                  </Button>
                                </>
                              )}
                            </Stack>
                          );
                        },
                      )}
                      <TextField
                        select
                        label="Période"
                        value={String(period.mode ?? "ALL_TIME")}
                        onChange={(event) =>
                          updatePeriod("mode", event.target.value)
                        }
                      >
                        <MenuItem value="ALL_TIME">Toutes les données</MenuItem>
                        <MenuItem value="CALENDAR_YEAR">Année civile</MenuItem>
                        <MenuItem value="ROLLING_MONTHS">
                          Mois glissants
                        </MenuItem>
                        <MenuItem value="CUSTOM">
                          Période personnalisée
                        </MenuItem>
                      </TextField>
                      {period.mode === "ROLLING_MONTHS" && (
                        <TextField
                          type="number"
                          label="Nombre de mois"
                          inputProps={{ min: 1, max: 120 }}
                          value={Number(period.months ?? 12)}
                          onChange={(event) =>
                            updatePeriod("months", Number(event.target.value))
                          }
                        />
                      )}
                      {period.mode === "CUSTOM" && (
                        <Stack
                          direction={{ xs: "column", sm: "row" }}
                          spacing={2}
                        >
                          <TextField
                            fullWidth
                            type="date"
                            label="Du"
                            slotProps={{ inputLabel: { shrink: true } }}
                            value={String(period.from ?? "")}
                            onChange={(event) =>
                              updatePeriod("from", event.target.value)
                            }
                          />
                          <TextField
                            fullWidth
                            type="date"
                            label="Au"
                            slotProps={{ inputLabel: { shrink: true } }}
                            value={String(period.until ?? "")}
                            onChange={(event) =>
                              updatePeriod("until", event.target.value)
                            }
                          />
                        </Stack>
                      )}
                      <TextField
                        select
                        label="Classification"
                        value={String(
                          parsedDetails.classification ?? "CONFIDENTIAL",
                        )}
                        onChange={(event) =>
                          setDetail("classification", event.target.value)
                        }
                      >
                        {[
                          "PUBLIC",
                          "INTERNAL",
                          "CONFIDENTIAL",
                          "RESTRICTED",
                        ].map((value) => (
                          <MenuItem key={value} value={value}>
                            {value}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Stack>
                  );
                })()}
              {section === "CONNECTOR_SYNC" && (
                <>
                  <TextField
                    select
                    label="Fournisseur"
                    value={String(parsedDetails.provider)}
                    onChange={(event) =>
                      setDetail("provider", event.target.value)
                    }
                  >
                    <MenuItem value="JIRA">Jira</MenuItem>
                    <MenuItem value="SERVICENOW">ServiceNow</MenuItem>
                  </TextField>
                  <TextField
                    required
                    type="url"
                    label="URL du service"
                    helperText="Une adresse HTTPS est obligatoire."
                    value={String(parsedDetails.baseUrl ?? "")}
                    onChange={(event) =>
                      setDetail("baseUrl", event.target.value)
                    }
                  />
                  <TextField
                    select
                    label="Sens de synchronisation"
                    value={String(parsedDetails.direction ?? "BIDIRECTIONAL")}
                    onChange={(event) =>
                      setDetail("direction", event.target.value)
                    }
                  >
                    <MenuItem value="IMPORT">Vers RiskPilot</MenuItem>
                    <MenuItem value="EXPORT">Depuis RiskPilot</MenuItem>
                    <MenuItem value="BIDIRECTIONAL">Bidirectionnel</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="En cas de conflit"
                    value={String(parsedDetails.conflictStrategy ?? "MANUAL")}
                    onChange={(event) =>
                      setDetail("conflictStrategy", event.target.value)
                    }
                  >
                    <MenuItem value="MANUAL">Décision manuelle</MenuItem>
                    <MenuItem value="SOURCE_WINS">
                      Le fournisseur est prioritaire
                    </MenuItem>
                    <MenuItem value="RISKPILOT_WINS">
                      RiskPilot est prioritaire
                    </MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Référence pour le statut"
                    value={String(
                      (parsedDetails.fieldOwnership as Record<string, unknown>)
                        ?.status ?? "RISKPILOT",
                    )}
                    onChange={(event) =>
                      setDetail("fieldOwnership", {
                        ...((parsedDetails.fieldOwnership as Record<
                          string,
                          unknown
                        >) ?? {}),
                        status: event.target.value,
                      })
                    }
                  >
                    <MenuItem value="RISKPILOT">RiskPilot</MenuItem>
                    <MenuItem value="SOURCE">Le fournisseur</MenuItem>
                  </TextField>
                </>
              )}
              {section === "TPRM_PROGRAM" &&
                (() => {
                  const months = (parsedDetails.reassessmentMonths as
                    Record<string, unknown> | undefined) ?? {
                    LIGHT: 24,
                    STANDARD: 12,
                    DEEP: 6,
                  };
                  return (
                    <Stack spacing={2}>
                      <Typography fontWeight={700}>
                        Fréquence des réévaluations
                      </Typography>
                      <Stack
                        direction={{ xs: "column", md: "row" }}
                        spacing={2}
                      >
                        {[
                          ["LIGHT", "Tiers standard"],
                          ["STANDARD", "Tiers important"],
                          ["DEEP", "Tiers critique"],
                        ].map(([key, label]) => (
                          <TextField
                            key={key}
                            required
                            fullWidth
                            type="number"
                            label={`${label} (mois)`}
                            inputProps={{ min: 1, max: 60 }}
                            value={Number(months[key] ?? 12)}
                            onChange={(event) =>
                              setDetail("reassessmentMonths", {
                                ...months,
                                [key]: Number(event.target.value),
                              })
                            }
                          />
                        ))}
                      </Stack>
                    </Stack>
                  );
                })()}
              {"decisionText" in parsedDetails && (
                <TextField
                  multiline
                  minRows={3}
                  label="Texte de décision"
                  value={String(parsedDetails.decisionText ?? "")}
                  onChange={(event) =>
                    setDetail("decisionText", event.target.value)
                  }
                />
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Annuler</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={create.isPending}
            >
              Créer
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Stack>
  );
}
