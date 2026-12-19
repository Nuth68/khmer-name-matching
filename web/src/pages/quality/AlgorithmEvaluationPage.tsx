import { useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  Clock3,
  Database,
  Gauge,
  Target,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  EVALUATION_DATASETS,
  EVALUATION_MODEL_VERSION,
  FIVE_FOLD_CV_SUMMARY,
} from "../../data/evaluationMetrics";

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;

export default function AlgorithmEvaluationPage() {
  const [selectedId, setSelectedId] = useState(EVALUATION_DATASETS[0].id);
  const [datasetOpen, setDatasetOpen] = useState(false);
  const [threshold, setThreshold] = useState<50 | 80>(50);

  const selectedDataset = useMemo(
    () => EVALUATION_DATASETS.find((d) => d.id === selectedId) ?? EVALUATION_DATASETS[0],
    [selectedId],
  );

  const current = selectedDataset.byThreshold[threshold];

  const comparisonData = useMemo(
    () =>
      EVALUATION_DATASETS.map((ds) => ({
        name: ds.shortLabel,
        precision: Number((ds.byThreshold[threshold].precision * 100).toFixed(1)),
        recall: Number((ds.byThreshold[threshold].recall * 100).toFixed(1)),
      })),
    [threshold],
  );

  const metrics = [
    {
      label: "Precision",
      value: pct(current.precision),
      note: `${current.tp} TP / ${current.tp + current.fp} predicted`,
      icon: Target,
    },
    {
      label: "Recall",
      value: pct(current.recall),
      note: `${current.tp} TP / ${current.tp + current.fn} actual`,
      icon: Activity,
    },
    {
      label: "F1 score",
      value: pct(current.f1),
      note: `Accuracy ${pct(current.accuracy)}`,
      icon: Gauge,
    },
    {
      label: "ROC-AUC",
      value: selectedDataset.auc.toFixed(4),
      note: `5-fold CV F1 ${(FIVE_FOLD_CV_SUMMARY.f1Mean * 100).toFixed(1)}%`,
      icon: Clock3,
    },
  ];

  return (
    <div className="ae-page">
      <header className="ae-header">
        <div>
          <h1>Algorithm Evaluation</h1>
          <p>
            Validated metrics for <strong>{EVALUATION_MODEL_VERSION}</strong> on labelled datasets
          </p>
        </div>
      </header>

      <section className="ae-card ae-setup-card">
        <div className="ae-card-heading">
          <div>
            <h2>Evaluation setup</h2>
            <p>Select a held-out dataset and threshold band from policy v1-50-80</p>
          </div>
        </div>

        <div className="ae-controls-grid">
          <div className="ae-field ae-dataset-field">
            <label>Dataset</label>
            <button
              type="button"
              className={`ae-select-trigger ${datasetOpen ? "is-open" : ""}`}
              onClick={() => setDatasetOpen((open) => !open)}
              aria-haspopup="listbox"
              aria-expanded={datasetOpen}
            >
              <span>
                <Database size={16} />
                {selectedDataset.label}
              </span>
              <ChevronDown size={16} />
            </button>
            {datasetOpen && (
              <div className="ae-dataset-menu" role="listbox" aria-label="Evaluation dataset">
                {EVALUATION_DATASETS.map((item) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedDataset.id === item.id}
                    className={selectedDataset.id === item.id ? "is-selected" : ""}
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setDatasetOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ae-field">
            <div className="ae-field-label-row">
              <label htmlFor="evaluation-threshold">Decision threshold</label>
              <strong>{threshold}%</strong>
            </div>
            <div className="ae-threshold-control" style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className={`ae-button ${threshold === 50 ? "is-primary" : "is-secondary"}`}
                onClick={() => setThreshold(50)}
              >
                50% (review+)
              </button>
              <button
                type="button"
                className={`ae-button ${threshold === 80 ? "is-primary" : "is-secondary"}`}
                onClick={() => setThreshold(80)}
              >
                80% (likely match)
              </button>
            </div>
          </div>

          <div className="ae-field">
            <label>Test records</label>
            <div className="ae-record-count">
              <Database size={16} />
              <span>
                <strong>{current.count.toLocaleString()}</strong>
                <small>evaluated pairs</small>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="ae-metrics" aria-label="Evaluation summary">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article className="ae-card ae-metric-card" key={metric.label}>
              <div>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
                <small>{metric.note}</small>
              </div>
              <span className="ae-metric-icon" aria-hidden="true">
                <Icon size={19} />
              </span>
            </article>
          );
        })}
      </section>

      <div className="ae-results-grid">
        <section className="ae-card ae-chart-card">
          <div className="ae-card-heading">
            <div>
              <h2>Dataset comparison</h2>
              <p>Precision and recall across evaluated splits at {threshold}%</p>
            </div>
            <div className="ae-chart-legend" aria-label="Chart legend">
              <span>
                <i className="is-precision" /> Precision
              </span>
              <span>
                <i className="is-recall" /> Recall
              </span>
            </div>
          </div>
          <div className="ae-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 14, right: 4, left: -18, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 10 }}
                />
                <YAxis
                  domain={[50, 100]}
                  ticks={[50, 60, 70, 80, 90, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 10 }}
                  tickFormatter={(value) => `${value}%`}
                />
                <Tooltip
                  formatter={(value) => [`${value}%`]}
                  cursor={{ fill: "var(--surface-subtle)" }}
                  contentStyle={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    background: "var(--surface)",
                    color: "var(--text)",
                    fontSize: 11,
                    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.1)",
                  }}
                />
                <Bar dataKey="precision" fill="var(--primary)" radius={[5, 5, 0, 0]} />
                <Bar dataKey="recall" fill="#9bd8c8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ae-card ae-matrix-card">
          <div className="ae-card-heading">
            <div>
              <h2>Confusion matrix</h2>
              <p>
                {selectedDataset.shortLabel} at a {threshold}% similarity threshold
              </p>
            </div>
          </div>
          <div className="ae-matrix">
            <span />
            <b>Predicted match</b>
            <b>Predicted no match</b>
            <b>Actual match</b>
            <div className="is-correct">
              <strong>{current.tp.toLocaleString()}</strong>
              <span>True positive</span>
            </div>
            <div className="is-error">
              <strong>{current.fn.toLocaleString()}</strong>
              <span>False negative</span>
            </div>
            <b>Actual no match</b>
            <div className="is-error">
              <strong>{current.fp.toLocaleString()}</strong>
              <span>False positive</span>
            </div>
            <div className="is-correct">
              <strong>{current.tn.toLocaleString()}</strong>
              <span>True negative</span>
            </div>
          </div>
          <div className="ae-matrix-note">
            <span>{current.count.toLocaleString()} evaluated pairs</span>
            <strong>{pct(current.f1)} overall F1 score</strong>
          </div>
        </section>
      </div>
    </div>
  );
}
