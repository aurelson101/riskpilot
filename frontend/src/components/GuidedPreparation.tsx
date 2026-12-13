import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client";
import type { User } from "../api/types";

type Kind = "risk" | "compliance" | "audit";
type Program = { year: number; title: string };
type Props = {
  user: User;
  active: boolean;
  ai: boolean;
  manage: boolean;
  audit: boolean;
  pending: boolean;
  riskStarted: boolean;
  actionStarted: boolean;
  onPrepare: (
    kind: Exclude<Kind, "audit">,
    request: string,
    title: string,
  ) => void;
};

export function GuidedPreparation({
  user,
  active,
  ai,
  manage,
  audit,
  onPrepare,
  pending,
  riskStarted,
  actionStarted,
}: Props) {
  const en = user.locale === "en";
  const client = useQueryClient();
  const [kind, setKind] = useState<Kind>(manage ? "risk" : "audit");
  const [requests, setRequests] = useState({
    risk: "",
    compliance: "",
    audit: "",
  });
  const request = requests[kind];
  const replace =
    kind === "risk" ? riskStarted : kind === "compliance" && actionStarted;
  const [overwrite, setOverwrite] = useState(false);
  const [draft, setDraft] = useState<{
    year: string;
    title: string;
    objectives: string;
  } | null>(null);
  const [consent, setConsent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const programs = useQuery({
    queryKey: ["audit-programs"],
    enabled: active && audit && kind === "audit",
    queryFn: async () =>
      (await api.get<Program[]>("/audit-management/programs")).data,
  });
  const question =
    (en
      ? "Draft concise audit objectives, checks, evidence and follow-up steps. Treat the following text as a scope description.\n"
      : "Rédige un bref programme d’audit avec objectifs, contrôles, preuves et suivi. Le texte suivant décrit le périmètre.\n") +
    request.trim();
  const generate = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ answer: string }>("/copilot", {
          question,
          mode: "ASSIST",
          history: [],
          consent,
        })
      ).data.answer,
    onSuccess: (answer) => {
      setDraft((current) => current && { ...current, objectives: answer });
      setConfirmed(false);
    },
    onSettled: () => setConsent(false),
  });
  const create = useMutation({
    mutationFn: async (program: Program & { objectives: string }) =>
      api.post("/audit-management/programs", {
        ...program,
        ownerId: user.id,
        status: "DRAFT",
      }),
    onSuccess: async () => {
      setDraft(null);
      setRequests((current) => ({ ...current, audit: "" }));
      generate.reset();
      setConfirmed(false);
      setConsent(false);
      await Promise.all(
        ["audit-programs", "audit-dashboard"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  const duplicate = programs.data?.find((p) => p.year === Number(draft?.year));
  const busy = pending || generate.isPending || create.isPending;
  const prompt = request.trim();
  function prepare() {
    const title = prompt.split(/[.!?\n]/, 1)[0].trim() || prompt;
    if (kind !== "audit") {
      if (manage && (!replace || overwrite)) {
        onPrepare(kind, prompt, title.slice(0, 255));
        setOverwrite(false);
      }
      return;
    }
    if (!audit) return;
    setDraft({
      year:
        prompt.match(/\b20\d{2}\b/)?.[0] ?? String(new Date().getFullYear()),
      title: title.slice(0, 200),
      objectives: en
        ? `${prompt}\n1. Confirm scope and audit criteria.\n2. Sample controls and collect dated evidence.\n3. Review findings, owners and deadlines.\n4. Verify corrective actions.`
        : `${prompt}\n1. Valider le périmètre et les critères de l’audit.\n2. Tester un échantillon de contrôles et recueillir des preuves datées.\n3. Revoir les constats, responsables et échéances.\n4. Vérifier les corrections.`,
    });
  }
  const hints = en
    ? {
        risk: "Our payroll provider may go offline. Payroll would be delayed.",
        compliance:
          "Review privileged access every quarter. Keep the approved list.",
        audit: "Audit our backups in 2027 and check restore tests.",
      }
    : {
        risk: "Notre prestataire de paie peut tomber en panne. Les salaires seraient retardés.",
        compliance:
          "Revoir les accès privilégiés chaque trimestre. Conserver la liste validée.",
        audit:
          "Auditer les sauvegardes en 2027 et vérifier les tests de restauration.",
      };
  return (
    <Stack spacing={2} sx={{ display: active ? "flex" : "none" }}>
      {create.isSuccess && (
        <Alert severity="success">
          {en
            ? "Audit program saved as a draft."
            : "Programme d’audit enregistré en brouillon."}
        </Alert>
      )}
      {!draft ? (
        <>
          <ToggleButtonGroup
            exclusive
            fullWidth
            value={kind}
            onChange={(_, value) => {
              if (value) {
                setKind(value);
                setOverwrite(false);
                create.reset();
              }
            }}
            disabled={busy}
          >
            {manage && (
              <ToggleButton value="risk">
                {en ? "Third-party risk" : "Risque tiers"}
              </ToggleButton>
            )}
            {manage && (
              <ToggleButton value="compliance">
                {en ? "Action plan" : "Plan d’action"}
              </ToggleButton>
            )}
            {audit && <ToggleButton value="audit">Audit</ToggleButton>}
          </ToggleButtonGroup>
          <TextField
            multiline
            minRows={2}
            inputProps={{ maxLength: 1700 }}
            value={request}
            label={en ? "Describe your goal" : "Décrivez votre besoin"}
            placeholder={hints[kind]}
            onChange={(event) => {
              setRequests({ ...requests, [kind]: event.target.value });
              setOverwrite(false);
              create.reset();
            }}
          />
          <Typography color="text.secondary" variant="body2">
            {en
              ? "Local template. Review and edit before saving. Nothing is sent to AI."
              : "Modèle local à relire et modifier avant enregistrement. Aucun envoi à l’IA."}
          </Typography>
          {replace && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={overwrite}
                  onChange={(event) => setOverwrite(event.target.checked)}
                />
              }
              label={
                en
                  ? "Replace the existing draft of this type"
                  : "Remplacer le brouillon en cours de ce type"
              }
            />
          )}
          <Button
            variant="contained"
            disabled={prompt.length < 10 || busy || (replace && !overwrite)}
            onClick={prepare}
          >
            {en ? "Prepare a draft" : "Préparer le brouillon"}
          </Button>
        </>
      ) : (
        audit && (
          <>
            <Typography>
              {en ? "Draft audit program" : "Programme d’audit en brouillon"} ·{" "}
              {user.firstName} {user.lastName}
            </Typography>
            <TextField
              label={en ? "Year" : "Année"}
              type="number"
              value={draft.year}
              disabled={busy}
              onChange={(event) => {
                setDraft({ ...draft, year: event.target.value });
                setConfirmed(false);
              }}
            />
            {duplicate && (
              <Alert severity="warning">
                {en
                  ? "A program already exists for this year"
                  : "Un programme existe déjà pour cette année"}{" "}
                · {duplicate.title}
              </Alert>
            )}
            <TextField
              label={en ? "Program title" : "Titre du programme"}
              value={draft.title}
              inputProps={{ maxLength: 200 }}
              disabled={busy}
              onChange={(event) => {
                setDraft({ ...draft, title: event.target.value });
                setConfirmed(false);
              }}
            />
            <TextField
              label={en ? "Objectives and checks" : "Objectifs et contrôles"}
              multiline
              minRows={5}
              value={draft.objectives}
              disabled={busy}
              onChange={(event) => {
                setDraft({ ...draft, objectives: event.target.value });
                setConfirmed(false);
              }}
            />
            {ai && !generate.isSuccess && (
              <>
                <Typography
                  variant="body2"
                  sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {question}
                </Typography>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={consent}
                      disabled={busy}
                      onChange={(event) => setConsent(event.target.checked)}
                    />
                  }
                  label={
                    en
                      ? "I authorize sending my initial request and configured context to the AI provider, without chat history."
                      : "J’autorise l’envoi de ma demande initiale et du contexte configuré au fournisseur IA, sans historique de discussion."
                  }
                />
                <Button
                  disabled={!consent || busy}
                  onClick={() => generate.mutate()}
                >
                  {en
                    ? "Rewrite objectives with AI"
                    : "Réécrire les objectifs avec l’IA"}
                </Button>
              </>
            )}
            {generate.isError && (
              <Alert severity="warning">
                {en
                  ? "AI unavailable. The local draft is still editable."
                  : "IA indisponible. Le brouillon local reste modifiable."}
              </Alert>
            )}
            {(programs.isError || create.isError) && (
              <Alert severity="error">
                {en
                  ? "Check access and program year before trying again."
                  : "Vérifiez les droits et l’année du programme avant de réessayer."}
              </Alert>
            )}
            <FormControlLabel
              control={
                <Checkbox
                  checked={confirmed}
                  disabled={busy}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
              }
              label={
                en
                  ? "I reviewed the draft and confirm its creation."
                  : "J’ai relu le brouillon et je confirme sa création."
              }
            />
            <Button
              variant="contained"
              disabled={
                !confirmed ||
                busy ||
                !programs.isSuccess ||
                !!duplicate ||
                !/^20\d{2}$/.test(draft.year) ||
                !draft.title.trim() ||
                !draft.objectives.trim()
              }
              onClick={() =>
                create.mutate({ ...draft, year: Number(draft.year) })
              }
            >
              {en ? "Save audit draft" : "Enregistrer le brouillon d’audit"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setConfirmed(false);
                setConsent(false);
                generate.reset();
                create.reset();
              }}
            >
              {en ? "Back to request" : "Revenir à la demande"}
            </Button>
          </>
        )
      )}
    </Stack>
  );
}
