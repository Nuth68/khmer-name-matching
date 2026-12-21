# Matching Algorithm / Name Similarity API

FastAPI service for Khmer name comparison and Khmer-to-Latin romanization. It reuses `name_similarity.py` and exposes the concise standalone endpoints `POST /api/compare` and `POST /api/romanize`.

## Setup

From `matching-algorithm/`:

```bash
python3 -m venv --without-pip .venv   # or: python3 -m venv .venv
curl -sS https://bootstrap.pypa.io/get-pip.py -o /tmp/get-pip.py && .venv/bin/python /tmp/get-pip.py  # only if venv has no pip
.venv/bin/python -m pip install -r requirements.txt
```

## Run

```bash
cd matching-algorithm
.venv/bin/python -m uvicorn api_server:app --host 127.0.0.1 --port 8000
# or
.venv/bin/python api_server.py --host 127.0.0.1 --port 8000
```

Health check: `http://127.0.0.1:8000/api/health`

## API

### `POST /api/romanize`

Returns an approximate, lowercase Latin romanization for a Khmer name:

```json
{ "khmerName": "សុខ ដារ៉ា" }
```

The response includes `romanizedNames` (an ordered list of spelling suggestions), `method`, and a note. For example, `សុខ ដារ៉ា` returns `Sok Dara`, `Sokh Dara`, and `Sok Darra`. The suggestions are not authoritative; verify them against a trusted record.

### `POST /api/duplicates/check`

Compare one name against up to 50 candidate names:

```json
{
  "name": "សុខ ដារ៉ា",
  "candidates": ["Sokh Dara", "Sok Dara"]
}
```

The response returns a comparison score and evidence for each candidate, in input order. It does not label names as duplicates: no duplicate threshold has been approved, and similarity alone does not establish identity.

Example response:

```json
{
  "name": "សុខ ដារ៉ា",
  "results": [
    {
      "candidateName": "Sok Dara",
      "comparison": {
        "score": 100,
        "explanation": "Best dictionary match: \"Sok Dara\" (mock-reference). Levenshtein distance is 0 edit(s) over 8 Unicode code points; similarity is 100%. Verify this candidate against a trusted record. Similarity alone does not establish identity.",
        "distance": 0,
        "maxLength": 8,
        "method": "dictionary-assisted",
        "matchedVariant": "Sok Dara",
        "variantType": "mock-reference",
        "dictionaryEntry": "សុខ ដារ៉ា"
      }
    }
  ],
  "decision": "not-performed",
  "note": "Similarity scores are review evidence only. No duplicate threshold or duplicate/not-duplicate decision is applied."
}
```

### `POST /api/compare`

Request:

```json
{ "firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara" }
```

Both names must be non-empty strings of at most 150 characters. Invalid requests return HTTP 422; request bodies larger than 16 KiB return HTTP 413.

Response fields: `score`, `explanation`, `distance`, `maxLength`, `method`, `matchedVariant`, `variantType`, `dictionaryEntry`. `dictionaryEntry` is the matched Khmer dictionary name or `null`. When cross-script matching is unavailable, `score`, `distance`, `maxLength`, `matchedVariant`, `variantType`, and `dictionaryEntry` are `null`, and `method` is `unavailable`.

This is a baseline character-level similarity signal for review only. It does not establish identity.

## Tests

```bash
cd matching-algorithm
.venv/bin/python -m unittest discover -s . -p "test_*.py" -v
```

## Notes

- `name_similarity.py` contains the comparison logic and dictionary-assisted Khmer-Latin matching.
- The internal contract is documented in `docs/api/openapi-internal-nlp.yaml`.
## Multilingual import column detection

The internal `POST /api/import/columns` route runs dense embeddings with the pinned BGE-M3 model. It loads the model and its reference embeddings on the first request. In Docker Compose, the downloaded weights are cached in the `column-model-cache` volume. Warm the cache before opening the import page on a new deployment.

```sh
docker compose run --rm nlp python -c 'from column_detection import get_column_detector; get_column_detector()'
```

For an offline host, seed that cache in advance and set `HF_HUB_OFFLINE=1`, or set `COLUMN_MODEL_PATH` to a local copy of the pinned model. If the model is unavailable, admins can still map columns manually.

Run the evaluation with the fictional, separate validation and test splits in `evaluation/`. Substitute labeled files with the same JSON structure for organization-specific evaluation. A `null` field marks an ambiguous column that should be reviewed. The report separates name precision, recall and F1 from specific field accuracy. It also reports automatic mapping coverage, the rate of incorrect automatic mappings among accepted proposals, and warm batched inference latency. Scores and margins are tuned on the validation split and measured on the held-out test split.

```sh
python evaluate_columns.py --calibration-out evaluation/column_calibration.json
```

The engine uses a matching bundled calibration when available. Set `COLUMN_CALIBRATION_PATH` to use a deployment-specific report. Fields without a validation threshold require review. The application never displays a cosine similarity as a correctness probability.
