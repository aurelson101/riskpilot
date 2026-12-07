import {
  AttachFileOutlined,
  EditOutlined,
  FilterAltOffOutlined,
  FolderOutlined,
  LockOutlined,
  SearchOutlined,
  ViewAgendaOutlined,
  ViewListOutlined,
} from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Pagination,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import type { IsmsDocument, User } from "../../api/types";
import { ExportMenu } from "../ExportMenu";
import {
  activeFilterCount,
  categoryCounts,
  classificationLabels,
  emptyFilters,
  filterDocuments,
  isReviewDue,
  paginate,
  sortDocuments,
  statusLabels,
  type DocumentFilters,
  type SortDirection,
  type SortKey,
} from "../../pages/ismsDocuments";

export type BulkAction =
  "ARCHIVE" | "CATEGORY" | "CLASSIFICATION" | "OWNER" | "REVIEW";
type ViewMode = "cards" | "list";
const VIEW_KEY = "riskpilot.isms.view";
const SIZE_KEY = "riskpilot.isms.pageSize";
const PAGE_SIZES = [12, 24, 48];

const sortLabels: Record<SortKey, string> = {
  updatedAt: "Dernière modification",
  title: "Titre",
  category: "Catégorie",
  status: "Statut",
  nextReviewAt: "Prochaine revue",
};

function formatDate(value: string | null, locale: "fr" | "en", empty = "—") {
  return value
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
        new Date(value),
      )
    : empty;
}

function readStored<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = localStorage.getItem(key);
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Navigateur de documents façon GED : catégories avec compteurs, recherche plein texte, filtres combinables, tri,
 * pagination et deux présentations (cartes ou liste), mémorisées d'une visite à l'autre.
 */
