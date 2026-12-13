import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { isAxiosError } from "axios";
import { api } from "../../api/client";
import { useAuth } from "../../auth/useAuth";
import { frameworkXlsx, SpreadsheetError } from "./frameworkXlsx";

type Preview = {
  checksum: string;
  count: number;
  requirements: {
    reference: string;
    title: string;
    parentReference: string;
    status?: string;
  }[];
};

export function FrameworkImportDialog({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const { user } = useAuth();
  const en = user?.locale === "en";
  const t = (fr: string, english: string) => (en ? english : fr);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const resetPreview = () => {
    setPreview(null);
    setError("");
  };
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const body = {
        name,
        version,
        csv,
        ...(preview ? { checksum: preview.checksum } : {}),
      };
      if (preview) {
        await api.post("/frameworks/import/confirm", body);
        setPreview(null);
        setCsv("");
        setName("");
        setVersion("");
        onImported();
        onClose();
      } else {
        setPreview(
          (await api.post<Preview>("/frameworks/import/preview", body)).data,
        );
      }
    } catch (cause) {
      setPreview(null);
      setError(
        isAxiosError(cause) && typeof cause.response?.data?.message === "string"
          ? cause.response.data.message
          : t(
              "Import impossible. Vérifiez les champs et le fichier.",
              "Import failed. Check the fields and file.",
            ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={busy || reading ? undefined : onClose}
      fullWidth
      maxWidth="md"
    >
      <DialogTitle>
        {t(
          "Importer un référentiel CSV ou Excel",
          "Import a CSV or Excel framework",
        )}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            {t(
              "Crée une nouvelle version sans écraser les référentiels existants. Importez uniquement les contenus que vous avez le droit d’utiliser. Catalogue partagé : réservé aux administrateurs.",
              "Creates a new version without overwriting existing frameworks. Only import content you are entitled to use. Shared catalogue: administrators only.",
            )}
          </Alert>
          <TextField
            label={t("Nom du référentiel", "Framework name")}
            value={name}
            disabled={busy || reading}
            inputProps={{ maxLength: 180 }}
            onChange={(e) => {
              setName(e.target.value);
              resetPreview();
            }}
          />
          <TextField
            label="Version"
            value={version}
            disabled={busy || reading}
            inputProps={{ maxLength: 50 }}
            onChange={(e) => {
              setVersion(e.target.value);
              resetPreview();
            }}
          />
          <Typography variant="body2">
            {t(
              "Excel (.xlsx) ou CSV UTF-8, 1 Mio et 500 exigences maximum. Pour Excel, utilisez la première feuille sans formule. Les colonnes Référence, Titre et Catégorie sont reconnues en français et en anglais, quel que soit leur ordre. Les colonnes inconnues sont ignorées.",
              "Excel (.xlsx) or UTF-8 CSV, up to 1 MiB and 500 requirements. For Excel use the first sheet without formulas. Reference, Title and Category are recognized in English and French in any order. Unknown columns are ignored.",
            )}
          </Typography>
          <Typography variant="body2">
            {t(
              "CSV avec virgule ou point-virgule. Colonne status facultative (ACTIVE par défaut, INACTIVE ou ARCHIVED).",
              "CSV with commas or semicolons. Optional status column (ACTIVE by default, INACTIVE or ARCHIVED).",
            )}
          </Typography>
          <Typography component="code" sx={{ overflowWrap: "anywhere" }}>
            reference,title,category,description,parentReference
          </Typography>
          <Button
            component="a"
            download="riskpilot-framework-template.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent("reference,title,category,description,parentReference\nA,Access management,Security,,\nA.1,Review access rights,Security,,A\n")}`}
          >
            {t("Télécharger le modèle CSV", "Download CSV template")}
          </Button>
          <Button
            component="label"
            disabled={busy || reading}
            variant="outlined"
          >
            {t("Choisir un fichier CSV ou Excel", "Choose CSV or Excel file")}
            <input
              hidden
              type="file"
              accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                resetPreview();
                setCsv("");
                if (!file) return;
                if (file.size > 1048576) {
                  setError(
                    t("Le fichier dépasse 1 Mio.", "File exceeds 1 MiB."),
                  );
                  return;
                }
                setReading(true);
                const excel = /\.xlsx$/i.test(file.name);
                try {
                  const buffer = await file.arrayBuffer();
                  setCsv(
                    excel
                      ? await frameworkXlsx(buffer, en)
                      : new TextDecoder("utf-8", { fatal: true }).decode(
                          buffer,
                        ),
                  );
                } catch (cause) {
                  setError(
                    cause instanceof SpreadsheetError
                      ? cause.message
                      : excel
                        ? t(
                            "Classeur illisible ou non pris en charge. Utilisez un .xlsx simple ou le modèle CSV.",
                            "Unreadable or unsupported workbook. Use a simple .xlsx or the CSV template.",
                          )
                        : t(
                            "Fichier UTF-8 illisible.",
                            "Cannot read UTF-8 file.",
                          ),
                  );
                } finally {
                  setReading(false);
                }
              }}
            />
          </Button>
          {csv && (
            <Typography variant="body2">
              {t(
                "Fichier chargé : prévisualisez avant de confirmer.",
                "File loaded: preview before confirming.",
              )}
            </Typography>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {preview && (
            <>
              <Alert severity="success">
                {preview.count}{" "}
                {t(
                  "exigences validées. Aucune donnée enregistrée à ce stade.",
                  "requirements validated. Nothing has been saved yet.",
                )}
              </Alert>
              <Typography variant="body2">
                {t(
                  "Aperçu des 20 premières exigences :",
                  "Preview of the first 20 requirements:",
                )}
              </Typography>
              <Stack component="ul" sx={{ pl: 3, overflowWrap: "anywhere" }}>
                {preview.requirements.slice(0, 20).map((row) => (
                  <Typography component="li" key={row.reference}>
                    {row.reference} — {row.title}
                    {row.parentReference
                      ? ` (${t("parent", "parent")}: ${row.parentReference})`
                      : ""}{" "}
                    —{" "}
                    {row.status === "ARCHIVED"
                      ? t("Archivée", "Archived")
                      : row.status === "INACTIVE"
                        ? t("Inactive", "Inactive")
                        : t("Active", "Active")}
                  </Typography>
                ))}
              </Stack>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button onClick={onClose} disabled={busy || reading}>
          {t("Fermer", "Close")}
        </Button>
        <Button
          variant="contained"
          disabled={busy || reading || !name.trim() || !version.trim() || !csv}
          onClick={() => void submit()}
        >
          {busy
            ? t("Traitement…", "Processing…")
            : preview
              ? t("Confirmer la création", "Confirm creation")
              : t("Prévisualiser", "Preview")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
