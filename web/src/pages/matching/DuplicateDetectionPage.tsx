import { useMemo, useState, useRef, useEffect } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  Database,
  Download,
  Eye,
  EyeOff,
  Filter,
  FileSearch,
  FileText,
  Fingerprint,
  MapPin,
  Merge,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
  Zap,
} from "lucide-react";
import SearchInput from "../../components/common/SearchInput";
import MetricCard from "../../components/common/MetricCard";
import { useAuth } from "../../context/AuthContext";
import ReviewMergePage from "./ReviewMergePage";
import { checkDuplicateNames } from "@/utils/duplicateCheckApi";
import { fetchAllIdentityRecords } from "@/utils/identityWorkspaceApi";
import type { ImportFieldChoices } from "../../utils/importDuplicateCheck";

export type DuplicateCase = {
  id: string;
  aKhmer: string;
  aLatin: string;
  bKhmer: string;
  bLatin: string;
  dobA: string;
  dobB: string;
  genderA?: string;
  genderB?: string;
  nameScoreA?: number;
  nameScoreB?: number;
  phoneA: string;
  phoneB: string;
  provinceA: string;
  provinceB: string;
  docIdA: string;
  docIdB: string;
  docType: string;
  signals: string;
  score: number;
  status: "Pending" | "In review" | "Resolved";
  source: string;
  createdAt: string;
};

export const initialCases: DuplicateCase[] = [];

function readDismissedCaseIds(storageKey: string): string[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]") as unknown;
    return Array.isArray(stored) && stored.every((id) => typeof id === "string") ? stored : [];
  } catch {
    return [];
  }
}

interface ApiIdentityRow {
  id: string;
  external_ref: string;
  status: string;
  date_of_birth: string | null;
  gender: string | null;
  created_at?: string | null;
  khmer_name: string | null;
  latin_name: string | null;
}

type DuplicateMetrics = {
  potentialDuplicates: number;
  highConfidence: number;
  underReview: number;
  resolvedThisMonth: number;
};

type DuplicateMetricsState =
  | { status: "loading" | "unavailable" }
  | { status: "loaded"; data: DuplicateMetrics };

type SortField = "id" | "aKhmer" | "score" | "status";

type DuplicateDetectionPageProps = {
  reviewCaseId?: string | null;
  importReviewCases?: DuplicateCase[];
  importReviewCompleted?: boolean;
  onReviewCase: (caseId: string) => void;
  onBackToList: () => void;
  onImportReviewDecision?: (
    caseId: string,
    samePerson: boolean,
    choices?: ImportFieldChoices,
  ) => string | void;
  onPendingCountChange?: (count: number) => void;
  language?: "en" | "km";
};

