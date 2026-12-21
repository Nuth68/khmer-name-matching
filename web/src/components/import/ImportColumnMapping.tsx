import { useState, type FormEvent } from "react";
import { IMPORT_FIELD_LABELS, type ImportField, type ImportPreview } from "../../utils/identityImportApi";

const FIELD_OPTIONS = Object.entries(IMPORT_FIELD_LABELS) as Array<[ImportField, string]>;

function fieldLabel(field: string) {
  return Object.prototype.hasOwnProperty.call(IMPORT_FIELD_LABELS, field)
    ? IMPORT_FIELD_LABELS[field as ImportField]
    : field.replace(/_/g, " ");
}

type Props = {
  preview: ImportPreview;
  fields: ImportField[];
  onChange: (fields: ImportField[]) => void;
  templateName: string;
  onTemplateNameChange: (name: string) => void;
  busy: boolean;
  error: string | null;
  onChangeHeader: (row: number) => void;
  editableHeader: boolean;
};

export default function ImportColumnMapping({
  preview, fields, onChange, templateName, onTemplateNameChange, busy, error, onChangeHeader, editableHeader,
}: Props) {
  const [headerRow, setHeaderRow] = useState(String(preview.headerRow));

  const changeField = (index: number, field: ImportField) => {
    onChange(fields.map((current, position) => position === index ? field : current));
  };

  const refresh = (event: FormEvent) => {
    event.preventDefault();
    onChangeHeader(Number(headerRow));
  };

  return (
    <>
      {editableHeader && <form className="import-mapping-controls" onSubmit={refresh}>
        <label>
          Header row <span>(0 if the file has no headers)</span>
          <input type="number" min="0" step="1" required value={headerRow}
            onChange={(event) => setHeaderRow(event.target.value)} disabled={busy} />
        </label>
        <button className="btn btn-secondary" type="submit" disabled={busy || Number(headerRow) === preview.headerRow}>
          Analyze columns
        </button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Analyzing columns…</p>}
      {!preview.model && <p role="status">Local AI is unavailable. You can map columns using the sample values.</p>}
      {preview.templates.length > 0 && (
        <label className="import-mapping-template">
          Load an organization template
          <select value="" onChange={(event) => {
            const template = preview.templates.find(({ name }) => name === event.target.value);
            if (template) onChange(template.fields);
          }} disabled={busy}>
            <option value="">Choose a template</option>
            {preview.templates.map(({ name }) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
      <div className="mapping-table-wrap">
        <table className="mapping-table">
          <thead><tr><th>Source column</th><th>Sample values</th><th>AI detection</th><th>Import as</th></tr></thead>
          <tbody>
            {preview.columns.map((column) => {
              const label = column.header || "Unnamed column";
              const { ai, suggestedField } = column;
              return (
                <tr key={column.index}>
                  <td><span className="source-col-tag">{label}</span><small>Column {column.index + 1}</small></td>
                  <td>
                    {column.samples.length ? (
                      <ul className="import-mapping-samples">
                        {column.samples.slice(0, 4).map((sample) => <li key={sample}>{sample}</li>)}
                      </ul>
                    ) : "—"}
                  </td>
                  <td>
                    {ai ? (
                      <>
                        <strong>{fieldLabel(ai.field)}</strong>
                        <small>{ai.confidence === "high" ? "High confidence" : ai.confidence === "review" ? "Needs review" : "Low confidence"} · {ai.script} script</small>
                        <p>{ai.explanation}</p>
                        <details>
                          <summary>Ranked predictions</summary>
                          <ol className="import-mapping-samples">
                            {ai.predictions.map((prediction) => (
                              <li key={prediction.field}>
                                {fieldLabel(prediction.field)} · score {prediction.score.toFixed(3)}
                                {prediction.headerCosine !== null && ` · header cosine ${prediction.headerCosine.toFixed(3)}`}
                                {prediction.sampleCosine !== null && ` · sample cosine ${prediction.sampleCosine.toFixed(3)}`}
                              </li>
                            ))}
                          </ol>
                        </details>
                      </>
                    ) : "—"}
                  </td>
                  <td>
                    <select aria-label={`Map column ${column.index + 1}, ${label}`}
                      value={fields[column.index] ?? "ignore"} disabled={busy}
                      onChange={(event) => changeField(column.index, event.target.value as ImportField)}>
                      {FIELD_OPTIONS.map(([key, value]) => <option key={key} value={key}>{value}</option>)}
                    </select>
                    {suggestedField && suggestedField !== fields[column.index] && (
                      <button className="btn btn-secondary" type="button" disabled={busy}
                        onClick={() => changeField(column.index, suggestedField)}>
                        Use suggestion
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="validation-preview-card">
        <summary>First {preview.previewRows.length} data rows</summary>
        <div className="mini-preview-table-wrap">
          <table className="mini-preview-table">
            <thead><tr><th>Row</th>{preview.columns.map(({ index, header }) => (
              <th key={index}>{header || `Column ${index + 1}`}</th>
            ))}</tr></thead>
            <tbody>{preview.previewRows.map(({ rowNumber, cells }) => (
              <tr key={rowNumber}><td>#{rowNumber}</td>{cells.map((value, index) => (
                <td key={index}>{value || "—"}</td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
      <label className="import-mapping-template">
        Save this mapping as a template <span>(optional)</span>
        <input type="text" maxLength={80} value={templateName} disabled={busy}
          onChange={(event) => onTemplateNameChange(event.target.value)} placeholder="Template name" />
      </label>
    </>
  );
}
