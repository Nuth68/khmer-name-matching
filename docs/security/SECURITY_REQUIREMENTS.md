# K-ID — Privacy, Input Validation and Security Requirements

## 1. Document Information

| Field | Description |
|---|---|
| Project | Khmer Intelligent Identity Resolution Platform |
| Project abbreviation | K-ID |
| Task ID | T6 |
| Responsible member | SOKHOM PANHA |
| Deadline | 2026-12-01 |
| Version | 1.0 |
| Status | Proposed requirements |
| Document type | Security Requirements Specification |

## 2. Purpose

K-ID processes Khmer and Latin names and may eventually manage personal identity records for educational institutions and healthcare organizations.

The system must protect personal information, maintain data integrity, prevent unauthorized access and reduce security risks throughout the software development lifecycle.

The security requirements follow three fundamental principles:

- **Confidentiality:** Personal information is accessible only to authorized users.
- **Integrity:** Information cannot be modified or deleted without authorization.
- **Availability:** The system remains accessible to authorized users when required.

## 3. Privacy Requirements

| ID | Requirement | Priority |
|---|---|---|
| PR-01 | Collect only necessary personal information | High |
| PR-02 | Use synthetic or properly authorized datasets | Critical |
| PR-03 | Prevent unauthorized disclosure of identity records | Critical |
| PR-04 | Restrict access according to user roles | High |
| PR-05 | Encrypt sensitive information during transmission and storage | High |
| PR-06 | Prevent personal information from appearing in application logs | High |
| PR-07 | Define data retention and deletion policies | High |
| PR-08 | Require authorization before exporting identity records | High |
| PR-09 | Isolate records belonging to different organizations | Critical |
| PR-10 | Require human verification before merging identities | Critical |
| PR-11 | Document the purpose and authorization for collecting personal information | High |
| PR-12 | Support authorized correction and deletion of personal records | High |

### 3.1 Data Classification

| Data | Classification | Protection |
|---|---|---|
| Synthetic name examples | Public | Normal access |
| Public API documentation | Public | Normal access |
| Internal project documents | Internal | Team access |
| Real Khmer and Latin names | Personal | Restricted access |
| Date of birth | Personal | Restricted access |
| Student ID | Confidential | Restricted access |
| Patient ID | Confidential | Restricted access |
| Medical information | Highly sensitive | Outside initial MVP scope |
| Password | Highly sensitive | Secure password hashing |
| API key | Highly sensitive | Secure storage and rotation |
| Database credentials | Highly sensitive | Secret management |

### 3.2 Data Collection Policy

The system should collect only information necessary for identity matching.

Possible identity fields include:

- Khmer name
- Latin name
- Date of birth
- Organization-specific reference ID
- Source system
- Verification status

The initial prototype must not collect unnecessary information such as medical diagnoses, financial information, biometric data or national identification numbers.

### 3.3 Data Retention Policy

- Name Comparison requests should not be permanently stored by default.
- Temporary import files must be deleted after processing according to the retention policy.
- Identity records must have a documented retention period.
- Deleted information must be handled according to the organization's retention and backup policies.
- Audit logs must not contain passwords, API keys or unnecessary personal information.

Final retention periods must be agreed with the organization before production deployment.

### 3.4 Identity Matching Privacy

A high name similarity score does not prove that two records belong to the same person.

For example:

| Record A | Record B |
|---|---|
| Sok Dara | Sokh Dara |
| Date of birth: 2003-05-15 | Date of birth: 2004-01-12 |

Although the names are similar, the records may represent different people.

Therefore:

- Similarity scores must be presented as name similarity, not identity certainty.
- Potential duplicates must be reviewed by authorized users.
- Conflicting information must be highlighted.
- Records must not be automatically merged based only on names.
- Original records and merge history must be preserved according to the retention policy.

## 4. Input Validation Requirements

Input validation must be implemented on both frontend and backend.

Frontend validation improves user experience, while backend validation provides authoritative security enforcement.

### 4.1 Name Comparison Input Rules

| ID | Validation rule | Requirement |
|---|---|---|
| IV-01 | Required fields | Both names must be provided |
| IV-02 | Data type | Names must be strings |
| IV-03 | Minimum length | At least 1 character after trimming |
| IV-04 | Maximum length | 150 Unicode code points per name |
| IV-05 | Supported scripts | Khmer and Latin |
| IV-06 | Unicode support | Accept valid UTF-8 input |
| IV-07 | Whitespace | Trim and normalize unnecessary spaces |
| IV-08 | Empty input | Reject empty or whitespace-only names |
| IV-09 | Special characters | Allow legitimate name punctuation |
| IV-10 | Control characters | Reject prohibited control characters |
| IV-11 | Numeric-only input | Reject |
| IV-12 | HTML and executable scripts | Reject markup in name fields |
| IV-13 | Unicode normalization | Apply Unicode-aware normalization |
| IV-14 | Request size | Enforce maximum request body size |
| IV-15 | Unexpected fields | Reject unsupported JSON fields |

