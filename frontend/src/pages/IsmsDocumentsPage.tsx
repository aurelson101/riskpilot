import {
  AddOutlined,
  DeleteOutline,
  EditOutlined,
  HistoryOutlined,
  LinkOutlined,
  LockOutlined,
  PersonAddOutlined,
  RestoreOutlined,
  ShareOutlined,
  AttachFileOutlined,
  DownloadOutlined,
  TaskAltOutlined,
} from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { IsmsDocument, User } from "../api/types";
import { useAuth } from "../auth/useAuth";
import { useInterfaceLocale } from "../i18n/InterfaceLocaleContext";
import { useConfirmation } from "../components/confirmation-context";
import { ExportMenu } from "../components/ExportMenu";
import {
  DocumentBrowser,
  type BulkAction,
} from "../components/isms/DocumentBrowser";
import {
  classificationLabels,
  mandatoryStateLabels,
  sortDroppedFiles,
  statusLabels,
  summarizeDocuments,
  titleFromFileName,
  type MandatoryChecklist,
} from "./ismsDocuments";
import { enumLabel } from "../i18n/enumLabel";

const categories = [
  "Politique",
  "Procédure",
  "Instruction",
  "Preuve",
  "Registre",
  "Modèle",
  "Rapport",
  "Autre",
];
const emptyForm = {
  title: "",
  category: "Politique",
  status: "DRAFT",
  classification: "INTERNAL",
  visibility: "ORGANIZATION",
  content: "",
  ownerId: 0,
  versionComment: "",
};
type DocumentForm = typeof emptyForm;

function message(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? (error.response?.data?.message ?? "L’opération a échoué.")
    : "L’opération a échoué.";
}
function person(user: Pick<User, "firstName" | "lastName">) {
  return `${user.firstName} ${user.lastName}`;
}
function date(value: string | null, locale: "fr" | "en") {
  return value
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Sans expiration";
}

