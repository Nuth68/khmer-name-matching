import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Copy, Download, FileSpreadsheet, Languages, Upload } from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { parseRomanisationFile, romanisationResultsCsv, validateKhmerName, type ParsedNameFile } from "../../utils/romanisationImport";
import "./RomanisationPage.css";

interface RomanizeApiResult {
  romanizedNames: string[];
  method: "dictionary" | "rule-based";
  note: string;
}

interface BatchRow {
  rowNumber: number;
  khmerName: string;
  latinNames: string[];
  method: string;
  error: string | null;
  status: "ready" | "converted" | "error";
}

function rowsForColumn(file: ParsedNameFile, column: number): BatchRow[] {
  return file.rows.map(row => {
    const khmerName = row.cells[column] ?? "";
    const error = validateKhmerName(khmerName);
    return { rowNumber: row.rowNumber, khmerName, latinNames: [], method: "", error,
      status: error ? "error" : "ready" };
  });
}

async function romanizeName(name: string, token: string, signal?: AbortSignal): Promise<RomanizeApiResult> {
  const response = await fetch("/api/v1/names/romanize", {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ khmerName: name }),
    signal,
  });
  const body = (await response.json().catch(() => null)) as {
    data?: RomanizeApiResult;
    error?: { message?: string };
    message?: string;
  } | null;
  if (!response.ok || !body?.data || !Array.isArray(body.data.romanizedNames) || body.data.romanizedNames.length === 0) {
    throw new Error(body?.error?.message ?? body?.message ?? `Romanisation failed (${response.status}).`);
  }
  return body.data;
}

