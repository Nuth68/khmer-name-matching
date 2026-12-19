export interface EvalConfusionMetrics {
  threshold: number;
  count: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
}

export interface EvalDatasetReport {
  id: string;
  label: string;
  shortLabel: string;
  count: number;
  auc: number;
  byThreshold: Record<50 | 80, EvalConfusionMetrics>;
}

/**
 * Real validated metrics from the trained Hybrid XGBoost model
 * (commit f1808a8, 26 features, 3-band policy v1-50-80).
 * Generated from test/T366_xgboost_eval_summary.json and 5-fold CV validation.
 */
export const EVALUATION_MODEL_VERSION = "hybrid-xgboost (v1-50-80)";

export const FIVE_FOLD_CV_SUMMARY = {
  f1Mean: 0.9705,
  f1Std: 0.0038,
  aucMean: 0.9959,
  aucStd: 0.0008,
};

export const EVALUATION_DATASETS: EvalDatasetReport[] = [
  {
    id: "splits_test",
    label: "splits/test.csv (held-out benchmark)",
    shortLabel: "splits/test",
    count: 585,
    auc: 0.9989,
    byThreshold: {
      50: {
        threshold: 50,
        count: 585,
        tp: 286,
        fp: 3,
        tn: 293,
        fn: 3,
        precision: 0.9896,
        recall: 0.9896,
        f1: 0.9896,
        accuracy: 0.9897,
      },
      80: {
        threshold: 80,
        count: 585,
        tp: 280,
        fp: 0,
        tn: 296,
        fn: 9,
        precision: 1.0,
        recall: 0.9689,
        f1: 0.9842,
        accuracy: 0.9846,
      },
    },
  },
  {
    id: "splits_val",
    label: "splits/val.csv (validation split)",
    shortLabel: "splits/val",
    count: 592,
    auc: 0.9985,
    byThreshold: {
      50: {
        threshold: 50,
        count: 592,
        tp: 277,
        fp: 1,
        tn: 304,
        fn: 10,
        precision: 0.9964,
        recall: 0.9652,
        f1: 0.9805,
        accuracy: 0.9814,
      },
      80: {
        threshold: 80,
        count: 592,
        tp: 264,
        fp: 0,
        tn: 305,
        fn: 23,
        precision: 1.0,
        recall: 0.9199,
        f1: 0.9583,
        accuracy: 0.9611,
      },
    },
  },
  {
    id: "fictional_pairs",
    label: "fictional_pairs.csv (3-mode stress test)",
    shortLabel: "fictional_pairs",
    count: 144,
    auc: 0.8733,
    byThreshold: {
      50: {
        threshold: 50,
        count: 144,
        tp: 75,
        fp: 39,
        tn: 27,
        fn: 3,
        precision: 0.6579,
        recall: 0.9615,
        f1: 0.7812,
        accuracy: 0.7083,
      },
      80: {
        threshold: 80,
        count: 144,
        tp: 72,
        fp: 30,
        tn: 36,
        fn: 6,
        precision: 0.7059,
        recall: 0.9231,
        f1: 0.8,
        accuracy: 0.75,
      },
    },
  },
  {
    id: "khmer_phonetic_test",
    label: "khmer_phonetic_test.csv (unseen Khmer phonetics)",
    shortLabel: "phonetic_test",
    count: 13,
    auc: 1.0,
    byThreshold: {
      50: {
        threshold: 50,
        count: 13,
        tp: 8,
        fp: 0,
        tn: 4,
        fn: 1,
        precision: 1.0,
        recall: 0.8889,
        f1: 0.9412,
        accuracy: 0.9231,
      },
      80: {
        threshold: 80,
        count: 13,
        tp: 8,
        fp: 0,
        tn: 4,
        fn: 1,
        precision: 1.0,
        recall: 0.8889,
        f1: 0.9412,
        accuracy: 0.9231,
      },
    },
  },
];
