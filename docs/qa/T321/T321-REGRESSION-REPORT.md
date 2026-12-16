# T321 Regression Report

Verified against commit `c9a237cd74d9b6eae9f3ab349089a49bf90d6059`.

| Historical area | Current evidence | Status |
|---|---|---|
| Missing authentication/authorization | Phase 05 blocked permission workflow; Phase 06 hardcoded role evidence | Still open |
| Frontend mock records | Phase 06 records/search evidence | Still open |
| Backend-to-NLP endpoint mismatch | Phase 05 route definitions | Still open |
| Incorrect upstream error mapping | Phase 05 comparison returned validation/400 for missing upstream route | Still open |
| Intelligent search | Phase 05 blocked workflow | Still open |
| Integrated CRUD | Phase 05 blocked write workflows | Still open |
| Duplicate workflow | Phase 05/06 backend and persistence evidence | Still open |
| Null versus zero | 24/25 local and 24/25 Docker; one shared failure | Still open; contract review |
| Strict frontend TypeScript | TS2322 remains | Still open |
| Backend development advisories | 7 vulnerabilities: 4 low, 1 moderate, 2 high; chains include minimatch, tmp and undici; production audit clean | Open; no forced upgrade |
| Runtime health | External Phase 05/06 health and browser smoke passed | Verified for tested run only |
| Reverse-proxy recovery after restart | Not explicitly retested in final Phase 05–06 execution | Untested; targeted regression required |

The original duplicate-navigation timeout is superseded by the locator-corrected
PASS and is retained as historical evidence, not a current product defect.
Successful comparison error handling is not successful matching, and unchanged
database counts are not proof of write persistence.
