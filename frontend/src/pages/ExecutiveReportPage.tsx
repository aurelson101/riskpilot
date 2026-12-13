import { useMutation, useQuery } from "@tanstack/react-query";
import { DownloadOutlined } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { api } from "../api/client";
import { downloadApiFile } from "../api/download";
import type { ActionPlan, Dashboard, RiskLevel } from "../api/types";
import { useAuth } from "../auth/useAuth";
import { useInterfaceLocale } from "../i18n/InterfaceLocaleContext";
import { enumLabel } from "../i18n/enumLabel";

const riskColors: Record<RiskLevel, string> = {
  LOW: "#43a047",
  MODERATE: "#fbc02d",
  HIGH: "#fb8c00",
  CRITICAL: "#e53935",
};
const riskLabels: Record<RiskLevel, string> = {
  LOW: "Faible",
  MODERATE: "Modéré",
  HIGH: "Élevé",
  CRITICAL: "Critique",
};
const actionColors = [
  "#1976d2",
  "#7e57c2",
  "#fb8c00",
  "#e53935",
  "#43a047",
  "#78909c",
];
const actionLabels: Record<string, string> = {
  OPEN: "Ouvert",
  PLANNED: "Planifié",
  IN_PROGRESS: "En cours",
  BLOCKED: "Bloqué",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
  OVERDUE: "En retard",
};

function ChartCard({
  title,
  data,
  colors,
}: {
  title: string;
  data: Array<{ name: string; value: number }>;
  colors: string[];
}) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h6" fontWeight={750}>
          {title}
        </Typography>
        <Box sx={{ height: 300 }}>
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={58}
                outerRadius={100}
                paddingAngle={2}
                label={({ value }) => (value > 0 ? String(value) : "")}
              >
                {data.map((item, index) => (
                  <Cell key={item.name} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Box>
      </CardContent>
    </Card>
  );
}

type Scenario = { lossMostLikely?: number | string; currency?: string };

function lossRanges(scenarios: Scenario[]) {
  const ranges = new Map<string, { min: number; max: number; count: number }>();
  let excluded = 0;
  for (const scenario of scenarios) {
    const currency =
      typeof scenario.currency === "string"
        ? scenario.currency.trim().toUpperCase()
        : "";
    const raw = scenario.lossMostLikely;
    const amount =
      typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw.trim())
        ? Number(raw)
        : raw;
    if (
      !/^[A-Z]{3}$/.test(currency) ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      excluded++;
      continue;
    }
    const range = ranges.get(currency) ?? {
      min: amount,
      max: amount,
      count: 0,
    };
    range.min = Math.min(range.min, amount);
    range.max = Math.max(range.max, amount);
    range.count++;
    ranges.set(currency, range);
  }
  return { ranges, excluded };
}

