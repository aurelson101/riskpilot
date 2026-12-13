import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { downloadApiFile } from "../api/download";
import type {
  ActionPlan,
  Dashboard,
  RiskScenario,
  Scope,
  User,
} from "../api/types";
import { hasAnyRole } from "../auth/roles";

export type HomeContext = {
  user: User;
  simple: boolean;
  openCopilot: () => void;
};

function ScopeSetup({ user, close }: { user: User; close: () => void }) {
  const en = user.locale === "en";
  const client = useQueryClient();
  const [type, setType] = useState("ORGANIZATION");
  const [name, setName] = useState(user.organization.name);
  const [description, setDescription] = useState("");
  const scopes = useQuery({
    queryKey: ["scopes"],
    queryFn: async () => (await api.get<Scope[]>("/scopes")).data,
  });
  const existing = scopes.data?.find(
    (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const create = useMutation({
    mutationFn: async () =>
      (
        await api.post<Scope>("/scopes", {
          name: name.trim(),
          type,
          description: description.trim() || null,
          ownerId: user.id,
          parentScopeId: null,
          status: "ACTIVE",
        })
      ).data,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["scopes"] });
      void client.invalidateQueries({ queryKey: ["onboarding"] });
    },
  });
  const scope =
    create.data ?? (existing?.status === "ACTIVE" ? existing : undefined);
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={create.isPending ? undefined : close}
    >
      <DialogTitle>
        {en ? "Set up your scope" : "Définir votre périmètre"}
      </DialogTitle>
      <DialogContent dividers>
        {create.isSuccess ? (
          <Alert severity="success">
            {en ? "Scope created" : "Périmètre créé"} · {create.data.name}
          </Alert>
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              select
              label={
                en
                  ? "What are you protecting?"
                  : "Que souhaitez-vous protéger ?"
              }
              value={type}
              disabled={create.isPending}
              onChange={(e) => {
                setType(e.target.value);
                if (!name || name === user.organization.name)
                  setName(
                    e.target.value === "ORGANIZATION"
                      ? user.organization.name
                      : "",
                  );
              }}
            >
              <MenuItem value="ORGANIZATION">
                {en ? "Entire organization" : "Toute l’organisation"}
              </MenuItem>
              <MenuItem value="DEPARTMENT">
                {en ? "Department" : "Service"}
              </MenuItem>
              <MenuItem value="SITE">Site</MenuItem>
              <MenuItem value="APPLICATION">Application</MenuItem>
              <MenuItem value="PROJECT">{en ? "Project" : "Projet"}</MenuItem>
            </TextField>
            <TextField
              required
              label={en ? "What is its name?" : "Quel est son nom ?"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={create.isPending}
              inputProps={{ maxLength: 180 }}
            />
            {existing ? (
              <Alert severity="info">
                {scope
                  ? en
                    ? "This scope already exists. Continue without creating a duplicate."
                    : "Ce périmètre existe déjà. Vous pouvez l’utiliser directement."
                  : en
                    ? "This name is already in use by an inactive scope."
                    : "Un périmètre inactif porte déjà ce nom."}
              </Alert>
            ) : (
              <TextField
                multiline
                minRows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={create.isPending}
                inputProps={{ maxLength: 5000 }}
                label={
                  en
                    ? "Which activities are included? (optional)"
                    : "Quelles activités sont concernées ? (facultatif)"
                }
              />
            )}
            {!existing && (
              <Typography variant="body2">
                {en
                  ? "You will own this scope."
                  : "Vous serez responsable de ce périmètre."}
              </Typography>
            )}
            {scopes.isPending && <LinearProgress />}
            {scopes.isError && (
              <Alert
                severity="error"
                action={
                  <Button onClick={() => void scopes.refetch()}>
                    {en ? "Retry" : "Réessayer"}
                  </Button>
                }
              >
                {en
                  ? "Could not load scopes."
                  : "Impossible de charger les périmètres."}
              </Alert>
            )}
            {create.isError && (
              <Alert severity="error">
                {en
                  ? "Scope creation failed."
                  : "La création du périmètre a échoué."}
              </Alert>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={create.isPending}>
          {en ? "Close" : "Fermer"}
        </Button>
        {scope ? (
          <Button
            component={Link}
            to={`/assets?scopeId=${scope.id}`}
            variant="contained"
          >
            {en ? "List assets" : "Recenser les actifs"}
          </Button>
        ) : (
          <Button
            variant="contained"
            disabled={
              !name.trim() ||
              !scopes.isSuccess ||
              !!existing ||
              create.isPending
            }
            onClick={() => create.mutate()}
          >
            {en ? "Confirm and create" : "Confirmer et créer"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export function HomePanel({
  user,
  simple,
  openCopilot,
  summary,
}: HomeContext & { summary: Dashboard["summary"] }) {
  const en = user.locale === "en";
  const manager = hasAnyRole(user.roles, [
    "ROLE_ADMIN",
    "ROLE_SUPER_ADMIN",
    "ROLE_RISK_MANAGER",
  ]);
  const auditor = !manager && user.roles.includes("ROLE_AUDITOR");
  const [setup, setSetup] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const actions = useQuery({
    queryKey: ["actions"],
    queryFn: async () => (await api.get<ActionPlan[]>("/actions")).data,
    staleTime: 30000,
  });
  const risks = useQuery({
    queryKey: ["risks"],
    enabled: manager || auditor,
    queryFn: async () => (await api.get<RiskScenario[]>("/risks")).data,
    staleTime: 30000,
  });
  const pdf = useMutation({
    mutationFn: () =>
      downloadApiFile("/dashboard/export", "riskpilot-executive-report.pdf"),
  });
  const today = new Date().toLocaleDateString("sv-SE");
  const tasks = (actions.data ?? [])
    .filter(
      (a) =>
        a.owner.id === user.id &&
        !["CANCELLED", "COMPLETED"].includes(a.status) &&
        (a.dueDate <= today || a.storedStatus === "BLOCKED"),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const reviews = (risks.data ?? [])
    .filter(
      (r) =>
        r.status === "IN_REVIEW" ||
        (!["ACCEPTED", "CLOSED", "ARCHIVED"].includes(r.status) &&
          r.reviewDate &&
          r.reviewDate <= today),
    )
    .sort((a, b) => b.currentRiskScore - a.currentRiskScore);
  const first = auditor ? "/compliance" : manager ? "/risks" : "/actions";
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            flexWrap="wrap"
            gap={1}
          >
            <Typography variant="h5" fontWeight={750}>
              {en ? "Today" : "Aujourd’hui"} · {user.firstName}
            </Typography>
            <Button variant="contained" onClick={openCopilot}>
              {en ? "Open copilot" : "Ouvrir le copilote"}
            </Button>
          </Stack>
          {simple && (
            <Typography variant="body2">
              {en ? "Critical risks" : "Risques critiques"} ·{" "}
              {summary.criticalRisks}　
              {en ? "Overdue actions" : "Actions en retard"} ·{" "}
              {summary.overdueActions}　{en ? "Compliance" : "Conformité"} ·{" "}
              {summary.globalCompliance} %
            </Typography>
          )}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 2,
            }}
          >
            <Box>
              <Typography fontWeight={700}>
                {en
                  ? "My due or blocked actions"
                  : "Mes actions échues ou bloquées"}
                {actions.isSuccess && ` · ${tasks.length}`}
              </Typography>
              {actions.isPending ? (
                <LinearProgress />
              ) : actions.isError ? (
                <Alert severity="warning">
                  {en ? "Actions unavailable" : "Actions indisponibles"}
                </Alert>
              ) : !tasks.length ? (
                <Typography variant="body2" color="text.secondary">
                  {en
                    ? "No action due today."
                    : "Aucune action à traiter aujourd’hui."}
                </Typography>
              ) : (
                tasks.slice(0, expanded ? undefined : 3).map((a) => (
                  <Button
                    key={a.id}
                    component={Link}
                    to={`/actions?focus=${a.id}`}
                    sx={{
                      display: "block",
                      textAlign: "left",
                      textTransform: "none",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {a.title} ·{" "}
                    {a.storedStatus === "BLOCKED"
                      ? en
                        ? "Blocked"
                        : "Bloquée"
                      : new Date(a.dueDate + "T00:00:00").toLocaleDateString(
                          user.locale,
                        )}
                  </Button>
                ))
              )}
            </Box>
            <Box>
              {manager || auditor ? (
                <>
                  <Typography fontWeight={700}>
                    {en ? "Risks awaiting review" : "Risques à examiner"}
                    {risks.isSuccess && ` · ${reviews.length}`}
                  </Typography>
                  {risks.isPending ? (
                    <LinearProgress />
                  ) : risks.isError ? (
                    <Alert severity="warning">
                      {en ? "Risks unavailable" : "Risques indisponibles"}
                    </Alert>
                  ) : !reviews.length ? (
                    <Typography variant="body2" color="text.secondary">
                      {en ? "No pending review." : "Aucune revue en attente."}
                    </Typography>
                  ) : (
                    reviews.slice(0, expanded ? undefined : 3).map((r) => (
                      <Button
                        key={r.id}
                        component={Link}
                        to={`/risks?focus=${r.id}`}
                        sx={{
                          display: "block",
                          textAlign: "left",
                          textTransform: "none",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {r.title} · {r.currentRiskScore}/25
                      </Button>
                    ))
                  )}
                </>
              ) : (
                <Button component={Link} to="/notifications">
                  {en ? "My notifications" : "Mes notifications"}
                </Button>
              )}
            </Box>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {(tasks.length > 3 ||
              ((manager || auditor) && reviews.length > 3)) && (
              <Button
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded
                  ? en
                    ? "Show fewer"
                    : "Réduire"
                  : en
                    ? "Show all priorities"
                    : "Toutes les priorités"}
              </Button>
            )}
            {manager && (
              <Button variant="outlined" onClick={() => setSetup(true)}>
                {en ? "Guided setup" : "Démarrage guidé"}
              </Button>
            )}
            <Button component={Link} to={first}>
              {auditor
                ? en
                  ? "Review compliance"
                  : "Vérifier la conformité"
                : manager
                  ? en
                    ? "Risk register"
                    : "Registre des risques"
                  : en
                    ? "Action plans"
                    : "Plans d’action"}
            </Button>
            <Button component={Link} to="/reports/executive">
              {en ? "Executive overview" : "Vue direction"}
            </Button>
            <Button disabled={pdf.isPending} onClick={() => pdf.mutate()}>
              {en ? "Download summary PDF" : "Télécharger la synthèse PDF"}
            </Button>
          </Stack>
          {pdf.isError && (
            <Alert severity="error">
              {en
                ? "PDF unavailable. Try again."
                : "PDF indisponible. Réessayez."}
            </Alert>
          )}
        </Stack>
        {setup && manager && (
          <ScopeSetup user={user} close={() => setSetup(false)} />
        )}
      </CardContent>
    </Card>
  );
}
