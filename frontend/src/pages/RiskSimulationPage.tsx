import {
  CheckCircleOutline,
  ExpandLess,
  ExpandMore,
  HighlightOff,
  RestartAltOutlined,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Collapse,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client";
import { ExportMenu } from "../components/ExportMenu";
import { enumLabel } from "../i18n/enumLabel";
import {
  coverage,
  needsAttention,
  simLevelColors,
  simLevelLabels,
  simLevels,
  type SimPoint,
  type SimRisk,
  type Simulation,
} from "./riskSimulation";

const money = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

function Point({ point }: { point: SimPoint }) {
  return (
    <Chip
      size="small"
      color={simLevelColors[point.level]}
      label={`${point.score} · ${simLevelLabels[point.level]}`}
    />
  );
}

function RiskRow({
  risk,
  excluded,
  onToggle,
}: {
  risk: SimRisk;
  excluded: Set<number>;
  onToggle: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TableRow hover>
        <TableCell width={48}>
          <IconButton
            size="small"
            aria-label={`Détail des actions de ${risk.title}`}
            onClick={() => setOpen(!open)}
          >
            {open ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        </TableCell>
        <TableCell>
          <Typography fontWeight={600}>{risk.title}</Typography>
          {risk.untreatedPriority && (
            <Typography variant="caption" color="error">
              Priorité sans aucune action retenue
            </Typography>
          )}
        </TableCell>
        <TableCell>
          <Point point={risk.before} />
        </TableCell>
        <TableCell>
          <Point point={risk.after} />
        </TableCell>
        <TableCell>
          <Point point={risk.target} />
        </TableCell>
        <TableCell sx={{ minWidth: 150 }}>
          <Stack direction="row" gap={1} alignItems="center">
            {risk.reachesTarget ? (
              <CheckCircleOutline color="success" fontSize="small" />
            ) : (
              <HighlightOff color="warning" fontSize="small" />
            )}
            <LinearProgress
              variant="determinate"
              value={coverage(risk)}
              sx={{ flex: 1, height: 6, borderRadius: 3 }}
              color={risk.reachesTarget ? "success" : "warning"}
              aria-label={`Couverture de la cible : ${coverage(risk)} %`}
            />
            <Typography variant="caption">{coverage(risk)} %</Typography>
          </Stack>
          {!risk.reachesTarget && (
            <Typography variant="caption" color="text.secondary">
              {`Il manque ${risk.remainingGap} point(s)`}
            </Typography>
          )}
        </TableCell>
        <TableCell align="right">
          {risk.cost > 0 ? money.format(risk.cost) : "—"}
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell
          colSpan={7}
          sx={{ py: 0, borderBottom: open ? undefined : 0 }}
        >
          <Collapse in={open} unmountOnExit>
            <Box sx={{ py: 1.5 }}>
              {risk.actions.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Aucune action ouverte n’est liée à ce risque. Créez-en une
                  dans Plans d’action en l’associant à ce risque.
                </Typography>
              ) : (
                <Stack gap={0.5}>
                  {risk.actions.map((action) => (
                    <Stack
                      key={action.id}
                      direction="row"
                      alignItems="center"
                      gap={1.5}
                    >
                      <FormControlLabel
                        sx={{ flex: 1, m: 0 }}
                        control={
                          <Switch
                            size="small"
                            checked={!excluded.has(action.id)}
                            onChange={() => onToggle(action.id)}
                          />
                        }
                        label={action.title}
                      />
                      <Chip size="small" label={enumLabel(action.status)} />
                      <Typography variant="body2" sx={{ minWidth: 90 }}>
                        {action.reduction > 0
                          ? `−${action.reduction} point(s)`
                          : "non chiffrée"}
                      </Typography>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ minWidth: 80 }}
                        align="right"
                      >
                        {action.cost > 0 ? money.format(action.cost) : "—"}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  );
}

/**
 * Simulation avant / après : ce que deviennent le score et le niveau de chaque risque si les actions ouvertes sont menées
 * à bien, avec la possibilité de retirer des actions pour voir ce qu'on perdrait. Rien n'est enregistré.
 */
export function RiskSimulationPage() {
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [onlyAttention, setOnlyAttention] = useState(false);
  const key = [...excluded].sort((left, right) => left - right);
  const query = useQuery({
    queryKey: ["risk-simulation", key],
    queryFn: async () =>
      (
        await api.post<Simulation>("/risk-simulation", {
          excludedActionIds: key,
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  if (query.isLoading)
    return <CircularProgress aria-label="Chargement de la simulation" />;
  if (query.isError || !query.data)
    return (
      <Alert severity="error">Impossible de calculer la simulation.</Alert>
    );

  const { summary, risks } = query.data;
  const shown = onlyAttention ? risks.filter(needsAttention) : risks;
  const toggle = (id: number) =>
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        gap={2}
      >
        <div>
          <Typography variant="h4" fontWeight={750}>
            Simulation de traitement
          </Typography>
          <Typography color="text.secondary">
            Avant / après : l’effet des actions prévues sur vos risques. Rien
            n’est modifié.
          </Typography>
        </div>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="flex-start">
          {excluded.size > 0 && (
            <Button
              startIcon={<RestartAltOutlined />}
              onClick={() => setExcluded(new Set())}
            >
              {`Rétablir toutes les actions (${excluded.size} retirée(s))`}
            </Button>
          )}
          <ExportMenu
            registers={[
              {
                id: "risk-simulation",
                label: "Simulation de traitement",
                query: excluded.size
                  ? `excluded=${[...excluded].join(",")}`
                  : undefined,
              },
            ]}
          />
        </Stack>
      </Stack>

      {summary.risks === 0 ? (
        <Alert severity="info">
          Aucun risque actif à simuler. Créez des risques et des actions pour
          voir leur effet.
        </Alert>
      ) : (
        <>
          <Stack direction={{ xs: "column", md: "row" }} gap={2}>
            {(
              [
                ["Score total actuel", summary.scoreBefore],
                ["Après les actions retenues", summary.scoreAfter],
                ["Cible (risque résiduel)", summary.scoreTarget],
                ["Points gagnés", summary.pointsGained],
              ] as Array<[string, number]>
            ).map(([label, value]) => (
              <Card key={label} variant="outlined" sx={{ flex: 1 }}>
                <CardContent>
                  <Typography variant="body2" color="text.secondary">
                    {label}
                  </Typography>
                  <Typography variant="h4" fontWeight={750}>
                    {value}
                  </Typography>
                </CardContent>
              </Card>
            ))}
          </Stack>

          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Répartition des niveaux
              </Typography>
              <TableContainer>
                <Table size="small" aria-label="Répartition des niveaux">
                  <TableHead>
                    <TableRow>
                      <TableCell>Niveau</TableCell>
                      <TableCell align="right">Avant</TableCell>
                      <TableCell align="right">Après</TableCell>
                      <TableCell align="right">Cible</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {simLevels.map((level) => (
                      <TableRow key={level}>
                        <TableCell>
                          <Chip
                            size="small"
                            color={simLevelColors[level]}
                            label={simLevelLabels[level]}
                          />
                        </TableCell>
                        <TableCell align="right">
                          {summary.levelsBefore[level]}
                        </TableCell>
                        <TableCell align="right">
                          {summary.levelsAfter[level]}
                        </TableCell>
                        <TableCell align="right">
                          {summary.levelsTarget[level]}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography variant="body2" color="text.secondary" mt={1.5}>
                {summary.cost > 0
                  ? `Coût estimé des actions retenues : ${money.format(summary.cost)}${summary.costPerPoint ? ` · ${money.format(summary.costPerPoint)} par point gagné` : ""}.`
                  : "Aucun coût n’est renseigné sur les actions retenues."}
              </Typography>
            </CardContent>
          </Card>

          {summary.untreatedPriority > 0 && (
            <Alert severity="warning">
              {`${summary.untreatedPriority} risque(s) élevé(s) ou critique(s) n’ont aucune action retenue : ils resteront à leur niveau actuel.`}
            </Alert>
          )}
          {summary.notReachingTarget > 0 && (
            <Alert severity="info">
              {`${summary.notReachingTarget} risque(s) n’atteignent pas leur cible avec les actions retenues : ajoutez des actions ou revoyez la cible.`}
            </Alert>
          )}

          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography variant="h6">Détail par risque</Typography>
            <FormControlLabel
              control={
                <Switch
                  checked={onlyAttention}
                  onChange={(_, checked) => setOnlyAttention(checked)}
                />
              }
              label="Risques à surveiller uniquement"
            />
          </Stack>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Détail par risque">
              <TableHead>
                <TableRow>
                  <TableCell />
                  <TableCell>Risque</TableCell>
                  <TableCell>Avant</TableCell>
                  <TableCell>Après</TableCell>
                  <TableCell>Cible</TableCell>
                  <TableCell>Couverture de la cible</TableCell>
                  <TableCell align="right">Coût des actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((risk) => (
                  <RiskRow
                    key={risk.id}
                    risk={risk}
                    excluded={excluded}
                    onToggle={toggle}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {shown.length === 0 && (
            <Alert severity="success">Aucun risque à surveiller.</Alert>
          )}
        </>
      )}
    </Stack>
  );
}
