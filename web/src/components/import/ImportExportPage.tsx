import { useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";
import {
  MAX_CSV_BYTES,
  downloadCsvTemplate,
  validateCsvFileClient,
  type CsvPreviewRow,
} from "../../utils/csvImportValidation";
import {
  ImportApiError,
  refreshIdentityRecords,
  uploadIdentityCsv,
  type CsvImportSummary,
} from "../../utils/identityImportApi";

export type ImportUserRole = "SUPERADMIN" | "ADMIN" | "REVIEWER" | "VIEWER";

type Props = {
  onNavigate?: (route: string) => void;
  userRole?: ImportUserRole;
  accessToken?: string;
  onRecordsImported?: (totalRecordsInDb: number | null) => void;
  language?: "en" | "km";
};

type SelectedCsvFile = {
  id: string;
  file: File;
  name: string;
  sizeLabel: string;
  totalRows: number;
  headers: string[];
  previewRows: CsvPreviewRow[];
  warnings: string[];
};

const TARGET_FIELD_LABELS: Record<string, string> = {
  external_ref: "External Reference (Unique ID)",
  khmer_name: "Khmer Full Name",
  latin_name: "Latin Full Name (Optional)",
  date_of_birth: "Date of Birth (YYYY-MM-DD)",
  gender: "Gender (male/female/other/unknown)",
  phone: "Phone Number",
  province: "Province",
  status: "Record Status",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function UploadRunAnimation({
  progress,
  isProcessing,
  onCancel,
}: {
  progress: number;
  isProcessing: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="upload-processing-state" aria-label="Uploading your file">
      <div className="upload-transfer-scene" aria-hidden="true">
        <svg className="upload-scene-folder" viewBox="0 0 512 512" fill="none">
          <path d="M74 99h130l59 67h171a48 48 0 0 1 48 48v68H62V147a48 48 0 0 1 12-48Z" fill="#f59e0b" stroke="#101827" strokeWidth="22" strokeLinejoin="round" />
          <path d="M124 183h295c38 0 61 36 49 72l-57 165c-8 23-28 37-52 37H88c-35 0-57-34-46-67l51-171c7-23 16-36 31-36Z" fill="#fcd34d" stroke="#101827" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <div className="upload-transfer-track">
          <span className="upload-transfer-line" />
          <div
            className="upload-running-sprite"
            style={{ left: `${progress}%`, transform: `translateX(-${progress}%)` }}
          />
        </div>
        <svg className="upload-scene-cloud" viewBox="0 0 512 512" fill="none">
          <path d="M130 387h267a87 87 0 0 0 23-171 126 126 0 0 0-231-39 103 103 0 0 0-59 210Z" stroke="#1689df" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="upload-progress-status">
        <div className="upload-progress-heading">
          <span aria-live="polite">{isProcessing ? "Processing imported records…" : "Uploading file…"}</span>
          <strong>{progress}%</strong>
        </div>
        <div
          className="upload-progress-track"
          role="progressbar"
          aria-label="File upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        {isProcessing && <p className="upload-processing-caption">Upload complete. Waiting for import results…</p>}
        <button className="upload-cancel-button" onClick={onCancel} type="button">
          {isProcessing ? "Cancel import" : "Cancel upload"}
        </button>
      </div>
    </div>
  );
}

function ImportStepActionFooter({
  onClick,
  disabled = false,
  children,
  className = "step-footer-actions",
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <button className="btn btn-primary" disabled={disabled} onClick={onClick} type="button">
        {children}
      </button>
    </div>
  );
}

export default function ImportExportPage({
  onNavigate,
  userRole = "ADMIN",
  accessToken,
  onRecordsImported,
  language = "en",
}: Props) {
  const km = language === "km";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedFile, setSelectedFile] = useState<SelectedCsvFile | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isProcessingImport, setIsProcessingImport] = useState(false);
  const [importSummary, setImportSummary] = useState<CsvImportSummary | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isAuthorized = userRole === "SUPERADMIN" || userRole === "ADMIN";

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  const resetWizard = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSelectedFile(null);
    setClientError(null);
    setApiError(null);
    setIsUploading(false);
    setUploadProgress(0);
    setIsProcessingImport(false);
    setImportSummary(null);
    setStep(1);
  };

  const handleFileSelection = async (files: File[]) => {
    if (!isAuthorized) {
      setClientError("Permission denied: only Admin users can import identity CSV files.");
      return;
    }
    const file = files[0];
    if (!file) return;

    setClientError(null);
    setApiError(null);
    setImportSummary(null);

    const validation = await validateCsvFileClient(file);
    if (!validation.ok) {
      setSelectedFile(null);
      setClientError(validation.error);
      return;
    }

    setSelectedFile({
      id: `${file.name}-${file.size}-${file.lastModified}`,
      file,
      name: file.name,
      sizeLabel: formatBytes(file.size),
      totalRows: validation.totalRows,
      headers: validation.headers,
      previewRows: validation.previewRows,
      warnings: validation.warnings,
    });
    setToastMessage(null);
  };

  const handleExecuteImport = async () => {
    if (!selectedFile || !isAuthorized) return;

    setStep(3);
    setIsUploading(true);
    setUploadProgress(0);
    setIsProcessingImport(false);
    setApiError(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const summary = await uploadIdentityCsv(selectedFile.file, {
        onProgress: setUploadProgress,
        onUploadComplete: () => setIsProcessingImport(true),
        signal: controller.signal,
        accessToken,
      });
      setImportSummary(summary);
      setIsUploading(false);
      setStep(4);
      showToast(
        `Import finished: ${summary.acceptedCount} accepted, ${summary.rejectedCount} rejected.`,
      );
      const updatedTotal = await refreshIdentityRecords(accessToken);
      onRecordsImported?.(updatedTotal);
    } catch (error) {
      setIsUploading(false);
      if (error instanceof ImportApiError) {
        setApiError(error.message);
      } else {
        setApiError("Unexpected error while importing CSV.");
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsUploading(false);
    setUploadProgress(0);
    setIsProcessingImport(false);
    setStep(2);
  };

  return (
    <div className={`import-page-container ${step === 1 ? "import-page-container-upload" : ""}`}>
      {/* Page Header */}
      <div className="page-header">
        <div className="import-page-heading">
          <h1>{km ? "នាំចូលអត្តសញ្ញាណពី CSV" : "CSV Identity Import"}</h1>
        </div>

      </div>

      {!isAuthorized && (
        <div className="upload-input-error" role="alert" style={{ marginBottom: "1rem" }}>
          <Lock size={17} />
          <span>
            Access restricted: your role ({userRole}) cannot import identity records. Sign in as an Admin.
          </span>
        </div>
      )}

      <div className={`import-wizard-shell ${step === 1 ? "import-wizard-shell-upload" : ""}`}>
        {/* Stepper Bar */}
        <div className="card import-stepper-card">
          <div className="import-stepper">
            {[
              { num: 1, label: "Select CSV", icon: UploadCloud },
              { num: 2, label: "Preview Schema", icon: FileSpreadsheet },
              { num: 3, label: "Upload & Import", icon: ShieldCheck },
              { num: 4, label: "Import Results", icon: Database },
            ].map((st) => {
              const isDone = step > st.num;
              const isCurrent = step === st.num;
              return (
                <div
                  key={st.num}
                  className={`step-item ${isCurrent ? "current" : ""} ${isDone ? "done" : ""}`}
                  onClick={() => {
                    if (isUploading) return;
                    if (st.num < step && step !== 4) {
                      setStep(st.num as 1 | 2 | 3 | 4);
                    } else if (st.num === 2 && selectedFile && step === 1) {
                      setStep(2);
                    }
                  }}
                >
                  <div className="step-circle" aria-label={`Step ${st.num}: ${st.label}`}>
                    {isDone ? <Check size={25} strokeWidth={2.5} /> : <st.icon size={26} strokeWidth={1.8} />}
                    <span className="step-number-badge">{st.num}</span>
                  </div>
                  <div className="step-label-box">
                    <strong>{st.label}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Main Interactive Workspace Card */}
        <section className={`card import-workspace-card ${step === 1 ? "import-workspace-card-upload" : ""}`}>
          {/* Step 1: CSV File Selection & Client Pre-Validation */}
          {step === 1 && (
            <div className="step-content import-upload-layout">
              <section className="upload-panel upload-panel-source" aria-label="Choose a CSV file">
                {selectedFile && (
                  <div className="csv-validation-success" role="status">
                    <CheckCircle2 size={18} />
                    <span>
                      Validated {selectedFile.name} ({selectedFile.totalRows} rows)
                    </span>
                  </div>
                )}
                <div
                  className={`upload-dropzone upload-dropzone-compact ${selectedFile ? "has-selected-file" : ""}`}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void handleFileSelection(Array.from(event.dataTransfer.files));
                  }}
                >
                  {selectedFile ? (
                    <div className="upload-file-list" aria-label="Selected CSV file">
                      <article className="upload-file-item">
                        <div className="upload-file-icon">
                          <FileSpreadsheet size={25} />
                          <span>CSV</span>
                        </div>
                        <strong title={selectedFile.name}>{selectedFile.name}</strong>
                        <span className="upload-file-size">
                          {selectedFile.sizeLabel} · {selectedFile.totalRows} rows
                        </span>
                        <button
                          className="upload-file-menu-trigger"
                          aria-label={`Remove ${selectedFile.name}`}
                          onClick={resetWizard}
                          type="button"
                        >
                          <Trash2 size={16} />
                        </button>
                      </article>
                    </div>
                  ) : (
                    <>
                      <div className="dropzone-icon">
                        <UploadCloud size={30} />
                      </div>
                      <h4>Drag a CSV or Excel (.xlsx) file to upload</h4>
                      <span className="upload-or">
                        Max {(MAX_CSV_BYTES / (1024 * 1024)).toFixed(0)} MB per file
                      </span>
                      <label className="btn btn-primary dropzone-browse-label">
                        <UploadCloud size={16} />
                        <span>Browse CSV / XLSX file</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          disabled={!isAuthorized}
                          style={{ display: "none" }}
                          onChange={(event) => {
                            void handleFileSelection(Array.from(event.target.files ?? []));
                            event.target.value = "";
                          }}
                        />
                      </label>
                    </>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* Step 2: Schema & Row Preview */}
          {step === 2 && selectedFile && (
            <div className="step-content">
              <div className="step-head-banner">
                <div>
                  <h3>CSV Schema &amp; Preview</h3>
                  <p>
                    Detected <b>{selectedFile.headers.length} columns</b> and{" "}
                    <b>{selectedFile.totalRows} data rows</b> in <code>{selectedFile.name}</code> ({selectedFile.sizeLabel}).
                  </p>
                </div>
                <span className="status-badge-green">
                  <Check size={14} /> UTF-8 Validated
                </span>
              </div>

              {selectedFile.warnings.length > 0 && (
                <div className="upload-input-error" role="alert" style={{ marginBottom: "1rem" }}>
                  <AlertTriangle size={17} />
                  <span>{selectedFile.warnings.join(" ")}</span>
                </div>
              )}

              <div className="mapping-table-section">
                <div className="mapping-table-wrap">
                  <table className="mapping-table">
                    <thead>
                      <tr>
                        <th>CSV Column</th>
                        <th className="mapping-arrow-heading">Maps to</th>
                        <th>K-ID Target Field</th>
                        <th>First Row Sample</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedFile.headers.map((col) => (
                        <tr key={col}>
                          <td>
                            <span className="source-col-tag">{col}</span>
                          </td>
                          <td className="mapping-arrow-cell">
                            <ArrowRight size={15} />
                          </td>
                          <td>
                            <div className="target-select-btn">
                              <CheckCircle2 size={15} className="text-success" />
                              <span>{TARGET_FIELD_LABELS[col] ?? col}</span>
                            </div>
                          </td>
                          <td>
                            <span className="sample-val-text khmer">
                              {selectedFile.previewRows[0]?.values[col] || "—"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="validation-preview-card" style={{ marginTop: "1.25rem" }}>
                <h4>First {selectedFile.previewRows.length} Row(s) Preview</h4>
                <div className="mini-preview-table-wrap">
                  <table className="mini-preview-table">
                    <thead>
                      <tr>
                        <th>Row</th>
                        {selectedFile.headers.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedFile.previewRows.map((row) => (
                        <tr key={row.rowNumber}>
                          <td>
                            <code>#{row.rowNumber}</code>
                          </td>
                          {selectedFile.headers.map((col) => (
                            <td key={col} className={col === "khmer_name" ? "khmer" : undefined}>
                              {row.values[col] || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Real API Upload & Error Handling */}
          {step === 3 && (
            isUploading ? (
              <UploadRunAnimation
                progress={uploadProgress}
                isProcessing={isProcessingImport}
                onCancel={handleCancelUpload}
              />
            ) : (
              <div className="step-content">
                <div className="step-head-banner">
                  <div>
                    <h3>Import Failed</h3>
                    <p>The backend could not complete the CSV import request.</p>
                  </div>
                </div>
                {apiError && (
                  <div className="upload-input-error" role="alert" style={{ marginTop: "1rem" }}>
                    <AlertCircle size={18} />
                    <span>{apiError}</span>
                  </div>
                )}
                <div className="step-success-actions" style={{ marginTop: "1.5rem" }}>
                  <button className="btn btn-secondary" onClick={() => setStep(2)} type="button">
                    Back to Preview
                  </button>
                  <button className="btn btn-primary" onClick={() => void handleExecuteImport()} type="button">
                    Retry Import
                  </button>
                </div>
              </div>
            )
          )}

          {/* Step 4: Real Import Summary & Row-Level Errors */}
          {step === 4 && importSummary && (
            <div className="step-content step-success-view">
              <div className="success-icon-wrap">
                <CheckCircle2 size={48} />
              </div>
              <h2>
                {importSummary.rejectedCount === 0
                  ? "CSV Imported Successfully"
                  : "CSV Import Completed with Row Rejections"}
              </h2>
              <p>
                Processed <b>{importSummary.totalRows} row(s)</b> from{" "}
                <code>{selectedFile?.name || "import.csv"}</code>. No records were automatically merged.
              </p>

              <div className="import-success-stats">
                <div>
                  <strong>{importSummary.totalRows}</strong>
                  <span>Total Data Rows</span>
                </div>
                <div>
                  <strong>{importSummary.acceptedCount}</strong>
                  <span>Accepted &amp; Stored</span>
                </div>
                <div>
                  <strong>{importSummary.rejectedCount}</strong>
                  <span>Rejected Rows</span>
                </div>
              </div>

              {importSummary.rejectedRows.length > 0 && (
                <div className="validation-preview-card" style={{ marginTop: "1.5rem", textAlign: "left" }}>
                  <h4>Row-Level Rejection Details</h4>
                  <div className="mini-preview-table-wrap">
                    <table className="mini-preview-table">
                      <thead>
                        <tr>
                          <th>CSV Row</th>
                          <th>External Ref</th>
                          <th>Code</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importSummary.rejectedRows.map((err, idx) => (
                          <tr key={`${err.row}-${idx}`}>
                            <td>
                              <code>#{err.row}</code>
                            </td>
                            <td>
                              <code>{err.externalRef || "—"}</code>
                            </td>
                            <td>{err.code}</td>
                            <td>{err.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          )}
        </section>
      </div>

      {step === 4 && importSummary && (
        <div className="import-page-action-footer import-results-footer">
          <button
            className="btn btn-primary"
            onClick={() => onNavigate?.("Identity Records")}
            type="button"
          >
            <Users size={16} />
            <span>View in All Records</span>
          </button>
          <button className="btn btn-secondary" onClick={resetWizard} type="button">
            <Plus size={16} />
            <span>Import Another CSV</span>
          </button>
        </div>
      )}

      {step === 1 && (
        <div className={`upload-continue-wrap ${clientError ? "has-error" : ""}`}>
          {clientError && (
            <div className="upload-input-error" role="alert">
              <AlertCircle size={17} />
              <span>{clientError}</span>
            </div>
          )}
          <button
            className={`btn upload-continue-button ${selectedFile ? "is-ready" : ""}`}
            disabled={!isAuthorized}
            onClick={() => {
              if (selectedFile) setStep(2);
              else setClientError("Please select a valid UTF-8 CSV file before continuing.");
            }}
            type="button"
          >
            <span>Continue</span>
            <ArrowRight size={18} />
          </button>
        </div>
      )}

      {step === 2 && selectedFile && (
        <ImportStepActionFooter
          disabled={!isAuthorized}
          onClick={() => void handleExecuteImport()}
          className="import-page-action-footer"
        >
          <CheckCircle2 size={16} />
          <span>Import {selectedFile.totalRows} CSV Row(s)</span>
        </ImportStepActionFooter>
      )}

      {toastMessage && (
        <div className="dash-toast">
          <Check size={16} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
