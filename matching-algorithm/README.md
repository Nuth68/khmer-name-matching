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

The response ranks candidates by `score` (highest first). Each candidate includes
spelling, known-variant, and phonetic evidence. The overall `score` comes from
the same hybrid dictionary + XGBoost/Levenshtein comparison engine used by
`POST /api/compare`. Known dictionary spellings are also retained for spelling
and variant evidence. `matchedBy` is `spelling` for an exact reference spelling,
`variant` for an exact known variant, and `similarity` otherwise. Decisions use
the
existing thresholds: below 50 is `no_match`, 50–79 is `review`, and 80 or above
is `likely_match`. Ties retain input order, and `bestMatch` is the first
highest-scoring candidate or `null` when no score is available. Similarity is
review evidence, not proof of identity.

Example response:

```json
{
  "name": "សុខ ដារ៉ា",
  "results": [
    {
      "candidate": "Sok Dara",
      "spelling": 100,
      "variant": 89,
      "phonetic": 100,
      "score": 100,
      "matchedBy": "spelling",
      "decision": "likely_match"
    },
    {
      "candidate": "Sokh Dara",
      "spelling": 89,
      "variant": 100,
      "phonetic": 100,
      "score": 100,
      "matchedBy": "variant",
      "decision": "likely_match"
    },
    {
      "candidate": "Sok Sara",
      "spelling": 88,
      "variant": 78,
      "phonetic": 88,
      "score": 88,
      "matchedBy": "similarity",
      "decision": "likely_match"
    }
  ],
  "bestMatch": "Sok Dara"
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
