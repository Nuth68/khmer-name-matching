import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  Download,
  FilePlus2,
  FileSpreadsheet,
  MoreVertical,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
  X,
  Zap,
} from "lucide-react";

type Props = {
  onNavigate?: (route: string) => void;
};

function LaptopVerificationAnimation({
  label,
  progress,
  onStop,
  onCancel,
}: {
  label: string;
  progress: number;
  onStop: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="upload-processing-state validation-processing-state" role="status" aria-label={label} aria-live="polite">
      <div className="upload-laptop-sprite" aria-hidden="true" />
      <div className="upload-progress-status">
        <div className="upload-progress-heading">
          <span>{label}</span>
          <strong>{progress}%</strong>
        </div>
        <div
          className="upload-progress-track"
          role="progressbar"
          aria-label="Validation progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="validation-scan-actions">
        <button className="btn btn-secondary" onClick={onStop} type="button">Stop</button>
        <button className="btn btn-secondary" onClick={onCancel} type="button">Cancel</button>
      </div>
    </div>
  );
}

function ValidationPausedState({
  progress,
  onResume,
  onCancel,
}: {
  progress: number;
  onResume: () => void;
  onCancel: () => void;
}) {
  const frame = Math.min(7, Math.floor((progress / 100) * 8));
  const framePosition = `${(frame % 4) * (100 / 3)}% ${Math.floor(frame / 4) * 100}%`;

  return (
    <div className="upload-processing-state validation-processing-state validation-paused-state" role="status">
      <div className="upload-laptop-sprite" style={{ backgroundPosition: framePosition }} aria-hidden="true" />
      <h3>Validation paused</h3>
      <div className="upload-progress-status">
        <div className="upload-progress-heading">
          <span>Scan progress</span>
          <strong>{progress}%</strong>
        </div>
        <div className="upload-progress-track" role="progressbar" aria-label="Validation progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="validation-scan-actions">
        <button className="btn btn-secondary" onClick={onResume} type="button">Resume scan</button>
        <button className="btn btn-secondary" onClick={onCancel} type="button">Cancel</button>
      </div>
    </div>
  );
}

