# Security controls (guide §14) and where they live
| Control | Implementation |
|---|---|
| Passwords | Argon2id; ≥12 chars; bundled common-password list (offline); not name/email; last 5 not reusable |
| MFA | TOTP (RFC 6238) + 10 one-time recovery codes; mandatory when `MFA_REQUIRED`; step-up before approvals, matrix/role changes, period close, user creation |
| Login protection | 5 failures → 15 min lock + alert; self-hosted CAPTCHA after 3; per-IP rate limits; generic errors; new-device email |
| Sessions | Server-side, HttpOnly + Secure + SameSite=Strict; 15 min idle / 8 h absolute; one active session; revoked on password/role change |
| Authorisation | Permission + scope + state; deny by default; RLS backstop; generated test calls every endpoint as every role |
| Segregation of duties | Engine rules: initiator, prior actors in the cycle, custodian/borrower cannot approve; matrix and delegation changes need a second person; statutory approvals not grantable to HAMU |
| Default permission changes | A new permission key is seeded with its default roles. If a later release changes the default of a key that already exists, it is raised as one change request ("Release update") for the Head of AMU / AMU Officer to approve or reject; the County's own edits are never overwritten. A release change goes through the same safety rules as a person's proposal (statutory approvals never to the Head of AMU, no business permissions for ICT), and a permission removed from the code keeps its grants until the Head of AMU removes them. |
| Input/output | zod validation everywhere, parameterised SQL only, allow-listed filters/columns, CSP + helmet, Origin check, CSV formula guard |
| Files | PDF/JPG/PNG/XLSX/DOCX by magic bytes, 25 MB, random names, AES-256-GCM before storage, optional ClamAV |
| Audit | Append-only (trigger), hash-chained per stream, daily verification; exports and PII views logged |
| Data protection | PII masked by role (`mask: 'pii'`), unmasked views logged, field encryption helper, staging should use masked copies |
| Supply chain | `npm audit` in CI, minimal non-root image, no secrets in code |
Open items: independent pen-test before go-live; HIBP online breach check (optional); WebAuthn; OIDC SSO (guide decision 14); ASVS L2 checklist sign-off.
