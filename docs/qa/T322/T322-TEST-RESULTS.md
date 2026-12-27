# T322 Week 5 test results

**QA recommendation: NO-GO.** Identity lifecycle and persistence passed through the API. The integrated dictionary comparison, ranked search from the records screen, and durable duplicate review failed. The PM decision is pending.

## Build and environment

On 27 December 2026 in Phnom Penh (UTC+07), the checkout was on `sokhompanha` at `88c94b1cd4e5467381b48fda157f70a9752ab3dd`, the supplied manual baseline. The branch was three commits ahead of its local upstream reference. The initial working tree contained only the untracked T322 directory. T321's register describes an older build at `c9a237cd74d9b6eae9f3ab349089a49bf90d6059`. Its test counts are excluded here.

| Environment | Services and evidence |
|---|---|
| Existing Compose project | Web 8081, backend 3001, PostgreSQL 5433, internal NLP 8000. All four services healthy before and after this run. Health, configuration presence and migration metadata were inspected. RBAC-34 additionally exercised four authorized QA sessions on the existing gateway. |
| Disposable project | `t322dec27qa`, web 127.0.0.1:18821, backend 127.0.0.1:13021, no published DB or NLP port. Separate network, containers and fresh volume. M001–M006 checksums agreed with the checkout in both databases. |
| Runtime | Node 24.24.0, Nest 12.6.2, PostgreSQL 16.14, nginx 1.27.5, Python 3.12.16, FastAPI 0.168.3, XGBoost 3.4.1. Local image IDs (short) were backend 422aac7797ed, web 3893599b3089 and NLP 258e63988f9e. |
| Provenance | All 36 compiled backend JS files matched an independent build of this checkout byte for byte. NLP scorer and unit-test source hashes matched the checkout. The model SHA-256 was `94b170ef2b9d075581c39482239a9f67dea00895b2fa74ec0a4596f11696e58c` in both locations. Browser checks used the local web image. Its bundle could not be independently rebuilt with the installed frontend dependencies. |
| Test tools | Host Node 24.14.0, Vitest 4.1.12, Python, Playwright from the existing T321 environment and headless Google Chrome. Browser requests were restricted to the loopback app. |

## Results and counting

| Distinct checks | PASS | FAIL | BLOCKED | NOT RUN | DEFERRED | Adjusted pass rate |
|---:|---:|---:|---:|---:|---:|---:|
| 139 | 104 | 23 | 6 | 4 | 2 | 104 / 127 = 81.89% |

A role matrix counts once, as does each regression suite. Suite assertion counts are reported below. A repeat replaces the earlier result for that ID. The denominator includes only distinct PASS and FAIL cases. The ledger contains 148 timestamped or historically attributed observations, including repeats and invalid attempts. The four unexecuted entries reserve historical IDs whose definitions could not be recovered. The six blocked entries are frontend typecheck, production build, full frontend unit suite, current dependency advisory review, review-history workflow and operational threshold approval. CSV import acceptance and scanning/OCR are deferred. Statuses and evidence paths for individual cases are in the [case ledger](evidence/week5-20261227/cases.csv). Attempt history and response projections are in the [execution ledger](evidence/week5-20261227/executions.csv).

The earlier RBAC-17 shell history expansion was an invalid operator execution. The first dashboard matrix omitted dates, the first reverse-script assertion accepted an unrelated hit, the first score-boundary probe used the aggregate decision enum, and the first browser review probe read text from an icon-only status badge. Each was superseded. The initial backend e2e run could not bind loopback sockets and was rerun with that permission. Setup and collection failures are detailed in the [regression log](evidence/week5-20261227/regression.log).

RBAC-34 verified the four operator-provided accounts through the existing gateway at 15:27:51–52 (UTC+07). All four authenticated profiles matched their supplied identities and roles. Staff listing returned 200/200/403/403 in Super Admin, Admin, Reviewer, Viewer order. Logout returned 200 and a subsequent refresh-cookie replay returned 401 for every session. Only session operations and reads were performed.

## Preserved manual evidence

All 15 original PNGs remain under `evidence/authentication/` and `evidence/rbac/`. The [manual inventory](evidence/week5-20261227/manual-inventory.csv) lists local paths, checksums, evidence basis and precise coverage. Historical execution times were not supplied. The compiled [manual application panels](evidence/week5-20261227/RBAC-01-11-manual-panels.jpg) omit desktop and browser chrome.

