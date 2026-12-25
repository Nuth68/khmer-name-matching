import { useMemo, useState, useRef, useEffect, type FormEvent } from "react";
import SearchInput from "../common/SearchInput";
import { useAuth } from "../../context/AuthContext";
import { fetchAllIdentityRecords } from "../../utils/identityWorkspaceApi";
import {
  AlertCircle,
  ArrowDown,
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
  Download,
  Eye,
  Filter,
  FileText,
  Fingerprint,
  Database,
  LayoutList,
  Languages,
  MapPin,
  MoreHorizontal,
  Phone,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
  UserPlus,
  Users,
  X,
} from "lucide-react";

export type IdentityRecord = {
  id: string;
  khmer: string;
  latin: string;
  dob: string;
  gender: "Male" | "Female" | "Other" | "Unknown" | "—";
  phone: string;
  province: string;
  docId: string;
  docType: string;
  status: "Verified" | "Review" | "Incomplete";
  source: string;
  createdAt: string;
  accuracy: number;
};

type ListedIdentityRecord = IdentityRecord & { recordId: string };
type DeleteTarget = { ids: string[]; recordLabel?: string };

interface ApiIdentityRow {
  id: string;
  external_ref: string;
  status: string;
  date_of_birth: string | null;
  gender?: string | null;
  created_at?: string | null;
  khmer_name: string | null;
  latin_name: string | null;
}

function mapApiIdentityToRecord(row: ApiIdentityRow): ListedIdentityRecord {
  const dob = row.date_of_birth ? row.date_of_birth.slice(0, 10) : "—";
  const createdAt = row.created_at ? row.created_at.slice(0, 10) : "—";
  const genderLabels: Record<string, IdentityRecord["gender"]> = {
    male: "Male", female: "Female", other: "Other", unknown: "Unknown",
  };
  const gender = genderLabels[row.gender?.toLowerCase() ?? ""] ?? "—";
  const hasBothNames = Boolean(row.khmer_name && row.latin_name);
  const status: IdentityRecord["status"] =
    row.status === "review" ? "Review" : hasBothNames ? "Verified" : "Incomplete";
  return {
    id: row.external_ref || row.id,
    recordId: row.id,
    khmer: row.khmer_name ?? "—",
    latin: row.latin_name ?? "—",
    dob,
    gender,
    phone: "—",
    province: "—",
    docId: row.external_ref || "—",
    docType: "CSV / DB",
    status,
    source: "PostgreSQL",
    createdAt,
    accuracy: 0,
  };
}

type SortField =
  | "id"
  | "khmer"
  | "latin"
  | "dob"
  | "gender"
  | "phone"
  | "province"
  | "status";

