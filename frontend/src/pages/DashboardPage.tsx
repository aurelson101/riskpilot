import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { DownloadOutlined, PrintOutlined } from "@mui/icons-material";
import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { HomePanel, type HomeContext } from "../components/HomePanel";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { api } from "../api/client";
import { OnboardingPanel } from "../components/OnboardingPanel";
import { downloadApiFile } from "../api/download";
import type { Dashboard, RiskLevel } from "../api/types";
import { useInterfaceLocale } from "../i18n/InterfaceLocaleContext";
import { enumLabel } from "../i18n/enumLabel";

const levelColors: Record<RiskLevel, string> = {
  LOW: "#43a047",
  MODERATE: "#fbc02d",
  HIGH: "#fb8c00",
  CRITICAL: "#e53935",
};
const levelLabels: Record<RiskLevel, string> = {
  LOW: "Faible",
  MODERATE: "Modéré",
  HIGH: "Élevé",
  CRITICAL: "Critique",
};

export function DashboardPage() {
  const locale = useInterfaceLocale();
  const home = useOutletContext<HomeContext | null>();
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: async ({ signal }) =>
      (await api.get<Dashboard>("/dashboard", { signal })).data,
    staleTime: 30_000,
  });
  if (query.isLoading)
    return <CircularProgress aria-label="Chargement de la page" />;
  if (query.isError || !query.data)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => void query.refetch()}>Réessayer</Button>}
      >
        Impossible de charger le tableau de bord.
      </Alert>
    );
  const data = query.data;
  const cards = [
    ["Risques totaux", data.summary.totalRisks, "primary.main"],
    ["Risques critiques", data.summary.criticalRisks, "error.main"],
    ["Risques élevés", data.summary.highRisks, "warning.main"],
    ["Actions en retard", data.summary.overdueActions, "error.dark"],
    ["Échéances à 30 jours", data.summary.dueActions, "secondary.main"],
    ["Conformité globale", `${data.summary.globalCompliance}%`, "success.main"],
  ];
  const pieData = (
    Object.entries(data.riskLevels) as Array<[RiskLevel, number]>
  ).map(([name, value]) => ({ name: levelLabels[name], value, level: name }));
  const download = async (
    resource: "risks" | "actions" | "workbook",
    format: "csv" | "xlsx" | "pdf",
  ) => {
    const key = `${resource}-${format}`;
    setExporting(key);
    setExportError(false);
    try {
      await downloadApiFile(
        `/exports/${resource}.${format}`,
        `${resource}.${format}`,
      );
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  };
  const today = home && <HomePanel {...home} summary={data.summary} />;
  if (home?.simple) return today;
  return (
    <Stack spacing={3}>
      {today}
      <OnboardingPanel />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        gap={2}
      >
        <Stack>
          <Typography variant="h4" fontWeight={750}>
            Tableau de bord
          </Typography>
          <Typography color="text.secondary">
            Vue consolidée des risques, actions et conformité
          </Typography>
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <Button
            component={Link}
            to="/reports/executive"
            variant="contained"
            startIcon={<PrintOutlined />}
          >
            Rapport PDF
          </Button>
          <Button
            variant="contained"
            color="success"
            startIcon={<DownloadOutlined />}
            disabled={exporting !== null}
            onClick={() => void download("risks", "xlsx")}
          >
            {exporting === "risks-xlsx" ? "Export…" : "Risques Excel"}
          </Button>
          <Button
            variant="contained"
            color="success"
            startIcon={<DownloadOutlined />}
            disabled={exporting !== null}
            onClick={() => void download("actions", "xlsx")}
          >
            {exporting === "actions-xlsx" ? "Export…" : "Actions Excel"}
          </Button>
          <Button
            variant="outlined"
            color="success"
            startIcon={<DownloadOutlined />}
            disabled={exporting !== null}
            onClick={() => void download("workbook", "xlsx")}
          >
            {exporting === "workbook-xlsx" ? "Export…" : "Classeur Excel"}
          </Button>
        </Stack>
      </Stack>
      <Card variant="outlined" sx={{ bgcolor: "action.hover" }}>
        <CardContent>
          <Stack
            direction={{ xs: "column", md: "row" }}
            alignItems={{ md: "center" }}
            justifyContent="space-between"
            gap={2}
          >
            <Box>
              <Typography fontWeight={750}>Exports détaillés</Typography>
              <Typography variant="body2" color="text.secondary">
                Excel propose un classeur mis en forme, filtrable et prêt à
                présenter. CSV conserve un format brut interopérable. PDF crée
                un dossier complet et paginé.
              </Typography>
            </Box>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              flexWrap="wrap"
              useFlexGap
            >
              <Button
                disabled={exporting !== null}
                onClick={() => void download("risks", "csv")}
              >
                Risques CSV
              </Button>
              <Button
                disabled={exporting !== null}
                onClick={() => void download("actions", "csv")}
              >
                Actions CSV
              </Button>
              <Button
                disabled={exporting !== null}
                onClick={() => void download("risks", "pdf")}
              >
                Risques PDF
              </Button>
              <Button
                disabled={exporting !== null}
                onClick={() => void download("actions", "pdf")}
              >
                Actions PDF
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
      {exportError && (
        <Alert severity="error">
          L’export n’a pas pu être généré. Réessayez ou contactez un
          administrateur.
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            lg: "repeat(6, 1fr)",
          },
          gap: 2,
        }}
      >
        {cards.map(([label, value, color]) => (
          <Card key={String(label)} variant="outlined">
            <CardContent>
              <Box
                sx={{
                  width: 34,
                  height: 5,
                  bgcolor: color,
                  borderRadius: 2,
                  mb: 1.5,
                }}
              />
              <Typography variant="caption" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="h4" fontWeight={800}>
                {value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "1fr 1.4fr" },
          gap: 2,
        }}
      >
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={700}>
              Répartition des risques
            </Typography>
            <Box sx={{ height: 300 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={100}
                    paddingAngle={2}
                  >
                    {pieData.map((item) => (
                      <Cell key={item.level} fill={levelColors[item.level]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          </CardContent>
        </Card>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={700} mb={2}>
              Top 10 des risques
            </Typography>
            <Stack spacing={1.3}>
              {data.topRisks.length === 0 ? (
                <Typography color="text.secondary">
                  Aucun risque évalué.
                </Typography>
              ) : (
                data.topRisks.map((risk) => (
                  <Stack
                    key={risk.id}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Button
                      component={Link}
                      to={`/risks?focus=${risk.id}`}
                      sx={{
                        textAlign: "left",
                        justifyContent: "flex-start",
                        minWidth: 0,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {risk.title}
                    </Button>
                    <Chip
                      size="small"
                      label={risk.score}
                      color={
                        risk.level === "CRITICAL"
                          ? "error"
                          : risk.level === "HIGH"
                            ? "warning"
                            : "default"
                      }
                    />
                  </Stack>
                ))
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" },
          gap: 2,
        }}
      >
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={700} mb={2}>
              Actions à échéance
            </Typography>
            <Stack spacing={1.5}>
              {data.dueActions.length === 0 ? (
                <Typography color="text.secondary">
                  Aucune échéance dans les 30 jours.
                </Typography>
              ) : (
                data.dueActions.map((action) => (
                  <Stack
                    key={action.id}
                    direction="row"
                    justifyContent="space-between"
                  >
                    <Stack>
                      <Button
                        component={Link}
                        to={`/actions?focus=${action.id}`}
                        sx={{
                          textAlign: "left",
                          justifyContent: "flex-start",
                          minWidth: 0,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {action.title}
                      </Button>
                      <Typography variant="caption">
                        {new Date(
                          `${action.dueDate}T00:00:00`,
                        ).toLocaleDateString(locale)}
                      </Typography>
                    </Stack>
                    <Chip
                      size="small"
                      label={enumLabel(action.priority)}
                      color={action.status === "OVERDUE" ? "error" : "warning"}
                    />
                  </Stack>
                ))
              )}
            </Stack>
          </CardContent>
        </Card>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" fontWeight={700} mb={2}>
              Conformité par référentiel
            </Typography>
            <Stack spacing={2}>
              {Object.keys(data.complianceByFramework).length === 0 ? (
                <Typography color="text.secondary">
                  Aucune évaluation disponible.
                </Typography>
              ) : (
                Object.entries(data.complianceByFramework).map(
                  ([framework, score]) => (
                    <Stack key={framework}>
                      <Stack direction="row" justifyContent="space-between">
                        <Typography>{framework}</Typography>
                        <Typography fontWeight={700}>{score}%</Typography>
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
                )
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
}