export default function RomanisationPage({ language = "en" }: { language?: "en" | "km" }) {
  const km = language === "km";
  const { accessToken } = useAuth();
  const [source, setSource] = useState("");
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RomanizeApiResult | null>(null);
  const [importedFile, setImportedFile] = useState<ParsedNameFile | null>(null);
  const [selectedColumn, setSelectedColumn] = useState(0);
  const [batchRows, setBatchRows] = useState<BatchRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isBatchConverting, setIsBatchConverting] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [hasRunBatch, setHasRunBatch] = useState(false);
  const batchAbort = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => batchAbort.current?.abort(), []);

  const inputError = source.trim() ? validateKhmerName(source) : null;
  const primaryLatin = result?.romanizedNames[0] ?? "";
  const validRowCount = batchRows.filter(row => !validateKhmerName(row.khmerName)).length;
  const convertedCount = batchRows.filter(row => row.status === "converted").length;

  async function handleConvert() {
    const trimmed = source.trim();
    if (!trimmed || inputError) return;
    if (!accessToken) { setError("Sign in to convert a name."); return; }
    setIsLoading(true);
    setError(null);
    setCopied(false);
    setResult(null);

    try {
      setResult(await romanizeName(trimmed, accessToken));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reach the romanisation API.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setFileError(null);
    setImportedFile(null);
    setBatchRows([]);
    setHasRunBatch(false);
    setBatchProgress(0);
    setBatchTotal(0);
    try {
      const parsed = await parseRomanisationFile(file);
      setImportedFile(parsed);
      setSelectedColumn(parsed.selectedColumn);
      setBatchRows(rowsForColumn(parsed, parsed.selectedColumn));
    } catch (cause) {
      setFileError(cause instanceof Error ? cause.message : "Could not read the file.");
    }
  }

  async function handleBatchConvert() {
    if (!accessToken) { setFileError("Sign in to convert imported names."); return; }
    const validIndices = batchRows.flatMap((row, index) =>
      row.status !== "converted" && !validateKhmerName(row.khmerName) ? [index] : []);
    if (!validIndices.length) { setFileError("The selected column has no valid Khmer names."); return; }
    const controller = new AbortController();
    batchAbort.current = controller;
    setFileError(null);
    setIsBatchConverting(true);
    setHasRunBatch(true);
    setBatchProgress(0);
    setBatchTotal(validIndices.length);
    let next = 0;
    let completed = 0;
    const worker = async () => {
      while (!controller.signal.aborted) {
        const position = next++;
        if (position >= validIndices.length) return;
        const index = validIndices[position];
        const row = batchRows[index];
        let updated: BatchRow;
        try {
          const converted = await romanizeName(row.khmerName, accessToken, controller.signal);
          updated = { ...row, latinNames: converted.romanizedNames, method: converted.method,
            error: null, status: "converted" };
        } catch (cause) {
          if (controller.signal.aborted) return;
          updated = { ...row, latinNames: [], method: "",
            error: cause instanceof Error ? cause.message : "Conversion failed.", status: "error" };
        }
        setBatchRows(current => current.map((item, rowIndex) => rowIndex === index ? updated : item));
        completed++;
        setBatchProgress(completed);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(4, validIndices.length) }, worker));
    } finally {
      batchAbort.current = null;
      setIsBatchConverting(false);
    }
  }

  function downloadResults() {
    const csv = romanisationResultsCsv(batchRows);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${importedFile?.fileName.replace(/\.(csv|xlsx)$/iu, "") ?? "khmer-names"}-romanised.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function copyResult() {
    if (!primaryLatin) return;
    try {
      await navigator.clipboard.writeText(primaryLatin);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <PageHeader
        title={km ? "ការសរសេរខ្មែរជាអក្សរឡាតាំង" : "Khmer Romanisation"}
        description={km ? "បម្លែងអក្សរខ្មែរទៅជាអក្សរឡាតាំងដោយប្រើប្រព័ន្ធ NLP។" : "Convert Khmer text to Latin script using the live NLP API."}
      >
        <Button onClick={() => fileInputRef.current?.click()} disabled={isBatchConverting}>
          <Upload size={16} /> {km ? "នាំចូលឯកសារ" : "Import file"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={handleFileSelect}
        />
      </PageHeader>
      <section className={`card kr-simple-conversion${result || error ? " has-result" : ""}`}>
        <div className="kr-form-heading">
          <div>
            <h2>{km ? "បម្លែងឈ្មោះខ្មែរ" : "Convert a Khmer name"}</h2>
          </div>
        </div>
        <div className="kr-input-group">
          <input
            type="text"
            id="khmer-name-input"
            className="khmer kr-simple-input"
            aria-label={km ? "ឈ្មោះខ្មែរ" : "Khmer name"}
            aria-invalid={Boolean(inputError)}
            aria-describedby={inputError ? "khmer-name-error" : undefined}
            value={source}
            placeholder={km ? "បញ្ចូលឈ្មោះជាភាសាខ្មែរ" : "Enter a name in Khmer"}
            onChange={(event) => {
              setSource(event.target.value);
              setCopied(false);
              setError(null);
              setResult(null);
            }}
          />
          {inputError && (
            <p id="khmer-name-error" className="kr-input-error" role="alert">
              {km ? "សូមបញ្ចូលឈ្មោះដោយប្រើអក្សរខ្មែរ។" : inputError}
            </p>
          )}
        </div>
        <div className="kr-simple-input-footer">
          <div className="kr-submit-stack">
            <Button
              disabled={!source.trim() || Boolean(inputError) || isLoading}
              onClick={handleConvert}
            >
              <Languages size={16} /> {isLoading ? (km ? "កំពុងបម្លែង..." : "Converting...") : (km ? "បម្លែងទៅឡាតាំង" : "Convert to Latin")}
            </Button>
          </div>
        </div>
        {(result || error) && (
          <div className="kr-result-block">
            <h3 className="kr-result-title">{km ? "លទ្ធផលការសរសេរជាអក្សរឡាតាំង" : "Romanisation result"}</h3>
            <section className="kr-result-dropdown" aria-label="Romanisation result">
              <div className="kr-result-dropdown-content">
                {error ? (
                  <p className="kr-result-note">{error}</p>
                ) : result && primaryLatin ? (
                  <>
                    <div className="kr-result-output">
                      <div className="kr-result-list" aria-label="Romanisation candidates">
                        {result.romanizedNames.map((name, index) => (
                          <div className="kr-result-list-item" key={`${name}-${index}`}>
                            <span className="kr-result-rank">{index + 1}</span>
                            <strong>{name}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                    <button className="kr-copy-result" type="button" onClick={copyResult}>
                      <Copy size={14} /> {copied ? (km ? "បានចម្លង" : "Copied") : (km ? "ចម្លងលទ្ធផល" : "Copy result")}
                    </button>
                    {result.note && <p className="kr-result-note">{result.note}</p>}
                  </>
                ) : (
                  <p className="kr-result-note">No romanisation result returned.</p>
                )}
              </div>
            </section>
          </div>
        )}
      </section>
      {(importedFile || fileError) && <section className="card kr-import-panel" aria-labelledby="kr-import-title">
        <div className="kr-import-heading">
          <div>
            <h2 id="kr-import-title">{km ? "នាំចូលបញ្ជីឈ្មោះខ្មែរ" : "Import Khmer names"}</h2>
            <p>{km ? "នាំចូល CSV ឬ Excel ដើម្បីបម្លែងឈ្មោះច្រើន។" : "Upload a CSV or Excel file to convert a list of names."}</p>
          </div>
          <FileSpreadsheet size={24} aria-hidden="true" />
        </div>
        <p className="kr-import-hint">{km ? "ប្រើសន្លឹកទីមួយ; អតិបរមា ៥០០ ជួរ និង ២ MB។" : "First worksheet only; up to 500 rows and 2 MB. Imported names are converted only and are not saved as identity records."}</p>
        {fileError && <p className="kr-input-error" role="alert">{fileError}</p>}
        {importedFile && (
          <>
            <div className="kr-import-controls">
              <p><strong>{importedFile.fileName}</strong> · {batchRows.length} {km ? "ជួរ" : "rows"}</p>
              <label htmlFor="kr-name-column">{km ? "ជួរឈរឈ្មោះខ្មែរ" : "Khmer name column"}</label>
              <select id="kr-name-column" value={selectedColumn} disabled={isBatchConverting}
                onChange={event => {
                  const column = Number(event.target.value);
                  setSelectedColumn(column);
                  setBatchRows(rowsForColumn(importedFile, column));
                  setBatchProgress(0);
                  setBatchTotal(0);
                  setHasRunBatch(false);
                  setFileError(null);
                }}>
                {importedFile.columns.map(column => <option key={column.index} value={column.index}>{column.label}</option>)}
              </select>
            </div>
            <div className="kr-import-actions">
              <Button onClick={handleBatchConvert} disabled={isBatchConverting || validRowCount === convertedCount || validRowCount === 0}>
                <Languages size={16} /> {isBatchConverting ? (km ? "កំពុងបម្លែង..." : "Converting...") : (km ? "បម្លែងឈ្មោះនាំចូល" : "Convert imported names")}
              </Button>
              {isBatchConverting && <button type="button" className="kr-secondary-action" onClick={() => batchAbort.current?.abort()}>{km ? "បញ្ឈប់" : "Stop"}</button>}
              {hasRunBatch && <button type="button" className="kr-secondary-action" onClick={downloadResults} disabled={isBatchConverting}>
                <Download size={16} /> {km ? "ទាញយក CSV" : "Download results CSV"}
              </button>}
              <span role="status" aria-live="polite">
                {isBatchConverting ? `${batchProgress} / ${batchTotal} ${km ? "បានបម្លែង" : "processed"}` :
                  hasRunBatch ? `${convertedCount} / ${validRowCount} ${km ? "បានបម្លែង" : "converted"}` :
                  `${validRowCount} / ${batchRows.length} ${km ? "ឈ្មោះត្រឹមត្រូវ" : "valid Khmer names"}`}
              </span>
            </div>
            <div className="kr-import-table-wrap">
              <table className="kr-import-table">
                <thead><tr><th scope="col">{km ? "ជួរ" : "Row"}</th><th scope="col">{km ? "ឈ្មោះខ្មែរ" : "Khmer name"}</th><th scope="col">{km ? "ឈ្មោះឡាតាំង" : "Latin suggestion"}</th><th scope="col">{km ? "ស្ថានភាព" : "Status"}</th></tr></thead>
                <tbody>{batchRows.map(row => (
                  <tr key={row.rowNumber}>
                    <td>{row.rowNumber}</td>
                    <td className="khmer">{row.khmerName || "—"}</td>
                    <td>{row.latinNames.length ? row.latinNames.join(" · ") : "—"}</td>
                    <td className={row.error ? "kr-row-error" : ""}>{row.error ?? (row.status === "converted" ? "Converted" : "Ready")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>}
    </>
  );
}
