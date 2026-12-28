import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  FileText,
  MapPin,
  Phone,
  UserRound,
} from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import type { DuplicateCase } from "./DuplicateDetectionPage";
import type {
  ImportChoiceField,
  ImportFieldChoices,
} from "../../utils/importDuplicateCheck";

type Source = "a" | "b";
type FieldStatus = "same" | "variant" | "conflict";
interface ReviewField {
  id: string;
  label: string;
  a: string;
  b: string;
  status: FieldStatus;
  hint?: string;
  khmerA?: boolean;
  khmerB?: boolean;
  importChoiceKey?: ImportChoiceField;
  requiresImportChoice?: boolean;
}

type ReviewMergePageProps = {
  duplicateCase: DuplicateCase | null;
  requestedCaseId: string;
  onBack: () => void;
  onConfirmMatch: () => void;
  importReviewMessage?: string | null;
  onImportDecision?: (samePerson: boolean, choices?: ImportFieldChoices) => void;
  onSkipImport?: () => void;
};

const FIELD_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  name: UserRound,
  dob: Calendar,
  phone: Phone,
  province: MapPin,
  document: FileText,
};

function normalizeGender(value: string | undefined): string {
  const g = (value ?? "").trim().toLowerCase();
  if (g === "m") return "male";
  if (g === "f") return "female";
  return g;
}

function valuesMatch(first: string, second: string): boolean {
  return first.trim().toLocaleLowerCase() === second.trim().toLocaleLowerCase();
}

function displayName(khmerName: string, latinName: string): string {
  return [khmerName, latinName].filter((name) => name && name !== "—").join(" · ") || "—";
}

function buildFields(duplicateCase: DuplicateCase): ReviewField[] {
  const namesMatch =
    valuesMatch(duplicateCase.aKhmer, duplicateCase.bKhmer) &&
    valuesMatch(duplicateCase.aLatin, duplicateCase.bLatin);

  return [
    {
      id: "name",
      label: "Full name",
      a: displayName(duplicateCase.aKhmer, duplicateCase.aLatin),
      b: displayName(duplicateCase.bKhmer, duplicateCase.bLatin),
      status: namesMatch ? "same" : "variant",
      hint: namesMatch ? undefined : "The spelling differs between the two records",
      khmerA: true,
      khmerB: true,
      importChoiceKey: "name",
      requiresImportChoice: Boolean(
        (duplicateCase.aKhmer !== "—" &&
          duplicateCase.bKhmer !== "—" &&
          !valuesMatch(duplicateCase.aKhmer, duplicateCase.bKhmer)) ||
          (duplicateCase.aLatin !== "—" &&
            duplicateCase.bLatin !== "—" &&
            !valuesMatch(duplicateCase.aLatin, duplicateCase.bLatin)),
      ),
    },
    {
      id: "dob",
      label: "Date of birth",
      a: duplicateCase.dobA,
      b: duplicateCase.dobB,
      status: valuesMatch(duplicateCase.dobA, duplicateCase.dobB) ? "same" : "conflict",
      hint: "The dates of birth do not match",
      importChoiceKey: "date_of_birth",
      requiresImportChoice:
        duplicateCase.dobA !== "—" &&
        duplicateCase.dobB !== "—" &&
        !valuesMatch(duplicateCase.dobA, duplicateCase.dobB),
    },
    {
      id: "gender",
      label: "Gender",
      a: normalizeGender(duplicateCase.genderA) || duplicateCase.genderA || "—",
      b: normalizeGender(duplicateCase.genderB) || duplicateCase.genderB || "—",
      status: valuesMatch(
        normalizeGender(duplicateCase.genderA) || "—",
        normalizeGender(duplicateCase.genderB) || "—",
      )
        ? "same"
        : "conflict",
      hint: "The recorded genders differ",
      importChoiceKey: "gender",
      requiresImportChoice: (() => {
        const ga = normalizeGender(duplicateCase.genderA);
        const gb = normalizeGender(duplicateCase.genderB);
        return Boolean(ga && gb) && !valuesMatch(ga, gb);
      })(),
    },
    {
      id: "phone",
      label: "Phone",
      a: duplicateCase.phoneA,
      b: duplicateCase.phoneB,
      status: valuesMatch(duplicateCase.phoneA, duplicateCase.phoneB) ? "same" : "conflict",
      hint: "The phone numbers differ",
    },
    {
      id: "province",
      label: "Province",
      a: duplicateCase.provinceA,
      b: duplicateCase.provinceB,
      status: valuesMatch(duplicateCase.provinceA, duplicateCase.provinceB) ? "same" : "conflict",
      hint: "The recorded provinces differ",
    },
    {
      id: "document",
      label: "Document ID",
      a: `${duplicateCase.docIdA} · ${duplicateCase.docType}`,
      b: `${duplicateCase.docIdB} · ${duplicateCase.docType}`,
      status: valuesMatch(duplicateCase.docIdA, duplicateCase.docIdB) ? "same" : "conflict",
      hint: "The document identifiers differ",
    },
  ];
}