export default function RecordsPage({
  onViewRecord,
  language = "en",
}: {
  onViewRecord?: (record: IdentityRecord) => void;
  language?: "en" | "km";
}) {
  const km = language === "km";
  const { accessToken, user } = useAuth();
  const canManageRecords = Boolean(accessToken) && (user?.role === "ADMIN" || user?.role === "SUPERADMIN");
  const [records, setRecords] = useState<ListedIdentityRecord[]>([]);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);

  useEffect(() => {
    if (!accessToken) {
      setRecords([]);
      setIsLoadingRecords(false);
      return;
    }
    const controller = new AbortController();
    setRecordsError(null);
    setIsLoadingRecords(true);
    void fetchAllIdentityRecords<ApiIdentityRow>(accessToken, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setRecords(rows.map(mapApiIdentityToRecord));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRecordsError(error instanceof Error ? error.message : "Could not load identity records.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingRecords(false);
      });
    return () => {
      controller.abort();
    };
  }, [accessToken]);
  const [query, setQuery] = useState("");
  const [statusTab, setStatusTab] = useState<"All" | "Verified" | "Review" | "Incomplete">("All");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteReturnFocus = useRef<HTMLElement | null>(null);
  const selectRowsButtonRef = useRef<HTMLButtonElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [showSelectPopover, setShowSelectPopover] = useState(false);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [showColumnsPopover, setShowColumnsPopover] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionMenuRowId, setActionMenuRowId] = useState<string | null>(null);
  const [detailModalRecord, setDetailModalRecord] = useState<IdentityRecord | null>(null);
  const [isDetailClosing, setIsDetailClosing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sorting
  const [sortField, setSortField] = useState<SortField>("id");
  const [sortAsc, setSortAsc] = useState(false);

  // Column visibility
  const [visibleCols, setVisibleCols] = useState({
    dob: true,
    gender: true,
    phone: true,
    province: true,
    status: true,
  });

  // Pagination
  const [requestedPage, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showRowsDropdown, setShowRowsDropdown] = useState(false);
  const rowsDropdownRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const selectDropdownRef = useRef<HTMLDivElement>(null);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (rowsDropdownRef.current && !rowsDropdownRef.current.contains(e.target as Node)) {
        setShowRowsDropdown(false);
      }
      if (selectDropdownRef.current && !selectDropdownRef.current.contains(e.target as Node)) {
        setShowSelectPopover(false);
      }
      if (actionMenuRowId && !(e.target as HTMLElement).closest(".row-action-cell")) {
        setActionMenuRowId(null);
      }
    };
    if (showRowsDropdown || showSelectPopover || actionMenuRowId) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showRowsDropdown, showSelectPopover, actionMenuRowId]);

  useEffect(() => {
    if (detailModalRecord) setIsDetailClosing(false);
  }, [detailModalRecord]);

  const closeDetailDrawer = () => setIsDetailClosing(true);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Filter counts
  const counts = useMemo(() => {
    return {
      all: records.length,
      verified: records.filter((r) => r.status === "Verified").length,
      review: records.filter((r) => r.status === "Review").length,
      incomplete: records.filter((r) => r.status === "Incomplete").length,
    };
  }, [records]);

  // Filtered & sorted records
  const filteredRecords = useMemo(() => {
    return records
      .filter((row) => {
        // Status filter
        if (statusTab !== "All" && row.status !== statusTab) return false;
        // Search query
        if (query.trim()) {
          const q = query.toLowerCase();
          const match =
            row.id.toLowerCase().includes(q) ||
            row.khmer.toLowerCase().includes(q) ||
            row.latin.toLowerCase().includes(q) ||
            row.phone.toLowerCase().includes(q) ||
            row.province.toLowerCase().includes(q) ||
            row.docId.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let valA = a[sortField];
        let valB = b[sortField];
        if (valA < valB) return sortAsc ? -1 : 1;
        if (valA > valB) return sortAsc ? 1 : -1;
        return 0;
      });
  }, [records, statusTab, query, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const firstPageButton = Math.max(1, Math.min(page, totalPages - 1));
  const lastPageButton = Math.min(firstPageButton + 1, totalPages);
  const pageButtons: (number | "ellipsis")[] = Array.from(
    { length: lastPageButton - firstPageButton + 1 },
    (_, index) => firstPageButton + index,
  );
  if (lastPageButton + 1 < totalPages) pageButtons.push("ellipsis");
  if (lastPageButton < totalPages) pageButtons.push(totalPages);
  const pageRows = filteredRecords.slice((page - 1) * pageSize, page * pageSize);
  const deleteCount = deleteTarget?.ids.length ?? 0;
  const deleteSubject = deleteTarget?.recordLabel
    ? `Record ${deleteTarget.recordLabel}`
    : `${deleteCount.toLocaleString()} selected ${deleteCount === 1 ? "record" : "records"}`;

  useEffect(() => {
    if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
  }, [page, pageSize, query, statusTab]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open) {
      dialog.showModal();
    } else if (!deleteTarget && dialog.open) {
      dialog.close();
      const trigger = deleteReturnFocus.current;
      (trigger?.isConnected ? trigger : selectRowsButtonRef.current)?.focus();
      deleteReturnFocus.current = null;
    }
  }, [deleteTarget]);

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const postRecords = async (path: string, body: FormData | string) => {
    const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
    if (typeof body === "string") headers["Content-Type"] = "application/json";
    const response = await fetch(`/api/v1/identities${path}`, {
      method: "POST",
      headers,
      body,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new Error(body?.error?.message ?? `HTTP ${response.status}`);
    }
    return response;
  };

  const requestRecordAction = (action: "bulk-delete" | "export", ids: string[]) => {
    const body = new FormData();
    body.append("ids", new Blob([JSON.stringify(ids)], { type: "application/json" }), "selection.json");
    return postRecords(`/${action}`, body);
  };

  const closeCreateModal = () => {
    if (isCreating) return;
    setShowCreateModal(false);
    setCreateError(null);
  };

  const handleCreateRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManageRecords || isCreating) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setCreateError(null);
    setIsCreating(true);
    try {
      const response = await postRecords("", JSON.stringify(fields));
      const { data } = (await response.json()) as { data: ApiIdentityRow };
      const record = mapApiIdentityToRecord(data);
      setRecords((current) => [record, ...current]);
      setShowCreateModal(false);
      showToast(`Record ${record.id} created successfully.`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Unable to create the record.");
    } finally {
      setIsCreating(false);
    }
  };

  const openDeleteDialog = (target: DeleteTarget, trigger: HTMLElement | null) => {
    if (!canManageRecords || target.ids.length === 0) return;
    deleteReturnFocus.current = trigger;
    setDeleteError(null);
    setDeleteTarget(target);
  };

  const handleConfirmedDelete = async () => {
    if (!canManageRecords || isDeleting || !deleteTarget) return;
    const { ids, recordLabel } = deleteTarget;

    setDeleteError(null);
    setIsDeleting(true);
    try {
      const response = await requestRecordAction("bulk-delete", ids);
      const { data } = (await response.json()) as { data: { deletedIds: string[] } };
      const deleted = new Set(data.deletedIds);
      setRecords((prev) => prev.filter((record) => !deleted.has(record.recordId)));
      setSelectedIds((prev) => prev.filter((id) => !deleted.has(id)));
      setDeleteTarget(null);
      showToast(deleted.size === ids.length
        ? recordLabel ? `Record ${recordLabel} deleted.` : `Deleted ${deleted.size.toLocaleString()} records.`
        : `Deleted ${deleted.size.toLocaleString()} of ${ids.length.toLocaleString()} selected records. Refresh to check the rest.`);
    } catch (error) {
      setDeleteError(`Delete failed: ${error instanceof Error ? error.message : "Unable to reach the API."}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const exportCSV = async (ids: string[]) => {
    if (!canManageRecords || isExporting || ids.length === 0) return;
    setIsExporting(true);
    try {
      const response = await requestRecordAction("export", ids);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `identity-records-${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      showToast("Records exported to CSV successfully.");
    } catch (error) {
      showToast(`Export failed: ${error instanceof Error ? error.message : "Unable to reach the API."}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="records-page-container identity-records-page">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1>{km ? "កំណត់ត្រាអត្តសញ្ញាណ" : "Identity Records"}</h1>
        </div>
        <div className="page-actions">
          <button
            className="btn btn-secondary"
            disabled={!canManageRecords || isExporting || filteredRecords.length === 0}
            onClick={() => void exportCSV(filteredRecords.map((record) => record.recordId))}
            type="button"
          >
            <Download size={16} />
            <span>{km ? "នាំចេញ" : "Export"}</span>
          </button>
          <button
            className="btn btn-primary"
            disabled={!canManageRecords}
            onClick={() => setShowCreateModal(true)}
            type="button"
          >
            <UserPlus size={16} />
            <span>{km ? "កំណត់ត្រាថ្មី" : "New record"}</span>
          </button>
        </div>
      </div>

      {/* Main Records Card */}
      <section className="card records-card">
        {recordsError && <div className="upload-input-error" role="alert">{recordsError}</div>}
        {isLoadingRecords && <div role="status">Loading identity records…</div>}
        {/* Toolbar: Search + Filter & Columns buttons */}
        <div className="records-toolbar">
          <div className="records-toolbar-left">
            <SearchInput
              value={query}
              onChange={(val) => {
                setQuery(val);
                setPage(1);
              }}
              placeholder={km ? "ស្វែងរកតាមលេខសម្គាល់ ឈ្មោះខ្មែរ ឬឡាតាំង ទូរស័ព្ទ ខេត្ត…" : "Search by ID, Khmer or Latin name, phone, province…"}
            />
          </div>

          <div className="records-toolbar-right">
            {/* Select Button & Popover */}
            <div className="select-control-group records-popover-anchor" ref={selectDropdownRef}>
              <button
                className={`btn btn-secondary select-toggle-btn ${isSelectMode || selectedIds.length > 0 ? "active" : ""}`}
                ref={selectRowsButtonRef}
                onClick={() => {
                  if (selectedIds.length > 0) {
                    setSelectedIds([]);
                    setIsSelectMode(false);
                  } else {
                    setIsSelectMode((prev) => !prev);
                  }
                }}
                type="button"
              >
                <CheckSquare size={15} />
                <span>
                  {selectedIds.length > 0
                    ? `${km ? "បានជ្រើសរើស" : "Selected"} (${selectedIds.length})`
                    : isSelectMode
                      ? (km ? "បោះបង់ការជ្រើសរើស" : "Cancel Selection")
                      : (km ? "ជ្រើសរើសជួរដេក" : "Select Rows")}
                </span>
              </button>

              <button
                type="button"
                className={`btn btn-secondary select-arrow-btn ${showSelectPopover ? "active" : ""}`}
                onClick={() => {
                  setShowSelectPopover((open) => !open);
                  setShowFilterPopover(false);
                  setShowColumnsPopover(false);
                }}
                aria-label="More selection options"
                aria-expanded={showSelectPopover}
              >
                <ChevronDown size={14} />
              </button>

              {showSelectPopover && (
                <div className="records-popover select-popover">
                  <div className="filter-option-list" role="menu">
                    <button
                      type="button"
                      className="filter-option-item"
                      disabled={filteredRecords.length === 0}
                      onClick={() => {
                        setIsSelectMode(true);
                        setSelectedIds(filteredRecords.map((record) => record.recordId));
                        setShowSelectPopover(false);
                      }}
                    >
                      <span className="filter-option-left">
                        <CheckCheck size={15} className="filter-status-icon icon-verified" />
                        <span>Select all</span>
                      </span>
                      <span className="filter-option-count">{filteredRecords.length.toLocaleString()}</span>
                    </button>

                    <button
                      type="button"
                      className={`filter-option-item ${isSelectMode ? "is-selected" : ""}`}
                      onClick={() => {
                        setIsSelectMode((prev) => !prev);
                        setShowSelectPopover(false);
                      }}
                    >
                      <span className="filter-option-left">
                        <CheckSquare size={15} className="filter-status-icon icon-all" />
                        <span>Select one by one</span>
                      </span>
                      {isSelectMode && <Check size={14} className="filter-option-check" />}
                    </button>

                    {selectedIds.length > 0 && (
                      <>
                        <div className="header-filter-divider" />
                        <button
                          type="button"
                          className="filter-option-item text-muted"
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
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Filter Popover */}
            <div className="records-popover-anchor">
              <button
                className={`btn btn-secondary ${showFilterPopover || statusTab !== "All" ? "active" : ""}`}
                onClick={() => {
                  setShowFilterPopover(!showFilterPopover);
                  setShowColumnsPopover(false);
                }}
                type="button"
              >
                <Filter size={15} />
                <span>{km ? "តម្រង" : "Filter"}</span>
                {statusTab !== "All" && <span className="filter-badge">1</span>}
              </button>
              {showFilterPopover && (
                <div className="records-popover">
                  <div className="records-popover-body">
                    <div className="filter-option-list" role="listbox" aria-label="Status filter">
                      {(
                        [
                          {
                            value: "All",
                            label: "All records",
                            count: counts.all,
                            icon: (
                              <LayoutList
                                size={15}
                                className="filter-status-icon icon-all"
                              />
                            ),
                          },
                          {
                            value: "Verified",
                            label: "Verified",
                            count: counts.verified,
                            icon: (
                              <CheckCircle2
                                size={15}
                                className="filter-status-icon icon-verified"
                              />
                            ),
                          },
                          {
                            value: "Review",
                            label: "Needs review",
                            count: counts.review,
                            icon: (
                              <Clock
                                size={15}
                                className="filter-status-icon icon-review"
                              />
                            ),
                          },
                          {
                            value: "Incomplete",
                            label: "Incomplete",
                            count: counts.incomplete,
                            icon: (
                              <CircleAlert
                                size={15}
                                className="filter-status-icon icon-incomplete"
                              />
                            ),
                          },
                        ] as const
                      ).map(({ value, label, count, icon }) => (
                        <button
                          key={value}
                          type="button"
                          role="option"
                          aria-selected={statusTab === value}
                          className={`filter-option-item ${statusTab === value ? "is-selected" : ""}`}
                          onClick={() => {
                            setStatusTab(value);
                            setPage(1);
                            setShowFilterPopover(false);
                          }}
                        >
                          <span className="filter-option-left">
                            {icon}
                            <span>{label}</span>
                          </span>
                          <span className="filter-option-right">
                            <span className="filter-option-count">
                              {count.toLocaleString()}
                            </span>
                            {statusTab === value && (
                              <Check size={14} className="filter-option-check" />
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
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
                    {(
                      [
                        { key: "dob",      label: "Date of birth", icon: <Calendar  size={15} className="filter-status-icon icon-all" /> },
                        { key: "gender",   label: "Gender",        icon: <Users      size={15} className="filter-status-icon icon-all" /> },
                        { key: "phone",    label: "Phone number",  icon: <Phone      size={15} className="filter-status-icon icon-all" /> },
                        { key: "province", label: "Province",      icon: <MapPin     size={15} className="filter-status-icon icon-all" /> },
                        { key: "status",   label: "Status",        icon: <ShieldCheck size={15} className="filter-status-icon icon-all" /> },
                      ] as const
                    ).map(({ key, label, icon }) => (
                      <button
                        key={key}
                        type="button"
                        className={`filter-option-item ${visibleCols[key] ? "is-selected" : ""}`}
                        onClick={() => setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }))}
                      >
                        <span className="filter-option-left">
                          {icon}
                          <span>{label}</span>
                        </span>
                        {visibleCols[key] && <Check size={14} className="filter-option-check" />}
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
              <strong>{selectedIds.length}</strong> records selected
            </span>
            <div className="bulk-actions">
              <button
                className="btn btn-secondary btn-sm"
                disabled={!canManageRecords || isExporting || isDeleting}
                onClick={() => void exportCSV(selectedIds)}
                type="button"
              >
                <Download size={14} /> Export Selected
              </button>
              <button
                className="btn btn-secondary btn-sm danger"
                disabled={!canManageRecords || isDeleting || isExporting}
                onClick={(event) => openDeleteDialog({ ids: selectedIds }, event.currentTarget)}
                type="button"
              >
                <Trash2 size={14} /> Delete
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

        {/* Records Table */}
        <div className="table-scroll" ref={tableScrollRef}>
          <table className="records-table">
            <thead>
              <tr>
                <th>
                  <button
                    className={`table-sort-btn ${sortField === "id" ? "is-active" : ""}`}
                    onClick={() => handleSort("id")}
                    type="button"
                  >
                    <span>RECORD ID</span>
                    <span className={`table-sort-icon ${sortField === "id" ? "is-active" : ""}`}>
                      {sortField === "id" ? (
                        sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                      ) : (
                        <ArrowUpDown size={13} />
                      )}
                    </span>
                  </button>
                </th>
                <th>
                  <button
                    className={`table-sort-btn ${sortField === "khmer" ? "is-active" : ""}`}
                    onClick={() => handleSort("khmer")}
                    type="button"
                  >
                    <span>KHMER NAME</span>
                    <span className={`table-sort-icon ${sortField === "khmer" ? "is-active" : ""}`}>
                      {sortField === "khmer" ? (
                        sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                      ) : (
                        <ArrowUpDown size={13} />
                      )}
                    </span>
                  </button>
                </th>
                <th>
                  <button
                    className={`table-sort-btn ${sortField === "latin" ? "is-active" : ""}`}
                    onClick={() => handleSort("latin")}
                    type="button"
                  >
                    <span>LATIN NAME</span>
                    <span className={`table-sort-icon ${sortField === "latin" ? "is-active" : ""}`}>
                      {sortField === "latin" ? (
                        sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                      ) : (
                        <ArrowUpDown size={13} />
                      )}
                    </span>
                  </button>
                </th>
                {visibleCols.dob && (
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "dob" ? "is-active" : ""}`}
                      onClick={() => handleSort("dob")}
                      type="button"
                    >
                      <span>DATE OF BIRTH</span>
                      <span className={`table-sort-icon ${sortField === "dob" ? "is-active" : ""}`}>
                        {sortField === "dob" ? (
                          sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} />
                        )}
                      </span>
                    </button>
                  </th>
                )}
                {visibleCols.gender && (
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "gender" ? "is-active" : ""}`}
                      onClick={() => handleSort("gender")}
                      type="button"
                    >
                      <span>GENDER</span>
                      <span className={`table-sort-icon ${sortField === "gender" ? "is-active" : ""}`}>
                        {sortField === "gender" ? (
                          sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} />
                        )}
                      </span>
                    </button>
                  </th>
                )}
                {visibleCols.phone && (
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "phone" ? "is-active" : ""}`}
                      onClick={() => handleSort("phone")}
                      type="button"
                    >
                      <span>PHONE NUMBER</span>
                      <span className={`table-sort-icon ${sortField === "phone" ? "is-active" : ""}`}>
                        {sortField === "phone" ? (
                          sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                        ) : (
                          <ArrowUpDown size={13} />
                        )}
                      </span>
                    </button>
                  </th>
                )}
                {visibleCols.province && (
                  <th>
                    <button
                      className={`table-sort-btn ${sortField === "province" ? "is-active" : ""}`}
                      onClick={() => handleSort("province")}
                      type="button"
                    >
                      <span>PROVINCE</span>
                      <span className={`table-sort-icon ${sortField === "province" ? "is-active" : ""}`}>
                        {sortField === "province" ? (
                          sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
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
                      <span className={`table-sort-icon ${sortField === "status" ? "is-active" : ""}`}>
                        {sortField === "status" ? (
                          sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />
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
            {pageRows.length > 0 && (
              <tbody>
                {pageRows.map((row, rowIndex) => (
                  <tr
                    key={row.recordId}
                    className={`${selectedIdSet.has(row.recordId) ? "row-selected" : ""} ${
                      isSelectMode ? "is-select-mode" : ""
                    }`}
                    onClick={() => {
                      if (isSelectMode) {
                        toggleSelectRow(row.recordId);
                      } else if (onViewRecord) {
                        onViewRecord(row);
                      } else {
                        setDetailModalRecord(row);
                      }
                    }}
                  >
                    <td>
                      <span className="record-id-badge">{row.id}</span>
                    </td>
                    <td>
                      <span className="record-khmer-text">{row.khmer}</span>
                    </td>
                    <td>
                      <span className="record-latin-text">{row.latin}</span>
                    </td>
                    {visibleCols.dob && <td className="record-cell-muted">{row.dob}</td>}
                    {visibleCols.gender && <td className="record-cell-muted">{row.gender}</td>}
                    {visibleCols.phone && <td className="record-cell-mono">{row.phone}</td>}
                    {visibleCols.province && <td className="record-cell-muted">{row.province}</td>}
                    {visibleCols.status && (
                      <td>
                        <span
                          className={`record-status-pill ${
                            row.status === "Verified"
                              ? "pill-verified"
                              : row.status === "Review"
                                ? "pill-review"
                                : "pill-incomplete"
                          } record-status-icon-only`}
                          aria-label={row.status === "Review" ? "Needs review" : row.status}
                          title={row.status === "Review" ? "Needs review" : row.status}
                        >
                          {row.status === "Verified" && <CheckCircle2 size={22} strokeWidth={2.2} aria-hidden="true" />}
                          {row.status === "Review" && <Clock size={22} strokeWidth={2.2} aria-hidden="true" />}
                          {row.status === "Incomplete" && <CircleAlert size={22} strokeWidth={2.2} aria-hidden="true" />}
                        </span>
                      </td>
                    )}
                    <td
                      className={`row-action-cell records-sticky-actions action-tone-${
                        row.status === "Verified"
                          ? "verified"
                          : row.status === "Review"
                            ? "review"
                            : "incomplete"
                      } ${actionMenuRowId === row.id ? "is-menu-open" : ""}`}
                      onClick={(e) => e.stopPropagation()}
                      onMouseLeave={() => {
                        leaveTimerRef.current = setTimeout(() => {
                          setActionMenuRowId((curr) => (curr === row.id ? null : curr));
                        }, 250);
                      }}
                    >
                      <button
                        type="button"
                        className={`row-action-trigger ${actionMenuRowId === row.id ? "is-active" : ""}`}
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
                          className={`row-action-popover ${rowIndex >= pageRows.length - 2 && pageRows.length > 2 ? "open-up" : ""}`}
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
                              if (onViewRecord) {
                                onViewRecord(row);
                              } else {
                                setDetailModalRecord(row);
                              }
                            }}
                          >
                            <Eye size={15} />
                            <span>View profile</span>
                          </button>

                          <button
                            type="button"
                            className="row-action-item success"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecords((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, status: "Verified" as const, accuracy: 99.2 }
                                    : r
                                )
                              );
                              setActionMenuRowId(null);
                              showToast(`Record ${row.id} marked as Verified.`);
                            }}
                          >
                            <CheckCircle2 size={15} />
                            <span>Make verify</span>
                          </button>

                          <button
                            type="button"
                            className="row-action-item danger"
                            role="menuitem"
                            disabled={!canManageRecords}
                            onClick={(e) => {
                              e.stopPropagation();
                              const trigger = e.currentTarget.closest(".row-action-cell")
                                ?.querySelector<HTMLButtonElement>(".row-action-trigger") ?? null;
                              setActionMenuRowId(null);
                              openDeleteDialog({ ids: [row.recordId], recordLabel: row.id }, trigger);
                            }}
                          >
                            <Trash2 size={15} />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>

        {pageRows.length === 0 && !isLoadingRecords && !recordsError && (
          <div className="empty-table-state" role="status">
            <AlertCircle size={28} aria-hidden="true" />
            <strong>{km ? "រកមិនឃើញកំណត់ត្រាទេ" : "No records found"}</strong>
            <span>{km ? "សូមកែសម្រួលពាក្យស្វែងរក ឬជម្រើសតម្រង។" : "Try adjusting your search keywords or filter options."}</span>
          </div>
        )}

        <nav className="records-pagination" aria-label="Records pagination">
          <div className="pagination-left">
            <span className="pagination-info">
              {km ? "បង្ហាញ" : "Showing"}{" "}
              <strong>
                {filteredRecords.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredRecords.length)}
              </strong>{" "}
              {km ? "ក្នុងចំណោម" : "of"} <strong>{counts.all.toLocaleString()}</strong> {km ? "កំណត់ត្រា" : "records"}
            </span>

            <div className="pagination-rows-select">
              <span className="pagination-rows-label">{km ? "ជួរដេកក្នុងមួយទំព័រ៖" : "Rows per page:"}</span>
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
                        {pageSize === size && (
                          <Check size={14} className="custom-rows-check" />
                        )}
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
              aria-label="Previous page"
              type="button"
            >
              <ChevronLeft size={16} />
            </button>

            {pageButtons.map((pageNumber) =>
              pageNumber === "ellipsis" ? (
                <span key={pageNumber} className="pagination-ellipsis" aria-hidden="true">…</span>
              ) : (
                <button
                  key={pageNumber}
                  className={`pagination-num ${page === pageNumber ? "active" : ""}`}
                  aria-current={page === pageNumber ? "page" : undefined}
                  onClick={() => setPage(pageNumber)}
                  type="button"
                >
                  {pageNumber}
                </button>
              ),
            )}

            <button
              className="pagination-btn"
              disabled={page === totalPages}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
              type="button"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </nav>
      </section>

      <dialog
        ref={deleteDialogRef}
        className="form-modal records-delete-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="records-delete-title"
        aria-describedby="records-delete-description"
        onCancel={(event) => {
          event.preventDefault();
          if (!isDeleting) setDeleteTarget(null);
        }}
      >
        <div className="modal-head">
          <h2 id="records-delete-title">{deleteCount === 1 ? "Delete record?" : "Delete records?"}</h2>
        </div>
        <div className="records-delete-message">
          <p id="records-delete-description">{deleteSubject} will be permanently deleted.</p>
          {deleteError && <p className="records-delete-error" role="alert">{deleteError}</p>}
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" type="button" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>
            Cancel
          </button>
          <button className="btn btn-danger" type="button" disabled={isDeleting} onClick={() => void handleConfirmedDelete()}>
            {isDeleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>

      {/* Create New Record Modal */}
      {showCreateModal && (
        <div className="modal-backdrop identity-create-overlay" onClick={closeCreateModal}>
          <button
            className="identity-create-close"
            type="button"
            aria-label="Close Create Identity Record"
            onClick={closeCreateModal}
            disabled={isCreating}
          >
            <X size={18} aria-hidden="true" />
          </button>
          <div
            className="form-modal identity-create-dialog"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <form className="modal-form identity-create-form" onSubmit={handleCreateRecord}>
              <label>
                <span>Khmer full name (ឈ្មោះពេញ)</span>
                <span className="identity-create-field">
                  <Languages size={19} aria-hidden="true" />
                  <input name="khmer_name" className="khmer" placeholder="សុខ ចាន់ដា" required />
                </span>
              </label>
              <label>
                <span>Latin full name</span>
                <span className="identity-create-field">
                  <UserRound size={19} aria-hidden="true" />
                  <input name="latin_name" placeholder="Sok Chanda" />
                </span>
              </label>
              <label>
                <span>Date of birth</span>
                <span className="identity-create-field">
                  <Calendar size={19} aria-hidden="true" />
                  <input name="date_of_birth" type="date" />
                </span>
              </label>
              <label>
                <span>Gender</span>
                <span className="identity-create-field">
                  <Users size={19} aria-hidden="true" />
                  <select name="gender">
                    <option value="">Select gender</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </span>
              </label>
              <div className="modal-actions identity-create-actions">
                {createError && <span role="alert">{createError}</span>}
                <button className="btn btn-primary" type="submit" disabled={isCreating}>
                  <CheckCircle2 size={16} /> {isCreating ? "Saving…" : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Citizen Identity Dossier Right Side Drawer */}
      {detailModalRecord && (
        <div
          className={`drawer-backdrop${isDetailClosing ? " is-closing" : ""}`}
          onClick={closeDetailDrawer}
          style={{
            position: "absolute",
            inset: 0,
            background: "transparent",
            backdropFilter: "none",
            zIndex: 1000,
          }}
        >
          <button
            type="button"
            className="drawer-edge-close"
            onClick={closeDetailDrawer}
            aria-label="Close dossier"
            title="Close dossier"
          >
            <ChevronRight size={18} />
          </button>
          <aside
            className={`record-detail-drawer record-detail-dialog${isDetailClosing ? " is-closing" : ""}`}
            onClick={(e) => e.stopPropagation()}
            onAnimationEnd={() => {
              if (isDetailClosing) {
                setDetailModalRecord(null);
                setIsDetailClosing(false);
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Citizen Identity Dossier"
          >
            <div className="dialog-header">
              <div className="dialog-header-left">
                <div className="dialog-title-row">
                  <UserRound size={21} aria-hidden="true" />
                  <h2>{detailModalRecord.latin}</h2>
                </div>
              </div>
            </div>

            <div className="dialog-details-grid">
              <div className="detail-item">
                <div className="detail-icon-circle"><Fingerprint size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">RECORD ID</span>
                  <span className="detail-value">{detailModalRecord.id}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><ShieldCheck size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">STATUS</span>
                  <span className="detail-value">{detailModalRecord.status}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><Calendar size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">DATE OF BIRTH</span>
                  <span className="detail-value">{detailModalRecord.dob}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><Users size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">GENDER</span>
                  <span className="detail-value">{detailModalRecord.gender}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><Phone size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">PHONE NUMBER</span>
                  <span className="detail-value">{detailModalRecord.phone}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><MapPin size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">PROVINCE</span>
                  <span className="detail-value">{detailModalRecord.province}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><FileText size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">NATIONAL DOC ID</span>
                  <span className="detail-value">
                    {detailModalRecord.docId} ({detailModalRecord.docType})
                  </span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><Database size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">SYSTEM SOURCE</span>
                  <span className="detail-value">{detailModalRecord.source}</span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><CheckCircle2 size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">MATCHING ACCURACY</span>
                  <span className="detail-value accuracy-score">
                    {detailModalRecord.accuracy}% Confidence
                  </span>
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-icon-circle"><Calendar size={22} /></div>
                <div className="detail-item-text">
                  <span className="detail-label">CREATED AT</span>
                  <span className="detail-value">{detailModalRecord.createdAt}</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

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
