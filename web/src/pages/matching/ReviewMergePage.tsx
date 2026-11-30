import { useState } from "react";
import type { ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  CircleHelp,
  FileText,
  MapPin,
  Merge,
  Phone,
  ShieldCheck,
  UserCheck,
  UserRound,
  UserX,
} from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import type { DuplicateCase } from "./DuplicateDetectionPage";

type Source = "a" | "b";
type FieldStatus = "same" | "variant" | "conflict";
type ReviewDecision = "same" | "different" | "unsure" | null;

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
  onCaseStatusChange: (status: DuplicateCase["status"]) => void;
};

const FIELD_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  name: UserRound,
  dob: Calendar,
  phone: Phone,
  province: MapPin,
  document: FileText,
};

const DECISION_LABEL = {
  same: "Same person",
  different: "Different people",
  unsure: "Unsure",
} as const;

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
  onCaseStatusChange,
}: ReviewMergePageProps) {
  if (!duplicateCase) {
    return <MissingCase caseId={requestedCaseId} onBack={onBack} />;
  }

  return (
    <CaseReview
      duplicateCase={duplicateCase}
      onBack={onBack}
      onCaseStatusChange={onCaseStatusChange}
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
  onBack,
  onCaseStatusChange,
}: {
  duplicateCase: DuplicateCase;
  onBack: () => void;
  onCaseStatusChange: (status: DuplicateCase["status"]) => void;
}) {
  const fields = buildFields(duplicateCase);
  const decisionFields = fields.filter((field) => field.status !== "same");
  const [decision, setDecision] = useState<ReviewDecision>(null);
  const [merged, setMerged] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [selections, setSelections] = useState<Record<string, Source | undefined>>(() =>
    Object.fromEntries(
      decisionFields.map((field) => [field.id, field.status === "variant" ? "a" : undefined]),
    ),
  );

  const pending = decisionFields.filter((field) => !selections[field.id]);
  const canMerge = decision === "same" && confirmed && pending.length === 0 && !merged;
  const signals = [
    { label: "Name similarity", ok: duplicateCase.score >= 85 },
    { label: "Date of birth", ok: valuesMatch(duplicateCase.dobA, duplicateCase.dobB) },
    { label: "Document ID", ok: valuesMatch(duplicateCase.docIdA, duplicateCase.docIdB) },
    { label: "Phone number", ok: valuesMatch(duplicateCase.phoneA, duplicateCase.phoneB) },
  ];

  const chooseValue = (field: string, source: Source) => {
    setSelections((current) => ({ ...current, [field]: source }));
    setMerged(false);
    setSubmitted(false);
  };

  const mergedValue = (field: ReviewField) => {
    if (field.status === "same") return { value: field.a, khmer: field.khmerA };
    const source = selections[field.id];
    if (!source) return null;
    return source === "a"
      ? { value: field.a, khmer: field.khmerA }
      : { value: field.b, khmer: field.khmerB };
  };

  const selectDecision = (nextDecision: Exclude<ReviewDecision, null>) => {
    setDecision(nextDecision);
    setMerged(false);
    setSubmitted(false);
    if (nextDecision !== "same") setConfirmed(false);
  };

  const handleMerge = () => {
    setMerged(true);
    onCaseStatusChange("Resolved");
  };

  const handleSaveDecision = () => {
    if (!decision || decision === "same") return;
    setSubmitted(true);
    onCaseStatusChange(decision === "unsure" ? "In review" : "Resolved");
  };

  const blockedReason =
    pending.length > 0
      ? `Choose a value for ${pending.map((field) => field.label.toLowerCase()).join(", ")}.`
      : !confirmed
        ? "Confirm that both records belong to the same person."
        : null;

  return (
    <div className="manual-review-page">
      <PageHeader
        title="Review duplicate pair"
        description="Review the evidence, make an identity decision, and resolve conflicts before merging."
      />

      {(merged || submitted) && (
        <div className="success-banner review-success" role="status">
          <CheckCircle2 size={19} />
          <div>
            <strong>
              {merged
                ? "Records merged successfully"
                : `Decision saved: ${decision ? DECISION_LABEL[decision] : "Review complete"}`}
            </strong>
            <span>
              {merged
                ? "The source records remain available in Identity History."
                : "This prototype keeps the decision for the current review session."}
            </span>
          </div>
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

        <aside className="review-decision-panel" aria-label="Match summary and decision">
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
            <span className="review-panel-label">Identity decision</span>
            <div className="review-decision-options" role="radiogroup" aria-label="Identity decision">
              <DecisionButton
                selected={decision === "same"}
                tone="same"
                icon={<UserCheck size={17} />}
                label="Same person"
                onClick={() => selectDecision("same")}
              />
              <DecisionButton
                selected={decision === "different"}
                tone="different"
                icon={<UserX size={17} />}
                label="Different people"
                onClick={() => selectDecision("different")}
              />
              <DecisionButton
                selected={decision === "unsure"}
                tone="unsure"
                icon={<CircleHelp size={17} />}
                label="Unsure"
                onClick={() => selectDecision("unsure")}
              />
            </div>
          </div>

          <div className="review-panel-section">
            <span className="review-panel-label">Resolved record preview</span>
            <dl className="review-preview">
              {fields.map((field) => {
                const result = mergedValue(field);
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
          </div>

          <div className="review-panel-section review-panel-actions">
            {decision === "same" ? (
              <>
                <label className="review-confirm-check">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => {
                      setConfirmed(event.target.checked);
                      setMerged(false);
                    }}
                  />
                  <span>I confirm these records belong to the same person.</span>
                </label>
                <Button
                  className="full-btn review-merge-button"
                  onClick={handleMerge}
                  disabled={!canMerge}
                >
                  <Merge size={16} /> Merge records
                </Button>
                {blockedReason && !merged && <p className="review-blocked">{blockedReason}</p>}
              </>
            ) : decision ? (
              <Button className="full-btn" onClick={handleSaveDecision}>
                <Check size={16} /> Save “{DECISION_LABEL[decision]}” decision
              </Button>
            ) : (
              <p className="review-blocked">Choose an identity decision to continue.</p>
            )}
            <p className="review-preserve-note">
              <ShieldCheck size={16} />
              <span>Both source records are kept in the audit history.</span>
            </p>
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

function DecisionButton({
  selected,
  tone,
  icon,
  label,
  onClick,
}: {
  selected: boolean;
  tone: "same" | "different" | "unsure";
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={selected ? `is-selected is-${tone}` : ""}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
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