- ENV-01–04 and AUTH-01–07 had no separate screenshots in that tree. Current health, API and browser runs establish their results. AUTH-08 has an original screenshot and a current 401 after replaying the rotated refresh cookie following logout. Access-token expiry was checked separately with the same legitimately issued token before and after a child-process clock advance.
- RBAC-01–05 show dashboard or staff screens for the operator-attributed roles. RBAC-06 and RBAC-08 show a restricted list and record drawer. RBAC-07 and RBAC-09 show row menus. Browser replay found Delete disabled and Make verify enabled for both restricted roles. RBAC-10–11 show elevated row menus. A screenshot alone establishes neither a successful mutation nor a server permission.
- RBAC-12–15 have no screenshot or test definition in the supplied record. RBAC-16–18 files exist. The operator's outcomes were independently reproduced. RBAC-18 used an empty body and returned 400/400/403/403 in Super Admin, Admin, Reviewer, Viewer order. Valid creation is evidenced separately by ID-01/02 and UI-04. Original terminal and browser captures remain local and are excluded from the proposed staging command.

## Execution by workflow

| Workflow | Observations |
|---|---|
| Identity | The API created Khmer-only and bilingual records, returned them by immutable reference and UUID, rejected malformed bodies and a caller-supplied reference, persisted an edit, archived, hid, restored and soft-deleted disposable records. All six UUIDs persisted. After restarting the backend, the edited row still contained the updated value and the gateway recovered. Orphan and duplicate-reference counts were zero. The legacy SQL acceptance script stopped at its three-migration assertion despite the verified six-entry ledger. |
| RBAC | The four-role update, soft-delete, archive, restore, export, staff create/edit, ordinary role assignment, dashboard and duplicate-metrics matrices completed. Scoped identity reads and search, Viewer redaction, and missing, malformed and expired access tokens were checked. Staff tenant scoping and the upper bound on role assignments failed source inspection. Elevated privileges were not exercised to demonstrate those weaknesses. |
| Search | Direct API tests cover exact, partial, fuzzy, normalized, no-hit, malformed, paginated, ranked and organization-scoped queries. Both controlled dictionary-backed cross-script directions returned no usable match. The browser fetched workspace pages and filtered them locally. Typing “Saem Phearoun” made zero ranked-search calls and displayed zero hits. The API returned five scored rows for the same query, including the intended identity. |
| Duplicate detection | Six controlled pairs covered exact, nearby Khmer and Latin names, cross-script equivalents, an unrelated identity and a similar-looking distinct identity. Missing demographics did not prevent record creation. FastAPI returned 100 for the known dictionary pair, while NestJS returned 502. Direct candidate checks produced 100, 0 and 99. Individual classifier boundaries distinguished unavailable, zero, 49, 50, 79, 80 and 100. The internal version was v1-50-80. Operational approval remains pending. |
| Review persistence | Candidate, review and comparison counts started at 1/1/1 from the seed. They stayed 1/1/1 after duplicate creation, edit, browser scan and human resolution. The browser found three candidates among six active records. Mark Resolved changed the badge, issued no write, and reverted on reopening. The shared queue and threshold endpoint both returned 404. Creating similar records retained distinct identities. The absent durable review workflow prevents a full decision-to-non-merge acceptance test. [Browser scan](evidence/week5-20261227/UI-10-scan.png) |
| Browser | Login/logout at the root, record list, valid creation, details, loading, empty results and feedback on a Playwright-injected workspace 503 were exercised. Direct /login rendered no inputs and raised an AuthProvider exception. The avatar displayed a static identity, the admin detail had no edit button, and a newly created unscored record displayed 0% Confidence. [Record detail](evidence/week5-20261227/UI-08-detail.png) |
| Service recovery | Stopping only the isolated NLP service produced 503 for comparison. Exact search still returned both matching records. A separate compiled-adapter test with a missing upstream route produced 400. |

## Regression and model evaluation

