import { AddOutlined } from "@mui/icons-material";
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { hasAnyRole } from "../auth/roles";
import { enumLabel } from "../i18n/enumLabel";
import { useConfirmation } from "../components/confirmation-context";
import { McpConfigReview } from "./McpConfigReview";
import { SignedEvidenceImport } from "./SignedEvidenceImport";
import { mcpReviewSource } from "./mcpConfigCheck";

const evidencePageSize = 100;

type ExternalArtifact = {
  id: number;
  title: string;
  status: string;
  ownerId: number;
  idempotencyKey: string;
  payload: {
    _external?: { digest: string };
    evidenceIntegrity?: { keyId: string };
    source?: string;
    summary?: string;
  };
};
function isSignedEvidence(item: ExternalArtifact) {
  return (
    item.idempotencyKey?.startsWith("external-evidence:") &&
    Boolean(item.payload._external)
  );
}
type Analysis = {
  id: number;
  key: string;
  version: number;
  method: string;
  title: string;
  status: string;
  completeness: number;
  qualityFindings: string[];
  createdById: number;
};
const findingLabels: Record<string, string> = {
  OBJECTIVES_REQUIRED: "Définir les objectifs de l’analyse",
  TEAM_REQUIRED: "Ajouter une équipe responsable",
  SCENARIOS_REQUIRED: "Associer au moins un scénario de risque",
};
const artifactKinds = [
  "METHOD_STEP",
  "EVIDENCE",
  "CONTROL_EFFECTIVENESS",
  "TREATMENT_SCENARIO",
  "ROADMAP_OPTION",
  "ACL_GRANT",
  "ACTIVITY",
  "IMPORT_BATCH",
  "LIBRARY_UPDATE",
  "SUPPLIER_TIER",
  "PRODUCT_METRIC",
];
export function AnalysisWorkspacePage() {
  const { user } = useAuth();
  const confirm = useConfirmation();
  const canManage = hasAnyRole(user?.roles, [
    "ROLE_SUPER_ADMIN",
    "ROLE_ADMIN",
    "ROLE_RISK_MANAGER",
  ]);
  const canApprove = hasAnyRole(user?.roles, [
    "ROLE_SUPER_ADMIN",
    "ROLE_ADMIN",
  ]);
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);
  const [form, setForm] = useState({
    key: "",
    title: "",
    method: "EBIOS_RM",
    scenarioIds: "",
  });
  const [artifact, setArtifact] = useState({
    kind: "METHOD_STEP",
    title: "",
    summary: "",
    evidenceReference: "",
    recommendation: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const analyses = useQuery({
    queryKey: ["risk-analyses"],
    queryFn: async () =>
      (
        await api.get<{ items: Analysis[] }>(
          "/analysis-workspace/analyses?limit=100",
        )
      ).data.items,
  });
  const create = useMutation({
    mutationFn: () =>
      api.post("/analysis-workspace/analyses", {
        key: form.key,
        title: form.title,
        method: form.method,
        objectives: ["Protéger le périmètre"],
        team: user?.id ? [user.id] : [],
        milestones: [],
        scenarioIds: form.scenarioIds
          .split(",")
          .map((value) => Number(value.trim()))
          .filter((value) => Number.isInteger(value) && value > 0),
      }),
    onSuccess: async () =>
      qc.invalidateQueries({ queryKey: ["risk-analyses"] }),
  });
  const add = useMutation({
    mutationFn: () =>
      api.post(`/analysis-workspace/analyses/${selected}/artifacts`, {
        kind: artifact.kind,
        title: artifact.title,
        payload: {
          summary: artifact.summary,
          evidenceReference: artifact.evidenceReference || null,
          recommendation: artifact.recommendation || null,
        },
        idempotencyKey: crypto.randomUUID(),
      }),
  });
  const quality = useMutation({
    mutationFn: (id: number) =>
      api.post(`/analysis-workspace/analyses/${id}/quality`),
    onSuccess: async () =>
      qc.invalidateQueries({ queryKey: ["risk-analyses"] }),
  });
  const approve = useMutation({
    mutationFn: (id: number) =>
      api.post(`/analysis-workspace/analyses/${id}/approve`),
    onSuccess: async () =>
      qc.invalidateQueries({ queryKey: ["risk-analyses"] }),
  });
  const selectedAnalysis = analyses.data?.find((item) => item.id === selected);
  const canImportEvidence =
    canManage && import.meta.env.VITE_DEMO_MODE !== "true";
  const evidence = useInfiniteQuery({
    queryKey: ["analysis-evidence", selected],
    enabled: selected !== null,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      (
        await api.get<{ items: ExternalArtifact[] }>(
          `/analysis-workspace/analyses/${selected}/artifacts`,
          {
            params: {
              kind: "EVIDENCE",
              limit: evidencePageSize,
              page: pageParam,
            },
            signal,
          },
        )
      ).data.items,
    getNextPageParam: (lastPage, _pages, page) =>
      lastPage.length === evidencePageSize ? page + 1 : undefined,
  });
  const evidenceItems = (evidence.data?.pages.flat() ?? []).filter(
    (item) => isSignedEvidence(item) || item.payload.source === mcpReviewSource,
  );
  const approveEvidence = useMutation({
    mutationFn: (id: number) =>
      api.post(`/analysis-workspace/artifacts/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analysis-evidence"] }),
  });
  const addArtifact = () => {
    setFormError(null);
    add.mutate();
  };
  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" fontWeight={800}>
          Analyses et capitalisation
        </Typography>
        <Typography color="text.secondary">
          Analyses versionnées, méthodes guidées, preuves, simulations, roadmaps
          et qualité
        </Typography>
      </div>
      {(create.isError ||
        add.isError ||
        quality.isError ||
        approve.isError) && (
        <Alert severity="error">L’opération n’a pas pu être terminée.</Alert>
      )}
      {formError && <Alert severity="error">{formError}</Alert>}
      {canManage ? (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Nouvelle analyse</Typography>
              <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                <TextField
                  label="Clé stable"
                  value={form.key}
                  onChange={(e) => setForm({ ...form, key: e.target.value })}
                />
                <TextField
                  label="Titre"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
                <TextField
                  label="Scénarios (identifiants séparés par des virgules)"
                  value={form.scenarioIds}
                  onChange={(e) =>
                    setForm({ ...form, scenarioIds: e.target.value })
                  }
                />
                <TextField
                  select
                  label="Méthode"
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                >
                  {["EBIOS_RM", "ISO_27005", "SIMPLIFIED"].map((x) => (
                    <MenuItem key={x} value={x}>
                      {x}
                    </MenuItem>
                  ))}
                </TextField>
                <Button
                  variant="contained"
                  startIcon={<AddOutlined />}
                  disabled={!form.key || !form.title || create.isPending}
                  onClick={() => create.mutate()}
                >
                  Créer l’analyse
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      ) : (
        <Alert severity="info">
          Consultation uniquement : la création et la modification nécessitent
          le rôle de responsable des risques.
        </Alert>
      )}
      <Stack spacing={2}>
        {analyses.data?.map((a) => (
          <Card
            key={a.id}
            variant={selected === a.id ? "outlined" : undefined}
            onClick={() => setSelected(a.id)}
            sx={{ cursor: "pointer" }}
          >
            <CardContent>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                justifyContent="space-between"
              >
                <div>
                  <Typography fontWeight={750}>{a.title}</Typography>
                  <Typography variant="body2">
                    {a.key} · v{a.version} · {a.method} · complétude{" "}
                    {a.completeness}%
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={a.completeness}
                    sx={{ mt: 1, minWidth: { sm: 220 } }}
                  />
                </div>
                <Chip label={enumLabel(a.status)} />
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
      {selectedAnalysis && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Validation de l’analyse</Typography>
              <Typography color="text.secondary">
                Vérifiez la qualité des données avant de figer une baseline
                approuvée et traçable.
              </Typography>
              {selectedAnalysis.qualityFindings.length > 0 && (
                <Alert severity="warning">
                  {selectedAnalysis.qualityFindings.map((finding) => (
                    <div key={finding}>
                      {findingLabels[finding] ??
                        (finding.startsWith("FOREIGN_OR_MISSING_SCENARIO_")
                          ? "Corriger un scénario absent ou inaccessible"
                          : finding)}
                    </div>
                  ))}
                </Alert>
              )}
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                {canManage && selectedAnalysis.status === "DRAFT" && (
                  <Button
                    variant="outlined"
                    disabled={quality.isPending}
                    onClick={() => quality.mutate(selectedAnalysis.id)}
                  >
                    Contrôler la qualité
                  </Button>
                )}
                {canApprove &&
                  selectedAnalysis.status === "IN_REVIEW" &&
                  selectedAnalysis.createdById !== user?.id && (
                    <Button
                      variant="contained"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate(selectedAnalysis.id)}
                    >
                      Approuver la baseline
                    </Button>
                  )}
                {selectedAnalysis.status === "APPROVED" && (
                  <Chip color="success" label="Baseline approuvée" />
                )}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}
      {evidence.isError && (
        <Alert severity="error">
          {user?.locale === "en"
            ? "Could not load evidence."
            : "Impossible de charger les preuves."}
        </Alert>
      )}
      {((selectedAnalysis && canImportEvidence) ||
        evidenceItems.length > 0 ||
        evidence.hasNextPage) && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">
                {user?.locale === "en"
                  ? "Evidence and MCP checks"
                  : "Preuves et contrôles MCP"}
              </Typography>
              {selectedAnalysis && canImportEvidence && (
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  key={selectedAnalysis.id}
                >
                  <SignedEvidenceImport
                    analysisId={selectedAnalysis.id}
                    english={user?.locale === "en"}
                    onImported={() =>
                      void qc.invalidateQueries({
                        queryKey: ["analysis-evidence", selectedAnalysis.id],
                      })
                    }
                  />
                  <McpConfigReview
                    analysisId={selectedAnalysis.id}
                    english={user?.locale === "en"}
                    onSaved={() =>
                      void qc.invalidateQueries({
                        queryKey: ["analysis-evidence", selectedAnalysis.id],
                      })
                    }
                  />
                </Stack>
              )}
              {evidenceItems.map((item) => (
                <Stack key={item.id} spacing={1}>
                  <Typography fontWeight={650}>
                    {item.title} ·{" "}
                    {item.status === "PENDING_REVIEW"
                      ? user?.locale === "en"
                        ? "Pending review"
                        : "En attente de revue"
                      : enumLabel(item.status)}
                  </Typography>
                  <details>
                    <summary>
                      {isSignedEvidence(item)
                        ? user?.locale === "en"
                          ? "Review signed evidence"
                          : "Examiner la preuve signée"
                        : user?.locale === "en"
                          ? "View MCP check"
                          : "Consulter le contrôle MCP"}
                    </summary>
                    <pre
                      style={{
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {isSignedEvidence(item)
                        ? JSON.stringify(item.payload, null, 2)
                        : typeof item.payload.summary === "string"
                          ? item.payload.summary
                          : ""}
                    </pre>
                    {canApprove &&
                      item.status ===
                        (isSignedEvidence(item) ? "PENDING_REVIEW" : "DRAFT") &&
                      item.ownerId !== user?.id && (
                        <Button
                          disabled={approveEvidence.isPending}
                          onClick={async () => {
                            if (
                              await confirm({
                                message: isSignedEvidence(item)
                                  ? "confirmation.approveExternalEvidence"
                                  : "confirmation.approveMcpReview",
                                values: { name: item.title },
                              })
                            )
                              approveEvidence.mutate(item.id);
                          }}
                        >
                          {user?.locale === "en"
                            ? "Approve evidence"
                            : "Approuver la preuve"}
                        </Button>
                      )}
                  </details>
                </Stack>
              ))}
              {evidence.hasNextPage && (
                <Button
                  disabled={evidence.isFetching}
                  onClick={() => void evidence.fetchNextPage()}
                >
                  {user?.locale === "en"
                    ? "Load older evidence"
                    : "Charger les preuves plus anciennes"}
                </Button>
              )}
              {approveEvidence.isError && (
                <Alert severity="error">
                  {user?.locale === "en"
                    ? "Approval failed."
                    : "L’approbation a échoué."}
                </Alert>
              )}
            </Stack>
          </CardContent>
        </Card>
      )}
      {selected && canManage && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Ajouter un artefact gouverné</Typography>
              <TextField
                select
                label="Type"
                value={artifact.kind}
                onChange={(e) =>
                  setArtifact({ ...artifact, kind: e.target.value })
                }
              >
                {artifactKinds.map((x) => (
                  <MenuItem key={x} value={x}>
                    {x}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Titre"
                value={artifact.title}
                onChange={(e) =>
                  setArtifact({ ...artifact, title: e.target.value })
                }
              />
              <TextField
                multiline
                minRows={3}
                label="Synthèse"
                required
                value={artifact.summary}
                onChange={(e) =>
                  setArtifact({ ...artifact, summary: e.target.value })
                }
              />
              <TextField
                label="Référence de preuve"
                value={artifact.evidenceReference}
                onChange={(e) =>
                  setArtifact({
                    ...artifact,
                    evidenceReference: e.target.value,
                  })
                }
              />
              <TextField
                multiline
                minRows={2}
                label="Recommandation"
                value={artifact.recommendation}
                onChange={(e) =>
                  setArtifact({ ...artifact, recommendation: e.target.value })
                }
              />
              <Button
                variant="contained"
                disabled={!artifact.title || !artifact.summary || add.isPending}
                onClick={addArtifact}
              >
                Ajouter l’artefact
              </Button>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
