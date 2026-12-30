import { useEffect, useState } from "react";
import AppSidebar from "./components/navigation/AppSidebar";
import AppBreadcrumb from "./components/navigation/AppBreadcrumb";
import type { SidebarLanguage, UserRole } from "./components/navigation/sidebarConfig";
import type { PageKey } from "./types";

// Page modules
import {
  CompleteDashboard,
  RecordsPage,
  ImportExportPage,
  NameComparisonPage,
  DuplicateDetectionPage,
  RomanisationPage,
  RomanisationDictionaryPage,
  DataQualityPage,
  SettingsPage,
  OperationalPage,
  LiveScanPage,
} from "./pages";
import { initialCases } from "./pages/matching/DuplicateDetectionPage";
import type { DuplicateCase } from "./pages/matching/DuplicateDetectionPage";
import type { ImportFieldChoices } from "./utils/importDuplicateCheck";
import type { SettingsSection } from "./pages/settings/settingsNavigation";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { mapBackendRoleToSidebarRole, type BackendUserRole } from "./utils/authApi";
import AccessDeniedView from "./pages/auth/AccessDeniedView";
import LoginPage from "./pages/login/LoginPage";
import UserRegistrationPage from "./pages/users/UserRegistrationPage";

const ROUTE_ALLOWED_ROLES: Partial<Record<string, BackendUserRole[]>> = {
  "Duplicate Detection": ["SUPERADMIN", "ADMIN", "REVIEWER"],
  "Import & Export": ["SUPERADMIN", "ADMIN"],
  Settings: ["SUPERADMIN", "ADMIN"],
  Users: ["SUPERADMIN"],
};

const DUPLICATE_CASE_QUERY_KEY = "duplicateCase";
type ImportedDuplicateReview = {
  cases: DuplicateCase[];
  caseId: string | null;
  completed: boolean;
  onDecision: (
    caseId: string,
    samePerson: boolean,
    choices?: ImportFieldChoices,
  ) => string | void;
  onSkip?: () => void;
};

const HIDDEN_PAGE_ROUTES = new Set([
  "Reports & Analytics",
  "Users & Roles",
  "Organization Settings",
  "Audit Logs",
  "API Documentation",
  "API Playground",
  "API Keys",
]);

function getDuplicateCaseFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get(DUPLICATE_CASE_QUERY_KEY);
}

function writeDuplicateCaseToUrl(caseId: string | null, mode: "push" | "replace" = "push") {
  const url = new URL(window.location.href);
  if (caseId) {
    url.searchParams.set(DUPLICATE_CASE_QUERY_KEY, caseId);
  } else {
    url.searchParams.delete(DUPLICATE_CASE_QUERY_KEY);
  }
  window.history[mode === "push" ? "pushState" : "replaceState"]({}, "", url);
}