export default function DuplicateDetectionPage({
  reviewCaseId,
  importReviewCases,
  importReviewCompleted = false,
  onReviewCase,
  onBackToList,
  onImportReviewDecision,
  onPendingCountChange,
  language = "en",
}: DuplicateDetectionPageProps) {
  const km = language === "km";
  const { accessToken, user } = useAuth();
  const dismissedStorageKey = `km-dismissed-duplicate-cases:${user?.id ?? "anonymous"}`;
  const [cases, setCases] = useState<DuplicateCase[]>(importReviewCases ?? initialCases);
  const [dismissedCaseIds, setDismissedCaseIds] = useState<string[]>(() =>
    readDismissedCaseIds(dismissedStorageKey),
  );
  const [metricsState, setMetricsState] = useState<DuplicateMetricsState>({ status: "loading" });
  const [metricsRefresh, setMetricsRefresh] = useState(0);
  const [query, setQuery] = useState("");
  const [statusTab, setStatusTab] = useState<"All" | "Pending" | "In review" | "Resolved">("All");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [showSelectPopover, setShowSelectPopover] = useState(false);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [showColumnsPopover, setShowColumnsPopover] = useState(false);
  const [actionMenuRowId, setActionMenuRowId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [importReviewMessage, setImportReviewMessage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Sorting
  const [sortField, setSortField] = useState<SortField>("id");
  const [sortAsc, setSortAsc] = useState(false);

  // Column visibility
  const [visibleCols, setVisibleCols] = useState({
    bRecord: true,
    signals: true,
    score: true,
    status: true,
  });

  // Filter options
  const [scoreFilter, setScoreFilter] = useState<"all" | "high" | "medium" | "low">("all");

  // Pagination
  const [requestedPage, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showRowsDropdown, setShowRowsDropdown] = useState(false);
  const rowsDropdownRef = useRef<HTMLDivElement>(null);
  const listContentRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const selectDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accessToken || importReviewCases) return;

    const controller = new AbortController();
    setMetricsState({ status: "loading" });

    void (async () => {
      try {
        const response = await fetch("/api/v1/duplicates/metrics", {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as { success: boolean; data?: DuplicateMetrics };
        if (!payload.success || !payload.data)
          throw new Error("Invalid duplicate metrics response");
        if (!controller.signal.aborted) setMetricsState({ status: "loaded", data: payload.data });
      } catch {
        if (!controller.signal.aborted) setMetricsState({ status: "unavailable" });
      }
    })();

    return () => controller.abort();
  }, [accessToken, importReviewCases, metricsRefresh]);

  const metrics = accessToken && metricsState.status === "loaded" ? metricsState.data : null;

  useEffect(() => {
    onPendingCountChange?.(
      importReviewCompleted
        ? 0
        : cases.filter((duplicateCase) => duplicateCase.status === "Pending").length,
    );
  }, [cases, importReviewCompleted, onPendingCountChange]);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (rowsDropdownRef.current && !rowsDropdownRef.current.contains(e.target as Node)) {
        setShowRowsDropdown(false);
      }
      if (selectDropdownRef.current && !selectDropdownRef.current.contains(e.target as Node)) {
        setShowSelectPopover(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Filtered & Sorted Cases
  const filteredCases = useMemo(() => {
    return cases
      .filter((c) => {
        if (statusTab !== "All" && c.status !== statusTab) return false;
        if (scoreFilter === "high" && c.score < 90) return false;
        if (scoreFilter === "medium" && (c.score < 80 || c.score >= 90)) return false;
        if (scoreFilter === "low" && c.score >= 80) return false;

        if (!query.trim()) return true;
        const q = query.toLowerCase().trim();
        return (
          c.id.toLowerCase().includes(q) ||
          c.aKhmer.toLowerCase().includes(q) ||
          c.aLatin.toLowerCase().includes(q) ||
          c.bKhmer.toLowerCase().includes(q) ||
          c.bLatin.toLowerCase().includes(q) ||
          c.signals.toLowerCase().includes(q) ||
          c.provinceA.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === "id") cmp = a.id.localeCompare(b.id);
        else if (sortField === "aKhmer") cmp = a.aKhmer.localeCompare(b.aKhmer);
        else if (sortField === "score") cmp = a.score - b.score;
        else if (sortField === "status") cmp = a.status.localeCompare(b.status);
        return sortAsc ? cmp : -cmp;
      });
  }, [cases, query, statusTab, scoreFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredCases.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const pageRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredCases.slice(start, start + pageSize);
  }, [filteredCases, page, pageSize]);

  useEffect(() => {
    const list = listContentRef.current;
    const table = tableScrollRef.current;
    if (!list || !table) return;
    table.scrollTop = 0;
    if (list.scrollTop > 0) {
      list.scrollTop += Math.min(
        0,
        table.getBoundingClientRect().top - list.getBoundingClientRect().top,
      );
    }
  }, [page, pageSize, query, reviewCaseId, scoreFilter, statusTab]);

  // Counts for tabs
  const counts = useMemo(() => {
    return {
      all: cases.length,
      pending: cases.filter((c) => c.status === "Pending").length,
      review: cases.filter((c) => c.status === "In review").length,
      resolved: cases.filter((c) => c.status === "Resolved").length,
    };
  }, [cases]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllOnPage = () => {
    const pageIds = pageRows.map((r) => r.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleBulkResolve = () => {
    setCases((prev) =>
      prev.map((c) => (selectedIds.includes(c.id) ? { ...c, status: "Resolved" as const } : c)),
    );
    showToast(`Marked ${selectedIds.length} case(s) as Resolved.`);
    setSelectedIds([]);
    setIsSelectMode(false);
  };

  const resolveCase = (caseId: string) => {
    setCases((prev) =>
      prev.map((duplicateCase) =>
        duplicateCase.id === caseId ? { ...duplicateCase, status: "Resolved" } : duplicateCase,
      ),
    );
    showToast(`Case ${caseId} marked as Resolved.`);
  };

  const dismissCases = (caseIds: string[]) => {
    const nextDismissedCaseIds = [...new Set([...dismissedCaseIds, ...caseIds])];
    try {
      window.localStorage.setItem(dismissedStorageKey, JSON.stringify(nextDismissedCaseIds));
    } catch {
      showToast("Could not save hidden candidates in this browser.");
      return;
    }
    const dismissed = new Set(caseIds);
    setDismissedCaseIds(nextDismissedCaseIds);
    setCases((prev) => prev.filter((duplicateCase) => !dismissed.has(duplicateCase.id)));
    showToast(`Hidden ${caseIds.length} duplicate candidate(s). Student records were not changed.`);
    setSelectedIds([]);
    setIsSelectMode(false);
  };

  const restoreDismissedCases = () => {
    try {
      window.localStorage.removeItem(dismissedStorageKey);
    } catch {
      showToast("Could not restore hidden candidates in this browser.");
      return;
    }
    setDismissedCaseIds([]);
    void runRealScan(true);
  };

  const exportCSV = () => {
    const rowsToExport =
      selectedIds.length > 0 ? cases.filter((c) => selectedIds.includes(c.id)) : filteredCases;
    const headers = [
      "Case ID",
      "Record A Khmer",
      "Record A Latin",
      "Record B Khmer",
      "Record B Latin",
      "Similarity",
      "Matching Signals",
      "Status",
      "Source",
    ];
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [
        headers.join(","),
        ...rowsToExport.map((c) =>
          [
            c.id,
            `"${c.aKhmer}"`,
            `"${c.aLatin}"`,
            `"${c.bKhmer}"`,
            `"${c.bLatin}"`,
            `${c.score}%`,
            `"${c.signals}"`,
            c.status,
            `"${c.source}"`,
          ].join(","),
        ),
      ].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `duplicate_cases_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${rowsToExport.length} duplicate record(s).`);
  };

  const runRealScan = async (notify = true) => {
    setIsScanning(true);
    try {
      if (!accessToken) throw new Error("Sign in again to scan identity records.");
      const rows = await fetchAllIdentityRecords<ApiIdentityRow>(accessToken);
      const found: DuplicateCase[] = [];

      // Blocking step: group candidate pairs by exact DOB or shared name prefix/token
      // so scanning all records stays fast instead of O(N^2) API calls.
      const pairKeys = new Set<string>();
      const candidatePairs: Array<[number, number]> = [];
      const addPair = (i: number, j: number) => {
        const lo = Math.min(i, j);
        const hi = Math.max(i, j);
        if (lo === hi) return;
        const key = `${lo}:${hi}`;
        if (!pairKeys.has(key)) {
          pairKeys.add(key);
          candidatePairs.push([lo, hi]);
        }
      };

      const buckets = new Map<string, number[]>();
      const pushBucket = (bucketKey: string, idx: number) => {
        const list = buckets.get(bucketKey);
        if (list) {
          list.push(idx);
        } else {
          buckets.set(bucketKey, [idx]);
        }
      };

      rows.forEach((row, idx) => {
        if (row.date_of_birth) {
          pushBucket(`dob:${row.date_of_birth.slice(0, 10)}`, idx);
        }
        const lat = (row.latin_name ?? "").toLowerCase().replace(/[^a-z\s]/g, " ");
        lat
          .split(/\s+/)
          .filter((t) => t.length >= 3)
          .forEach((t) => pushBucket(`lat3:${t.slice(0, 3)}`, idx));
        const kh = (row.khmer_name ?? "").trim();
        if (kh.length >= 2) {
          pushBucket(`kh2:${kh.slice(0, 2)}`, idx);
        }
      });

      buckets.forEach((indices) => {
        if (indices.length < 2 || indices.length > 60) return;
        for (let a = 0; a < indices.length; a += 1) {
          for (let b = a + 1; b < indices.length; b += 1) {
            addPair(indices[a], indices[b]);
          }
        }
      });

      const candidatesBySource = new Map<number, number[]>();
      candidatePairs.forEach(([sourceIndex, candidateIndex]) => {
        const candidateIndices = candidatesBySource.get(sourceIndex) ?? [];
        candidateIndices.push(candidateIndex);
        candidatesBySource.set(sourceIndex, candidateIndices);
      });

      const sourceGroups = Array.from(candidatesBySource.entries());
      const evaluateSource = async ([sourceIndex, candidateIndices]: [number, number[]]) => {
        const source = rows[sourceIndex];
        const sourceName = source.khmer_name || source.latin_name || "";
        const sourceMatches: DuplicateCase[] = [];
        if (!sourceName) return sourceMatches;

        const BATCH_SIZE = 50;
        for (let start = 0; start < candidateIndices.length; start += BATCH_SIZE) {
          const batch = candidateIndices
            .slice(start, start + BATCH_SIZE)
            .map((index) => ({
              index,
              name: rows[index].khmer_name || rows[index].latin_name || "",
            }))
            .filter((candidate) => candidate.name.length > 0);
          if (batch.length === 0) continue;

          const check = await checkDuplicateNames(
            sourceName,
            batch.map((candidate) => candidate.name),
          );
          const rowIndicesByName = new Map<string, number[]>();
          batch.forEach((candidate) => {
            const indices = rowIndicesByName.get(candidate.name) ?? [];
            indices.push(candidate.index);
            rowIndicesByName.set(candidate.name, indices);
          });

          check.results.forEach((match) => {
            const candidateIndex = rowIndicesByName.get(match.candidate)?.shift();
            const candidate = candidateIndex === undefined ? undefined : rows[candidateIndex];
            if (!candidate || match.score === null || match.score < 50) return;

            const band = match.decision === "likely_match" ? "Likely match" : "Review";
            const dobMatch =
              source.date_of_birth &&
              candidate.date_of_birth &&
              source.date_of_birth.slice(0, 10) === candidate.date_of_birth.slice(0, 10)
                ? " + DOB match"
                : "";
            const componentScore = (value: number | null) => (value === null ? "n/a" : `${value}%`);

            sourceMatches.push({
              id: `DUP-${source.external_ref}-${candidate.external_ref}`,
              aKhmer: source.khmer_name ?? "—",
              aLatin: source.latin_name ?? "—",
              bKhmer: candidate.khmer_name ?? "—",
              bLatin: candidate.latin_name ?? "—",
              dobA: source.date_of_birth ? source.date_of_birth.slice(0, 10) : "—",
              dobB: candidate.date_of_birth ? candidate.date_of_birth.slice(0, 10) : "—",
              genderA: source.gender ?? "—",
              genderB: candidate.gender ?? "—",
              phoneA: "—",
              phoneB: "—",
              provinceA: "—",
              provinceB: "—",
              docIdA: source.external_ref || source.id,
              docIdB: candidate.external_ref || candidate.id,
              docType: "CSV / DB",
              signals: `${band} (${match.matchedBy}; spelling ${componentScore(match.spelling)}, variant ${componentScore(match.variant)}, phonetic ${componentScore(match.phonetic)})${dobMatch}`,
              score: match.score,
              status: "Pending",
              source: "PostgreSQL",
              createdAt: source.created_at ? source.created_at.slice(0, 10) : "—",
            });
          });
        }
        return sourceMatches;
      };

      const SCAN_CONCURRENCY = 8;
      for (let start = 0; start < sourceGroups.length; start += SCAN_CONCURRENCY) {
        const results = await Promise.all(
          sourceGroups.slice(start, start + SCAN_CONCURRENCY).map(evaluateSource),
        );
        found.push(...results.flat());
      }

      found.sort((x, y) => y.score - x.score);
      const dismissed = new Set(dismissedCaseIds);
      const visibleFound = found.filter((duplicateCase) => !dismissed.has(duplicateCase.id));
      setCases(visibleFound);
      if (notify) {
        showToast(
          `Scan completed. ${visibleFound.length} visible duplicate candidate(s) found from ${rows.length} record(s).`,
        );
      }
    } catch (error) {
      if (notify) {
        showToast(error instanceof Error ? `Scan failed: ${error.message}` : "Scan failed.");
      }
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    if (importReviewCases) {
      setCases(importReviewCases);
      return;
    }
    void runRealScan(false);
  }, [importReviewCases]);

  const triggerScan = () => {
    setMetricsRefresh((count) => count + 1);
    void runRealScan(true);
  };

  if (importReviewCases && importReviewCompleted) {
    return (
      <div className="records-page-container duplicate-detection-page">
        <div className="duplicate-list-content">
          <div className="page-header">
            <div>
              <h1>{km ? "បានបញ្ចប់ការត្រួតពិនិត្យទិន្នន័យស្ទួន" : "Duplicate review complete"}</h1>
              <p>
                {km
                  ? `បានពិនិត្យគូឈ្មោះដែលមានលទ្ធភាពស្ទួនខ្ពស់ចំនួន ${importReviewCases.length}។`
                  : `Reviewed all ${importReviewCases.length} high-potential name pair(s).`}
              </p>
            </div>
            <div className="page-actions">
              <button className="btn btn-primary" onClick={onBackToList} type="button">
                <CheckCheck size={16} />
                <span>{km ? "រួចរាល់ — ត្រឡប់ទៅការនាំចូល" : "Done — return to import"}</span>
              </button>
            </div>
          </div>
          <section className="card" role="status" style={{ padding: "1.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <CheckCircle2 size={22} color="var(--success, #16803c)" />
              <div>
                <h2>{km ? "គូទាំងអស់ត្រូវបានពិនិត្យរួចរាល់" : "All candidate pairs have been reviewed"}</h2>
                <p>
                  {km
                    ? "ត្រឡប់ទៅការនាំចូលដើម្បីបញ្ចប់ការរក្សាទុកទិន្នន័យ។"
                    : "Return to the import wizard to finish saving the records."}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const applyImportReviewDecision = (
    caseId: string,
    samePerson: boolean,
    choices?: ImportFieldChoices,
  ) => {
    const message = onImportReviewDecision?.(caseId, samePerson, choices);
    setImportReviewMessage(message || null);
  };

  if (reviewCaseId) {
    const selectedCase = cases.find((duplicateCase) => duplicateCase.id === reviewCaseId) ?? null;
    return (
      <ReviewMergePage
        key={reviewCaseId}
        duplicateCase={selectedCase}
        requestedCaseId={reviewCaseId}
        onBack={onBackToList}
        onConfirmMatch={() => {
          if (onImportReviewDecision) {
            applyImportReviewDecision(reviewCaseId, true);
          } else {
            resolveCase(reviewCaseId);
            onBackToList();
          }
        }}
        importReviewMessage={importReviewMessage}
        onImportDecision={
          onImportReviewDecision
            ? (samePerson, choices) =>
                applyImportReviewDecision(reviewCaseId, samePerson, choices)
            : undefined
        }
      />
    );
  }

  return (
    <div className="records-page-container duplicate-detection-page">
      <div className="duplicate-list-content" ref={listContentRef}>
        {/* Page Header */}
        <div className="page-header">
          <div>
            <h1>{km ? "ការរកឃើញទិន្នន័យស្ទួន" : "Duplicate Detection"}</h1>
          </div>
          <div className="page-actions">
            {!importReviewCases && cases.length > 0 && (
              <button
                className="btn btn-secondary"
                onClick={() => dismissCases(cases.map((duplicateCase) => duplicateCase.id))}
                disabled={isScanning}
                type="button"
              >
                <EyeOff size={15} />
                <span>Hide candidates</span>
              </button>
            )}
            {!importReviewCases && dismissedCaseIds.length > 0 && (
              <button
                className="btn btn-secondary"
                onClick={restoreDismissedCases}
                disabled={isScanning}
                type="button"
              >
                <Eye size={15} />
                <span>Show hidden ({dismissedCaseIds.length})</span>
              </button>
            )}
            <button className="btn btn-secondary" onClick={exportCSV} type="button">
              <Download size={15} />
              <span>{km ? "នាំចេញលទ្ធផល" : "Export results"}</span>
            </button>
            <button
              className="btn btn-primary"
              onClick={triggerScan}
              disabled={isScanning}
              type="button"
            >
              {isScanning ? <RefreshCw size={15} className="spin" /> : <Zap size={15} />}
              <span>{isScanning ? (km ? "កំពុងស្កេន..." : "Scanning...") : (km ? "ស្កេនថ្មី" : "Run new scan")}</span>
            </button>
          </div>
        </div>

        {/* Metric Summary Cards */}
        <div
          className="metric-grid compact"
          style={{ marginBottom: 20 }}
          aria-busy={Boolean(accessToken) && metricsState.status === "loading"}
        >
          <MetricCard
            label={km ? "ទិន្នន័យអាចស្ទួន" : "Potential duplicates"}
            value={metrics?.potentialDuplicates.toLocaleString() ?? "—"}
            trend=""
            icon={Fingerprint}
            tone="amber"
          />
          <MetricCard
            label={km ? "ទំនុកចិត្តខ្ពស់" : "High confidence"}
            value={metrics?.highConfidence.toLocaleString() ?? "—"}
            trend=""
            icon={AlertCircle}
            tone="red"
          />
          <MetricCard
            label={km ? "កំពុងពិនិត្យ" : "Under review"}
            value={metrics?.underReview.toLocaleString() ?? "—"}
            trend=""
            icon={FileSearch}
            tone="blue"
          />
          <MetricCard
            label={km ? "បានដោះស្រាយខែនេះ" : "Resolved this month"}
            value={metrics?.resolvedThisMonth.toLocaleString() ?? "—"}
            trend=""
            icon={CheckCircle2}
            tone="green"
          />
        </div>
        {(!accessToken || metricsState.status === "unavailable") && (
          <p role="status">Saved duplicate metrics are unavailable.</p>
        )}

        {/* Main Toolbar & Table Container */}
        <section className="card records-card">
          {/* Status Filter Tabs & Controls */}
          <div className="records-toolbar-card">
            <div className="status-filter-tabs">
              <button
                className={`status-tab ${statusTab === "All" ? "active" : ""}`}
                onClick={() => {
                  setStatusTab("All");
                  setPage(1);
                }}
                type="button"
              >
                <span>{km ? "ករណីទាំងអស់" : "All Cases"}</span>
                <span className="tab-count">{counts.all}</span>
              </button>
              <button
                className={`status-tab ${statusTab === "Pending" ? "active" : ""}`}
                onClick={() => {
                  setStatusTab("Pending");
                  setPage(1);
                }}
                type="button"
              >
                <CircleAlert size={14} className="tab-icon-review" />
                <span>{km ? "កំពុងរង់ចាំ" : "Pending"}</span>
                <span className="tab-count">{counts.pending}</span>
              </button>
              <button
                className={`status-tab ${statusTab === "In review" ? "active" : ""}`}
                onClick={() => {
                  setStatusTab("In review");
                  setPage(1);
                }}
                type="button"
              >
                <Clock size={14} className="tab-icon-incomplete" />
                <span>{km ? "កំពុងពិនិត្យ" : "In review"}</span>
                <span className="tab-count">{counts.review}</span>
              </button>
              <button
                className={`status-tab ${statusTab === "Resolved" ? "active" : ""}`}
                onClick={() => {
                  setStatusTab("Resolved");
                  setPage(1);
                }}
                type="button"
              >
                <CheckCircle2 size={14} className="tab-icon-verified" />
                <span>{km ? "បានដោះស្រាយ" : "Resolved"}</span>
                <span className="tab-count">{counts.resolved}</span>
              </button>
            </div>

            <div className="records-control-bar">
              {/* Search Input */}
              <div className="search-input-wrapper">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  className="search-input-field"
                  placeholder={km ? "ស្វែងរកករណីស្ទួន ឬឈ្មោះ…" : "Search duplicate cases or names…"}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
                {query && (
                  <button
                    className="search-clear-btn"
                    onClick={() => setQuery("")}
                    type="button"
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Select Rows Mode / Options Popover */}
              <div className="select-control-group" ref={selectDropdownRef}>
                <button
                  type="button"
                  className={`btn btn-secondary select-toggle-btn ${
                    isSelectMode || selectedIds.length > 0 ? "active" : ""
                  }`}
                  onClick={() => {
                    if (selectedIds.length > 0) {
                      setSelectedIds([]);
                      setIsSelectMode(false);
                    } else {
                      setIsSelectMode(!isSelectMode);
                    }
                  }}
                >
                  <CheckSquare size={15} />
                  <span>
                    {selectedIds.length > 0
                      ? `Selected (${selectedIds.length})`
                      : isSelectMode
                        ? "Cancel Selection"
                        : "Select Rows"}
                  </span>
                </button>

                <button
                  type="button"
                  className={`btn btn-secondary select-arrow-btn ${showSelectPopover ? "active" : ""}`}
                  onClick={() => setShowSelectPopover(!showSelectPopover)}
                  aria-label="More selection options"
                >
                  <ChevronDown size={14} />
                </button>

                {showSelectPopover && (
                  <div className="records-popover select-popover">
                    <div className="filter-option-list" role="list">
                      <button
                        type="button"
                        className="filter-option-item"
                        onClick={() => {
                          setIsSelectMode(true);
                          handleSelectAllOnPage();
                          setShowSelectPopover(false);
                        }}
                      >
                        <span className="filter-option-left">
                          <CheckCheck size={15} className="filter-status-icon icon-verified" />
                          <span>Select all on page</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="filter-option-item"
                        onClick={() => {
                          setSelectedIds(filteredCases.map((c) => c.id));
                          setIsSelectMode(true);
                          setShowSelectPopover(false);
                        }}
                      >
                        <span className="filter-option-left">
                          <CheckSquare size={15} className="filter-status-icon icon-all" />
                          <span>Select all filtered ({filteredCases.length})</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="filter-option-item"
                        onClick={() => {
                          setSelectedIds([]);
                          setIsSelectMode(false);
                          setShowSelectPopover(false);
                        }}
                      >
                        <span className="filter-option-left">
                          <X size={15} className="filter-status-icon icon-incomplete" />
                          <span>Deselect all</span>
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Filter Popover */}
              <div className="records-popover-anchor">
                <button
                  className={`btn btn-secondary ${showFilterPopover ? "active" : ""}`}
                  onClick={() => {
                    setShowFilterPopover(!showFilterPopover);
                    setShowColumnsPopover(false);
                  }}
                  type="button"
                >
                  <Filter size={15} />
                  <span>Score: {scoreFilter === "all" ? "All" : scoreFilter.toUpperCase()}</span>
                </button>
                {showFilterPopover && (
                  <div className="records-popover filter-popover">
                    <div className="filter-popover-header">
                      <h4>Filter by Similarity</h4>
                    </div>
                    <div className="filter-option-list" role="list">
                      {[
                        { key: "all", label: "All Scores" },
                        { key: "high", label: "High Confidence (>90%)" },
                        { key: "medium", label: "Medium Similarity (80–90%)" },
                        { key: "low", label: "Low Similarity (<80%)" },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          className={`filter-option-item ${scoreFilter === opt.key ? "is-selected" : ""}`}
                          onClick={() => {
                            setScoreFilter(opt.key as any);
                            setShowFilterPopover(false);
                          }}
                        >
                          <span className="filter-option-left">
                            <span>{opt.label}</span>
                          </span>
                          {scoreFilter === opt.key && (
                            <Check size={14} className="filter-option-check" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Columns Customizer Popover */}
              <div className="records-popover-anchor">
                <button
                  className={`btn btn-secondary ${showColumnsPopover ? "active" : ""}`}
                  onClick={() => {
                    setShowColumnsPopover(!showColumnsPopover);
                    setShowFilterPopover(false);
                  }}
                  type="button"
                >
                  <SlidersHorizontal size={15} />
                  <span>Columns</span>
                </button>
                {showColumnsPopover && (
                  <div className="records-popover columns-popover">
                    <div className="filter-option-list" role="list">
                      {[
                        { key: "bRecord", label: "Potential Match (Record B)" },
                        { key: "signals", label: "Matching Signals" },
                        { key: "score", label: "Similarity" },
                        { key: "status", label: "Status" },
                      ].map(({ key, label }) => (
                        <button
                          key={key}
                          type="button"
                          className={`filter-option-item ${
                            visibleCols[key as keyof typeof visibleCols] ? "is-selected" : ""
                          }`}
                          onClick={() =>
                            setVisibleCols((prev) => ({
                              ...prev,
                              [key]: !prev[key as keyof typeof visibleCols],
                            }))
                          }
                        >
                          <span className="filter-option-left">
                            <span>{label}</span>
                          </span>
                          {visibleCols[key as keyof typeof visibleCols] && (
                            <Check size={14} className="filter-option-check" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bulk Action Bar (when rows selected) */}
          {selectedIds.length > 0 && (
            <div className="records-bulk-bar">
              <span>
                <strong>{selectedIds.length}</strong> cases selected
              </span>
              <div className="bulk-actions">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleBulkResolve}
                  type="button"
                >
                  <CheckCircle2 size={14} /> Mark Resolved
                </button>
                <button className="btn btn-secondary btn-sm" onClick={exportCSV} type="button">
                  <Download size={14} /> Export Selected
                </button>
                <button
                  className="btn btn-secondary btn-sm danger"
                  onClick={() => dismissCases(selectedIds)}
                  type="button"
                >
                  <EyeOff size={14} /> Hide selected
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setSelectedIds([]);
                    setIsSelectMode(false);
                  }}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Duplicate Cases Table */}
          <div className="table-scroll" ref={tableScrollRef}>
            <table className="records-table">
              <thead>
                <tr>
                  {isSelectMode && (
                    <th style={{ width: 64, padding: "0 16px" }}>
                      <label className="custom-checkbox" aria-label="Select all on page">
                        <input
                          type="checkbox"
                          checked={
                            pageRows.length > 0 && pageRows.every((r) => selectedIds.includes(r.id))
                          }
                          onChange={handleSelectAllOnPage}
                        />
                        <span className="checkbox-box">
                          <Check size={12} className="check-icon" />
                        </span>
                      </label>
                    </th>
                  )}
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "id" ? "is-active" : ""}`}
                      onClick={() => handleSort("id")}
                      type="button"
                    >
                      <span>CASE ID</span>
                      <span className={`table-sort-icon ${sortField === "id" ? "is-active" : ""}`}>
                        {sortField === "id" ? (
                          sortAsc ? (
                            <ArrowUp size={13} />
                          ) : (
                            <ArrowDown size={13} />
                          )
                        ) : (
                          <ArrowUpDown size={13} />
                        )}
                      </span>
                    </button>
                  </th>
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "aKhmer" ? "is-active" : ""}`}
                      onClick={() => handleSort("aKhmer")}
                      type="button"
                    >
                      <span>RECORD A</span>
                      <span
                        className={`table-sort-icon ${sortField === "aKhmer" ? "is-active" : ""}`}
                      >
                        {sortField === "aKhmer" ? (
                          sortAsc ? (
                            <ArrowUp size={13} />
                          ) : (
                            <ArrowDown size={13} />
                          )
                        ) : (
                          <ArrowUpDown size={13} />
                        )}
                      </span>
                    </button>
                  </th>
                  {visibleCols.bRecord && <th>POTENTIAL MATCH</th>}
                  {visibleCols.signals && <th>MATCHING SIGNALS</th>}
                  {visibleCols.score && (
                    <th>
                      <button
                        className={`table-sort-btn ${sortField === "score" ? "is-active" : ""}`}
                        onClick={() => handleSort("score")}
                        type="button"
                      >
                        <span>SIMILARITY</span>
                        <span
                          className={`table-sort-icon ${sortField === "score" ? "is-active" : ""}`}
                        >
                          {sortField === "score" ? (
                            sortAsc ? (
                              <ArrowUp size={13} />
                            ) : (
                              <ArrowDown size={13} />
                            )
                          ) : (
                            <ArrowUpDown size={13} />
                          )}
                        </span>
                      </button>
                    </th>
                  )}
                  {visibleCols.status && (
                    <th>
                      <button
                        className={`table-sort-btn ${sortField === "status" ? "is-active" : ""}`}
                        onClick={() => handleSort("status")}
                        type="button"
                      >
                        <span>STATUS</span>
                        <span
                          className={`table-sort-icon ${sortField === "status" ? "is-active" : ""}`}
                        >
                          {sortField === "status" ? (
                            sortAsc ? (
                              <ArrowUp size={13} />
                            ) : (
                              <ArrowDown size={13} />
                            )
                          ) : (
                            <ArrowUpDown size={13} />
                          )}
                        </span>
                      </button>
                    </th>
                  )}
                  <th
                    className="records-sticky-actions"
                    style={{ width: 0, padding: 0 }}
                    aria-label="Actions"
                  />
                </tr>
              </thead>
              <tbody>
                {pageRows.length > 0 &&
                  pageRows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      className={`${selectedIds.includes(row.id) ? "row-selected" : ""} ${
                        isSelectMode ? "is-select-mode" : ""
                      }`}
                      onClick={() => {
                        if (isSelectMode) {
                          toggleSelectRow(row.id);
                        } else {
                          onReviewCase(row.id);
                        }
                      }}
                    >
                      {isSelectMode && (
                        <td style={{ width: 64, padding: "0 16px" }}>
                          <label
                            className="custom-checkbox"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Select ${row.id}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(row.id)}
                              onChange={() => toggleSelectRow(row.id)}
                            />
                            <span className="checkbox-box">
                              <Check size={12} className="check-icon" />
                            </span>
                          </label>
                        </td>
                      )}
                      <td>
                        <span className="record-id-badge">{row.id}</span>
                      </td>
                      <td>
                        <div className="duplicate-citizen-cell">
                          <span className="record-khmer-text">{row.aKhmer}</span>
                          <span className="record-latin-text">{row.aLatin}</span>
                        </div>
                      </td>
                      {visibleCols.bRecord && (
                        <td>
                          <div className="duplicate-citizen-cell">
                            <span className="record-khmer-text">{row.bKhmer}</span>
                            <span className="record-latin-text">{row.bLatin}</span>
                          </div>
                        </td>
                      )}
                      {visibleCols.signals && <td className="record-cell-muted">{row.signals}</td>}
                      {visibleCols.score && (
                        <td>
                          <div
                            className={`duplicate-score-badge ${
                              row.score >= 90
                                ? "duplicate-score-high"
                                : row.score >= 80
                                  ? "duplicate-score-medium"
                                  : "duplicate-score-low"
                            }`}
                          >
                            <span>{row.score}%</span>
                          </div>
                        </td>
                      )}
                      {visibleCols.status && (
                        <td>
                          <span
                            className={`record-status-pill ${
                              row.status === "Resolved"
                                ? "pill-verified"
                                : row.status === "In review"
                                  ? "pill-review"
                                  : "pill-incomplete"
                            } record-status-icon-only`}
                            aria-label={row.status}
                            title={row.status}
                          >
                            {row.status === "Resolved" && (
                              <CheckCircle2 size={22} strokeWidth={2.2} aria-hidden="true" />
                            )}
                            {row.status === "In review" && (
                              <Clock size={22} strokeWidth={2.2} aria-hidden="true" />
                            )}
                            {row.status === "Pending" && (
                              <CircleAlert size={22} strokeWidth={2.2} aria-hidden="true" />
                            )}
                          </span>
                        </td>
                      )}
                      <td
                        className={`row-action-cell records-sticky-actions action-tone-${
                          row.status === "Resolved"
                            ? "verified"
                            : row.status === "In review"
                              ? "review"
                              : "incomplete"
                        } ${actionMenuRowId === row.id ? "is-menu-open" : ""}`}
                        onClick={(e) => e.stopPropagation()}
                        onMouseEnter={() => {
                          if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
                        }}
                        onMouseLeave={() => {
                          leaveTimerRef.current = setTimeout(() => {
                            setActionMenuRowId((curr) => (curr === row.id ? null : curr));
                          }, 250);
                        }}
                      >
                        <button
                          type="button"
                          className={`row-action-trigger ${
                            actionMenuRowId === row.id ? "is-active" : ""
                          }`}
                          aria-label="Row actions"
                          aria-expanded={actionMenuRowId === row.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActionMenuRowId(actionMenuRowId === row.id ? null : row.id);
                          }}
                        >
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              d="M12 13C12.5523 13 13 12.5523 13 12C13 11.4477 12.5523 11 12 11C11.4477 11 11 11.4477 11 12C11 12.5523 11.4477 13 12 13Z"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M12 6C12.5523 6 13 5.55228 13 5C13 4.44772 12.5523 4 12 4C11.4477 4 11 4.44772 11 5C11 5.55228 11.4477 6 12 6Z"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M12 20C12.5523 20 13 19.5523 13 19C13 18.4477 12.5523 18 12 18C11.4477 18 11 18.4477 11 19C11 19.5523 11.4477 20 12 20Z"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>

                        {actionMenuRowId === row.id && (
                          <div
                            className={`row-action-popover ${
                              rowIndex >= pageRows.length - 2 && pageRows.length > 2
                                ? "open-up"
                                : ""
                            }`}
                            role="menu"
                            onMouseEnter={() => {
                              if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
                            }}
                          >
                            <button
                              type="button"
                              className="row-action-item"
                              role="menuitem"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActionMenuRowId(null);
                                onReviewCase(row.id);
                              }}
                            >
                              <ArrowLeftRight size={15} />
                              <span>Review pair</span>
                            </button>

                            <button
                              type="button"
                              className="row-action-item success"
                              role="menuitem"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActionMenuRowId(null);
                                resolveCase(row.id);
                              }}
                            >
                              <CheckCircle2 size={15} />
                              <span>Mark Resolved</span>
                            </button>

                            <button
                              type="button"
                              className="row-action-item danger"
                              role="menuitem"
                              onClick={(e) => {
                                e.stopPropagation();
                                dismissCases([row.id]);
                                setActionMenuRowId(null);
                              }}
                            >
                              <EyeOff size={15} />
                              <span>Hide case</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {pageRows.length === 0 && (
            <div className="empty-table-state duplicate-empty-state" role="status">
              <div className="duplicate-empty-state-content">
                <AlertCircle size={28} aria-hidden="true" />
                <strong>{km ? "រកមិនឃើញកំណត់ត្រាទេ" : "No records found"}</strong>
                <span>{km ? "សូមកែសម្រួលពាក្យស្វែងរក ឬជម្រើសតម្រង។" : "Try adjusting your search keywords or filter options."}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      <nav className="records-pagination" aria-label="Duplicate cases pagination">
        <div className="pagination-left">
          <span className="pagination-info">
            Showing{" "}
            <strong>
              {filteredCases.length === 0 ? 0 : (page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, filteredCases.length)}
            </strong>{" "}
            of <strong>{filteredCases.length}</strong> duplicate cases
          </span>

          <div className="pagination-rows-select">
            <span className="pagination-rows-label">Rows per page:</span>
            <div className="custom-rows-dropdown" ref={rowsDropdownRef}>
              <button
                type="button"
                className={`custom-rows-trigger ${showRowsDropdown ? "active" : ""}`}
                onClick={() => setShowRowsDropdown((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={showRowsDropdown}
              >
                <span>{pageSize}</span>
                <ChevronDown
                  size={14}
                  className={`custom-rows-arrow ${showRowsDropdown ? "is-open" : ""}`}
                />
              </button>
              {showRowsDropdown && (
                <div className="custom-rows-menu" role="listbox">
                  {[5, 10, 20, 50].map((size) => (
                    <button
                      key={size}
                      type="button"
                      role="option"
                      aria-selected={pageSize === size}
                      className={`custom-rows-item ${pageSize === size ? "is-selected" : ""}`}
                      onClick={() => {
                        setPageSize(size);
                        setPage(1);
                        setShowRowsDropdown(false);
                      }}
                    >
                      <span>{size}</span>
                      {pageSize === size && <Check size={14} className="custom-rows-check" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pagination-controls">
          <button
            className="pagination-btn"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            type="button"
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
            <button
              key={pageNumber}
              className={`pagination-num ${page === pageNumber ? "active" : ""}`}
              aria-current={page === pageNumber ? "page" : undefined}
              onClick={() => setPage(pageNumber)}
              type="button"
            >
              {pageNumber}
            </button>
          ))}

          <button
            className="pagination-btn"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
            type="button"
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="dash-toast">
          <Check size={16} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
