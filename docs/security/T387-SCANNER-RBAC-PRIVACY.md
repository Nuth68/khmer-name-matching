# T387 — Scanner RBAC, Security and Privacy

**Document version:** 1.0  
**Date:** 2027-01-01  
**Status:** Proposed control baseline

## Role discrepancy and decision

The backend/API contracts and frontend auth types identify `SUPERADMIN`, `ADMIN`, `REVIEWER`, and `VIEWER`. The older security requirements also contain a proposed `OPERATOR` role, while the frontend has presentation-only sidebar roles (`admin`, `analyst`, `reviewer`, `developer`). These are not equivalent authorization sources.

For T387, authorization must use the authenticated backend role. The scanner contract grants draft review to `ADMIN` and `REVIEWER`, confirmation to `ADMIN`, and denies `VIEWER`. Existing identity-create guards must remain authoritative and recognize `SUPERADMIN` where they currently do. Whether `SUPERADMIN` is also a scanner role requires an explicit contract decision; do not broaden access by inference.

## Permission matrix

| Action | SUPERADMIN | ADMIN | REVIEWER | VIEWER |
|---|---:|---:|---:|---:|
| Start scanner session | Pending explicit decision | Allow | Allow | Deny |
| Read owned session/status | Pending explicit decision | Allow | Allow | Deny |
| Read protected original/preview | Pending explicit decision | Allow | Allow | Deny |
| Edit/add/remove draft entries | Pending explicit decision | Allow | Allow | Deny |
| Read ranked recommendations | Pending explicit decision | Allow | Allow | Deny |
| Confirm explicit decisions | Pending explicit decision; preserve existing guard behavior | Allow | Deny under current proposed contract | Deny |
| Select an existing identity | Through authorized confirmation only | Allow by reference, no overwrite | May prepare/review selection; cannot confirm | Deny |
| Create a new identity from a scan | Existing identity-create permission only | Allow if existing create guard allows | Deny unless existing approved create permission changes | Deny |
| Cancel own permitted session | Pending explicit decision | Allow | Allow | Deny |
| Read audit events | Existing Admin-only policy | Allow | Deny | Deny |

Every operation also requires active authentication, session ownership, organization scope, current permission evaluation, and resource-state validation. Scope failures must not disclose whether another user's document or session exists.

## Security controls

- NestJS authenticates every scanner request and derives owner/organization from the principal; IDs supplied by the client are not trusted for scope.
- Upload validation checks declared MIME type, extension where supplied, byte signature, bounded decoding, file/page/count limits, malformed content and encrypted PDFs.
- Temporary originals, OCR drafts, preview images and worker copies are encrypted at rest and restricted to the owning service path. Previews require authorization on every request and `Cache-Control: no-store`.
- FastAPI accepts only private NestJS requests with a service credential. It receives no browser JWT, storage URL or database credentials and cannot persist identities.
- Use optimistic `expectedVersion` checks for edits/confirmation, serialize cancellation/expiry/confirmation, and require a UUID `Idempotency-Key` for confirmation.
- Reuse existing identity validation and authorization. Confirming a selected identity is a reference; it cannot update that identity. New identity creation is never implicit.
- Use the existing error envelope and sanitize errors. Do not expose stack traces, filenames, document bytes, OCR text, field values, tokens, storage paths or upstream diagnostics.
- Audit actor, session/document/entry/identity resource IDs, outcome and request ID. Do not log raw documents, OCR text, names or unnecessary personal data.
- Rate-limit upload, polling, preview and confirmation operations; exact limits remain a configuration decision.

## Temporary data inventory and cleanup

| Data | Owner | Confirmation | Cancellation | Session expiry | Required evidence |
|---|---|---|---|---|---|
| Original documents | NestJS + temporary storage | Revoke immediately; delete through durable cleanup; retain no copy unless policy explicitly approves | Same | Same, including abandoned processing | Authenticated access fails; storage inventory/cleanup event shows removal or retry state |
| OCR drafts/extracted values | NestJS session store | Delete draft; retain only approved fields and necessary receipt/audit metadata | Delete | Delete | DB/storage query proves no temporary draft remains |
| Preview images/thumbnails | Preview/storage service | Revoke URL/read access immediately, then delete | Same | Same | Preview returns 404/403 after terminal transition; no-store headers while active |
| Worker copies/queues | OCR worker and cleanup service | Delete acknowledged and unclaimed copies; fence late results | Cancel/fence and delete | Reconcile and delete abandoned jobs | Queue/storage reconciliation, retry and dead-letter evidence |

No retention duration is approved in the repository. The retention period, legal hold behavior, backup treatment, deletion SLA, and retry/dead-letter policy are pending organization/security approval. No real data deployment should occur before privacy approval.

## Prohibited outcomes

Viewer access to scanner data; direct FastAPI identity writes; automatic merging; selecting an identity that overwrites it; fabricated OCR fields, scores or confidence; logging raw identity/document values; retaining temporary originals after terminal cleanup; or creating an identity without the existing authorized permission.

