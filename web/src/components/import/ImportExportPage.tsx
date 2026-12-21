import { useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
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
import { MAX_CSV_BYTES } from "../../utils/csvImportValidation";
import ImportColumnMapping from "./ImportColumnMapping";
import {
  ImportApiError,
  isDatabaseExport,
  refreshIdentityRecords,
  requestIdentityPreview,
  type ImportField,
  type ImportPreview,
  uploadIdentityCsv,
  type CsvImportSummary,
} from "../../utils/identityImportApi";

export type ImportUserRole = "SUPERADMIN" | "ADMIN" | "REVIEWER" | "VIEWER";

type Props = {
  onNavigate?: (route: string) => void;
  userRole?: ImportUserRole;
  accessToken?: string;
  onRecordsImported?: (totalRecordsInDb: number | null) => void;
};

type SelectedCsvFile = {
  file: File;
  name: string;
  sizeLabel: string;
  preview: ImportPreview;
};

const NAME_FIELDS: ReadonlySet<ImportField> = new Set([
  "name", "khmer_name", "latin_name", "first_name", "last_name", "alternative_name",
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function UploadRunAnimation({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  return (
    <div className="upload-processing-state" aria-label="Uploading your import file">
      <div className="upload-transfer-scene" aria-hidden="true">
        <svg className="upload-scene-folder" viewBox="0 0 512 512" fill="none">
          <path d="M74 99h130l59 67h171a48 48 0 0 1 48 48v68H62V147a48 48 0 0 1 12-48Z" fill="#f59e0b" stroke="#101827" strokeWidth="22" strokeLinejoin="round" />
          <path d="M124 183h295c38 0 61 36 49 72l-57 165c-8 23-28 37-52 37H88c-35 0-57-34-46-67l51-171c7-23 16-36 31-36Z" fill="#fcd34d" stroke="#101827" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <div className="upload-transfer-track">
          <span className="upload-transfer-line" />
          <div className="upload-running-sprite" />
        </div>
        <svg className="upload-scene-cloud" viewBox="0 0 512 512" fill="none">
          <path d="M130 387h267a87 87 0 0 0 23-171 126 126 0 0 0-231-39 103 103 0 0 0-59 210Z" stroke="#1689df" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="upload-progress-status">
        <div className="upload-progress-heading">
          <span>Uploading &amp; importing records</span>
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
        <button className="upload-cancel-button" onClick={onCancel} type="button">
          Cancel upload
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
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewControllerRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedFile, setSelectedFile] = useState<SelectedCsvFile | null>(null);
  const [fields, setFields] = useState<ImportField[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [importSummary, setImportSummary] = useState<CsvImportSummary | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isAuthorized = userRole === "SUPERADMIN" || userRole === "ADMIN";
  const hasNameField = fields.some((field) => NAME_FIELDS.has(field));
  const conflictingFields = (["external_ref", "date_of_birth", "gender"] as const)
    .some((field) => fields.filter((value) => value === field).length > 1);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  const resetWizard = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    previewControllerRef.current?.abort();
    previewControllerRef.current = null;
    setPreviewBusy(false);
    setSelectedFile(null);
    setFields([]);
    setTemplateName("");
    setClientError(null);
    setApiError(null);
    setIsUploading(false);
    setUploadProgress(0);
    setImportSummary(null);
    setStep(1);
  };

  const previewFile = async (file: File, headerRow?: number) => {
    if (!isAuthorized) return;
    previewControllerRef.current?.abort();
    if (headerRow === undefined) {
      setSelectedFile(null);
      setFields([]);
      setTemplateName("");
      setImportSummary(null);
    }
    setClientError(null);
    setApiError(null);
    if (!/\.(csv|xlsx|json)$/i.test(file.name) || file.size === 0 || file.size > MAX_CSV_BYTES) {
      setClientError("Choose a nonempty CSV, Excel, or database JSON export.");
      return;
    }

    const controller = new AbortController();
    previewControllerRef.current = controller;
    setPreviewBusy(true);
    try {
      const preview = await requestIdentityPreview(file, { accessToken, headerRow, signal: controller.signal });
      if (controller.signal.aborted) return;
      setSelectedFile({ file, name: file.name, sizeLabel: formatBytes(file.size), preview });
      setFields(preview.columns.map((column) => column.assignedField));
      setToastMessage(null);
    } catch (error) {
      if (!controller.signal.aborted) {
        setClientError(error instanceof ImportApiError ? error.message : "Could not preview the file.");
      }
    } finally {
      if (previewControllerRef.current === controller) {
        previewControllerRef.current = null;
        setPreviewBusy(false);
      }
    }
  };

  const handleFileSelection = (files: File[]) => {
    if (files[0]) void previewFile(files[0]);
  };

  const handleExecuteImport = async () => {
    if (!selectedFile || !isAuthorized || !hasNameField || conflictingFields || previewBusy) return;

    setStep(3);
    setIsUploading(true);
    setUploadProgress(0);
    setApiError(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const summary = await uploadIdentityCsv(selectedFile.file, {
        onProgress: setUploadProgress,
        signal: controller.signal,
        accessToken,
        mapping: {
          headerRow: selectedFile.preview.headerRow,
          signature: selectedFile.preview.signature,
          fields,
          templateName: templateName.trim() || undefined,
        },
      });
      if (controller.signal.aborted) return;
      setImportSummary(summary);
      setIsUploading(false);
      setStep(4);
      showToast(
        `Import finished: ${summary.acceptedCount} accepted, ${summary.rejectedCount} rejected.`,
      );
      const updatedTotal = await refreshIdentityRecords(accessToken);
      onRecordsImported?.(updatedTotal);
    } catch (error) {
      if (controller.signal.aborted) return;
      setIsUploading(false);
      if (error instanceof ImportApiError) {
        setApiError(error.message);
      } else {
        setApiError("Unexpected error while importing records.");
      }
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsUploading(false);
    setUploadProgress(0);
    setStep(2);
  };

  return (
    <div className={`import-page-container ${step === 1 ? "import-page-container-upload" : ""}`}>
      {/* Page Header */}
      <div className="page-header">
        <div className="import-page-heading">
          <h1>Identity Import</h1>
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
              { num: 1, label: "Select file", icon: UploadCloud },
              { num: 2, label: "Map columns", icon: FileSpreadsheet },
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
          {/* Step 1: File selection and preview */}
          {step === 1 && (
            <div className="step-content import-upload-layout">
              <section className="upload-panel upload-panel-source" aria-label="Choose an import file">
                {selectedFile && (
                  <div className="csv-validation-success" role="status">
                    <CheckCircle2 size={18} />
                    <span>
                      Validated {selectedFile.name} ({selectedFile.preview.totalRows} rows)
                    </span>
                  </div>
                )}
                {previewBusy && <p role="status">Analyzing columns…</p>}
                <div
                  className={`upload-dropzone upload-dropzone-compact ${selectedFile ? "has-selected-file" : ""}`}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void handleFileSelection(Array.from(event.dataTransfer.files));
                  }}
                >
                  {selectedFile ? (
                    <div className="upload-file-list" aria-label="Selected import file">
                      <article className="upload-file-item">
                        <div className="upload-file-icon">
                          <FileSpreadsheet size={25} />
                          <span>{selectedFile.name.split(".").pop()?.toUpperCase()}</span>
                        </div>
                        <strong title={selectedFile.name}>{selectedFile.name}</strong>
                        <span className="upload-file-size">
                          {selectedFile.sizeLabel} · {selectedFile.preview.totalRows} rows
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
                      <h4>Drag a CSV, Excel, or database JSON export to upload</h4>
                      <span className="upload-or">
                        CSV and Excel up to {(MAX_CSV_BYTES / (1024 * 1024)).toFixed(0)} MB. JSON up to 95 KB.
                      </span>
                      <label className="btn btn-primary dropzone-browse-label">
                        <UploadCloud size={16} />
                        <span>Browse files</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx,.json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json"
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

          {step === 2 && selectedFile && (
            <div className="step-content">
              <div className="step-head-banner">
                <div>
                  <h3>Map import columns</h3>
                  <p>
                    {selectedFile.name} · {selectedFile.preview.columns.length} columns · {selectedFile.preview.totalRows} rows
                  </p>
                </div>
              </div>
              <ImportColumnMapping
                key={selectedFile.preview.signature + selectedFile.preview.headerRow}
                preview={selectedFile.preview}
                fields={fields}
                onChange={setFields}
                templateName={templateName}
                onTemplateNameChange={setTemplateName}
                busy={previewBusy}
                error={clientError}
                onChangeHeader={(row) => void previewFile(selectedFile.file, row)}
                editableHeader={!isDatabaseExport(selectedFile.file)}
              />
              {!hasNameField && <p role="status">Map at least one column to a name field.</p>}
              {conflictingFields && <p role="alert">Choose one source column per reference, date of birth, or gender field.</p>}
            </div>
          )}

          {/* Step 3: Real API Upload & Error Handling */}
          {step === 3 && (
            isUploading ? (
              <UploadRunAnimation progress={uploadProgress} onCancel={handleCancelUpload} />
            ) : (
              <div className="step-content">
                <div className="step-head-banner">
                  <div>
                    <h3>Import Failed</h3>
                    <p>The backend could not complete the import request.</p>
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
                  ? "Import complete"
                  : "Import complete with rejected rows"}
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
                          <th>Source row</th>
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

              <div className="step-success-actions">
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
                  <span>Import another file</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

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
            disabled={!isAuthorized || previewBusy}
            onClick={() => {
              if (selectedFile) setStep(2);
              else setClientError("Choose an import file before continuing.");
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
          disabled={!isAuthorized || !hasNameField || conflictingFields || previewBusy}
          onClick={() => void handleExecuteImport()}
          className="import-page-action-footer"
        >
          <CheckCircle2 size={16} />
          <span>Import {selectedFile.preview.totalRows} rows</span>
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
