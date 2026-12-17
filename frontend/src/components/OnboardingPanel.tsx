import {
  CheckCircleOutline,
  ChevronRight,
  RadioButtonUnchecked,
} from "@mui/icons-material";
import {
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

export type OnboardingStep = {
  key: string;
  /** SETUP : configuration de la plateforme (administrateurs) ; ISMS : mise en place du système de management. */
  group: "SETUP" | "ISMS";
  /** Une étape facultative ne compte pas dans la progression. */
  optional: boolean;
  title: string;
  hint: string;
  path: string;
  done: boolean;
  count: number;
};

export type Onboarding = {
  steps: OnboardingStep[];
  done: number;
  total: number;
  next: string | null;
};

const HIDDEN_KEY = "riskpilot.onboarding.hidden";

const groups: Array<{ key: OnboardingStep["group"]; label: string }> = [
  { key: "SETUP", label: "Configuration de la plateforme" },
  { key: "ISMS", label: "Mise en place du SMSI" },
];

/**
 * Parcours de mise en route : les étapes dans l'ordre conseillé, ce qui est fait, et un bouton vers la prochaine.
 * Il disparaît tout seul une fois terminé et peut être masqué à la main (il se rouvre depuis le bouton « Mise en route »).
 */
export function OnboardingPanel() {
  const query = useQuery({
    queryKey: ["onboarding"],
    queryFn: async () => (await api.get<Onboarding>("/onboarding")).data,
  });
  const [hidden, setHidden] = useState(
    () => localStorage.getItem(HIDDEN_KEY) === "1",
  );
  const data = query.data;
  if (!data || data.done >= data.total) return null;

  const toggle = (value: boolean) => {
    setHidden(value);
    if (value) localStorage.setItem(HIDDEN_KEY, "1");
    else localStorage.removeItem(HIDDEN_KEY);
  };
  const next = data.steps.find((step) => step.key === data.next);

  return (
    <Card variant="outlined" sx={{ borderColor: "primary.main" }}>
      <CardContent>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={1}
        >
          <div>
            <Typography variant="h6" fontWeight={750}>
              Mise en route
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {`${data.done} étape(s) sur ${data.total} terminée(s)`}
              {next ? ` · prochaine : ${next.title}` : ""}
            </Typography>
          </div>
          <Stack direction="row" gap={1}>
            {next && (
              <Button component={Link} to={next.path} variant="contained">
                Continuer
              </Button>
            )}
            <Button onClick={() => toggle(!hidden)}>
              {hidden ? "Afficher les étapes" : "Masquer les étapes"}
            </Button>
          </Stack>
        </Stack>
        <LinearProgress
          aria-label="Progression de la mise en route"
          variant="determinate"
          value={(data.done / data.total) * 100}
          sx={{ my: 1.5, height: 8, borderRadius: 4 }}
        />
        <Collapse in={!hidden}>
          {groups.map((group) => {
            const steps = data.steps.filter((step) => step.group === group.key);
            if (steps.length === 0) return null;
            return (
              <Stack key={group.key} gap={1} sx={{ mb: 1.5 }}>
                <Typography variant="overline" color="text.secondary">
                  {group.label}
                </Typography>
                {steps.map((step) => (
                  <Stack
                    key={step.key}
                    direction="row"
                    gap={1.5}
                    alignItems="center"
                    sx={{ opacity: step.done ? 0.65 : 1 }}
                  >
                    {step.done ? (
                      <CheckCircleOutline color="success" />
                    ) : (
                      <RadioButtonUnchecked color="disabled" />
                    )}
                    <div style={{ flex: 1 }}>
                      <Stack direction="row" gap={1} alignItems="center">
                        <Typography fontWeight={step.done ? 400 : 700}>
                          {step.title}
                        </Typography>
                        {step.optional && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label="Facultatif"
                          />
                        )}
                      </Stack>
                      <Typography variant="body2" color="text.secondary">
                        {step.hint}
                      </Typography>
                    </div>
                    {!step.done && (
                      <Button
                        component={Link}
                        to={step.path}
                        size="small"
                        endIcon={<ChevronRight />}
                      >
                        Ouvrir
                      </Button>
                    )}
                  </Stack>
                ))}
              </Stack>
            );
          })}
        </Collapse>
      </CardContent>
    </Card>
  );
}