function CompletedActions({ locale }: { locale: string }) {
  const actions = useQuery({
    queryKey: ["actions"],
    queryFn: async () => (await api.get<ActionPlan[]>("/actions")).data,
  });
  const english = locale === "en";
  if (actions.isError)
    return (
      <Alert severity="warning">
        {english
          ? "Action history unavailable."
          : "Historique des actions indisponible."}
      </Alert>
    );
  if (!actions.data) return <LinearProgress />;
  const now = new Date();
  const completed = actions.data.filter(
    (action) => action.status === "COMPLETED",
  );
  const dated = completed.filter((action) => action.completionDate);
  const [previous, last] = [2, 1].map((offset) => {
    const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const prefix = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-`;
    return {
      month: start.toLocaleDateString(locale, {
        month: "long",
        year: "numeric",
      }),
      count: dated.filter((a) => a.completionDate?.startsWith(prefix)).length,
    };
  });
  const delta = last.count - previous.count;
  return (
    <Stack spacing={0.75}>
      <Typography fontWeight={700}>
        {english
          ? "Completed actions · full months"
          : "Actions terminées · mois complets"}
      </Typography>
      {dated.length > 0 && (
        <Typography>
          {previous.month} · {previous.count} → {last.month} · {last.count} (
          {delta > 0 ? "+" : ""}
          {delta})
        </Typography>
      )}
      {completed.length === 0 && (
        <Typography>
          {english ? "No completed actions." : "Aucune action terminée."}
        </Typography>
      )}
      {completed.length > dated.length && (
        <Typography variant="body2" color="text.secondary">
          {english
            ? "Excluded without completion date"
            : "Exclues faute de date de clôture"}{" "}
          · {completed.length - dated.length}
        </Typography>
      )}
    </Stack>
  );
}

export function ExecutiveReportPage() {
  const locale = useInterfaceLocale();
  const english = locale === "en";
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => (await api.get<Dashboard>("/dashboard")).data,
  });
  const vision = useQuery({
    queryKey: ["vision-360"],
    queryFn: async () =>
      (
        await api.get<{
          controls: { total: number; implemented: number };
          thirdParties: { total: number; critical: number };
          financialScenarios: Scenario[];
        }>("/executive-governance/vision-360")
      ).data,
  });
  const downloadPdf = useMutation({
    mutationFn: () =>
      downloadApiFile("/dashboard/export", "riskpilot-executive-report.pdf"),
  });
  if (query.isError)
    return (
      <Alert severity="error">
        {english ? "Report unavailable." : "Rapport indisponible."}
      </Alert>
    );
  if (!query.data) return <Typography>Préparation du rapport…</Typography>;
  const { ranges, excluded } = lossRanges(
    vision.data?.financialScenarios ?? [],
  );
  const data = query.data;
  const riskData = (
    Object.entries(data.riskLevels) as Array<[RiskLevel, number]>
  ).map(([level, value]) => ({ name: riskLabels[level], value }));
  const actionData = Object.entries(data.actionStatuses).map(
    ([status, value]) => ({ name: actionLabels[status] ?? status, value }),
  );
  const indicators = [
    ["Risques", data.summary.totalRisks],
    ["Critiques", data.summary.criticalRisks],
    ["Élevés", data.summary.highRisks],
    ["Actions en retard", data.summary.overdueActions],
    ["Échéances à 30 jours", data.summary.dueActions],
    ["Conformité", `${data.summary.globalCompliance}%`],
  ];
  return (
    <Stack className="executive-report" spacing={3}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", sm: "flex-start" }}
        gap={2}
      >
        <Stack>
          <Typography variant="overline" color="primary" fontWeight={800}>
            RISKpilot · Rapport exécutif
          </Typography>
          <Typography
            variant="h3"
            fontWeight={800}
            sx={{ fontSize: { xs: "2rem", sm: "3rem" } }}
          >
            {user?.organization.name}
          </Typography>
          <Typography color="text.secondary">
            Situation au{" "}
            {new Date().toLocaleDateString(locale, { dateStyle: "long" })}
          </Typography>
        </Stack>
        <Button
          className="no-print"
          variant="contained"
          startIcon={<DownloadOutlined />}
          disabled={downloadPdf.isPending}
          onClick={() => downloadPdf.mutate()}
        >
          {downloadPdf.isPending
            ? english
              ? "Preparing PDF…"
              : "Préparation du PDF…"
            : "Télécharger le rapport PDF gouverné"}
        </Button>
      </Stack>
      {downloadPdf.isError && (
        <Alert severity="error">
          {english
            ? "PDF download failed. Please try again."
            : "Échec du téléchargement du PDF. Réessayez."}
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(6, 1fr)" },
          gap: 1.5,
        }}
      >
        {indicators.map(([label, value]) => (
          <Card key={String(label)} variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="h4" fontWeight={850}>
                {value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" fontWeight={750} gutterBottom>
            Vision 360°
          </Typography>
          {vision.isError ? (
            <Alert severity="warning">
              {english ? "Overview unavailable." : "Vision 360° indisponible."}
            </Alert>
          ) : !vision.data ? (
            <LinearProgress />
          ) : (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
              <Typography>
                Contrôles : {vision.data.controls.implemented}/
                {vision.data.controls.total} déployés
              </Typography>
              <Typography>
                Tiers critiques : {vision.data.thirdParties.critical}/
                {vision.data.thirdParties.total}
              </Typography>
              <Typography>
                Scénarios financiers : {vision.data.financialScenarios.length}
              </Typography>
            </Stack>
          )}
          <Stack direction={{ xs: "column", md: "row" }} gap={3} sx={{ mt: 2 }}>
            {vision.isSuccess && vision.data.financialScenarios.length > 0 && (
              <Stack spacing={0.75}>
                <Typography fontWeight={700}>
                  {english
                    ? "Most likely losses per scenario"
                    : "Pertes probables par scénario"}
                </Typography>
                {Array.from(ranges, ([currency, range]) => {
                  const format = new Intl.NumberFormat(locale, {
                    style: "currency",
                    currency,
                    currencyDisplay: "code",
                  });
                  return (
                    <Typography key={currency}>
                      {format.format(range.min)}
                      {range.min !== range.max &&
                        ` – ${format.format(range.max)}`}{" "}
                      · {range.count} {english ? "scenario(s)" : "scénario(s)"}
                    </Typography>
                  );
                })}
                {excluded > 0 && (
                  <Typography variant="body2" color="text.secondary">
                    {english
                      ? "Excluded for missing or invalid values"
                      : "Exclus pour données manquantes ou invalides"}{" "}
                    · {excluded}
                  </Typography>
                )}
              </Stack>
            )}
            <CompletedActions locale={locale} />
          </Stack>
        </CardContent>
      </Card>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          gap: 2,
        }}
      >
        <ChartCard
          title="Répartition des risques"
          data={riskData}
          colors={Object.values(riskColors)}
        />
        <ChartCard
          title="Répartition des actions"
          data={actionData}
          colors={actionColors}
        />
      </Box>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" fontWeight={750} mb={2}>
            Risques prioritaires
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>#</TableCell>
                <TableCell>Scénario</TableCell>
                <TableCell>Statut</TableCell>
                <TableCell align="right">Score actuel</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.topRisks.map((risk, index) => (
                <TableRow key={risk.id}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>
                    <Typography fontWeight={650}>{risk.title}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={enumLabel(risk.status)} />
                  </TableCell>
                  <TableCell align="right">
                    <Chip
                      size="small"
                      color={
                        risk.score >= 17
                          ? "error"
                          : risk.score >= 10
                            ? "warning"
                            : "success"
                      }
                      label={risk.score}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1.2fr 1fr" },
          gap: 2,
        }}
      >
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={750} mb={2}>
              Actions à échéance
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Action</TableCell>
                  <TableCell>Priorité</TableCell>
                  <TableCell align="right">Échéance</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.dueActions.map((action) => (
                  <TableRow key={action.id}>
                    <TableCell>{action.title}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={enumLabel(action.priority)}
                        color={
                          action.status === "OVERDUE" ? "error" : "warning"
                        }
                      />
                    </TableCell>
                    <TableCell align="right">
                      {new Date(
                        `${action.dueDate}T00:00:00`,
                      ).toLocaleDateString(locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={750} mb={2}>
              Conformité par référentiel
            </Typography>
            <Stack spacing={2}>
              {Object.entries(data.complianceByFramework).map(
                ([framework, score]) => (
                  <Stack key={framework}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography>{framework}</Typography>
                      <Typography fontWeight={750}>{score}%</Typography>
                    </Stack>
                    <LinearProgress
                      aria-label={`Progression ${framework} : ${score}%`}
                      variant="determinate"
                      value={score}
                      color={
                        score >= 75
                          ? "success"
                          : score >= 50
                            ? "warning"
                            : "error"
                      }
                    />
                  </Stack>
                ),
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
      <Typography variant="caption" color="text.secondary">
        Document généré par RiskPilot. Les données sont limitées à
        l’organisation authentifiée.
      </Typography>
    </Stack>
  );
}