function UploadRunAnimation({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  return (
    <div className="upload-processing-state" aria-label="Uploading your file">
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
          <span>Uploading file</span>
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
  children,
  className = "step-footer-actions",
}: {
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <button className="btn btn-primary" onClick={onClick} type="button">
        {children}
      </button>
    </div>
  );
}

export default function ImportExportPage({ onNavigate }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedFiles, setSelectedFiles] = useState<Array<{
    id: string;
    name: string;
    size: string;
    records: number;
  }>>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const uploadTimeoutRef = useRef<number | null>(null);
  const uploadProgressIntervalRef = useRef<number | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [validationPaused, setValidationPaused] = useState(false);
  const [validationProgress, setValidationProgress] = useState(0);
  const validationProgressValueRef = useRef(0);
  const validationProgressIntervalRef = useRef<number | null>(null);
  const validationTimeoutRef = useRef<number | null>(null);
  const [showFileInputError, setShowFileInputError] = useState(false);
  const selectedFile = selectedFiles[0] ?? null;
  const [showExportModal, setShowExportModal] = useState(false);
  const [showFileActions, setShowFileActions] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<"csv" | "xlsx" | "json">("csv");
  const [exportScope, setExportScope] = useState<"all" | "verified" | "review">("all");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const cancelUpload = () => {
    if (uploadTimeoutRef.current !== null) window.clearTimeout(uploadTimeoutRef.current);
    if (uploadProgressIntervalRef.current !== null) window.clearInterval(uploadProgressIntervalRef.current);
    uploadTimeoutRef.current = null;
    uploadProgressIntervalRef.current = null;
    setIsUploading(false);
    setUploadProgress(0);
  };

  useEffect(() => () => {
    if (uploadTimeoutRef.current !== null) window.clearTimeout(uploadTimeoutRef.current);
    if (uploadProgressIntervalRef.current !== null) window.clearInterval(uploadProgressIntervalRef.current);
    if (validationTimeoutRef.current !== null) window.clearTimeout(validationTimeoutRef.current);
    if (validationProgressIntervalRef.current !== null) window.clearInterval(validationProgressIntervalRef.current);
  }, []);

  const handleFileSelection = (files: File[], updateId?: string) => {
    if (!files.length) return;
    if (uploadTimeoutRef.current !== null) window.clearTimeout(uploadTimeoutRef.current);
    if (uploadProgressIntervalRef.current !== null) window.clearInterval(uploadProgressIntervalRef.current);
    const selected = files.map((file, index) => ({
      id: updateId && index === 0 ? updateId : `${file.name}-${file.size}-${file.lastModified}-${Date.now()}-${index}`,
      name: file.name,
      size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      records: 2480,
    }));
    setShowFileInputError(false);
    setIsUploading(true);
    setUploadProgress(0);
    setShowFileActions(null);
    const startedAt = Date.now();
    uploadProgressIntervalRef.current = window.setInterval(() => {
      setUploadProgress(Math.min(99, Math.floor(((Date.now() - startedAt) / 2800) * 100)));
    }, 50);
    uploadTimeoutRef.current = window.setTimeout(() => {
      if (uploadProgressIntervalRef.current !== null) window.clearInterval(uploadProgressIntervalRef.current);
      uploadProgressIntervalRef.current = null;
      setUploadProgress(100);
      setSelectedFiles((current) => {
        const next = [...current];
        selected.forEach((item, index) => {
          if (updateId && index === 0) {
            const existingIndex = next.findIndex((existing) => existing.id === updateId);
            if (existingIndex >= 0) next[existingIndex] = item;
            else next.push(item);
          } else {
            next.push(item);
          }
        });
        return next;
      });
      setIsUploading(false);
      uploadTimeoutRef.current = null;
      showToast(selected.length === 1 ? `Selected ${selected[0].name}` : `Selected ${selected.length} files`);
    }, 2800);
  };

  const handleStartValidation = () => {
    if (validationTimeoutRef.current !== null) window.clearTimeout(validationTimeoutRef.current);
    if (validationProgressIntervalRef.current !== null) window.clearInterval(validationProgressIntervalRef.current);
    setStep(3);
    setIsValidating(true);
    setValidationPaused(false);
    validationProgressValueRef.current = 0;
    setValidationProgress(0);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(".validation-processing-state")?.scrollIntoView({
        block: "center",
        behavior: "auto",
      });
    });
    validationProgressIntervalRef.current = window.setInterval(() => {
      const progress = Math.min(100, validationProgressValueRef.current + 2);
      validationProgressValueRef.current = progress;
      setValidationProgress(progress);
      if (progress >= 100) {
        if (validationProgressIntervalRef.current !== null) {
          window.clearInterval(validationProgressIntervalRef.current);
          validationProgressIntervalRef.current = null;
        }
        validationTimeoutRef.current = window.setTimeout(() => {
          setIsValidating(false);
          validationTimeoutRef.current = null;
        }, 350);
      }
    }, 60);
  };

  const handleStopValidation = () => {
    if (validationProgressIntervalRef.current !== null) {
      window.clearInterval(validationProgressIntervalRef.current);
      validationProgressIntervalRef.current = null;
    }
    if (validationTimeoutRef.current !== null) {
      window.clearTimeout(validationTimeoutRef.current);
      validationTimeoutRef.current = null;
    }
    setIsValidating(false);
    setValidationPaused(true);
  };

  const handleResumeValidation = () => {
    setValidationPaused(false);
    setIsValidating(true);
    validationProgressIntervalRef.current = window.setInterval(() => {
      const progress = Math.min(100, validationProgressValueRef.current + 2);
      validationProgressValueRef.current = progress;
      setValidationProgress(progress);
      if (progress >= 100) {
        if (validationProgressIntervalRef.current !== null) {
          window.clearInterval(validationProgressIntervalRef.current);
          validationProgressIntervalRef.current = null;
        }
        validationTimeoutRef.current = window.setTimeout(() => {
          setIsValidating(false);
          setValidationPaused(false);
          validationTimeoutRef.current = null;
        }, 350);
      }
    }, 60);
  };

  const handleCancelValidation = () => {
    if (validationProgressIntervalRef.current !== null) {
      window.clearInterval(validationProgressIntervalRef.current);
      validationProgressIntervalRef.current = null;
    }
    if (validationTimeoutRef.current !== null) {
      window.clearTimeout(validationTimeoutRef.current);
      validationTimeoutRef.current = null;
    }
    validationProgressValueRef.current = 0;
    setValidationProgress(0);
    setValidationPaused(false);
    setIsValidating(false);
    setStep(2);
  };

  const handleExecuteExport = () => {
    const filename = `k-id-export-${exportScope}-${Date.now()}.${exportFormat}`;
    showToast(`Exported ${exportScope.toUpperCase()} records as ${filename}`);
    setShowExportModal(false);
  };

  const handleConfirmImport = () => {
    if (!selectedFile) return;
    setStep(4);
    const totalRecords = selectedFiles.reduce((total, file) => total + file.records, 0);
    showToast(`Successfully imported ${totalRecords.toLocaleString()} records!`);
  };

  return (
    <div className={`import-page-container ${step === 1 ? "import-page-container-upload" : ""}`}>
      {/* Page Header */}
      <div className="page-header">
        <div className="import-page-heading">
          <h1>Import &amp; Export</h1>
        </div>

        <div className="page-actions">
          <button
            className="btn btn-primary"
            onClick={() => setShowExportModal(true)}
            type="button"
          >
            <Download size={16} />
            <span>Export data</span>
          </button>
        </div>
      </div>

      <div className={`import-wizard-shell ${step === 1 ? "import-wizard-shell-upload" : ""}`}>
      {/* Modern Stepper Bar */}
      <div className="card import-stepper-card">
        <div className="import-stepper">
          {[
            { num: 1, label: "Upload File", icon: UploadCloud },
            { num: 2, label: "Map Columns", icon: FileSpreadsheet },
            { num: 3, label: "Validate & Scan", icon: ShieldCheck },
            { num: 4, label: "Import Complete", icon: Database },
          ].map((st) => {
            const isDone = step > st.num;
            const isCurrent = step === st.num;
            return (
              <div
                key={st.num}
                className={`step-item ${isCurrent ? "current" : ""} ${isDone ? "done" : ""}`}
                onClick={() => {
                  if (st.num < step || (st.num === 2 && selectedFile)) {
                    setStep(st.num as any);
                  } else if (st.num === 3 && step === 2 && selectedFile) {
                    handleStartValidation();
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
        {/* Step 1: Upload Dropzone */}
        {step === 1 && (
          isUploading ? (
            <UploadRunAnimation progress={uploadProgress} onCancel={cancelUpload} />
          ) : (
          <div className="step-content import-upload-layout">
            <section className="upload-panel upload-panel-source" aria-label="Choose a file">
              <div
                className={`upload-dropzone upload-dropzone-compact ${selectedFile ? "has-selected-file" : ""}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  handleFileSelection(Array.from(event.dataTransfer.files));
                }}
              >
                {selectedFile ? (
                  <div className="upload-file-list" aria-label="Selected files">
                    {selectedFiles.map((file) => (
                      <article className="upload-file-item" key={file.id}>
                        <div className="upload-file-icon">
                          <FileSpreadsheet size={25} />
                          <span>{file.name.split(".").pop()?.toUpperCase() || "FILE"}</span>
                        </div>
                        <strong title={file.name}>{file.name}</strong>
                        <span className="upload-file-size">{file.size}</span>
                        <button
                          className="upload-file-menu-trigger"
                          aria-label={`Actions for ${file.name}`}
                          aria-expanded={showFileActions === file.id}
                          onClick={() => setShowFileActions((open) => open === file.id ? null : file.id)}
                          type="button"
                        >
                          <MoreVertical size={18} />
                        </button>
                        {showFileActions === file.id && (
                          <div className="upload-file-actions">
                            <label className="upload-file-action" title="Update file">
                              <RefreshCw size={13} />
                              <span>Update</span>
                              <input
                                type="file"
                                accept=".csv,.xlsx,.xls,.json"
                                style={{ display: "none" }}
                                onChange={(event) => {
                                  const replacement = event.target.files?.[0];
                                  if (replacement) handleFileSelection([replacement], file.id);
                                  setShowFileActions(false);
                                  event.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              className="upload-file-action delete"
                              onClick={() => {
                                setSelectedFiles((current) => current.filter((item) => item.id !== file.id));
                                setShowFileActions(false);
                              }}
                              title="Delete file"
                              type="button"
                            >
                              <Trash2 size={13} />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                    <label className="upload-file-add" title="Upload another file">
                      <FilePlus2 size={36} />
                      <span>Upload file</span>
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls,.json"
                        multiple
                        style={{ display: "none" }}
                        onChange={(event) => {
                          handleFileSelection(Array.from(event.target.files ?? []));
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                ) : (
                  <>
                    <div className="dropzone-icon">
                      <UploadCloud size={30} />
                    </div>
                    <h4>Drag files to upload</h4>
                    <span className="upload-or">or</span>
                    <label className="btn btn-primary dropzone-browse-label">
                      <UploadCloud size={16} />
                      <span>Browse file</span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls,.json"
                        multiple
                        style={{ display: "none" }}
                        onChange={(event) => {
                          handleFileSelection(Array.from(event.target.files ?? []));
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </>
                )}
              </div>

            </section>
          </div>
          )
        )}

        {/* Step 2: Column Mapping */}
        {step === 2 && (
          <div className="step-content">
            <div className="step-head-banner">
              <div>
                <h3>Map Source Columns to Identity Schema</h3>
                <p>
                  We detected <b>8 columns</b> and <b>2,480 rows</b> in{" "}
                  <code>{selectedFile?.name || "dataset.csv"}</code>.
                </p>
              </div>
              <span className="status-badge-green">
                <Check size={14} /> 7 Auto-mapped
              </span>
            </div>

            <div className="mapping-table-section">
              <div className="mapping-table-wrap">
                <table className="mapping-table">
                  <thead>
                    <tr>
                      <th>Source Column in File</th>
                      <th className="mapping-arrow-heading">Maps to</th>
                      <th>Target Field in K-ID</th>
                      <th>Sample Data Value</th>
                      <th>Match Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["full_name_kh", "Khmer Full Name (ឈ្មោះពេញ)", "សុខ ដារ៉ា", "100% exact"],
                      ["full_name_en", "Latin Full Name", "Sok Dara", "100% exact"],
                      ["id_card_no", "National Document ID", "091842761", "100% exact"],
                      ["birth_date", "Date of Birth", "1992-03-12", "99% date format"],
                      ["gender", "Gender", "Male", "100% exact"],
                      ["phone_number", "Phone Number", "+855 12 345 678", "98% normalized"],
                      ["province", "Province / Municipality", "Phnom Penh", "100% exact"],
                    ].map(([src, trg, sample, conf]) => (
                      <tr key={src}>
                        <td>
                          <span className="source-col-tag">{src}</span>
                        </td>
                        <td className="mapping-arrow-cell">
                          <ArrowRight size={15} />
                        </td>
                        <td>
                          <div className="target-select-btn">
                            <CheckCircle2 size={15} className="text-success" />
                            <span>{trg}</span>
                          </div>
                        </td>
                        <td>
                          <span className="sample-val-text">{sample}</span>
                        </td>
                        <td>
                          <span className="badge-conf">
                            <Check size={12} /> {conf}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>
          </div>
        )}

        {/* Step 3: Validation & Duplicates */}
        {step === 3 && (
          isValidating ? (
            <LaptopVerificationAnimation
              label="Searching and verifying your file"
              progress={validationProgress}
              onStop={handleStopValidation}
              onCancel={handleCancelValidation}
            />
          ) : validationPaused ? (
            <ValidationPausedState
              progress={validationProgress}
              onResume={handleResumeValidation}
              onCancel={handleCancelValidation}
            />
          ) : (
          <div className="step-content">
            <div className="step-head-banner">
              <div>
                <h3>Dataset Pre-Validation & Duplicate Analysis</h3>
                <p>Scanned 2,480 rows against existing identity records and romanisation rules.</p>
              </div>
              <span className="status-badge-green">
                <Check size={14} /> Clean Scan
              </span>
            </div>

            <div className="validation-grid">
              <div className="val-box val-success">
                <div className="val-icon">
                  <CheckCircle2 size={24} />
                </div>
                <div className="val-meta">
                  <strong>2,468 Records</strong>
                  <span>100% Valid & Ready for Indexing</span>
                </div>
              </div>

              <div className="val-box val-warning">
                <div className="val-icon">
                  <AlertTriangle size={24} />
                </div>
                <div className="val-meta">
                  <strong>12 Minor Warnings</strong>
                  <span>Phone format normalized automatically</span>
                </div>
              </div>

              <div className="val-box val-info">
                <div className="val-icon">
                  <Zap size={24} />
                </div>
                <div className="val-meta">
                  <strong>14 Potential Duplicates</strong>
                  <span>Flagged for comparison review</span>
                </div>
              </div>
            </div>

            <div className="validation-preview-card">
              <h4>Sample Validated Records Ready for Import</h4>
              <div className="mini-preview-table-wrap">
                <table className="mini-preview-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Khmer Name</th>
                      <th>Latin Name</th>
                      <th>Document ID</th>
                      <th>DOB</th>
                      <th>Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["#1", "សុខ ដារ៉ា", "Sok Dara", "091842761", "12 Mar 1992", "Valid"],
                      ["#2", "ចាន់ សុភា", "Chan Sophea", "N1429810", "04 Nov 1988", "Valid"],
                      ["#3", "លី ស្រីពេជ្រ", "Ly Sreypich", "CR-88214", "21 Jul 1995", "Valid"],
                    ].map(([row, kh, en, id, dob, status]) => (
                      <tr key={row}>
                        <td>
                          <code>{row}</code>
                        </td>
                        <td>
                          <b className="khmer">{kh}</b>
                        </td>
                        <td>{en}</td>
                        <td>
                          <code>{id}</code>
                        </td>
                        <td>{dob}</td>
                        <td>
                          <span className="badge-ready">
                            <Check size={12} /> {status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
          )
        )}

        {/* Step 4: Import Complete */}
        {step === 4 && (
          <div className="step-content step-success-view">
            <div className="success-icon-wrap">
              <CheckCircle2 size={48} />
            </div>
            <h2>Dataset Imported Successfully!</h2>
            <p>
              <b>2,480 identity records</b> from <code>{selectedFile?.name || "dataset.csv"}</code>{" "}
              have been indexed into the K-ID identity matching engine.
            </p>

            <div className="import-success-stats">
              <div>
                <strong>2,468</strong>
                <span>New Records Indexed</span>
              </div>
              <div>
                <strong>12</strong>
                <span>Duplicates Flagged</span>
              </div>
              <div>
                <strong>100%</strong>
                <span>Schema Coverage</span>
              </div>
            </div>

            <div className="step-success-actions">
              <button
                className="btn btn-primary"
                onClick={() => onNavigate?.("All Records")}
                type="button"
              >
                <Users size={16} />
                <span>View in All Records</span>
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setSelectedFiles([]);
                  setStep(1);
                }}
                type="button"
              >
                <Plus size={16} />
                <span>Import Another Dataset</span>
              </button>
            </div>
          </div>
        )}
      </section>
      </div>

      {step === 2 && (
        <ImportStepActionFooter onClick={handleStartValidation} className="import-page-action-footer">
          <span>Run Validation & Scan</span>
          <ArrowRight size={16} />
        </ImportStepActionFooter>
      )}

      {step === 3 && !isValidating && !validationPaused && (
        <ImportStepActionFooter onClick={handleConfirmImport} className="import-page-action-footer">
          <CheckCircle2 size={16} />
          <span>Confirm & Import 2,480 Records</span>
        </ImportStepActionFooter>
      )}

      {step === 1 && (
        <div className={`upload-continue-wrap ${showFileInputError ? "has-error" : ""}`}>
          {showFileInputError && (
            <div className="upload-input-error" role="alert">
              <AlertCircle size={17} />
              <span>Please input a file before continuing.</span>
            </div>
          )}
          <button
            className={`btn upload-continue-button ${selectedFile ? "is-ready" : ""}`}
            onClick={() => {
              if (selectedFile) setStep(2);
              else setShowFileInputError(true);
            }}
            type="button"
          >
            <span>Continue</span>
            <ArrowRight size={18} />
          </button>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div
            className="export-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="dialog-header">
              <div>
                <h2>Export Identity Records</h2>
                <p>Download citizen records dataset in your preferred format.</p>
              </div>
              <button
                className="dialog-close-btn"
                onClick={() => setShowExportModal(false)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>

            <div className="export-dialog-body">
              <div className="export-field-group">
                <label className="field-group-label">Choose Export Format</label>
                <div className="format-options-grid">
                  {[
                    { id: "csv", label: "CSV Spreadsheet", ext: ".csv" },
                    { id: "xlsx", label: "Excel Workbook", ext: ".xlsx" },
                    { id: "json", label: "JSON Data", ext: ".json" },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      className={`format-option-btn ${exportFormat === fmt.id ? "active" : ""}`}
                      onClick={() => setExportFormat(fmt.id as any)}
                    >
                      <FileSpreadsheet size={20} />
                      <strong>{fmt.label}</strong>
                      <small>{fmt.ext}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="export-field-group">
                <label className="field-group-label">Record Scope</label>
                <div className="scope-radios">
                  <label>
                    <input
                      type="radio"
                      name="scope"
                      checked={exportScope === "all"}
                      onChange={() => setExportScope("all")}
                    />
                    <span>All Records (128,642 records)</span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="scope"
                      checked={exportScope === "verified"}
                      onChange={() => setExportScope("verified")}
                    />
                    <span>Verified Records Only (119,830 records)</span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="scope"
                      checked={exportScope === "review"}
                      onChange={() => setExportScope("review")}
                    />
                    <span>Needs Review Only (1,284 records)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="dialog-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowExportModal(false)}
                type="button"
              >
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleExecuteExport} type="button">
                <Download size={16} />
                <span>Download Export File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Banner */}
      {toastMessage && (
        <div className="dash-toast">
          <Check size={16} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
