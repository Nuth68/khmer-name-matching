import { useState } from "react";
import { Copy, Languages } from "lucide-react";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader";
import "./RomanisationPage.css";

const romanisationExamples = [
  { khmer: "សុខ ដារ៉ា", latin: "Sok Dara" },
  { khmer: "សុខា", latin: "Sokha" },
  { khmer: "វណ្ណា", latin: "Vanna" },
];

function getComparisonKey(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export default function RomanisationPage() {
  const [source, setSource] = useState("");
  const [copied, setCopied] = useState(false);
  const [hasConverted, setHasConverted] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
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
        description="Enter a Khmer name and convert it to Latin characters."
      />
      <section className="card kr-simple-conversion">
        <label htmlFor="khmer-name-input">Khmer name</label>
        <input
          type="text"
          id="khmer-name-input"
          className="khmer kr-simple-input"
          aria-invalid={containsEnglish}
          aria-describedby={containsEnglish ? "khmer-name-error" : undefined}
          value={source}
          placeholder="បញ្ចូលឈ្មោះជាភាសាខ្មែរ"
          onChange={(event) => {
            setSource(event.target.value);
            setCopied(false);
            setHasConverted(false);
            setResultOpen(false);
          }}
        />
        <div className="kr-simple-input-footer">
          <div className="kr-submit-stack">
            <Button
              disabled={!source.trim()}
              onClick={() => {
                if (containsEnglish) return;
                setHasConverted(true);
                setResultOpen(true);
                setCopied(false);
              }}
            >
              <Languages size={16} /> Convert to Latin
            </Button>
          </div>
        </div>
        <span className="kr-character-count">
          {Array.from(source).length} characters · Unicode NFC
        </span>
        {containsEnglish && (
          <p id="khmer-name-error" className="kr-input-error" role="alert">
            Please enter the name using Khmer characters.
          </p>
        )}
        {hasConverted && (
          <div className="kr-result-dropdown">
            <button
              type="button"
              className="kr-result-dropdown-toggle"
              aria-expanded={resultOpen}
              onClick={() => setResultOpen((open) => !open)}
            >
              <span>Romanisation result</span>
              <span className="kr-dropdown-value">
                {selectedExample?.latin ?? "No reference match"}
              </span>
              <span aria-hidden="true">{resultOpen ? "−" : "+"}</span>
            </button>
            {resultOpen && (
              <div className="kr-result-dropdown-content">
                {selectedExample ? (
                  <>
                    <div>
                      <small>Suggested Latin spelling</small>
                      <strong>{selectedExample.latin}</strong>
                    </div>
                    <button type="button" onClick={copyResult}>
                      <Copy size={14} /> {copied ? "Copied" : "Copy result"}
                    </button>
                    <p>This is an illustrative reference spelling. Confirm it against the person’s recorded name.</p>
                  </>
                ) : (
                  <p>No reference spelling is available for this name.</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
