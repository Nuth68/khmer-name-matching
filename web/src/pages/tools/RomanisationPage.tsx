import { useState } from "react";
import { Copy, Languages } from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import { khmerRomanisationDictionary } from "../../data/khmerRomanisationDictionary";
import "./RomanisationPage.css";

const romanisationExamples = khmerRomanisationDictionary.flatMap((entry) => {
  const reference = entry.variants.find((variant) => variant.kind === "mock-reference");
  return reference ? [{ id: entry.id, khmer: entry.khmer, latin: reference.latin }] : [];
});

function getComparisonKey(value: string) {
  return value
    .normalize("NFC")
    .replace(/[\u200B\uFEFF]/gu, "")
    .trim()
    .replace(/\s+/gu, " ");
}

export default function RomanisationPage() {
  const [source, setSource] = useState("សុខ ដារ៉ា");
  const [copied, setCopied] = useState(false);
  const [hasConverted, setHasConverted] = useState(false);
  const containsEnglish = /[A-Za-z]/u.test(source);
  const selectedExample = romanisationExamples.find(
    (example) => getComparisonKey(example.khmer) === getComparisonKey(source),
  );

  async function copyResult() {
    if (!selectedExample) return;
    try {
      await navigator.clipboard.writeText(selectedExample.latin);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Khmer Romanisation"
        description="Convert Khmer text to Latin script."
      />
      <section className={`card kr-simple-conversion${hasConverted ? " has-result" : ""}`}>
        <div className="kr-form-heading">
          <div>
            <h2>Convert a Khmer name</h2>
          </div>
        </div>
        <div className="kr-input-group">
          <label htmlFor="khmer-name-input">Khmer name</label>
          <input
            type="text"
            id="khmer-name-input"
            className="khmer kr-simple-input"
            aria-invalid={containsEnglish}
            aria-describedby={containsEnglish ? "khmer-name-error" : undefined}
            value={source}
            placeholder="Enter a name in Khmer"
            onChange={(event) => {
              setSource(event.target.value);
              setCopied(false);
              setHasConverted(false);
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
              disabled={!source.trim() || containsEnglish}
              onClick={() => {
                if (containsEnglish) return;
                setHasConverted(true);
                setCopied(false);
              }}
            >
              <Languages size={16} /> Convert to Latin
            </Button>
          </div>
        </div>
        {hasConverted && (
          <div className="kr-result-block">
            <h3 className="kr-result-title">Romanisation result</h3>
            <section className="kr-result-dropdown" aria-label="Romanisation result">
              <div className="kr-result-dropdown-content">
                {selectedExample ? (
                  <>
                    <div className="kr-result-output">
                      <strong>{selectedExample.latin}</strong>
                    </div>
                    <button className="kr-copy-result" type="button" onClick={copyResult}>
                      <Copy size={14} /> {copied ? "Copied" : "Copy result"}
                    </button>
                  </>
                ) : (
                  <p className="kr-result-note">No reference spelling is available for this name.</p>
                )}
              </div>
            </section>
          </div>
        )}
      </section>
    </>
  );
}