export default function ReviewMergePage({
  duplicateCase,
  requestedCaseId,
  onBack,
  onConfirmMatch,
  importReviewMessage,
  onImportDecision,
  onSkipImport,
}: ReviewMergePageProps) {
  if (!duplicateCase) {
    return <MissingCase caseId={requestedCaseId} onBack={onBack} />;
  }

  return (
    <CaseReview
      duplicateCase={duplicateCase}
      onConfirmMatch={onConfirmMatch}
      onBack={onBack}
      importReviewMessage={importReviewMessage}
      onImportDecision={onImportDecision}
      onSkipImport={onSkipImport}
    />
  );
}

function MissingCase({ caseId, onBack }: { caseId: string; onBack: () => void }) {
  return (
    <div className="manual-review-page">
      <PageHeader
        title="Duplicate case not found"
        description={`Case ${caseId} is not available in the current duplicate list.`}
      >
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Duplicate Detection
        </Button>
      </PageHeader>
      <section className="card review-not-found" role="alert">
        <AlertCircle size={26} />
        <div>
          <h2>Unable to open this review</h2>
          <p>The case may have been removed, resolved in another session, or the link is invalid.</p>
          <button type="button" onClick={onBack}>
            Return to Duplicate Detection
          </button>
        </div>
      </section>
    </div>
  );
}