export function DocumentBrowser({
  documents,
  loading,
  userId,
  locale,
  category,
  onCategoryChange,
  onOpen,
  onEdit,
  collaborators,
  onBulk,
}: {
  documents: IsmsDocument[];
  loading: boolean;
  userId: number;
  locale: "fr" | "en";
  category: string | null;
  onCategoryChange: (category: string | null) => void;
  onOpen: (document: IsmsDocument) => void;
  onEdit: (document: IsmsDocument) => void;
  collaborators: Array<Pick<User, "id" | "firstName" | "lastName">>;
  /** Applique une action groupée ; la page confirme, appelle l'API et affiche le résultat. */
  onBulk: (
    action: BulkAction,
    value: string | number | null,
    ids: number[],
  ) => Promise<void>;
}) {
  const [filters, setFilters] = useState<DocumentFilters>(emptyFilters);
  const [sortKey, setSortKey] = useState<SortKey>("updatedAt");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [view, setView] = useState<ViewMode>(() =>
    readStored(VIEW_KEY, ["cards", "list"] as const, "cards"),
  );
  const [pageSize, setPageSize] = useState(() =>
    Number(readStored(SIZE_KEY, ["12", "24", "48"] as const, "12")),
  );
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkDialog, setBulkDialog] = useState<"CATEGORY" | "OWNER" | null>(
    null,
  );
  const [bulkValue, setBulkValue] = useState("");
  const [classMenu, setClassMenu] = useState<HTMLElement | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // La catégorie vient de l'adresse (lien partageable) : on la fait entrer dans les filtres.
  const effective: DocumentFilters = { ...filters, category };
  const categories = useMemo(() => categoryCounts(documents), [documents]);
  const results = useMemo(
    () =>
      sortDocuments(
        filterDocuments(documents, effective, userId),
        sortKey,
        direction,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [documents, filters, category, userId, sortKey, direction],
  );
  const pageData = paginate(results, page, pageSize);
  const activeCount = activeFilterCount(effective);

  // Une sélection ne survit pas à un changement de filtre : on n'agit jamais sur des documents qu'on ne voit plus.
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [filters, category, pageSize]);

  const toggleSelected = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pageIds = pageData.items.map((item) => item.id);
  const allOnPage =
    pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const togglePage = () =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of pageIds) {
        if (allOnPage) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  const runBulk = async (action: BulkAction, value: string | number | null) => {
    setBulkBusy(true);
    try {
      await onBulk(action, value, [...selected]);
      setSelected(new Set());
      setBulkDialog(null);
      setBulkValue("");
    } finally {
      setBulkBusy(false);
    }
  };
  const update = (patch: Partial<DocumentFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const reset = () => {
    setFilters(emptyFilters);
    onCategoryChange(null);
  };
  const changeView = (next: ViewMode | null) => {
    if (!next) return;
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };
  const changeSize = (size: number) => {
    setPageSize(size);
    localStorage.setItem(SIZE_KEY, String(size));
  };
  const sortBy = (key: SortKey) => {
    if (key === sortKey) setDirection(direction === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setDirection(key === "updatedAt" ? "desc" : "asc");
    }
  };

  const flags = (item: IsmsDocument) => (
    <>
      <Chip
        size="small"
        color={item.status === "APPROVED" ? "success" : "default"}
        label={statusLabels[item.status]}
      />
      {isReviewDue(item) && (
        <Chip
          size="small"
          color={item.approval.reviewOverdue ? "error" : "warning"}
          label={
            item.approval.reviewOverdue ? "Revue en retard" : "Revue à faire"
          }
        />
      )}
      {item.file && (
        <Tooltip title={item.file.name}>
          <AttachFileOutlined fontSize="small" color="action" />
        </Tooltip>
      )}
    </>
  );

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 3 }}>
        <Paper variant="outlined">
          <List
            dense
            aria-label="Catégories"
            sx={{
              display: "flex",
              flexDirection: { xs: "row", md: "column" },
              overflowX: { xs: "auto", md: "visible" },
              p: 0.5,
            }}
          >
            <ListItemButton
              selected={category === null}
              onClick={() => onCategoryChange(null)}
              sx={{ borderRadius: 1, flexShrink: 0 }}
            >
              <FolderOutlined fontSize="small" sx={{ mr: 1 }} />
              <ListItemText primary="Toutes les catégories" />
              <Chip size="small" label={documents.length} />
            </ListItemButton>
            {categories.map((item) => (
              <ListItemButton
                key={item.category}
                selected={category === item.category}
                onClick={() => onCategoryChange(item.category)}
                sx={{ borderRadius: 1, flexShrink: 0 }}
              >
                <FolderOutlined fontSize="small" sx={{ mr: 1 }} />
                <ListItemText primary={item.category} />
                <Chip size="small" label={item.count} />
              </ListItemButton>
            ))}
          </List>
        </Paper>
      </Grid>

      <Grid size={{ xs: 12, md: 9 }}>
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", md: "row" }} gap={1.5}>
            <TextField
              label="Rechercher"
              placeholder="Titre, catégorie, propriétaire, contenu…"
              value={filters.query}
              onChange={(event) => update({ query: event.target.value })}
              fullWidth
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlined />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              select
              label="Statut"
              value={filters.status}
              onChange={(event) => update({ status: event.target.value })}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">Tous les statuts</MenuItem>
              {Object.entries(statusLabels).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Classification"
              value={filters.classification}
              onChange={(event) =>
                update({ classification: event.target.value })
              }
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="">Toutes les classifications</MenuItem>
              {Object.entries(classificationLabels).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>

          <Stack
            direction={{ xs: "column", md: "row" }}
            gap={1.5}
            alignItems={{ md: "center" }}
            justifyContent="space-between"
          >
            <Stack direction="row" gap={2} flexWrap="wrap">
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.mine}
                    onChange={(_, checked) => update({ mine: checked })}
                  />
                }
                label="Mes documents"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.reviewDue}
                    onChange={(_, checked) => update({ reviewDue: checked })}
                  />
                }
                label="Revue à faire"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.withFile}
                    onChange={(_, checked) => update({ withFile: checked })}
                  />
                }
                label="Avec fichier Word"
              />
            </Stack>
            <Stack direction="row" gap={1} alignItems="center">
              <TextField
                select
                size="small"
                label="Trier par"
                value={sortKey}
                onChange={(event) => sortBy(event.target.value as SortKey)}
                sx={{ minWidth: 190 }}
              >
                {Object.entries(sortLabels).map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                size="small"
                onClick={() =>
                  setDirection(direction === "asc" ? "desc" : "asc")
                }
                aria-label="Inverser le tri"
              >
                {direction === "asc" ? "↑ Croissant" : "↓ Décroissant"}
              </Button>
              <ToggleButtonGroup
                size="small"
                exclusive
                value={view}
                onChange={(_, next: ViewMode | null) => changeView(next)}
                aria-label="Présentation"
              >
                <ToggleButton value="cards" aria-label="Affichage en cartes">
                  <ViewAgendaOutlined fontSize="small" />
                </ToggleButton>
                <ToggleButton value="list" aria-label="Affichage en liste">
                  <ViewListOutlined fontSize="small" />
                </ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          </Stack>

          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography variant="body2" color="text.secondary">
              {`${pageData.total} document(s)`}
              {category ? ` dans « ${category} »` : ""}
            </Typography>
            {activeCount > 0 && (
              <Button
                size="small"
                startIcon={<FilterAltOffOutlined />}
                onClick={reset}
              >
                {`Réinitialiser les filtres (${activeCount})`}
              </Button>
            )}
          </Stack>

          {selected.size > 0 && (
            <Paper
              variant="outlined"
              sx={{ p: 1.5, borderColor: "primary.main" }}
              role="toolbar"
              aria-label="Actions groupées"
            >
              <Stack
                direction={{ xs: "column", md: "row" }}
                gap={1}
                alignItems={{ md: "center" }}
              >
                <Typography fontWeight={700} sx={{ flex: 1 }}>
                  {`${selected.size} document(s) sélectionné(s)`}
                  {results.length > selected.size && (
                    <Button
                      size="small"
                      onClick={() =>
                        setSelected(new Set(results.map((item) => item.id)))
                      }
                    >
                      {`Sélectionner les ${results.length} résultats`}
                    </Button>
                  )}
                </Typography>
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={bulkBusy}
                    onClick={() => setBulkDialog("CATEGORY")}
                  >
                    Changer de catégorie
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={bulkBusy}
                    onClick={(event) => setClassMenu(event.currentTarget)}
                  >
                    Changer de classification
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={bulkBusy}
                    onClick={() => setBulkDialog("OWNER")}
                  >
                    Changer de propriétaire
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={bulkBusy}
                    onClick={() => void runBulk("REVIEW", null)}
                  >
                    Envoyer en revue
                  </Button>
                  <ExportMenu
                    size="small"
                    label="Exporter la sélection"
                    registers={[
                      {
                        id: "isms-documents",
                        label: "Documents SMSI",
                        query: `ids=${[...selected].join(",")}`,
                      },
                    ]}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={bulkBusy}
                    onClick={() => void runBulk("ARCHIVE", null)}
                  >
                    Archiver
                  </Button>
                  <Button size="small" onClick={() => setSelected(new Set())}>
                    Tout désélectionner
                  </Button>
                </Stack>
              </Stack>
              <Menu
                anchorEl={classMenu}
                open={classMenu !== null}
                onClose={() => setClassMenu(null)}
              >
                {Object.entries(classificationLabels).map(([value, label]) => (
                  <MenuItem
                    key={value}
                    onClick={() => {
                      setClassMenu(null);
                      void runBulk("CLASSIFICATION", value);
                    }}
                  >
                    {label}
                  </MenuItem>
                ))}
              </Menu>
            </Paper>
          )}

          {!loading && pageData.total === 0 && (
            <Alert severity="info">
              Aucun document ne correspond à ces critères.
            </Alert>
          )}

          {view === "cards" ? (
            <Grid container spacing={2}>
              {pageData.items.map((item) => (
                <Grid key={item.id} size={{ xs: 12, lg: 6, xl: 4 }}>
                  <Card
                    variant="outlined"
                    sx={{
                      height: "100%",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        gap={1}
                      >
                        <Checkbox
                          size="small"
                          sx={{ mt: -0.5, ml: -1 }}
                          checked={selected.has(item.id)}
                          onChange={() => toggleSelected(item.id)}
                          slotProps={{
                            input: {
                              "aria-label": `Sélectionner ${item.title}`,
                            },
                          }}
                        />
                        <Typography variant="h6" sx={{ flex: 1 }}>
                          {item.title}
                        </Typography>
                        <Chip size="small" label={`v${item.currentVersion}`} />
                      </Stack>
                      <Stack
                        direction="row"
                        gap={1}
                        flexWrap="wrap"
                        mt={1.5}
                        alignItems="center"
                      >
                        <Chip
                          size="small"
                          label={item.category}
                          color="primary"
                          variant="outlined"
                        />
                        {flags(item)}
                        <Chip
                          size="small"
                          icon={
                            item.visibility === "RESTRICTED" ? (
                              <LockOutlined />
                            ) : undefined
                          }
                          label={classificationLabels[item.classification]}
                        />
                      </Stack>
                      <Typography variant="body2" color="text.secondary" mt={2}>
                        {item.excerpt || "Aucun résumé disponible."}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" mt={2}>
                        {`Propriétaire : ${item.owner.firstName} ${item.owner.lastName}`}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {`Mis à jour ${formatDate(item.updatedAt, locale)} · prochaine revue : ${formatDate(item.approval.nextReviewAt, locale, "non planifiée")}`}
                      </Typography>
                    </CardContent>
                    <CardActions>
                      <Button onClick={() => onOpen(item)}>Ouvrir</Button>
                      {item.permissions.edit && (
                        <IconButton
                          aria-label="Modifier"
                          onClick={() => onEdit(item)}
                        >
                          <EditOutlined />
                        </IconButton>
                      )}
                    </CardActions>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small" aria-label="Documents">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={allOnPage}
                        indeterminate={
                          !allOnPage && pageIds.some((id) => selected.has(id))
                        }
                        onChange={togglePage}
                        slotProps={{
                          input: { "aria-label": "Sélectionner la page" },
                        }}
                      />
                    </TableCell>
                    {(
                      [
                        ["title", "Titre"],
                        ["category", "Catégorie"],
                        ["status", "Statut"],
                      ] as Array<[SortKey, string]>
                    ).map(([key, label]) => (
                      <TableCell
                        key={key}
                        sortDirection={sortKey === key ? direction : false}
                      >
                        <TableSortLabel
                          active={sortKey === key}
                          direction={sortKey === key ? direction : "asc"}
                          onClick={() => sortBy(key)}
                        >
                          {label}
                        </TableSortLabel>
                      </TableCell>
                    ))}
                    <TableCell>Classification</TableCell>
                    <TableCell>Version</TableCell>
                    <TableCell>Propriétaire</TableCell>
                    <TableCell
                      sortDirection={
                        sortKey === "nextReviewAt" ? direction : false
                      }
                    >
                      <TableSortLabel
                        active={sortKey === "nextReviewAt"}
                        direction={
                          sortKey === "nextReviewAt" ? direction : "asc"
                        }
                        onClick={() => sortBy("nextReviewAt")}
                      >
                        Prochaine revue
                      </TableSortLabel>
                    </TableCell>
                    <TableCell
                      sortDirection={
                        sortKey === "updatedAt" ? direction : false
                      }
                    >
                      <TableSortLabel
                        active={sortKey === "updatedAt"}
                        direction={sortKey === "updatedAt" ? direction : "asc"}
                        onClick={() => sortBy("updatedAt")}
                      >
                        Modifié
                      </TableSortLabel>
                    </TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageData.items.map((item) => (
                    <TableRow
                      key={item.id}
                      hover
                      selected={selected.has(item.id)}
                    >
                      <TableCell padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={selected.has(item.id)}
                          onChange={() => toggleSelected(item.id)}
                          slotProps={{
                            input: {
                              "aria-label": `Sélectionner ${item.title}`,
                            },
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          onClick={() => onOpen(item)}
                          sx={{
                            textAlign: "left",
                            textTransform: "none",
                            p: 0,
                            minWidth: 0,
                          }}
                        >
                          {item.title}
                        </Button>
                      </TableCell>
                      <TableCell>{item.category}</TableCell>
                      <TableCell>
                        <Stack
                          direction="row"
                          gap={0.5}
                          flexWrap="wrap"
                          alignItems="center"
                        >
                          {flags(item)}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {classificationLabels[item.classification]}
                      </TableCell>
                      <TableCell>{`v${item.currentVersion}`}</TableCell>
                      <TableCell>{`${item.owner.firstName} ${item.owner.lastName}`}</TableCell>
                      <TableCell>
                        {formatDate(item.approval.nextReviewAt, locale)}
                      </TableCell>
                      <TableCell>
                        {formatDate(item.updatedAt, locale)}
                      </TableCell>
                      <TableCell align="right">
                        {item.permissions.edit && (
                          <IconButton
                            size="small"
                            aria-label={`Modifier ${item.title}`}
                            onClick={() => onEdit(item)}
                          >
                            <EditOutlined fontSize="small" />
                          </IconButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {pageData.total > 0 && (
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems="center"
              gap={1}
            >
              <TextField
                select
                size="small"
                label="Par page"
                value={pageSize}
                onChange={(event) => changeSize(Number(event.target.value))}
                sx={{ minWidth: 110 }}
              >
                {PAGE_SIZES.map((size) => (
                  <MenuItem key={size} value={size}>
                    {size}
                  </MenuItem>
                ))}
              </TextField>
              <Pagination
                count={pageData.pages}
                page={pageData.page}
                onChange={(_, next) => setPage(next)}
                color="primary"
              />
            </Stack>
          )}
          <Box />
        </Stack>
      </Grid>

      <Dialog
        open={bulkDialog !== null}
        onClose={() => setBulkDialog(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>
          {bulkDialog === "OWNER"
            ? `Changer le propriétaire de ${selected.size} document(s)`
            : `Changer la catégorie de ${selected.size} document(s)`}
        </DialogTitle>
        <DialogContent>
          {bulkDialog === "OWNER" ? (
            <TextField
              select
              fullWidth
              margin="dense"
              label="Nouveau propriétaire"
              value={bulkValue}
              onChange={(event) => setBulkValue(event.target.value)}
            >
              {collaborators.map((person) => (
                <MenuItem key={person.id} value={String(person.id)}>
                  {`${person.firstName} ${person.lastName}`}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <Autocomplete
              freeSolo
              options={categories.map((item) => item.category)}
              inputValue={bulkValue}
              onInputChange={(_, value) => setBulkValue(value)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  margin="dense"
                  label="Catégorie"
                  helperText="Choisissez une catégorie ou saisissez-en une nouvelle"
                />
              )}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkDialog(null)}>Annuler</Button>
          <Button
            variant="contained"
            disabled={bulkBusy || bulkValue.trim() === ""}
            onClick={() =>
              void runBulk(
                bulkDialog === "OWNER" ? "OWNER" : "CATEGORY",
                bulkDialog === "OWNER" ? Number(bulkValue) : bulkValue.trim(),
              )
            }
          >
            Appliquer
          </Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
}
