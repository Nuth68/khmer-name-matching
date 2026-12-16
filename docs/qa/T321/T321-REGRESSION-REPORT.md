# T321 Historical Regression Report

| Historical finding | Current result |
|---|---|
| Missing authentication/authorization | Still reproducible by static inspection; open T321-D01 |
| Frontend identity screens use mock data | Still reproducible; open T321-D04 |
| Backend-to-NLP endpoint mismatch | Still present; open T321-D02 |
| Incorrect upstream error handling | Unit coverage exists, but runtime verification blocked; REVIEW |
| Intelligent search failures | Not implemented; open T321-D03 |
| Missing integrated CRUD | Still present; open T321-D03 |
| Incomplete duplicate workflow | Still present; open T321-D03/D04 |
| Unavailable score represented as zero | Baseline output preserves null/unavailable, but runtime regression is REVIEW because executable service verification was blocked |
| Strict TypeScript CSV fixture failure | Blocked: Node/npm unavailable |
| Reverse proxy recovery after restart | Blocked: Docker daemon inaccessible |

No historical failure was marked fixed without fresh executable evidence.