| Command or runner | Result |
|---|---|
| Backend `npm test`, `npm run test:e2e`, `npm run build` | 111/111 units, 13/13 e2e, successful build. The e2e suites use test doubles. Live persistence and authorization are covered separately. Host unit discovery initially lacked exceljs. A temporary checkout copy combined the existing developer tools and deployed backend dependencies. |
| Web `node --test --test-isolation=none src/utils/authApi.test.ts src/utils/identityWorkspaceApi.test.ts` | 4/4 passed. Full discovery, `tsc --noEmit` and `npm run build` could not complete with xlsx missing from installed dependencies and the local package cache. Vite output was directed to temporary storage. |
| NLP `python -m unittest discover -v` | 8/8 current tests passed in the deployed environment, including the empty-input null result. Direct internal and public API checks were also executed. |
| `python3 data/validate_dataset.py`; T321 runner self-tests | Validator passed. All three runner self-tests passed. |
| OpenAPI | Parsed both YAML contracts and resolved internal references. Compared operation inventories to live Nest Swagger and FastAPI OpenAPI. The public contract includes mandatory duplicate/review operations absent at runtime. The only internal route difference is later-scope OCR. This comparison covers paths, methods and references. |
| Dependency advisories | No current offline advisory database was identified. The operating rule precluded an online registry audit. No clean security result is assigned. |

The evaluation used the deployed model and the repository evaluator's diagnostic threshold of 80. The 52 fictional pairs were rendered three ways, yielding 156 correlated comparisons. Twelve uncertain renderings were excluded. The held-out set contained 585 pairs.

| Dataset at 80 | TP | FP | TN | FN | Accuracy | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Held-out | 279 | 0 | 296 | 10 | 98.29% | 100.00% | 96.54% | 98.24% |
| Fictional operational | 73 | 28 | 38 | 5 | 77.08% | 72.28% | 93.59% | 81.56% |

Fictional Khmer–Latin renderings produced 15 false positives and one false negative at 80. The full sweep includes 30, 50, 70, 80, 85 and 90. No operational cutoff was selected by QA. [Model evaluation by threshold and script](evidence/week5-20261227/model-metrics.csv)

## Reproduction

1. Verify the SHA, branch and working tree. Use an empty Compose project with a unique name, loopback-only web/backend ports, no published DB port and a new project volume. Use existing local images with `up -d --no-build --pull never`. Supply fresh secrets privately and disable external telemetry. Keep the original project's services running.
2. Apply the project migration/seed service. Use the fictional seed mechanism to bootstrap separate QA organizations and their initial administrators, then use the supported staff API for Admin, Reviewer and Viewer. This run used generated passwords, the application's password-hash format and new fixture rows. Use normal login to obtain each in-memory session.
3. Read the three evidence-table counts before mutation. Use [T320 fixtures](../../../data/samples/crud_search_candidate_fixtures.json), omit their external references and let the backend generate identifiers. Create a Khmer-only សុខ ដារ៉ា, the four named fixtures and a second copy of the first fixture's names without demographics. Substitute the newly returned UUIDs/references in the case ledger. For each matrix execute the roles in the stated order, restoring the target between positive restore cases.
4. API paths in the ledger are relative to `/api/v1/` unless already absolute. Send JSON for creation/edit and a multipart `ids` file containing a JSON array of selected UUIDs for export. Use the query parameters and expected predicates supplied for each search. For SR-06 use its separate single-record organization. For ID-15 restart only the isolated backend and reread the UUID. For AI-10 and SR-17 stop only the isolated NLP service and restore it afterwards.
5. In Chrome, sign in at the gateway root. Open Identity Management → Identity Records, create the bilingual browser fixture, search for the spelling variant and inspect the row's View profile action. In Duplicate Detection run a scan, mark one pair resolved, leave and reopen. Read the same three DB counts again and compare while retaining the same identities. Test the error state by intercepting only the browser's workspace GET with a 503.
6. Run the regressions above with matching local dependencies. For AI evaluation, place the repository `data` directory alongside a copy of the deployed algorithm directory and run `python run_baseline_eval.py --outdir /tmp/eval` from that copy. Record version, model hash and aggregate metrics. Remove only resources created by the disposable run.

The detail screenshot shows the API-created Saem Phearom fixture in the drawer. The separate browser-created T322 Vanna record is visible in the list behind it.

The [public contract](../../api/API-CONTRACT-v1.md), [public OpenAPI](../../api/openapi-v1.yaml), [internal OpenAPI](../../api/openapi-internal-nlp.yaml), [historical register](../T321/T321-DEFECT-REGISTER.md) and [current blockers](T322-RELEASE-BLOCKERS.md) identify the contract and implementation boundaries.
