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
}

type ReviewMergePageProps = {
  duplicateCase: DuplicateCase | null;
  requestedCaseId: string;
  onBack: () => void;
  onConfirmMatch: () => void;
};

const FIELD_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  name: UserRound,
  dob: Calendar,
  phone: Phone,
  province: MapPin,
  document: FileText,
};

function valuesMatch(first: string, second: string): boolean {
  return first.trim().toLocaleLowerCase() === second.trim().toLocaleLowerCase();
}

function buildFields(duplicateCase: DuplicateCase): ReviewField[] {
  const namesMatch =
    valuesMatch(duplicateCase.aKhmer, duplicateCase.bKhmer) &&
    valuesMatch(duplicateCase.aLatin, duplicateCase.bLatin);

  return [
    {
      id: "name",
      label: "Full name",
      a: `${duplicateCase.aKhmer} · ${duplicateCase.aLatin}`,
      b: `${duplicateCase.bKhmer} · ${duplicateCase.bLatin}`,
      status: namesMatch ? "same" : "variant",
      hint: namesMatch ? undefined : "The spelling differs between the two records",
      khmerA: true,
      khmerB: true,
    },
    {
      id: "dob",
      label: "Date of birth",
      a: duplicateCase.dobA,
      b: duplicateCase.dobB,
      status: valuesMatch(duplicateCase.dobA, duplicateCase.dobB) ? "same" : "conflict",
      hint: "The dates of birth do not match",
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
}: ReviewMergePageProps) {
  if (!duplicateCase) {
    return <MissingCase caseId={requestedCaseId} onBack={onBack} />;
  }

  return <CaseReview duplicateCase={duplicateCase} onConfirmMatch={onConfirmMatch} />;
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

function CaseReview({ duplicateCase, onConfirmMatch }: {
  duplicateCase: DuplicateCase;
  onConfirmMatch: () => void;
}) {
  const fields = buildFields(duplicateCase);
  const selectableFields = fields.filter((field) => field.status !== "same");
  const [selections, setSelections] = useState<Record<string, Source | undefined>>(() =>
    Object.fromEntries(
      selectableFields.map((field) => [field.id, field.status === "variant" ? "a" : undefined]),
    ),
  );
  const isResolved = duplicateCase.status === "Resolved";
  const hasUnresolvedFields = selectableFields.some((field) => !selections[field.id]);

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
        title="Review duplicate pair"
        description="Review the evidence and compare conflicting record details."
      />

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
            {fields.map((field) => (
              <ReviewFieldRow
                key={field.id}
                field={field}
                selected={selections[field.id]}
                onChoose={chooseValue}
              />
            ))}
          </div>
        </section>

        <aside className="review-summary-panel" aria-label="Match summary and selected values">
          <div className="review-panel-section">
            <span className="review-panel-label">Match confidence</span>
            <div className="review-score-line">
              <div className="review-score" aria-label={`${duplicateCase.score} percent match confidence`}>
                {duplicateCase.score}<span>%</span>
              </div>
              <span className="review-score-badge">
                {duplicateCase.score >= 90 ? "High" : duplicateCase.score >= 80 ? "Moderate" : "Low"}
              </span>
            </div>
            <div className="review-meter" aria-hidden="true">
              <span style={{ width: `${duplicateCase.score}%` }} />
            </div>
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
}: {
  field: ReviewField;
  selected?: Source;
  onChoose: (field: string, source: Source) => void;
}) {
  const needsChoice = field.status !== "same" && !selected;
  const FieldIcon = FIELD_ICONS[field.id];
  return (
    <div
      className={`review-grid review-row is-${field.status} ${needsChoice ? "needs-choice" : ""}`}
      role={field.status === "same" ? undefined : "radiogroup"}
      aria-label={field.status === "same" ? undefined : `Choose ${field.label}`}
    >
      <div className="review-field-meta">
        {FieldIcon && (
          <div className="review-field-icon-circle">
            <FieldIcon size={20} />
          </div>
        )}
        <strong>{field.label}</strong>
        {field.status === "conflict" && (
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