### 4.2 Supported Input Examples

| Input | Expected result |
|---|---|
| សុខ ដារ៉ា | Accepted |
| Sok Dara | Accepted |
| Sokh Dara | Accepted |
| SOK DARA | Accepted |
| Sok-Dara | Accepted |
| O'Connor | Accepted |
| Sok  Dara | Accepted and normalized |
| សុខ Dara | Accepted as mixed script |
| Éric | Accepted |
| Empty string | Rejected |
| Whitespace only | Rejected |
| 123456 | Rejected |
| null | Rejected |
| Boolean value | Rejected |
| HTML markup | Rejected |
| Name exceeding 150 code points | Rejected |

Khmer combining characters, vowel signs and diacritics must be preserved. Validation must not rely only on ASCII character ranges.

### 4.3 API Request Validation

Endpoint:

`POST /api/v1/names/compare`

Valid request:

```json
{
  "name_a": "សុខ ដារ៉ា",
  "name_b": "Sokh Dara"
}
```

Example invalid request:

```json
{
  "name_a": "",
  "name_b": 12345
}
```

Expected validation response:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid comparison input.",
    "details": [
      {
        "field": "name_a",
        "message": "Name A is required."
      },
      {
        "field": "name_b",
        "message": "Name B must be a string."
      }
    ]
  }
}
```

HTTP status: `422 Unprocessable Entity`

The final response format must be agreed with the backend developer.

### 4.4 HTTP Error Handling

| Status code | Meaning |
|---|---|
| 200 | Successful request |
| 400 | Invalid or malformed request |
| 401 | Authentication required |
| 403 | Access forbidden |
| 404 | Resource not found |
| 409 | Resource conflict |
| 413 | Request payload too large |
| 415 | Unsupported media type |
| 422 | Input validation failed |
| 429 | Too many requests |
| 500 | Internal server error |

Error responses must not expose database credentials, internal file paths, stack traces or sensitive system information.

### 4.5 File Upload Validation

For future CSV and Excel import functionality:

- Accept only supported CSV and XLSX formats.
- Validate file extension and actual file content.
- Set a configurable maximum file size.
- Validate required columns.
- Validate every imported record.
- Reject unsupported or corrupted files.
- Prevent path traversal.
- Generate safe internal filenames.
- Store uploaded files outside public directories.
- Prevent spreadsheet formula injection during exports.
- Require authorization for importing and exporting records.

## 5. Security Requirements

| ID | Requirement | Priority |
|---|---|---|
| SR-01 | Secure user authentication | Critical |
| SR-02 | Secure password hashing | Critical |
| SR-03 | Role-based access control | Critical |
| SR-04 | HTTPS/TLS encryption | Critical |
| SR-05 | SQL injection prevention | Critical |
| SR-06 | Cross-site scripting prevention | High |
| SR-07 | CSRF protection where applicable | High |
| SR-08 | API rate limiting | High |
| SR-09 | Secure session and token management | High |
| SR-10 | Secure environment variables | Critical |
| SR-11 | Database access restrictions | Critical |
| SR-12 | Audit logging | High |
| SR-13 | Database backup and recovery | High |
| SR-14 | Dependency vulnerability scanning | High |
| SR-15 | Restricted CORS configuration | High |
| SR-16 | Security monitoring | High |
| SR-17 | API key management | High |
| SR-18 | Organization-level authorization | Critical |

## 6. Authentication and Authorization

### 6.1 Authentication

The production system must support:

- Secure login and logout.
- Password hashing using Argon2id or bcrypt.
- Secure password reset.
- Expiring authentication tokens.
- Session revocation.
- Login attempt rate limiting.
- Generic authentication error messages.
- Multi-factor authentication for privileged users where feasible.

Passwords must never be stored in plaintext.

### 6.2 Role-Based Access Control

Proposed application roles:

| Permission | Admin | Reviewer | Operator | Viewer |
|---|---|---|---|---|
| View dashboard | Yes | Yes | Yes | Yes |
| Compare names | Yes | Yes | Yes | Yes |
| View authorized records | Yes | Yes | Yes | Yes |
| Create records | Yes | No | Yes | No |
| Update records | Yes | No | Yes | No |
| Archive records | Yes | No | No | No |
| Scan duplicates | Yes | Yes | Yes | No |
| Review duplicates | Yes | Yes | No | No |
| Approve record merge | Yes | Yes | No | No |
| Import records | Yes | No | Yes | No |
| Export records | Yes | No | No | No |
| Manage users | Yes | No | No | No |
| View audit logs | Yes | No | No | No |
| Manage API keys | Yes | No | No | No |

All permissions must be enforced by the backend. Hiding frontend buttons is not sufficient authorization.

These roles apply to application users, not the five project development team members.

## 7. API Security

The FastAPI backend must:

- Validate all incoming requests using strict schemas.
- Authenticate protected endpoints.
- Verify permissions for every protected operation.
- Enforce organization-level record isolation.
- Use parameterized database queries.
- Limit request sizes.
- Implement configurable rate limits.
- Restrict allowed HTTP methods.
- Restrict CORS to approved frontend origins.
- Avoid returning sensitive information.
- Generate consistent error responses.
- Record security-related events.
- Protect production API documentation where appropriate.

### 7.1 Proposed Initial API Limits

| Operation | Proposed limit |
|---|---|
| Name comparison | 60 requests/minute per authenticated user |
| Login | 5 failed attempts/minute per account and IP |
| Bulk comparison | 100 name pairs/request |
| Name Comparison request body | 16 KB |
| File upload | 10 MB |

These limits are initial design proposals and must be adjusted after performance and security testing.

## 8. Database Security

PostgreSQL must be configured according to the following requirements:

- Use parameterized queries or a secure ORM.
- Do not concatenate user input into SQL statements.
- Use dedicated database accounts.
- Apply least-privilege permissions.
- Restrict database network access.
- Do not expose the database publicly.
- Encrypt database storage and backups.
- Use secure database connections.
- Store credentials outside source code.
- Implement backup and restoration procedures.
- Enforce organization-level data isolation.

## 9. Frontend Security

The Next.js frontend must:

- Validate form inputs.
- Display safe and understandable error messages.
- Avoid rendering untrusted HTML.
- Avoid exposing backend secrets.
- Avoid storing sensitive identity information unnecessarily in browser storage.
- Use secure authentication cookies where applicable.
- Prevent unauthorized navigation as a usability measure.
- Rely on backend authorization for actual access enforcement.
- Use appropriate security headers.
- Clearly identify mock comparison results.

Recommended HTTP security headers:

- Content-Security-Policy
- Strict-Transport-Security
- X-Content-Type-Options
- Referrer-Policy
- Permissions-Policy

## 10. Cloud and Infrastructure Security

For future AWS deployment:

- Use HTTPS with valid TLS certificates.
- Place backend services and databases in restricted network environments.
- Configure security groups with minimum necessary access.
- Use AWS IAM roles and least-privilege permissions.
- Protect Amazon RDS from public access.
- Block public access to private S3 buckets.
- Encrypt sensitive storage.
- Use AWS Secrets Manager or an equivalent secure secret management service.
- Enable monitoring and security-related logging.
- Apply operating system and dependency security updates.
- Run containers with non-root users where possible.
- Scan container images for vulnerabilities.

## 11. GitHub Repository Security

The development team must:

- Never commit `.env` files containing secrets.
- Never commit real student or patient datasets without authorization.
- Provide `.env.example` with placeholder values.
- Protect the main branch.
- Require code reviews before merging important changes.
- Enable dependency vulnerability alerts where available.
- Enable secret scanning where available.
- Review third-party packages.
- Rotate any credentials accidentally exposed.

Recommended `.gitignore` entries:

```gitignore
.env
.env.*
!.env.example

