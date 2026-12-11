import { useEffect, useState } from "react";
import AppSidebar from "./components/navigation/AppSidebar";
import AppBreadcrumb from "./components/navigation/AppBreadcrumb";
import type { SidebarLanguage } from "./components/navigation/sidebarConfig";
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
} from "./pages";
import { initialCases } from "./pages/matching/DuplicateDetectionPage";

const DUPLICATE_CASE_QUERY_KEY = "duplicateCase";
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

function App() {
  const initialDuplicateCaseId = getDuplicateCaseFromUrl();
  const [active, setActive] = useState<PageKey>(
    initialDuplicateCaseId ? "Duplicate Detection" : "Dashboard",
  );
  const [duplicateCaseId, setDuplicateCaseId] = useState<string | null>(initialDuplicateCaseId);
  const [duplicatePendingCount, setDuplicatePendingCount] = useState(
    () => initialCases.filter((duplicateCase) => duplicateCase.status === "Pending").length,
  );
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem("km-sidebar-collapsed") === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [language, setLanguage] = useState<SidebarLanguage>(
    () => (window.localStorage.getItem("km-sidebar-language") as SidebarLanguage) || "en",
  );

  const handleNavigate = (route: string) => {
    if (HIDDEN_PAGE_ROUTES.has(route)) return;
    if (duplicateCaseId) {
      setDuplicateCaseId(null);
      writeDuplicateCaseToUrl(null);
    }
    setActive(route);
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

  useEffect(() => {
    window.localStorage.setItem("km-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    window.localStorage.setItem("km-sidebar-language", language);
  }, [language]);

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
  }, [active]);

  const content = (() => {
    if (HIDDEN_PAGE_ROUTES.has(active)) return <CompleteDashboard navigate={handleNavigate} />;
    if (active === "Dashboard") return <CompleteDashboard navigate={handleNavigate} />;
    // Identity Management
    if (active === "Identity Records") {
      return <RecordsPage />;
    }
    if (active === "Duplicate Detection")
      return (
        <DuplicateDetectionPage
          reviewCaseId={duplicateCaseId}
          onReviewCase={handleReviewDuplicate}
          onBackToList={handleBackToDuplicates}
          onPendingCountChange={setDuplicatePendingCount}
        />
      );
    // Intelligent Tools
    if (active === "Name Comparison") return <NameComparisonPage />;
    if (active === "Khmer Romanisation") return <RomanisationPage />;
    // Data Management
    if (active === "Import & Export") return <ImportExportPage onNavigate={handleNavigate} />;
    if (active === "Data Quality") return <DataQualityPage />;
    // Settings
    if (active === "Settings") return <SettingsPage />;
    return <OperationalPage title={active} />;
  })();

  return (
    <div className={`app ${dark ? "dark" : ""}`}>
      <AppSidebar
        activeRoute={active}
        onNavigate={handleNavigate}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        role="admin"
        language={language}
        onLanguageChange={setLanguage}
        dark={dark}
        onDarkChange={setDark}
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
          {content}
        </main>
      </div>
    </div>
  );
}

export default App;