function CaseReview({
  duplicateCase,
  onConfirmMatch,
  onBack,
  importReviewMessage,
  onImportDecision,
  onSkipImport,
}: {
  duplicateCase: DuplicateCase;
  onConfirmMatch: () => void;
  onBack: () => void;
  importReviewMessage?: string | null;
  onImportDecision?: (samePerson: boolean, choices?: ImportFieldChoices) => void;
  onSkipImport?: () => void;
}) {
  const fields = buildFields(duplicateCase);
  const selectableFields = fields.filter((field) => field.status !== "same");
  const [selections, setSelections] = useState<Record<string, Source | undefined>>(() =>
    Object.fromEntries(
      selectableFields.map((field) => [
        field.id,
        !onImportDecision && field.status === "variant" ? "a" : undefined,
      ]),
    ),
  );
  const isResolved = duplicateCase.status === "Resolved";
  const hasUnresolvedFields = selectableFields.some((field) => !selections[field.id]);
  const requiredImportFields = fields.filter((field) => field.requiresImportChoice);
  const hasUnresolvedImportChoices = requiredImportFields.some(
    (field) => !selections[field.id],
  );
  const selectedNameScore =
    selections.name === "a"
      ? duplicateCase.nameScoreA
      : selections.name === "b"
        ? duplicateCase.nameScoreB
        : undefined;
  const displayedScore =
    onImportDecision && selectedNameScore !== undefined
      ? selectedNameScore
      : duplicateCase.score;
  const importFieldChoices: ImportFieldChoices = {};
  fields.forEach((field) => {
    const selected = selections[field.id];
    if (field.importChoiceKey && selected) {
      importFieldChoices[field.importChoiceKey] = selected;
    }
  });

  const signals = [
    { label: "Name similarity", ok: duplicateCase.score >= 85 },
    { label: "Date of birth", ok: valuesMatch(duplicateCase.dobA, duplicateCase.dobB) },
    { label: "Document ID", ok: valuesMatch(duplicateCase.docIdA, duplicateCase.docIdB) },
    { label: "Phone number", ok: valuesMatch(duplicateCase.phoneA, duplicateCase.phoneB) },
  ];

  const chooseValue = (field: string, source: Source) => {
    setSelections((current) => ({ ...current, [field]: source }));
  };

  const selectedValue = (field: ReviewField) => {
    if (field.status === "same") return { value: field.a, khmer: field.khmerA };
    const source = selections[field.id];
    if (!source) return null;
    return source === "a"
      ? { value: field.a, khmer: field.khmerA }
      : { value: field.b, khmer: field.khmerB };
  };

  return (
    <div className="manual-review-page">
      <PageHeader
        title={onImportDecision ? "Review imported duplicate candidate" : "Review duplicate pair"}
        description={
          onImportDecision
            ? "Compare the imported row with the saved record before continuing the import."
            : "Review the evidence and compare conflicting record details."
        }
      >
        {onImportDecision && (
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft size={16} /> Back to import
          </Button>
        )}
      </PageHeader>

      {importReviewMessage && (
        <div className="upload-input-error" role="alert" style={{ marginBottom: "1rem" }}>
          <AlertCircle size={18} />
          <span>{importReviewMessage}</span>
        </div>
      )}

      <div className="review-workspace">
        <section className="review-compare-card" aria-label="Record comparison">
          <header className="review-card-head">
            <div>
              <h2>Compare fields</h2>
            </div>
          </header>

          <div className="review-grid review-grid-head">
            <div className="review-col-label">Field</div>
            <RecordHeading
              tag="A"
              name={duplicateCase.aKhmer}
              meta={`${duplicateCase.aLatin} · ${duplicateCase.source}`}
              khmer
            />
            <RecordHeading
              tag="B"
              name={duplicateCase.bKhmer}
              meta={`${duplicateCase.bLatin} · ${duplicateCase.createdAt}`}
              khmer
            />
          </div>

          <div className="review-rows">
            {onImportDecision && (
              <p className="review-row-hint">
                Choose A or B for each conflicting field. If one side is blank, the available
                value is used.
              </p>
            )}
            {fields.map((field) => (
              <ReviewFieldRow
                key={field.id}
                field={field}
                selected={selections[field.id]}
                onChoose={chooseValue}
                readOnly={
                  onImportDecision !== undefined &&
                  (!field.importChoiceKey || !field.requiresImportChoice)
                }
              />
            ))}
          </div>
        </section>

        <aside className="review-summary-panel" aria-label="Match summary and selected values">
          <div className="review-panel-section">
            <span className="review-panel-label">
              {onImportDecision && selectedNameScore !== undefined
                ? "Selected name score"
                : "Match score"}
            </span>
            <div className="review-score-line">
              <div className="review-score" aria-label={`${displayedScore} percent match score`}>
                {displayedScore}<span>%</span>
              </div>
              <span className="review-score-badge">
                {displayedScore >= 90 ? "High" : displayedScore >= 80 ? "Moderate" : "Low"}
              </span>
            </div>
            <div className="review-meter" aria-hidden="true">
              <span style={{ width: `${displayedScore}%` }} />
            </div>
            <p className="review-score-note">
              {onImportDecision && selectedNameScore !== undefined
                ? "This is the duplicate-check API score for the selected name. It updates when you choose the other record's name."
                : "Based on the name comparison between records A and B. This score is not a probability of identity."}
            </p>
            <ul className="review-signal-list">
              {signals.map((signal) => (
                <li key={signal.label} className={signal.ok ? "ok" : "conflict"}>
                  {signal.ok ? <Check size={15} strokeWidth={2.5} /> : <AlertCircle size={15} />}
                  <span>{signal.label}</span>
                  <em>{signal.ok ? "Match" : "Differs"}</em>
                </li>
              ))}
            </ul>
          </div>

          <div className="review-panel-section">
            {onImportDecision ? (
              <>
                <span className="review-panel-label">Import decision</span>
                <p>{duplicateCase.signals}</p>
                <p>
                  Choose which record’s values to keep for each conflict. Fields without a
                  conflict use the available value. A saved record keeps its external reference;
                  a different CSV reference is not stored as an alias.
                </p>
                <div className="review-confirm-action">
                  <button
                    className="btn btn-primary full-btn"
                    onClick={() => onImportDecision(true, importFieldChoices)}
                    disabled={hasUnresolvedImportChoices}
                    type="button"
                  >
                    <Check size={16} /> Same person — merge
                  </button>
                  <button
                    className="btn btn-secondary full-btn"
                    onClick={() => onImportDecision(false)}
                    type="button"
                  >
                    Not the same person
                  </button>
                  {onSkipImport && (
                    <button
                      className="btn btn-secondary full-btn"
                      onClick={onSkipImport}
                      type="button"
                    >
                      Skip review &amp; import
                    </button>
                  )}
                </div>
                {hasUnresolvedImportChoices && (
                  <p role="status">Choose A or B for each conflicting field before merging.</p>
                )}
              </>
            ) : (
              <>
                <span className="review-panel-label">Resolved record preview</span>
                <dl className="review-preview">
                  {fields.map((field) => {
                    const result = selectedValue(field);
                    return (
                      <div key={field.id}>
                        <dt>{field.label}</dt>
                        <dd className={result ? (result.khmer ? "khmer" : "") : "is-pending"}>
                          {result ? result.value : "Not chosen"}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                <div className="review-confirm-action">
                  <Button
                    className="full-btn"
                    onClick={onConfirmMatch}
                    disabled={isResolved || hasUnresolvedFields}
                  >
                    <Check size={16} /> {isResolved ? "Case resolved" : "Confirm match"}
                  </Button>
                  {!isResolved && hasUnresolvedFields && (
                    <p>Choose a value for each conflicting field to confirm this match.</p>
                  )}
                </div>
              </>
            )}
          </div>

        </aside>
      </div>
    </div>
  );
}

function ReviewFieldRow({
  field,
  selected,
  onChoose,
  readOnly = false,
}: {
  field: ReviewField;
  selected?: Source;
  onChoose: (field: string, source: Source) => void;
  readOnly?: boolean;
}) {
  const needsChoice = !readOnly && field.status !== "same" && !selected;
  const FieldIcon = FIELD_ICONS[field.id];
  const isReadOnlyConflict = readOnly && field.status === "conflict";
  return (
    <div
      className={`review-grid review-row is-${isReadOnlyConflict ? "readonly" : field.status} ${needsChoice ? "needs-choice" : ""}`}
      role={field.status === "same" || readOnly ? undefined : "radiogroup"}
      aria-label={field.status === "same" || readOnly ? undefined : `Choose ${field.label}`}
    >
      <div className="review-field-meta">
        {FieldIcon && (
          <div className="review-field-icon-circle">
            <FieldIcon size={20} />
          </div>
        )}
        <strong>{field.label}</strong>
        {field.status === "conflict" && !readOnly && (
          <span className={`review-status is-${field.status}`}>
            <AlertCircle size={12} strokeWidth={2.5} />
            Conflict
          </span>
        )}
      </div>

      {field.status === "same" ? (
        <div className="review-same-value">
          <span className={field.khmerA ? "khmer" : ""}>{field.a}</span>
          <small>Identical in both records</small>
        </div>
      ) : readOnly ? (
        <>
          {(["a", "b"] as Source[]).map((source) => {
            const value = source === "a" ? field.a : field.b;
            const khmer = source === "a" ? field.khmerA : field.khmerB;
            return (
              <div key={source} className="review-choice" style={{ cursor: "default", opacity: 0.85 }}>
                <span className="review-choice-body">
                  <span className={`review-choice-value ${khmer ? "khmer" : ""}`}>{value}</span>
                  <small>
                    {field.id === "document" && source === "b"
                      ? "Saved record ID (kept automatically)"
                      : `From record ${source.toUpperCase()} (read-only)`}
                  </small>
                </span>
              </div>
            );
          })}
          <p className="review-row-hint">
            {field.id === "document"
              ? "The saved record keeps its external reference; no selection is required."
              : field.hint}
          </p>
        </>
      ) : (
        <>
          {(["a", "b"] as Source[]).map((source) => {
            const value = source === "a" ? field.a : field.b;
            const khmer = source === "a" ? field.khmerA : field.khmerB;
            const isSelected = selected === source;
            return (
              <label key={source} className={`review-choice ${isSelected ? "is-selected" : ""}`}>
                <input
                  type="radio"
                  name={field.id}
                  checked={isSelected}
                  onChange={() => onChoose(field.id, source)}
                />
                <span className="review-choice-body">
                  <span className={`review-choice-value ${khmer ? "khmer" : ""}`}>{value}</span>
                  <small>{isSelected ? "Keep this value" : `From record ${source.toUpperCase()}`}</small>
                </span>
                {isSelected && <Check size={16} strokeWidth={2.5} className="review-choice-check" />}
              </label>
            );
          })}
          {field.hint && (
            <p className="review-row-hint">
              {needsChoice ? <strong>Choose one · </strong> : null}
              {field.hint}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function RecordHeading({
  tag,
  name,
  meta,
  khmer,
}: {
  tag: string;
  name: string;
  meta: string;
  khmer?: boolean;
}) {
  return (
    <div className="review-record-heading">
      <div className="review-record-text">
        <span className="review-record-tag">Record {tag}</span>
        <strong className={khmer ? "khmer" : ""}>{name}</strong>
        <small>{meta}</small>
      </div>
    </div>
  );
}
