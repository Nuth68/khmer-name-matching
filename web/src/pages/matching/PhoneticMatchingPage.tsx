import { useState } from "react";
import { Activity, AlertCircle, CheckCircle2, Info, Zap } from "lucide-react";
import Button from "../../components/common/Button";
import Badge from "../../components/common/Badge";
import PageHeader from "../../components/common/PageHeader";
import { compareNames } from "@/utils/nameSimilarity";
import type { NameSimilarityResult } from "@/utils/nameSimilarity";

export default function PhoneticMatchingPage() {
  const [nameA, setNameA] = useState("មុនី រម្យ");
  const [nameB, setNameB] = useState("មុនី រុំ");
  const [result, setResult] = useState<NameSimilarityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCompare() {
    setError(null);
    setLoading(true);
    try {
      const data = await compareNames(nameA, nameB);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Failed to compare names.");
    } finally {
      setLoading(false);
    }
  }

  const badgeTone =
    result?.confidenceLevel === "high"
      ? "success"
      : result?.confidenceLevel === "medium"
        ? "blue"
        : "neutral";

  const bandLabel =
    result?.confidenceLevel === "high"
      ? "Likely match (>= 80)"
      : result?.confidenceLevel === "medium"
        ? "Review (50-79)"
        : result?.confidenceLevel === "low"
          ? "No match (< 50)"
          : "Unavailable";

  return (
    <>
      <PageHeader
        title="Phonetic Matching"
        description="Compare Khmer and Latin names using the live NLP + XGBoost API"
      >
        <Button onClick={handleCompare} disabled={loading}>
          <Zap size={16} /> {loading ? "Comparing..." : "Compare"}
        </Button>
      </PageHeader>
      <section className="card phonetic-workspace">
        <div className="phonetic-inputs">
          <label>
            <span>
              NAME A <Badge tone="blue">Khmer / Latin</Badge>
            </span>
            <input
              className="khmer"
              value={nameA}
              onChange={(event) => setNameA(event.target.value)}
            />
          </label>
          <div className="phonetic-connector">
            <Activity size={20} />
          </div>
          <label>
            <span>
              NAME B <Badge>Khmer / Latin</Badge>
            </span>
            <input value={nameB} onChange={(event) => setNameB(event.target.value)} />
          </label>
        </div>

        {error && (
          <div className="note-row" style={{ marginTop: 16 }}>
            <AlertCircle size={17} />
            <div>
              <strong>Comparison failed</strong>
              <span>{error}</span>
            </div>
          </div>
        )}

        {result && (
          <div className="phonetic-result">
            <div>
              <span>SIMILARITY SCORE</span>
              <strong>{result.score !== null ? `${result.score}%` : "N/A"}</strong>
              <Badge tone={badgeTone}>{bandLabel}</Badge>
            </div>
            <div>
              <span>METHOD</span>
              <strong>{result.method}</strong>
              <small>{result.comparisonType}</small>
            </div>
          </div>
        )}
      </section>

      {result && (
        <div className="tool-detail-grid">
          <section className="card tool-detail-card">
            <h2>Comparison details</h2>
            <div className="note-row">
              <Info size={17} />
              <div>
                <strong>Edit distance</strong>
                <span>
                  {result.distance !== null && result.maxLength !== null
                    ? `${result.distance} edit(s) over ${result.maxLength} characters`
                    : "Not available"}
                </span>
              </div>
            </div>
            {result.matchedVariant && (
              <div className="note-row">
                <CheckCircle2 size={17} />
                <div>
                  <strong>Matched variant</strong>
                  <span>
                    {result.matchedVariant} ({result.variantType ?? "variant"})
                  </span>
                </div>
              </div>
            )}
          </section>
          <section className="card tool-detail-card">
            <h2>Explanation</h2>
            <div className="note-row">
              <CheckCircle2 size={17} />
              <div>
                <strong>{bandLabel}</strong>
                <span>{result.explanation}</span>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