node_modules/
.next/
__pycache__/
.venv/
venv/

*.pem
*.key
*.log

dataset/private/
uploads/
backups/
```

## 12. Audit Logging

The system should record:

| Event | Required |
|---|---|
| Successful login | Yes |
| Failed login | Yes |
| User permission changes | Yes |
| Identity record creation | Yes |
| Identity record modification | Yes |
| Identity record archival | Yes |
| Duplicate review | Yes |
| Record merge | Yes |
| Dataset import | Yes |
| Data export | Yes |
| API key creation or revocation | Yes |
| Unauthorized access attempts | Yes |

Each audit event should contain:

- Event ID
- Timestamp
- User ID
- Organization ID
- Action
- Resource reference
- Operation status
- Request ID

Audit logs must be protected from unauthorized modification and deletion.

## 13. Security Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| SQL injection | Medium | Critical | Parameterized queries |
| Cross-site scripting | Medium | High | Safe rendering and security headers |
| Unauthorized record access | High | Critical | Authentication and RBAC |
| Cross-organization data exposure | Medium | Critical | Organization-level authorization |
| Personal data leakage | Medium | Critical | Encryption and access restrictions |
| Incorrect identity merging | High | High | Human review |
| API abuse | High | High | Rate limiting |
| Weak passwords | Medium | High | Secure password policy and hashing |
| Exposed GitHub secrets | Medium | Critical | Secret management and scanning |
| Malicious file uploads | Medium | High | File validation and restricted storage |
| Database failure | Medium | High | Backup and recovery |
| Vulnerable dependencies | Medium | High | Dependency scanning and updates |
| Incorrect Khmer normalization | Medium | High | Unicode-aware testing and validation |

## 14. Security Test Cases

| Test ID | Test scenario | Expected result |
|---|---|---|
| ST-01 | Submit valid Khmer names | Accepted |
| ST-02 | Submit valid Latin names | Accepted |
| ST-03 | Submit empty name | Validation error |
| ST-04 | Submit whitespace-only name | Validation error |
| ST-05 | Submit numeric-only name | Validation error |
| ST-06 | Submit oversized name | Validation error |
| ST-07 | Submit HTML script markup | Rejected |
| ST-08 | Submit SQL injection test input | No SQL execution or unauthorized access |
| ST-09 | Access protected API without authentication | HTTP 401 |
| ST-10 | Access resource without permission | HTTP 403 or safe 404 |
| ST-11 | Exceed API rate limit | HTTP 429 |
| ST-12 | Submit expired authentication token | HTTP 401 |
| ST-13 | Upload unsupported file | Rejected |
| ST-14 | Access another organization's record | Access denied |
| ST-15 | Attempt unauthorized record merge | Access denied |
| ST-16 | Trigger an internal server error | No sensitive information exposed |
| ST-17 | Inspect application logs | No passwords or sensitive request contents |
| ST-18 | Submit valid Khmer combining characters | Characters preserved |
| ST-19 | Submit mixed Khmer and Latin name | Correct script classification |
| ST-20 | Submit two identical names belonging to different synthetic people | No automatic identity merge |

Test results must be recorded as Pass, Fail or Not Tested after actual execution.

## 15. Team Responsibilities

| Member | Security responsibilities |
|---|---|
| SOKHOM PANHA | Security planning, risk assessment, requirements and review |
| PRAVE VINUTH | Frontend security, HTTPS, Docker, CI/CD and AWS infrastructure |
| SOTH PICHPANHA | API validation, authentication, authorization and database security |
| THOU LAIHENG | Unicode normalization, safe matching and algorithm reliability |
| YI MONIROM | Dataset privacy, security testing and quality assurance |

## 16. Implementation Roadmap

### Initial Prototype

- [ ] Define privacy requirements.
- [ ] Define input validation rules.
- [ ] Define security requirements.
- [ ] Use synthetic or authorized datasets.
- [ ] Validate Name Comparison inputs.
- [ ] Define safe API error responses.
- [ ] Configure GitHub secret exclusions.
- [ ] Prepare security test cases.

### Integration Phase

- [ ] Implement frontend and backend validation.
- [ ] Configure CORS.
- [ ] Implement request size restrictions.
- [ ] Implement basic API rate limiting.
- [ ] Test API security.
- [ ] Verify safe matching explanations.

### Authentication and Identity Management Phase

- [ ] Implement authentication.
- [ ] Implement password hashing.
- [ ] Implement RBAC.
- [ ] Implement organization-level authorization.
- [ ] Implement secure token management.
- [ ] Implement audit logging.
- [ ] Implement human-approved identity merging.

### Production Deployment Phase

- [ ] Configure HTTPS.
- [ ] Configure AWS network security.
- [ ] Configure secure secret management.
- [ ] Configure database encryption.
- [ ] Configure backups.
- [ ] Enable vulnerability scanning.
- [ ] Perform security testing.
- [ ] Review privacy and retention policies.

## 17. Acceptance Criteria for Task T6

- [x] Privacy requirements identified.
- [x] Personal data classification defined.
- [x] Input validation requirements documented.
- [x] Khmer and Latin input examples prepared.
- [x] Security requirements identified.
- [x] Authentication and authorization requirements defined.
- [x] API security requirements documented.
- [x] Database security requirements documented.
- [x] Frontend security requirements documented.
- [x] Cloud security requirements documented.
- [x] Security risks and mitigation strategies identified.
- [x] Security test cases prepared.
- [x] Team security responsibilities defined.
- [ ] Document reviewed and approved by the team.
- [ ] Document committed to GitHub.

## 18. Security Reference Standards

The project should use the following resources as security design guidance:

- OWASP Top 10
- OWASP API Security Top 10
- OWASP Application Security Verification Standard
- OWASP Input Validation Cheat Sheet
- OWASP Password Storage Cheat Sheet
- NIST Digital Identity Guidelines
- AWS Well-Architected Security Pillar

These references provide technical guidance. Applicable Cambodian privacy and sector-specific legal requirements must be reviewed before processing real institutional data.

## 19. Conclusion

The identified requirements establish a security foundation for the K-ID platform.

All development team members must follow the agreed privacy, input validation and security requirements during implementation.

Security controls must be tested before deployment, and the platform must not process unauthorized personal information or automatically merge identities based only on name similarity.

This document completes the initial requirements identification for Task T6, subject to team review and approval.