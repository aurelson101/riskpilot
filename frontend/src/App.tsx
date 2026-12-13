import {
  AdminPanelSettingsOutlined,
  AccountTreeOutlined,
  Inventory2Outlined,
  BugReportOutlined,
  GppMaybeOutlined,
  DashboardOutlined,
  Logout,
  ReportProblemOutlined,
  ShieldOutlined,
  AssessmentOutlined,
  CompareArrowsOutlined,
  GridViewOutlined,
  VerifiedUserOutlined,
  TaskAltOutlined,
  NotificationsOutlined,
  FactCheckOutlined,
  AccountCircleOutlined,
  BusinessOutlined,
  HistoryOutlined,
  DescriptionOutlined,
  SettingsOutlined,
  MenuOutlined,
  ChevronLeftOutlined,
  ChevronRightOutlined,
  ExpandLess,
  ExpandMore,
  FolderCopyOutlined,
  SmartToyOutlined,
  SearchOutlined,
} from "@mui/icons-material";
import {
  AppBar,
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Container,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Typography,
  Collapse,
  Divider,
  Fab,
  IconButton,
  Tooltip,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "./auth/useAuth";
import { hasAnyRole } from "./auth/roles";
import { LanguageBoundary } from "./i18n/LanguageBoundary";
import { ConfirmationProvider } from "./components/ConfirmationProvider";
import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const GlobalCopilotDialog = lazy(() =>
  import("./components/GlobalCopilotDialog").then((module) => ({
    default: module.GlobalCopilotDialog,
  })),
);
const LOCALE_STORAGE_KEY = "riskpilot.interfaceLocale";

function initialInterfaceLocale(): "fr" | "en" {
  const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (stored === "fr" || stored === "en") return stored;
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}
const ResetPasswordPage = lazy(() =>
  import("./pages/ResetPasswordPage").then((module) => ({
    default: module.ResetPasswordPage,
  })),
);
const InventoryPage = lazy(() =>
  import("./pages/InventoryPage").then((module) => ({
    default: module.InventoryPage,
  })),
);
const UsersPage = lazy(() =>
  import("./pages/UsersPage").then((module) => ({ default: module.UsersPage })),
);
const RisksPage = lazy(() =>
  import("./pages/RisksPage").then((module) => ({ default: module.RisksPage })),
);
const RiskMatrixPage = lazy(() =>
  import("./pages/RiskMatrixPage").then((module) => ({
    default: module.RiskMatrixPage,
  })),
);
const RiskSimulationPage = lazy(() =>
  import("./pages/RiskSimulationPage").then((module) => ({
    default: module.RiskSimulationPage,
  })),
);
const ActionsPage = lazy(() =>
  import("./pages/ActionsPage").then((module) => ({
    default: module.ActionsPage,
  })),
);
const IndicatorsPage = lazy(() =>
  import("./pages/IndicatorsPage").then((module) => ({
    default: module.IndicatorsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("./pages/NotificationsPage").then((module) => ({
    default: module.NotificationsPage,
  })),
);
const CompliancePage = lazy(() =>
  import("./pages/CompliancePage").then((module) => ({
    default: module.CompliancePage,
  })),
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((module) => ({
    default: module.ProfilePage,
  })),
);
const OrganizationsPage = lazy(() =>
  import("./pages/OrganizationsPage").then((module) => ({
    default: module.OrganizationsPage,
  })),
);
const AuditLogsPage = lazy(() =>
  import("./pages/AuditLogsPage").then((module) => ({
    default: module.AuditLogsPage,
  })),
);
const ExecutiveReportPage = lazy(() =>
  import("./pages/ExecutiveReportPage").then((module) => ({
    default: module.ExecutiveReportPage,
  })),
);
const EmailSettingsPage = lazy(() =>
  import("./pages/EmailSettingsPage").then((module) => ({
    default: module.EmailSettingsPage,
  })),
);
const AiSettingsPage = lazy(() =>
  import("./pages/AiSettingsPage").then((module) => ({
    default: module.AiSettingsPage,
  })),
);
const IsmsDocumentsPage = lazy(() =>
  import("./pages/IsmsDocumentsPage").then((module) => ({
    default: module.IsmsDocumentsPage,
  })),
);
const PublicDocumentPage = lazy(() =>
  import("./pages/PublicDocumentPage").then((module) => ({
    default: module.PublicDocumentPage,
  })),
);
const PublicSupplierAssessmentPage = lazy(() =>
  import("./pages/PublicSupplierAssessmentPage").then((module) => ({
    default: module.PublicSupplierAssessmentPage,
  })),
);
const ThirdPartiesPage = lazy(() =>
  import("./pages/ThirdPartiesPage").then((module) => ({
    default: module.ThirdPartiesPage,
  })),
);
const ResiliencePage = lazy(() =>
  import("./pages/ResiliencePage").then((module) => ({
    default: module.ResiliencePage,
  })),
);
const RegulatoryPage = lazy(() =>
  import("./pages/RegulatoryPage").then((module) => ({
    default: module.RegulatoryPage,
  })),
);
const IntegrationSettingsPage = lazy(() =>
  import("./pages/IntegrationSettingsPage").then((module) => ({
    default: module.IntegrationSettingsPage,
  })),
);
const ActionFieldsPage = lazy(() =>
  import("./pages/ActionFieldsPage").then((module) => ({
    default: module.ActionFieldsPage,
  })),
);
const OperationsPage = lazy(() =>
  import("./pages/OperationsPage").then((module) => ({
    default: module.OperationsPage,
  })),
);
const SearchPage = lazy(() =>
  import("./pages/SearchPage").then((module) => ({
    default: module.SearchPage,
  })),
);
const DecisionWorkspacePage = lazy(() =>
  import("./pages/DecisionWorkspacePage").then((module) => ({
    default: module.DecisionWorkspacePage,
  })),
);
const ExperimentsPage = lazy(() =>
  import("./pages/ExperimentsPage").then((module) => ({
    default: module.ExperimentsPage,
  })),
);
const AnalysisWorkspacePage = lazy(() =>
  import("./pages/AnalysisWorkspacePage").then((module) => ({
    default: module.AnalysisWorkspacePage,
  })),
);
const EbiosPage = lazy(() =>
  import("./pages/EbiosPage").then((module) => ({ default: module.EbiosPage })),
);
const Nis2Page = lazy(() =>
  import("./pages/Nis2Page").then((module) => ({ default: module.Nis2Page })),
);
const RegulatoryNotificationsPage = lazy(() =>
  import("./pages/RegulatoryNotificationsPage").then((module) => ({
    default: module.RegulatoryNotificationsPage,
  })),
);
const AiGovernancePage = lazy(() =>
  import("./pages/AiGovernancePage").then((module) => ({
    default: module.AiGovernancePage,
  })),
);
const RbacSettingsPage = lazy(() =>
  import("./pages/RbacSettingsPage").then((module) => ({
    default: module.RbacSettingsPage,
  })),
);
const AnnualReportsPage = lazy(() =>
  import("./pages/AnnualReportsPage").then((module) => ({
    default: module.AnnualReportsPage,
  })),
);

const drawerWidth = 264;
const collapsedDrawerWidth = 76;
const MENU_COLLAPSED_STORAGE_KEY = "riskpilot.menuCollapsed";

function ProtectedRoute() {
  return useAuth().token ? <Outlet /> : <Navigate to="/login" replace />;
}

function RoleRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly string[];
  children: ReactNode;
}) {
  const { user } = useAuth();
  if (!hasAnyRole(user?.roles, allowedRoles)) {
    return (
      <Alert severity="warning">
        Accès refusé. Votre rôle ne permet pas d’ouvrir cette page.
      </Alert>
    );
  }
  return children;
}

const adminRoles = ["ROLE_ADMIN", "ROLE_SUPER_ADMIN"] as const;

type NavigationContextValue = {
  simple: boolean;
  pathname: string;
  search: string;
  collapsed: boolean;
  mobile: boolean;
  navigateTo: (path: string) => void;
  expandMenu: () => void;
};

const NavigationContext = createContext<NavigationContextValue | null>(null);

function useNavigationContext(): NavigationContextValue {
  const context = useContext(NavigationContext);
  if (!context) throw new Error("Navigation context is unavailable.");
  return context;
}

function NavItem({
  path,
  label,
  icon,
  nested = false,
}: {
  path: string;
  label: string;
  icon: ReactNode;
  nested?: boolean;
}) {
  const { pathname, search, collapsed, mobile, navigateTo } =
    useNavigationContext();
  const [targetPath, targetSearch = ""] = path.split("?");
  const selected =
    pathname === targetPath &&
    (targetSearch ? search === `?${targetSearch}` : true);
  const button = (
    <ListItemButton
      selected={selected}
      onClick={() => navigateTo(path)}
      sx={{
        minHeight: 44,
        borderRadius: 1.5,
        mb: 0.25,
        pl: nested && !collapsed ? 3 : 2,
        justifyContent: collapsed ? "center" : "initial",
      }}
    >
      <ListItemIcon
        sx={{
          minWidth: collapsed ? 0 : 42,
          color: "inherit",
          justifyContent: "center",
        }}
      >
        {icon}
      </ListItemIcon>
      {!collapsed && (
        <ListItemText
          primary={label}
          primaryTypographyProps={{ fontSize: nested ? 13.5 : 14 }}
        />
      )}
    </ListItemButton>
  );
  return collapsed && !mobile ? (
    <Tooltip title={label} placement="right">
      {button}
    </Tooltip>
  ) : (
    button
  );
}

function NavGroup({
  id,
  label,
  icon,
  active,
  open,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { collapsed, mobile, expandMenu, simple } = useNavigationContext();
  if (simple && id !== "administration") return null;
  return (
    <>
      <Tooltip title={collapsed && !mobile ? label : ""} placement="right">
        <ListItemButton
          aria-label={label}
          aria-expanded={open}
          aria-controls={`${id}-navigation`}
          selected={active}
          onClick={() => {
            if (collapsed) {
              expandMenu();
              if (!open) onToggle();
              return;
            }
            onToggle();
          }}
          sx={{
            minHeight: 44,
            borderRadius: 1.5,
            mb: 0.25,
            justifyContent: collapsed ? "center" : "initial",
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: collapsed ? 0 : 42,
              color: "inherit",
              justifyContent: "center",
            }}
          >
            {icon}
          </ListItemIcon>
          {!collapsed && (
            <>
              <ListItemText
                primary={label}
                primaryTypographyProps={{ fontSize: 14 }}
              />
              {open ? <ExpandLess /> : <ExpandMore />}
            </>
          )}
        </ListItemButton>
      </Tooltip>
      {!collapsed && (
        <Collapse in={open} timeout="auto" unmountOnExit>
          <List id={`${id}-navigation`} component="div" disablePadding>
            {children}
          </List>
        </Collapse>
      )}
    </>
  );
}

function Layout() {
  const { user, logout, profileUnavailable, retryProfile } = useAuth();
  const preference = `riskpilot.view.${user?.organization.id}.${user?.id}`;
  const [simple, setSimple] = useState(() => {
    const saved = localStorage.getItem(preference);
    return saved
      ? saved === "simple"
      : !hasAnyRole(user?.roles, [
          ...adminRoles,
          "ROLE_RISK_MANAGER",
          "ROLE_AUDITOR",
        ]);
  });
  const navigate = useNavigate();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(MENU_COLLAPSED_STORAGE_KEY) === "true",
  );
  const riskActive = [
    "/risks",
    "/analysis-workspace",
    "/ebios",
    "/risk-matrix",
    "/risk-simulation",
  ].some((path) => location.pathname === path);
  const catalogActive = [
    "/scopes",
    "/assets",
    "/assets/hardware",
    "/assets/software",
    "/assets/information",
    "/threats",
    "/vulnerabilities",
    "/security-controls",
  ].some((path) => location.pathname === path);
  const steeringActive = [
    "/actions",
    "/operations",
    "/decision",
    "/experiments",
    "/indicators",
    "/annual-reports",
    "/reports/executive",
  ].some((path) => location.pathname === path);
  const complianceActive = [
    "/compliance",
    "/nis2",
    "/ai-governance",
    "/regulatory-notifications",
    "/regulatory",
    "/third-parties",
    "/resilience",
    "/continuity",
  ].some((path) => location.pathname === path);
  const administrationActive = location.pathname.startsWith("/administration");
  const activeGroup = riskActive
    ? "risk"
    : catalogActive
      ? "catalog"
      : steeringActive
        ? "steering"
        : complianceActive
          ? "compliance"
          : administrationActive
            ? "administration"
            : null;
  const [openGroupState, setOpenGroupState] = useState<{
    pathname: string;
    group: string | null;
  }>(() => ({ pathname: location.pathname, group: activeGroup }));
  const openGroup =
    openGroupState.pathname === location.pathname
      ? openGroupState.group
      : activeGroup;
  const setOpenGroup = (update: (current: string | null) => string | null) =>
    setOpenGroupState({
      pathname: location.pathname,
      group: update(openGroup),
    });
  const isAdmin = user?.roles.some((role) =>
    ["ROLE_ADMIN", "ROLE_SUPER_ADMIN"].includes(role),
  );
  const currentDrawerWidth = collapsed ? collapsedDrawerWidth : drawerWidth;

  if (!user) {
    return (
      <Stack minHeight="100vh" alignItems="center" justifyContent="center">
        {profileUnavailable ? (
          <Alert
            severity="error"
            action={<Button onClick={retryProfile}>Réessayer</Button>}
          >
            Le profil est temporairement indisponible. Votre session est
            conservée.
          </Alert>
        ) : (
          <CircularProgress aria-label="Chargement du profil" />
        )}
      </Stack>
    );
  }

  const go = (path: string) => {
    navigate(path);
    if (mobile) setMobileOpen(false);
  };
  const titleByPath: Record<string, string> = {
    "/": "Tableau de bord",
    "/risks": "Risques",
    "/actions": "Plans d’action",
    "/operations": "Pilotage opérationnel",
    "/decision": "Pilotage et décisions",
    "/experiments": "Expérimentations sous contrôle",
    "/analysis-workspace": "Analyses et capitalisation",
    "/ebios": "EBIOS Risk Manager",
    "/indicators": "Indicateurs",
    "/risk-matrix": "Matrice des risques",
    "/risk-simulation": "Simulation de traitement",
    "/scopes": "Périmètres",
    "/assets": "Actifs",
    "/assets/hardware": "Actifs matériels",
    "/assets/software": "Actifs logiciels",
    "/assets/information": "Actifs informationnels",
    "/threats": "Menaces",
    "/compliance": "Conformité",
    "/nis2": "Conformité NIS2",
    "/ai-governance": "Gouvernance de l’IA",
    "/regulatory-notifications": "Notifications réglementaires",
    "/security-controls": "Mesures de sécurité",
    "/third-parties": "Tiers et fournisseurs",
    "/resilience": "Incidents",
    "/continuity": "Continuité PCA / PRA",
    "/regulatory": "Vie privée et obligations",
    "/vulnerabilities": "Vulnérabilités",
    "/notifications": "Notifications",
    "/reports/executive": "Rapport exécutif",
    "/annual-reports": "Rapports annuels",
    "/isms-documents": "Documents du SMSI",
    "/profile": "Mon profil",
    "/administration/users": "Utilisateurs",
    "/administration/organizations": "Organisations",
    "/administration/audit-logs": "Journal d’audit",
    "/administration/email-settings": "Paramètres email",
    "/administration/integrations": "Intégrations",
    "/administration/ai-settings": "Intelligence artificielle",
    "/administration/action-fields": "Colonnes des actions",
    "/administration/rbac": "Rôles et permissions",
  };

  const drawerContent = (
    <NavigationContext.Provider
      value={{
        simple,
        pathname: location.pathname,
        search: location.search,
        collapsed,
        mobile,
        navigateTo: go,
        expandMenu: () => {
          setCollapsed(false);
          localStorage.setItem(MENU_COLLAPSED_STORAGE_KEY, "false");
        },
      }}
    >
      <Box
        sx={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <Toolbar
          sx={{
            px: collapsed ? 2 : 2.5,
            justifyContent: collapsed ? "center" : "flex-start",
            flexShrink: 0,
          }}
        >
          <ShieldOutlined
            sx={{ color: "#54a3ff", mr: collapsed ? 0 : 1.5, fontSize: 32 }}
          />
          {!collapsed && (
            <Typography variant="h5" fontWeight={750}>
              RiskPilot
            </Typography>
          )}
        </Toolbar>
        <List
          component="nav"
          aria-label="Navigation principale"
          sx={{ px: 1, py: 1, overflowY: "auto", overflowX: "hidden" }}
        >
          <NavItem
            path="/"
            label="Tableau de bord"
            icon={<DashboardOutlined />}
          />
          <NavItem
            path="/search"
            label="Recherche transverse"
            icon={<SearchOutlined />}
          />
          {simple && (
            <>
              <NavItem
                path="/actions"
                label="Plans d’action"
                icon={<TaskAltOutlined />}
              />
              <NavItem
                path="/risks"
                label="Risques"
                icon={<AssessmentOutlined />}
              />
              <NavItem
                path="/compliance"
                label="Conformité"
                icon={<VerifiedUserOutlined />}
              />
              <NavItem
                path="/reports/executive"
                label="Rapport exécutif"
                icon={<GridViewOutlined />}
              />
            </>
          )}
          <NavGroup
            id="risk"
            label="Gestion des risques"
            icon={<AssessmentOutlined />}
            active={riskActive}
            open={openGroup === "risk"}
            onToggle={() =>
              setOpenGroup((value) => (value === "risk" ? null : "risk"))
            }
          >
            <NavItem
              nested
              path="/risks"
              label="Registre des risques"
              icon={<AssessmentOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/analysis-workspace"
              label="Analyses de risques"
              icon={<GridViewOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/ebios"
              label="EBIOS RM · Ateliers 1 à 5"
              icon={<AccountTreeOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/risk-matrix"
              label="Matrice des risques"
              icon={<GridViewOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/risk-simulation"
              label="Simulation de traitement"
              icon={<CompareArrowsOutlined fontSize="small" />}
            />
          </NavGroup>
          <NavGroup
            id="catalog"
            label="Catalogue GRC"
            icon={<Inventory2Outlined />}
            active={catalogActive}
            open={openGroup === "catalog"}
            onToggle={() =>
              setOpenGroup((value) => (value === "catalog" ? null : "catalog"))
            }
          >
            <NavItem
              nested
              path="/assets"
              label="Actifs"
              icon={<Inventory2Outlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/scopes"
              label="Périmètres"
              icon={<AccountTreeOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/threats"
              label="Menaces"
              icon={<GppMaybeOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/vulnerabilities"
              label="Vulnérabilités"
              icon={<BugReportOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/security-controls"
              label="Mesures de sécurité"
              icon={<VerifiedUserOutlined fontSize="small" />}
            />
          </NavGroup>
          <NavGroup
            id="steering"
            label="Pilotage"
            icon={<TaskAltOutlined />}
            active={steeringActive}
            open={openGroup === "steering"}
            onToggle={() =>
              setOpenGroup((value) =>
                value === "steering" ? null : "steering",
              )
            }
          >
            <NavItem
              nested
              path="/actions"
              label="Plans d’action"
              icon={<TaskAltOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/operations"
              label="Mes tâches et campagnes"
              icon={<FactCheckOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/indicators"
              label="Indicateurs"
              icon={<AssessmentOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/annual-reports"
              label="Rapports réglementaires"
              icon={<HistoryOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/reports/executive"
              label="Synthèse de direction"
              icon={<DescriptionOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/decision"
              label="Pilotage et décisions"
              icon={<GridViewOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/experiments"
              label="Améliorations gouvernées"
              icon={<BugReportOutlined fontSize="small" />}
            />
          </NavGroup>
          <Divider sx={{ my: 1, borderColor: "rgba(255,255,255,.12)" }} />
          <NavGroup
            id="compliance"
            label="Conformité et résilience"
            icon={<VerifiedUserOutlined />}
            active={complianceActive}
            open={openGroup === "compliance"}
            onToggle={() =>
              setOpenGroup((value) =>
                value === "compliance" ? null : "compliance",
              )
            }
          >
            <NavItem
              nested
              path="/compliance"
              label="Évaluations de conformité"
              icon={<FactCheckOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/nis2"
              label="Tableau de bord NIS2"
              icon={<ShieldOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/ai-governance"
              label="Gouvernance de l’IA"
              icon={<SmartToyOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/regulatory-notifications"
              label="Notifications réglementaires"
              icon={<ShieldOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/regulatory"
              label="Vie privée et obligations"
              icon={<VerifiedUserOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/third-parties"
              label="Tiers et fournisseurs"
              icon={<BusinessOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/continuity"
              label="Continuité PCA / PRA"
              icon={<ShieldOutlined fontSize="small" />}
            />
            <NavItem
              nested
              path="/resilience"
              label="Incidents"
              icon={<ReportProblemOutlined fontSize="small" />}
            />
          </NavGroup>
          <NavItem
            path="/isms-documents"
            label="Documents du SMSI"
            icon={<FolderCopyOutlined />}
          />
          <Divider sx={{ my: 1, borderColor: "rgba(255,255,255,.12)" }} />
          <NavItem
            path="/notifications"
            label="Notifications"
            icon={<NotificationsOutlined />}
          />
          <NavItem
            path="/profile"
            label="Mon profil et MFA"
            icon={<AccountCircleOutlined />}
          />
          {isAdmin && (
            <NavGroup
              id="administration"
              label="Administration"
              icon={<SettingsOutlined />}
              active={administrationActive}
              open={openGroup === "administration"}
              onToggle={() =>
                setOpenGroup((value) =>
                  value === "administration" ? null : "administration",
                )
              }
            >
              <NavItem
                nested
                path="/administration/users"
                label="Utilisateurs"
                icon={<AdminPanelSettingsOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/organizations"
                label="Organisations"
                icon={<BusinessOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/rbac"
                label="Rôles et permissions"
                icon={<AdminPanelSettingsOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/integrations"
                label="Intégrations"
                icon={<AccountTreeOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/email-settings"
                label="Messagerie"
                icon={<SettingsOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/ai-settings"
                label="Intelligence artificielle"
                icon={<SmartToyOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/action-fields"
                label="Colonnes des actions"
                icon={<GridViewOutlined fontSize="small" />}
              />
              <NavItem
                nested
                path="/administration/audit-logs"
                label="Journal d’audit"
                icon={<HistoryOutlined fontSize="small" />}
              />
            </NavGroup>
          )}
        </List>
        <Box
          sx={{
            mt: "auto",
            p: 1,
            borderTop: "1px solid rgba(255,255,255,.12)",
            flexShrink: 0,
          }}
        >
          <Tooltip title={collapsed ? "Déconnexion" : ""} placement="right">
            <Button
              color="inherit"
              fullWidth
              startIcon={<Logout />}
              onClick={logout}
              sx={{
                justifyContent: collapsed ? "center" : "flex-start",
                minWidth: 0,
                "& .MuiButton-startIcon": { mr: collapsed ? 0 : 1 },
              }}
            >
              {!collapsed && "Déconnexion"}
            </Button>
          </Tooltip>
          {!mobile && (
            <Tooltip
              title={collapsed ? "Déployer le menu" : "Réduire le menu"}
              placement="right"
            >
              <IconButton
                aria-label={collapsed ? "Déployer le menu" : "Réduire le menu"}
                color="inherit"
                onClick={() =>
                  setCollapsed((value) => {
                    const next = !value;
                    localStorage.setItem(
                      MENU_COLLAPSED_STORAGE_KEY,
                      String(next),
                    );
                    return next;
                  })
                }
                sx={{ width: "100%", borderRadius: 1.5, mt: 0.5 }}
              >
                {collapsed ? (
                  <ChevronRightOutlined />
                ) : (
                  <>
                    <ChevronLeftOutlined />
                    <Typography variant="caption" sx={{ ml: 1 }}>
                      Réduire
                    </Typography>
                  </>
                )}
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>
    </NavigationContext.Provider>
  );

  return (
    <Box
      sx={{
        display: "flex",
        minHeight: "100vh",
        bgcolor: "#f4f7fb",
        width: "100%",
      }}
    >
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          ml: { md: `${currentDrawerWidth}px` },
          width: { xs: "100%", md: `calc(100% - ${currentDrawerWidth}px)` },
          transition: theme.transitions.create(["margin", "width"]),
        }}
      >
        <Toolbar
          sx={{ borderBottom: "1px solid #e5eaf1", px: { xs: 1.5, sm: 3 } }}
        >
          {mobile && (
            <IconButton
              edge="start"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir le menu"
              sx={{ mr: 1 }}
            >
              <MenuOutlined />
            </IconButton>
          )}
          <Typography
            variant="h6"
            noWrap
            sx={{ flexGrow: 1, fontSize: { xs: "1rem", sm: "1.25rem" } }}
          >
            {location.pathname === "/isms-documents" && location.search
              ? `Documents ISMS — ${new URLSearchParams(location.search).get("category") ?? "Vue d’ensemble"}`
              : (titleByPath[location.pathname] ?? "RiskPilot")}
          </Typography>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <ToggleButtonGroup
              exclusive
              size="small"
              aria-label={
                user.locale === "en" ? "Navigation mode" : "Mode de navigation"
              }
              value={simple ? "simple" : "expert"}
              onChange={(_, value) => {
                if (!value) return;
                setSimple(value === "simple");
                localStorage.setItem(preference, value);
              }}
              sx={{
                "& .MuiToggleButton-root": {
                  textTransform: "none",
                  color: "inherit",
                  px: 1,
                  py: 0.5,
                },
                "& .Mui-selected": { fontWeight: 750 },
              }}
            >
              <ToggleButton value="simple">Simple</ToggleButton>
              <ToggleButton value="expert">Expert</ToggleButton>
            </ToggleButtonGroup>
            <Avatar sx={{ bgcolor: "#1769e0", width: 34, height: 34 }}>
              {user.firstName[0]}
              {user.lastName[0]}
            </Avatar>
            <Box sx={{ display: { xs: "none", sm: "block" } }}>
              <Typography variant="body2" fontWeight={700}>
                {user.firstName} {user.lastName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user.organization.name}
              </Typography>
            </Box>
          </Stack>
        </Toolbar>
      </AppBar>
      <Drawer
        variant={mobile ? "temporary" : "permanent"}
        open={mobile ? mobileOpen : true}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          width: mobile ? drawerWidth : currentDrawerWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: mobile ? drawerWidth : currentDrawerWidth,
            bgcolor: "#062b4b",
            color: "white",
            border: 0,
            transition: theme.transitions.create("width"),
          },
        }}
      >
        {drawerContent}
      </Drawer>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          pt: { xs: 9, sm: 10 },
          pb: { xs: 3, sm: 5 },
          width: { xs: "100%", md: `calc(100% - ${currentDrawerWidth}px)` },
          transition: theme.transitions.create("width"),
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 1.5, sm: 3 } }}>
          <Outlet
            context={{ user, simple, openCopilot: () => setCopilotOpen(true) }}
          />
        </Container>
      </Box>
      <Tooltip title="Ouvrir le copilote IA" placement="left">
        <Fab
          color="primary"
          aria-label="Ouvrir le copilote IA"
          onClick={() => setCopilotOpen(true)}
          sx={{
            position: "fixed",
            right: { xs: 16, sm: 24 },
            bottom: { xs: 16, sm: 24 },
            zIndex: theme.zIndex.drawer + 1,
          }}
        >
          <SmartToyOutlined />
        </Fab>
      </Tooltip>
      <GlobalCopilotDialog
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
      />
    </Box>
  );
}

export default function App() {
  const { user } = useAuth();
  const location = useLocation();
  const [storedLocale] = useState(initialInterfaceLocale);
  const supplierLocale = location.pathname.startsWith("/supplier-assessments/")
    ? new URLSearchParams(location.search).get("lang")
    : null;
  const locale =
    supplierLocale === "fr" || supplierLocale === "en"
      ? supplierLocale
      : (user?.locale ?? storedLocale);

  useEffect(() => {
    if (!user?.locale) return;
    localStorage.setItem(LOCALE_STORAGE_KEY, user.locale);
  }, [user?.locale]);

  return (
    <LanguageBoundary locale={locale}>
      <ConfirmationProvider>
        <Suspense
          fallback={
            <Stack minHeight="50vh" alignItems="center" justifyContent="center">
              <CircularProgress aria-label="Chargement de la page" />
            </Stack>
          }
        >
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/shared/documents/:token"
              element={<PublicDocumentPage />}
            />
            <Route
              path="/supplier-assessments/:token"
              element={<PublicSupplierAssessmentPage />}
            />
            <Route element={<ProtectedRoute />}>
              <Route
                element={
                  <Layout key={`${user?.organization.id}.${user?.id}`} />
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="risks" element={<RisksPage />} />
                <Route path="actions" element={<ActionsPage />} />
                <Route path="operations" element={<OperationsPage />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="decision" element={<DecisionWorkspacePage />} />
                <Route path="experiments" element={<ExperimentsPage />} />
                <Route
                  path="analysis-workspace"
                  element={<AnalysisWorkspacePage />}
                />
                <Route path="ebios" element={<EbiosPage />} />
                <Route path="indicators" element={<IndicatorsPage />} />
                <Route path="annual-reports" element={<AnnualReportsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="compliance" element={<CompliancePage />} />
                <Route path="nis2" element={<Nis2Page />} />
                <Route path="ai-governance" element={<AiGovernancePage />} />
                <Route
                  path="regulatory-notifications"
                  element={<RegulatoryNotificationsPage />}
                />
                <Route path="third-parties" element={<ThirdPartiesPage />} />
                <Route path="resilience" element={<ResiliencePage />} />
                <Route
                  path="continuity"
                  element={<ResiliencePage view="continuity" />}
                />
                <Route path="regulatory" element={<RegulatoryPage />} />
                <Route path="risk-matrix" element={<RiskMatrixPage />} />
                <Route
                  path="risk-simulation"
                  element={<RiskSimulationPage />}
                />
                <Route
                  path="scopes"
                  element={<InventoryPage kind="scopes" />}
                />
                <Route
                  path="assets"
                  element={<InventoryPage kind="assets" />}
                />
                <Route
                  path="assets/hardware"
                  element={
                    <InventoryPage kind="assets" assetFamily="HARDWARE" />
                  }
                />
                <Route
                  path="assets/software"
                  element={
                    <InventoryPage kind="assets" assetFamily="SOFTWARE" />
                  }
                />
                <Route
                  path="assets/information"
                  element={
                    <InventoryPage kind="assets" assetFamily="INFORMATION" />
                  }
                />
                <Route
                  path="threats"
                  element={<InventoryPage kind="threats" />}
                />
                <Route
                  path="vulnerabilities"
                  element={<InventoryPage kind="vulnerabilities" />}
                />
                <Route
                  path="security-controls"
                  element={<InventoryPage kind="security-controls" />}
                />
                <Route
                  path="administration/users"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <UsersPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/organizations"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <OrganizationsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/audit-logs"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <AuditLogsPage />
                    </RoleRoute>
                  }
                />
                <Route path="profile" element={<ProfilePage />} />
                <Route
                  path="administration/email-settings"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <EmailSettingsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/integrations"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <IntegrationSettingsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/ai-settings"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <AiSettingsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/rbac"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <RbacSettingsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="administration/action-fields"
                  element={
                    <RoleRoute allowedRoles={adminRoles}>
                      <ActionFieldsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="reports/executive"
                  element={<ExecutiveReportPage />}
                />
                <Route path="isms-documents" element={<IsmsDocumentsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ConfirmationProvider>
    </LanguageBoundary>
  );
}
