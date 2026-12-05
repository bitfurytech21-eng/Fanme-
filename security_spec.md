# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **PII & Profile Isolation**: A `users/{userId}` document contains PII (`email`). Only the owning user (`request.auth.uid == userId`) or an administrator may read it. Users cannot modify `role`, `status`, `planId`, `creditsRemaining`, or `creditsTotal` directly—only `displayName` and `updatedAt`.
2. **Project Ownership & Orphan Prevention**: A `projects/{projectId}` document must have `ownerId == request.auth.uid`, valid ID format (`^[a-zA-Z0-9_\-]+$`), server timestamps (`createdAt == request.time`), and `ownerId` is immutable on update.
3. **Media Consent & Ownership**: A `media_assets/{assetId}` document must verify `consentConfirmed == true`, belong to an existing `projects/{projectId}` owned by `request.auth.uid`, and never allow `ownerId` or `projectId` mutation.
4. **Job & Terminal State Integrity**: An `jobs/{jobId}` document must reference an owned project and cannot transition out of terminal states (`completed`, `failed`, `cancelled`) by a standard user.
5. **RBAC Isolation**: Only verified administrators (`bitfurytech21@gmail.com` with `email_verified == true` or existence in `/admins/{uid}`) may read/write `/admins`, `/platform_settings`, `/plans` (writes), `/contact_inquiries` (reads/deletes), `/system_activity`, or update other users' `status`, `role`, or `creditsRemaining`.
6. **Zero Query Trust**: Every `allow list` rule explicitly enforces `resource.data.ownerId == request.auth.uid` (or `isAdmin()`), never trusting client-side `where` clauses alone.

## 2. Dirty Dozen Adversarial Payloads

1. **Self-Role Escalation on Registration**: `POST /users/{uid}` with `{ role: "admin", creditsRemaining: 999999 }` -> `PERMISSION_DENIED`.
2. **Profile Credit Tampering**: `PATCH /users/{uid}` with `{ creditsRemaining: 5000 }` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: Non-admin user A calls `get(/users/{userB})` -> `PERMISSION_DENIED`.
4. **ID Poisoning**: Creating `/projects/../../../etc/passwd` or 1.5KB ID string -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Creating `/projects/{id}` with extra field `isFeatured: true` -> `PERMISSION_DENIED`.
6. **Missing Consent on Media Upload**: Creating `/media_assets/{id}` with `consentConfirmed: false` -> `PERMISSION_DENIED`.
7. **Orphaned Media Record**: Creating `/media_assets/{id}` referencing nonexistent `projectId` -> `PERMISSION_DENIED`.
8. **Cross-Tenant Project Hijack**: User A updating `/projects/{projB}` owned by User B -> `PERMISSION_DENIED`.
9. **Timestamp Spoofing**: Creating `/projects/{id}` with client-backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
10. **Terminal Job Mutation**: Non-admin user updating `/jobs/{id}` from `status: "completed"` back to `status: "processing"` -> `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoof**: Request with `token.email == "bitfurytech21@gmail.com"` and `email_verified == false` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User A listing `/projects` or `/media_assets` without `ownerId == request.auth.uid` filter -> `PERMISSION_DENIED`.
