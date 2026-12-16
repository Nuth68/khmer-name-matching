# T321 Functional Test Results

| Area | Result | Evidence / finding |
|---|---|---|
| Dataset/schema/split integrity | PASS | `data/validate_dataset.py`: all splits and samples passed; 0 duplicates and 0 leakage |
| Name algorithm unit tests | FAIL | 8 tests ran; 3 failures and 1 import error in the current Python environment |
| Model/baseline evaluation | PASS with limitations | 741 evaluations completed at thresholds 70/80/85/90 |
| Identity CRUD | FAIL / absent | Only `GET /api/v1/identities` is implemented |
| Intelligent search | FAIL / absent | No search route or query implementation found |
| Duplicate detection/review | FAIL / absent | No NestJS duplicate controller; UI data is fixture-backed |
| Permissions/privacy | FAIL / absent | README documents no authentication/RBAC; no auth guard/module found |
| CSV integration | BLOCKED | Client helper exists, but backend import endpoint is absent |
| Runtime integration | BLOCKED | Node/npm unavailable; Docker daemon access denied |

The existing algorithm failures are: unavailable XGBoost result for expected
hybrid cases, swapped-name score below 80, and missing FastAPI dependency for
`test_api_server`. These were not altered or suppressed.
