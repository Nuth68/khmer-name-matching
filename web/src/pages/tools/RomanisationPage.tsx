import { useState } from "react";
import { Copy, Languages } from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import "./RomanisationPage.css";

interface RomanizeApiResult {
  romanizedNames: string[];
  method: "dictionary" | "rule-based";
  note: string;
}

export default function RomanisationPage() {
  const [source, setSource] = useState("សុខ ដារ៉ា");
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RomanizeApiResult | null>(null);

  const containsEnglish = /[A-Za-z]/u.test(source);
  const primaryLatin = result?.romanizedNames[0] ?? "";

  async function handleConvert() {
    const trimmed = source.trim();
    if (!trimmed || containsEnglish) return;
    setIsLoading(true);
    setError(null);
    setCopied(false);
    setResult(null);

    try {
      const response = await fetch("/api/v1/names/romanize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ khmerName: trimmed }),
      });
      const body = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: RomanizeApiResult;
        error?: { message?: string };
        message?: string;
      } | null;

      if (!response.ok || !body?.data) {
        setError(
          body?.error?.message ??
            body?.message ??
            `Romanisation failed (${response.status}).`,
        );
        return;
      }

      setResult(body.data);
    } catch {
      setError("Unable to reach the romanisation API.");
    } finally {
      setIsLoading(false);
    }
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
        title="Khmer Romanisation"
        description="Convert Khmer text to Latin script using the live NLP API."
      />
      <section className={`card kr-simple-conversion${result || error ? " has-result" : ""}`}>
        <div className="kr-form-heading">
          <div>
            <h2>Convert a Khmer name</h2>
          </div>
        </div>
        <div className="kr-input-group">
          <input
            type="text"
            id="khmer-name-input"
            className="khmer kr-simple-input"
            aria-label="Khmer name"
            aria-invalid={containsEnglish}
            aria-describedby={containsEnglish ? "khmer-name-error" : undefined}
            value={source}
            placeholder="Enter a name in Khmer"
            onChange={(event) => {
              setSource(event.target.value);
              setCopied(false);
              setError(null);
              setResult(null);
            }}
          />
          {containsEnglish && (
            <p id="khmer-name-error" className="kr-input-error" role="alert">
              Please enter the name using Khmer characters.
            </p>
          )}
        </div>
        <div className="kr-simple-input-footer">
          <div className="kr-submit-stack">
            <Button
              disabled={!source.trim() || containsEnglish || isLoading}
              onClick={handleConvert}
            >
              <Languages size={16} /> {isLoading ? "Converting..." : "Convert to Latin"}
            </Button>
          </div>
        </div>
        {(result || error) && (
          <div className="kr-result-block">
            <h3 className="kr-result-title">Romanisation result</h3>
            <section className="kr-result-dropdown" aria-label="Romanisation result">
              <div className="kr-result-dropdown-content">
                {error ? (
                  <p className="kr-result-note">{error}</p>
                ) : result && primaryLatin ? (
                  <>
                    <div className="kr-result-output">
                      <strong>{primaryLatin}</strong>
                      {result.romanizedNames.length > 1 && (
                        <p className="kr-result-note" style={{ marginTop: 6 }}>
                          Other variants: {result.romanizedNames.slice(1).join(", ")}
                        </p>
                      )}
                      <p className="kr-result-note" style={{ marginTop: 6 }}>
                        Method: {result.method} — {result.note}
                      </p>
                    </div>
                    <button className="kr-copy-result" type="button" onClick={copyResult}>
                      <Copy size={14} /> {copied ? "Copied" : "Copy result"}
                    </button>
                  </>
                ) : (
                  <p className="kr-result-note">No romanisation result returned.</p>
                )}
              </div>
            </section>
          </div>
        )}
      </section>
    </>
  );
}
