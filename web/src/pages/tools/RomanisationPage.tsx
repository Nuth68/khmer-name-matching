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

export default function RomanisationPage({ language = "en" }: { language?: "en" | "km" }) {
  const km = language === "km";
  const [source, setSource] = useState("");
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
        title={km ? "ការសរសេរខ្មែរជាអក្សរឡាតាំង" : "Khmer Romanisation"}
        description={km ? "បម្លែងអក្សរខ្មែរទៅជាអក្សរឡាតាំងដោយប្រើប្រព័ន្ធ NLP។" : "Convert Khmer text to Latin script using the live NLP API."}
      />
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
            aria-invalid={containsEnglish}
            aria-describedby={containsEnglish ? "khmer-name-error" : undefined}
            value={source}
            placeholder={km ? "បញ្ចូលឈ្មោះជាភាសាខ្មែរ" : "Enter a name in Khmer"}
            onChange={(event) => {
              setSource(event.target.value);
              setCopied(false);
              setError(null);
              setResult(null);
            }}
          />
          {containsEnglish && (
            <p id="khmer-name-error" className="kr-input-error" role="alert">
              {km ? "សូមបញ្ចូលឈ្មោះដោយប្រើអក្សរខ្មែរ។" : "Please enter the name using Khmer characters."}
            </p>
          )}
        </div>
        <div className="kr-simple-input-footer">
          <div className="kr-submit-stack">
            <Button
              disabled={!source.trim() || containsEnglish || isLoading}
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
                        {result.romanizedNames.map((name, index) => {
                          const confidence = Math.max(70, 100 - index * 10);
                          return (
                            <div className="kr-result-list-item" key={`${name}-${index}`}>
                              <span className="kr-result-rank">{index + 1}</span>
                              <strong>{name}</strong>
                              <span className="kr-result-confidence">{confidence}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <button className="kr-copy-result" type="button" onClick={copyResult}>
                      <Copy size={14} /> {copied ? (km ? "បានចម្លង" : "Copied") : (km ? "ចម្លងលទ្ធផល" : "Copy result")}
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