function AuthenticatedWorkspace() {
  const { user, accessToken } = useAuth();
  const currentRole: BackendUserRole = user?.role ?? "VIEWER";
  const sidebarRole = mapBackendRoleToSidebarRole(currentRole);
  const initialDuplicateCaseId = getDuplicateCaseFromUrl();
  const [active, setActive] = useState<PageKey>(
    initialDuplicateCaseId ? "Duplicate Detection" : "Dashboard",
  );
  const [duplicateCaseId, setDuplicateCaseId] = useState<string | null>(initialDuplicateCaseId);
  const [importedDuplicateReview, setImportedDuplicateReview] =
    useState<ImportedDuplicateReview | null>(null);
  const [duplicatePendingCount, setDuplicatePendingCount] = useState(
    () => initialCases.filter((duplicateCase) => duplicateCase.status === "Pending").length,
  );
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem("km-sidebar-collapsed") === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("Profile");
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "system">(
    () => {
      const savedTheme = window.localStorage.getItem("km-theme-mode");
      return savedTheme === "light" || savedTheme === "dark" || savedTheme === "system"
        ? savedTheme
        : "light";
    },
  );
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const dark = themeMode === "dark" || (themeMode === "system" && systemDark);
  const [language, setLanguage] = useState<SidebarLanguage>(
    () => (window.localStorage.getItem("km-sidebar-language") as SidebarLanguage) || "en",
  );

  const handleNavigate = (route: string) => {
    if (HIDDEN_PAGE_ROUTES.has(route)) return;
    if (route === "Import & Export" && importedDuplicateReview) {
      setImportedDuplicateReview(null);
    }
    if (duplicateCaseId) {
      setDuplicateCaseId(null);
      writeDuplicateCaseToUrl(null);
    }
    setActive(route);
    if (route === "Settings" && window.matchMedia("(min-width: 821px)").matches) {
      setCollapsed(false);
    }
  };

  const handleReviewDuplicate = (caseId: string) => {
    setActive("Duplicate Detection");
    setDuplicateCaseId(caseId);
    writeDuplicateCaseToUrl(caseId);
  };

  const handleBackToDuplicates = () => {
    setActive("Duplicate Detection");
    setDuplicateCaseId(null);
    writeDuplicateCaseToUrl(null);
  };

  const handleOpenImportedDuplicateReview = (
    cases: DuplicateCase[],
    caseId: string,
    onDecision: (
      caseId: string,
      samePerson: boolean,
      choices?: ImportFieldChoices,
    ) => string | void,
    onSkip?: () => void,
  ) => {
    setImportedDuplicateReview({ cases, caseId, completed: false, onDecision, onSkip });
    setDuplicateCaseId(null);
    setActive("Duplicate Detection");
  };

  const handleSkipImportedDuplicateReview = () => {
    const skip = importedDuplicateReview?.onSkip;
    setImportedDuplicateReview(null);
    setActive("Import & Export");
    skip?.();
  };

  const handleImportedDuplicateCaseChange = (caseId: string | null) => {
    setImportedDuplicateReview((review) => (review ? { ...review, caseId } : review));
  };

  const handleImportedDuplicateReviewComplete = () => {
    setImportedDuplicateReview((review) => (review ? { ...review, completed: true } : review));
  };

  const handleReturnFromImportedDuplicateReview = () => {
    setImportedDuplicateReview(null);
    setActive("Import & Export");
  };

  useEffect(() => {
    window.localStorage.setItem("km-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    window.localStorage.setItem("km-sidebar-language", language);
  }, [language]);

  useEffect(() => {
    window.localStorage.setItem("km-theme-mode", themeMode);
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => setSystemDark(preference.matches);
    updateSystemTheme();
    preference.addEventListener("change", updateSystemTheme);
    return () => preference.removeEventListener("change", updateSystemTheme);
  }, [themeMode]);

  useEffect(() => {
    const handleHistoryChange = () => {
      const caseId = getDuplicateCaseFromUrl();
      setDuplicateCaseId(caseId);
      if (caseId) setActive("Duplicate Detection");
    };
    window.addEventListener("popstate", handleHistoryChange);
    return () => window.removeEventListener("popstate", handleHistoryChange);
  }, []);

  // Each view owns the top of the content area. Do not carry a previous
  // page's scroll position into the next route (for example, opening
  // Identity Records while Duplicate Detection is scrolled down).
  useEffect(() => {
    document.querySelector<HTMLElement>(".app-main")?.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });
  }, [active, settingsSection]);

  const content = (() => {
    const allowedRoles = ROUTE_ALLOWED_ROLES[active];
    if (allowedRoles && !allowedRoles.includes(currentRole)) {
      return (
        <AccessDeniedView
          requiredRoles={allowedRoles}
          currentRole={currentRole}
          onBackToDashboard={() => handleNavigate("Dashboard")}
        />
      );
    }
    if (HIDDEN_PAGE_ROUTES.has(active)) return <CompleteDashboard language={language} />;
    if (active === "Dashboard") return <CompleteDashboard language={language} />;
    // Identity Management
    if (active === "Identity Records") {
      return <RecordsPage language={language} />;
    }
    if (active === "Duplicate Detection")
      return (
        <DuplicateDetectionPage
          reviewCaseId={importedDuplicateReview?.caseId ?? duplicateCaseId}
          importReviewCases={importedDuplicateReview?.cases}
          importReviewCompleted={importedDuplicateReview?.completed}
          onReviewCase={(caseId) => {
            if (importedDuplicateReview) {
              handleImportedDuplicateCaseChange(caseId);
            } else {
              handleReviewDuplicate(caseId);
            }
          }}
          onBackToList={() => {
            if (importedDuplicateReview) {
              handleReturnFromImportedDuplicateReview();
            } else {
              handleBackToDuplicates();
            }
          }}
          onImportReviewDecision={importedDuplicateReview?.onDecision}
          onSkipImportReview={
            importedDuplicateReview?.onSkip ? handleSkipImportedDuplicateReview : undefined
          }
          onPendingCountChange={setDuplicatePendingCount}
          language={language}
        />
      );
    // Intelligent Tools
    if (active === "Name Comparison") return <NameComparisonPage language={language} />;
    if (active === "Khmer Romanisation") return <RomanisationPage language={language} />;
    if (active === "Live Scan") return <LiveScanPage />;
    // Data Management
    if (active === "Import & Export") return null;
    if (active === "Data Quality") return <DataQualityPage />;
    if (active === "Users") return <UserRegistrationPage accessToken={accessToken ?? ""} currentUserId={user?.id ?? ""} language={language} />;
    // Settings
    if (active === "Settings")
      return (
        <SettingsPage
          section={settingsSection}
          role={sidebarRole}
          language={language}
          onLanguageChange={setLanguage}
          themeMode={themeMode}
          onThemeModeChange={setThemeMode}
        />
      );
    return <OperationalPage title={active} />;
  })();

  return (
    <div className={`app ${dark ? "dark" : ""}`}>
      <AppSidebar
        activeRoute={active}
        settingsSection={settingsSection}
        onSettingsSectionChange={setSettingsSection}
        onNavigate={handleNavigate}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        role={sidebarRole}
        backendRole={currentRole}
        language={language}
        dark={dark}
        onDarkChange={(enabled) => setThemeMode(enabled ? "dark" : "light")}
        duplicatePendingCount={duplicatePendingCount}
      />
      {mobileOpen && <div className="mobile-overlay" onClick={() => setMobileOpen(false)} />}
      <div className="app-main">
        <AppBreadcrumb
          activeRoute={active}
          onNavigate={handleNavigate}
          language={language}
          onMobileOpen={() => setMobileOpen(true)}
          detailItem={
            duplicateCaseId
              ? { id: duplicateCaseId, label: `Case ${duplicateCaseId}` }
              : null
          }
          onClearDetail={handleBackToDuplicates}
        />
        <main className={`content ${active === "Import & Export" ? "content-wide" : ""}`}>
          {(active === "Import & Export" || importedDuplicateReview) &&
            ROUTE_ALLOWED_ROLES["Import & Export"]?.includes(currentRole) && (
            <div style={{ display: active === "Import & Export" ? "contents" : "none" }}>
              <ImportExportPage
                onNavigate={handleNavigate}
                onOpenDuplicateReview={handleOpenImportedDuplicateReview}
                onDuplicateReviewCaseChange={handleImportedDuplicateCaseChange}
                onDuplicateReviewComplete={handleImportedDuplicateReviewComplete}
                userRole={currentRole}
                accessToken={accessToken ?? undefined}
                language={language}
              />
            </div>
          )}
          {active !== "Import & Export" && content}
        </main>
      </div>
    </div>
  );
}

function AuthGate() {
  const { isInitializing, isAuthenticated } = useAuth();
  if (isInitializing) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <span>Checking session...</span>
      </div>
    );
  }
  if (!isAuthenticated) {
    return <LoginPage />;
  }
  return <AuthenticatedWorkspace />;
}

function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

export default App;