export function IsmsDocumentsPage() {
  const locale = useInterfaceLocale();
  const confirm = useConfirmation();
  const { user } = useAuth();
  const client = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCategory = searchParams.get("category")?.trim() || null;
  const setCategory = (category: string | null) =>
    setSearchParams(category ? { category } : {}, { replace: true });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<IsmsDocument | null>(null);
  const [form, setForm] = useState<DocumentForm>(emptyForm);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [aclUserId, setAclUserId] = useState("");
  const [aclPermission, setAclPermission] = useState("READ");
  const [sharePassword, setSharePassword] = useState("");
  const [shareExpiry, setShareExpiry] = useState("");
  const [createdUrl, setCreatedUrl] = useState("");
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [nextReviewAt, setNextReviewAt] = useState("");

  // Ce qui a été saisi ou généré pour un document ne doit jamais apparaître dans un autre :
  // lien de partage créé, date de revue, mot de passe, expiration, utilisateur d'ACL.
  const selectDocument = (id: number | null) => {
    setSelectedId(id);
    setCreatedUrl("");
    setNextReviewAt("");
    setSharePassword("");
    setShareExpiry("");
    setAclUserId("");
  };

  const list = useQuery({
    queryKey: ["isms-documents"],
    queryFn: async () =>
      (await api.get<IsmsDocument[]>("/isms-documents")).data,
  });
  const mandatory = useQuery({
    queryKey: ["isms-documents", "mandatory"],
    queryFn: async () =>
      (await api.get<MandatoryChecklist>("/isms-documents/mandatory")).data,
  });
  const detail = useQuery({
    queryKey: ["isms-documents", selectedId],
    queryFn: async () =>
      (await api.get<IsmsDocument>(`/isms-documents/${selectedId}`)).data,
    enabled: selectedId !== null,
  });
  const users = useQuery({
    queryKey: ["isms-document-collaborators"],
    queryFn: async () =>
      (await api.get<User[]>("/isms-documents/collaborators")).data,
  });
  const availableCategories = useMemo(
    () =>
      [
        ...new Set([
          ...categories,
          ...(list.data ?? []).map((item) => item.category),
        ]),
      ].sort((left, right) => left.localeCompare(right, "fr")),
    [list.data],
  );
  const summary = useMemo(
    () => summarizeDocuments(list.data ?? []),
    [list.data],
  );
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["isms-documents"] });
  };
  const save = useMutation({
    mutationFn: async () => {
      const response = editing
        ? await api.put<IsmsDocument>(`/isms-documents/${editing.id}`, form)
        : await api.post<IsmsDocument>("/isms-documents", form);
      if (wordFile) {
        const body = new FormData();
        body.append("file", wordFile);
        await api.post(`/isms-documents/${response.data.id}/file`, body, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      return response;
    },
    onSuccess: async (response) => {
      await refresh();
      setWordFile(null);
      setEditorOpen(false);
      selectDocument(response.data.id);
    },
    onError: (caught) => setError(message(caught)),
  });
  const fromTemplate = useMutation({
    mutationFn: async (key: string) =>
      (await api.post<IsmsDocument>("/isms-documents/from-template", { key }))
        .data,
    onSuccess: async (created) => {
      await refresh();
      setTab(0);
      selectDocument(created.id);
    },
    onError: async (caught) => {
      // Le modèle a déjà servi : on ouvre le document existant au lieu d'afficher une erreur.
      if (
        axios.isAxiosError<{ id?: number }>(caught) &&
        caught.response?.status === 409 &&
        caught.response.data?.id
      ) {
        setTab(0);
        selectDocument(caught.response.data.id);
        return;
      }
      setError(message(caught));
    },
  });
  const bulk = useMutation({
    mutationFn: async (input: {
      ids: number[];
      action: BulkAction;
      value: string | number | null;
    }) =>
      (
        await api.post<{
          updated: number;
          skipped: Array<{ id: number; reason: string }>;
        }>("/isms-documents/bulk", input)
      ).data,
    onSuccess: async (result) => {
      await refresh();
      const forbidden = result.skipped.filter(
        (item) => item.reason === "FORBIDDEN",
      ).length;
      const unchanged = result.skipped.filter(
        (item) => item.reason === "UNCHANGED",
      ).length;
      const notDraft = result.skipped.filter(
        (item) => item.reason === "NOT_DRAFT",
      ).length;
      setNotice(
        [
          `${result.updated} document(s) mis à jour`,
          unchanged ? `${unchanged} déjà dans cet état` : "",
          notDraft ? `${notDraft} ignoré(s) car pas en brouillon` : "",
          forbidden ? `${forbidden} ignoré(s) faute de droits` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    },
    onError: (caught) => setError(message(caught)),
  });
  const runBulk = async (
    action: BulkAction,
    value: string | number | null,
    ids: number[],
  ) => {
    if (
      action === "ARCHIVE" &&
      !(await confirm({
        message: "confirmation.archiveDocuments",
        values: { count: ids.length },
      }))
    )
      return;
    await bulk.mutateAsync({ ids, action, value }).catch(() => undefined);
  };
  const importFiles = useMutation({
    mutationFn: async (files: File[]) => {
      let created = 0;
      let failed = 0;
      for (const file of files) {
        try {
          const title = titleFromFileName(file.name);
          const response = await api.post<IsmsDocument>("/isms-documents", {
            ...emptyForm,
            title,
            category: selectedCategory ?? "Autre",
            versionComment: "Importé par glisser-déposer",
          });
          const body = new FormData();
          body.append("file", file);
          await api.post(`/isms-documents/${response.data.id}/file`, body, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          created += 1;
        } catch {
          failed += 1;
        }
      }
      return { created, failed };
    },
    onSuccess: async ({ created, failed }) => {
      await refresh();
      setNotice(
        [
          created
            ? `${created} document(s) créé(s) depuis des fichiers Word`
            : "",
          failed ? `${failed} fichier(s) n’ont pas pu être importés` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    },
  });
  const dropFiles = (list: FileList | null) => {
    setDragging(false);
    const { accepted, rejected } = sortDroppedFiles(Array.from(list ?? []));
    if (rejected.length > 0) {
      setError(
        `${rejected.length} fichier(s) refusé(s) : seuls les documents Word .doc ou .docx de 10 Mo maximum sont acceptés (20 fichiers par dépôt).`,
      );
    }
    if (accepted.length > 0) importFiles.mutate(accepted);
  };
  const deleteFile = useMutation({
    mutationFn: (id: number) => api.delete(`/isms-documents/${id}/file`),
    onSuccess: refresh,
    onError: (caught) => setError(message(caught)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/isms-documents/${id}`),
    onSuccess: async () => {
      selectDocument(null);
      await refresh();
    },
    onError: (caught) => setError(message(caught)),
  });
  const saveAcl = useMutation({
    mutationFn: () =>
      api.post(`/isms-documents/${selectedId}/acl`, {
        userId: Number(aclUserId),
        permission: aclPermission,
      }),
    onSuccess: async () => {
      setAclUserId("");
      await refresh();
    },
    onError: (caught) => setError(message(caught)),
  });
  const deleteAcl = useMutation({
    mutationFn: (id: number) =>
      api.delete(`/isms-documents/${selectedId}/acl/${id}`),
    onSuccess: refresh,
    onError: (caught) => setError(message(caught)),
  });
  const createShare = useMutation({
    mutationFn: () =>
      api.post<{ url: string }>(`/isms-documents/${selectedId}/shares`, {
        password: sharePassword,
        expiresAt: shareExpiry ? new Date(shareExpiry).toISOString() : null,
      }),
    onSuccess: async ({ data }) => {
      setCreatedUrl(data.url);
      setSharePassword("");
      setShareExpiry("");
      await refresh();
    },
    onError: (caught) => setError(message(caught)),
  });
  const revokeShare = useMutation({
    mutationFn: (id: number) =>
      api.delete(`/isms-documents/${selectedId}/shares/${id}`),
    onSuccess: refresh,
    onError: (caught) => setError(message(caught)),
  });
  const restore = useMutation({
    mutationFn: (id: number) =>
      api.post(`/isms-documents/${selectedId}/versions/${id}/restore`),
    onSuccess: refresh,
    onError: (caught) => setError(message(caught)),
  });
  const approve = useMutation({
    mutationFn: () =>
      api.post(`/isms-documents/${selectedId}/approve`, {
        nextReviewAt,
        version: current?.currentVersion,
      }),
    onSuccess: async () => {
      setNextReviewAt("");
      await refresh();
    },
    onError: async (caught) => {
      setError(message(caught));
      // Version dépassée : on recharge pour que la nouvelle soit relue avant d'approuver.
      await refresh();
    },
  });

  const openCreate = () => {
    setEditing(null);
    setWordFile(null);
    // Dans une catégorie, un nouveau document y est classé d'office.
    setForm({
      ...emptyForm,
      category: selectedCategory ?? emptyForm.category,
      ownerId: user?.id ?? 0,
    });
    setError("");
    setEditorOpen(true);
  };
  const openEdit = (document: IsmsDocument) => {
    setEditing(document);
    setWordFile(null);
    setForm({
      title: document.title,
      category: document.category,
      status: document.status,
      classification: document.classification,
      visibility: document.visibility,
      content: document.content ?? "",
      ownerId: document.owner.id,
      versionComment: "",
    });
    setError("");
    setEditorOpen(true);
  };
  const downloadWord = async (document: IsmsDocument) => {
    try {
      const response = await api.get(`/isms-documents/${document.id}/file`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.file?.name ?? "document.docx";
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(message(caught));
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const current = detail.data;

  const hasFiles = (event: DragEvent<HTMLElement>) =>
    Array.from(event.dataTransfer.types).includes("Files");
  return (
    <Stack
      spacing={3}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dropFiles(event.dataTransfer.files);
      }}
      sx={{
        borderRadius: 2,
        outline: dragging ? "2px dashed" : "2px dashed transparent",
        outlineColor: dragging ? "primary.main" : "transparent",
        outlineOffset: 8,
      }}
    >
      {dragging && (
        <Alert severity="info" icon={<AttachFileOutlined />}>
          Relâchez pour créer un document par fichier Word (.doc, .docx).
        </Alert>
      )}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        gap={2}
      >
        <Box>
          <Typography variant="h4" fontWeight={750}>
            Documents du SMSI
          </Typography>
          <Typography color="text.secondary">
            Politiques, procédures, registres et preuves : recherchez, filtrez
            et classez vos documents. Glissez des fichiers Word ici pour les
            ajouter.
          </Typography>
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="flex-start">
          <ExportMenu
            registers={[{ id: "isms-documents", label: "Documents SMSI" }]}
          />
          <Button
            variant="contained"
            startIcon={<AddOutlined />}
            onClick={openCreate}
          >
            Nouveau document
          </Button>
        </Stack>
      </Stack>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Chip label={`${summary.total} document(s)`} />
        <Chip color="success" label={`${summary.approved} approuvé(s)`} />
        <Chip label={`${summary.inProgress} en cours`} />
        <Chip
          color={summary.reviewOverdue ? "error" : "default"}
          label={`${summary.reviewOverdue} revue(s) en retard`}
        />
        <Chip
          color={summary.reviewSoon ? "warning" : "default"}
          label={`${summary.reviewSoon} revue(s) sous 30 jours`}
        />
      </Stack>
      {mandatory.data && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6">
              Informations documentées exigées (ISO/IEC 27001)
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={1.5}>
              {mandatory.data.summary.approved} sur{" "}
              {mandatory.data.summary.total} couverte(s) par un document
              approuvé et à jour. Repère de pilotage : le contenu reste à
              vérifier.
            </Typography>
            <Stack gap={1}>
              {mandatory.data.items.map((item) => (
                <Stack
                  key={item.key}
                  direction="row"
                  gap={1}
                  alignItems="center"
                  flexWrap="wrap"
                >
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`§ ${item.clause}`}
                  />
                  <Typography sx={{ minWidth: 260, flex: 1 }}>
                    {item.title[locale]}
                  </Typography>
                  <Chip
                    size="small"
                    color={mandatoryStateLabels[item.state].color}
                    label={mandatoryStateLabels[item.state].label}
                  />
                  {item.state === "MISSING" && (
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={fromTemplate.isPending}
                      onClick={() => fromTemplate.mutate(item.key)}
                    >
                      Créer depuis un modèle
                    </Button>
                  )}
                  {item.documents.slice(0, 2).map((linked) => (
                    <Button
                      key={linked.id}
                      size="small"
                      onClick={() => {
                        selectDocument(linked.id);
                        setTab(0);
                      }}
                    >
                      {linked.title}
                    </Button>
                  ))}
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError("")}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      {list.isError && (
        <Alert severity="error">Impossible de charger les documents.</Alert>
      )}
      <DocumentBrowser
        documents={list.data ?? []}
        loading={list.isLoading}
        userId={user?.id ?? 0}
        locale={locale}
        category={selectedCategory}
        onCategoryChange={setCategory}
        collaborators={users.data ?? []}
        onBulk={runBulk}
        onOpen={(document) => {
          selectDocument(document.id);
          setTab(0);
        }}
        onEdit={async (document) => {
          try {
            const full = (
              await api.get<IsmsDocument>(`/isms-documents/${document.id}`)
            ).data;
            openEdit(full);
          } catch (caught) {
            setError(message(caught));
          }
        }}
      />

      <Dialog
        open={selectedId !== null}
        onClose={() => selectDocument(null)}
        fullWidth
        maxWidth="lg"
        fullScreen={false}
      >
        <DialogTitle>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Box>
              {current?.title ?? "Chargement…"}
              <Typography
                variant="caption"
                display="block"
                color="text.secondary"
              >
                Version {current?.currentVersion}
              </Typography>
            </Box>
            {current?.permissions.edit && (
              <Button
                startIcon={<EditOutlined />}
                onClick={() => openEdit(current)}
              >
                Modifier
              </Button>
            )}
          </Stack>
        </DialogTitle>
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant="scrollable"
        >
          <Tab label="Document" />
          <Tab
            label="Versions"
            icon={<HistoryOutlined />}
            iconPosition="start"
          />
          <Tab
            label="Accès"
            icon={<PersonAddOutlined />}
            iconPosition="start"
          />
          <Tab label="Partages" icon={<ShareOutlined />} iconPosition="start" />
        </Tabs>
        <DialogContent dividers sx={{ minHeight: 360 }}>
          {current && tab === 0 && (
            <Stack spacing={2}>
              <Stack direction="row" gap={1} flexWrap="wrap">
                <Chip label={current.category} color="primary" />
                <Chip label={statusLabels[current.status]} />
                <Chip label={classificationLabels[current.classification]} />
                <Chip
                  label={
                    current.visibility === "RESTRICTED"
                      ? "Accès restreint"
                      : "Organisation"
                  }
                />
              </Stack>
              {current.status === "APPROVED" && current.approval.approvedBy && (
                <Alert
                  severity={
                    current.approval.reviewOverdue ? "warning" : "success"
                  }
                  icon={<TaskAltOutlined />}
                >
                  Approuvé par {person(current.approval.approvedBy)} le{" "}
                  {date(current.approval.approvedAt, locale)}. Prochaine revue :{" "}
                  {date(current.approval.nextReviewAt, locale)}.
                </Alert>
              )}
              {current.permissions.manage && current.status !== "APPROVED" && (
                <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                  <TextField
                    label="Prochaine revue"
                    type="date"
                    value={nextReviewAt}
                    onChange={(event) => setNextReviewAt(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    fullWidth
                  />
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<TaskAltOutlined />}
                    disabled={!nextReviewAt || approve.isPending}
                    onClick={() => approve.mutate()}
                  >
                    Approuver
                  </Button>
                </Stack>
              )}
              <Box
                sx={{
                  bgcolor: "grey.50",
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  p: { xs: 2, md: 3 },
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                }}
              >
                {current.content || (
                  <Typography color="text.secondary">Document vide</Typography>
                )}
              </Box>
              {current.file && (
                <Alert
                  severity="info"
                  icon={<AttachFileOutlined />}
                  action={
                    <Stack direction="row">
                      <Button
                        startIcon={<DownloadOutlined />}
                        onClick={() => downloadWord(current)}
                      >
                        Télécharger
                      </Button>
                      {current.permissions.edit && (
                        <Button
                          color="error"
                          onClick={() => deleteFile.mutate(current.id)}
                        >
                          Retirer
                        </Button>
                      )}
                    </Stack>
                  }
                >
                  {current.file.name} — {Math.ceil(current.file.size / 1024)} Ko
                </Alert>
              )}
            </Stack>
          )}
          {current && tab === 1 && (
            <Stack divider={<Divider />} spacing={0}>
              {current.versions?.map((version) => (
                <Stack
                  key={version.id}
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  py={2}
                  gap={1}
                >
                  <Box>
                    <Typography fontWeight={700}>
                      Version {version.versionNumber}
                    </Typography>
                    <Typography variant="body2">
                      {version.comment ?? "Sans commentaire"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {person(version.author)} ·{" "}
                      {date(version.createdAt, locale)}
                    </Typography>
                    {version.fileName && (
                      <Typography
                        variant="caption"
                        display="block"
                        color="text.secondary"
                      >
                        Fichier : {version.fileName} · SHA-256{" "}
                        {version.fileChecksum?.slice(0, 12)}…
                      </Typography>
                    )}
                  </Box>
                  {current.permissions.edit &&
                    version.versionNumber !== current.currentVersion && (
                      <Button
                        startIcon={<RestoreOutlined />}
                        onClick={() => restore.mutate(version.id)}
                      >
                        Restaurer
                      </Button>
                    )}
                </Stack>
              ))}
            </Stack>
          )}
          {current && tab === 2 && (
            <Stack spacing={2}>
              {current.permissions.manage ? (
                <>
                  <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                    <FormControl fullWidth>
                      <InputLabel>Utilisateur</InputLabel>
                      <Select
                        label="Utilisateur"
                        value={aclUserId}
                        onChange={(event) => setAclUserId(event.target.value)}
                      >
                        {users.data
                          ?.filter((user) => user.id !== current.owner.id)
                          .map((user) => (
                            <MenuItem key={user.id} value={user.id}>
                              {person(user)} — {user.email}
                            </MenuItem>
                          ))}
                      </Select>
                    </FormControl>
                    <FormControl sx={{ minWidth: 150 }}>
                      <InputLabel>Permission</InputLabel>
                      <Select
                        label="Permission"
                        value={aclPermission}
                        onChange={(event) =>
                          setAclPermission(event.target.value)
                        }
                      >
                        <MenuItem value="READ">Lecture</MenuItem>
                        <MenuItem value="EDIT">Édition</MenuItem>
                        <MenuItem value="MANAGE">Gestion</MenuItem>
                      </Select>
                    </FormControl>
                    <Button
                      variant="contained"
                      disabled={!aclUserId}
                      onClick={() => saveAcl.mutate()}
                    >
                      Ajouter
                    </Button>
                  </Stack>
                </>
              ) : (
                <Alert severity="info">
                  Vous pouvez consulter ce document mais pas administrer ses
                  accès.
                </Alert>
              )}
              <Divider />
              <Typography fontWeight={700}>
                Propriétaire : {person(current.owner)}
              </Typography>
              {current.acl?.map((entry) => (
                <Stack
                  key={entry.id}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Box>
                    <Typography>{person(entry.user)}</Typography>
                    <Typography variant="caption">
                      {entry.user.email} · {enumLabel(entry.permission)}
                    </Typography>
                  </Box>
                  {current.permissions.manage && (
                    <IconButton
                      aria-label="Supprimer l’accès"
                      onClick={() => deleteAcl.mutate(entry.id)}
                    >
                      <DeleteOutline />
                    </IconButton>
                  )}
                </Stack>
              ))}
            </Stack>
          )}
          {current && tab === 3 && (
            <Stack spacing={2}>
              {current.permissions.manage ? (
                <>
                  <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                    <TextField
                      label={
                        ["CONFIDENTIAL", "RESTRICTED"].includes(
                          current.classification,
                        )
                          ? "Mot de passe (obligatoire)"
                          : "Mot de passe (facultatif)"
                      }
                      type="password"
                      value={sharePassword}
                      onChange={(event) => setSharePassword(event.target.value)}
                      helperText="8 caractères minimum"
                      fullWidth
                    />
                    <TextField
                      label="Expiration"
                      type="datetime-local"
                      value={shareExpiry}
                      onChange={(event) => setShareExpiry(event.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                      fullWidth
                    />
                    <Button
                      variant="contained"
                      startIcon={<LinkOutlined />}
                      onClick={() => createShare.mutate()}
                    >
                      Créer
                    </Button>
                  </Stack>
                  {current.classification === "RESTRICTED" && (
                    <Alert severity="info">
                      Un document restreint exige un mot de passe et une
                      expiration maximale de 30 jours.
                    </Alert>
                  )}
                  {createdUrl && (
                    <Alert
                      severity="success"
                      action={
                        <Button
                          onClick={() =>
                            navigator.clipboard.writeText(createdUrl)
                          }
                        >
                          Copier
                        </Button>
                      }
                    >
                      Lien créé : {createdUrl}
                    </Alert>
                  )}
                </>
              ) : (
                <Alert severity="info">
                  Seul un gestionnaire peut créer un partage.
                </Alert>
              )}
              <Divider />
              {current.shares?.map((share) => (
                <Stack
                  key={share.id}
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  py={1}
                  gap={1}
                >
                  <Box>
                    <Stack direction="row" gap={1}>
                      <Chip
                        size="small"
                        color={share.available ? "success" : "default"}
                        label={
                          share.available
                            ? "Actif"
                            : share.expired
                              ? "Expiré"
                              : share.enabled
                                ? "Document non approuvé"
                                : "Révoqué"
                        }
                      />
                      {share.hasPassword && (
                        <Chip
                          size="small"
                          icon={<LockOutlined />}
                          label="Protégé"
                        />
                      )}
                    </Stack>
                    <Typography variant="body2" mt={1}>
                      Expiration : {date(share.expiresAt, locale)} ·{" "}
                      {share.accessCount} consultation(s)
                    </Typography>
                  </Box>
                  {share.available && current.permissions.manage && (
                    <Button
                      color="error"
                      onClick={() => revokeShare.mutate(share.id)}
                    >
                      Révoquer
                    </Button>
                  )}
                </Stack>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {current?.permissions.manage && (
            <Tooltip title="Suppression définitive">
              <Button
                color="error"
                startIcon={<DeleteOutline />}
                onClick={async () => {
                  if (
                    await confirm({
                      message: "confirmation.deleteDocument",
                      values: { name: current.title },
                    })
                  )
                    remove.mutate(current.id);
                }}
              >
                Supprimer
              </Button>
            </Tooltip>
          )}
          <Button onClick={() => selectDocument(null)}>Fermer</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <Box component="form" onSubmit={submit}>
          <DialogTitle>
            {editing ? "Modifier le document" : "Nouveau document ISMS"}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField
                required
                label="Titre"
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
              />
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Autocomplete
                    freeSolo
                    options={availableCategories}
                    value={form.category}
                    onInputChange={(_, value) =>
                      setForm({ ...form, category: value })
                    }
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        required
                        label="Catégorie"
                        helperText="Choisissez une catégorie ou créez-en une nouvelle"
                      />
                    )}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth>
                    <InputLabel>Statut</InputLabel>
                    <Select
                      label="Statut"
                      value={form.status}
                      onChange={(event) =>
                        setForm({ ...form, status: event.target.value })
                      }
                    >
                      {[
                        ...new Set([
                          "DRAFT",
                          "IN_REVIEW",
                          ...(editing ? [editing.status] : []),
                          ...(editing?.permissions.manage ? ["ARCHIVED"] : []),
                        ]),
                      ].map((item) => (
                        <MenuItem key={item} value={item}>
                          {statusLabels[item as keyof typeof statusLabels]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth>
                    <InputLabel>Classification</InputLabel>
                    <Select
                      label="Classification"
                      value={form.classification}
                      onChange={(event) =>
                        setForm({ ...form, classification: event.target.value })
                      }
                    >
                      {Object.entries(classificationLabels).map(
                        ([item, label]) => (
                          <MenuItem key={item} value={item}>
                            {label}
                          </MenuItem>
                        ),
                      )}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth>
                    <InputLabel>Visibilité</InputLabel>
                    <Select
                      label="Visibilité"
                      value={form.visibility}
                      onChange={(event) =>
                        setForm({ ...form, visibility: event.target.value })
                      }
                    >
                      <MenuItem value="ORGANIZATION">
                        Toute l’organisation
                      </MenuItem>
                      <MenuItem value="RESTRICTED">
                        Propriétaire et ACL
                      </MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
              {users.data && (
                <FormControl fullWidth>
                  <InputLabel>Propriétaire</InputLabel>
                  <Select
                    label="Propriétaire"
                    value={form.ownerId}
                    onChange={(event) =>
                      setForm({ ...form, ownerId: Number(event.target.value) })
                    }
                  >
                    {users.data.map((user) => (
                      <MenuItem key={user.id} value={user.id}>
                        {person(user)} — {user.email}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
              <TextField
                label="Contenu (Markdown accepté)"
                value={form.content}
                onChange={(event) =>
                  setForm({ ...form, content: event.target.value })
                }
                multiline
                minRows={12}
              />
              <Button
                component="label"
                variant="outlined"
                startIcon={<AttachFileOutlined />}
              >
                {wordFile
                  ? wordFile.name
                  : editing?.file
                    ? "Remplacer le fichier Word"
                    : "Joindre un document Word"}
                <input
                  hidden
                  type="file"
                  accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(event) =>
                    setWordFile(event.target.files?.[0] ?? null)
                  }
                />
              </Button>
              <Typography variant="caption" color="text.secondary">
                Markdown et fichier Word peuvent être utilisés ensemble. Taille
                maximale : 10 Mo.
              </Typography>
              <TextField
                label="Commentaire de version"
                value={form.versionComment}
                onChange={(event) =>
                  setForm({ ...form, versionComment: event.target.value })
                }
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditorOpen(false)}>Annuler</Button>
            <Button type="submit" variant="contained" disabled={save.isPending}>
              Enregistrer
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Stack>
  );
}
