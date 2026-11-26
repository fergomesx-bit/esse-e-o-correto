# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Ownership Isolation**: Every `leads`, `lead_activities`, `lead_tasks`, `users`, and `user_settings` document belongs strictly to `request.auth.uid` (`ownerId == request.auth.uid`). No authenticated user may read, list, create, update, or delete another user's records.
2. **Verified Auth Required**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Referential Integrity**: Creating a `lead_activities` or `lead_tasks` document requires that `lead_id` references an existing `/leads/{lead_id}` document owned by `request.auth.uid`.
4. **Immutability**: `ownerId`, `createdAt`, and `lead_id` (on activities/tasks) cannot be changed after creation.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: Unknown shadow keys (`isAdmin`, `role`, etc.) and oversized strings (> schema `maxLength`) are rejected via `keys().hasOnly(...)` and `.size() <= MAX`.
7. **Path ID Hardening**: All document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Lead Create**: `{ ownerId: "other_user", name: "Acme", ... }` -> `PERMISSION_DENIED` (`ownerId != request.auth.uid`).
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a Lead -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: `{ ownerId: uid, name: "Acme", isAdmin: true, ... }` -> `PERMISSION_DENIED` (`keys().hasOnly(...)` rejects `isAdmin`).
4. **Orphaned Activity Create**: `{ ownerId: uid, lead_id: "nonexistent_lead", kind: "nota", content: "hi", createdAt: serverTime }` -> `PERMISSION_DENIED` (`exists()` fails).
5. **Cross-Tenant Activity Create**: `{ ownerId: uid, lead_id: "other_users_lead_id", ... }` -> `PERMISSION_DENIED` (`get(...)` verifies parent `ownerId == uid`).
6. **Client Timestamp Forgery**: `{ ownerId: uid, name: "Acme", createdAt: "2020-01-01T00:00:00Z", ... }` -> `PERMISSION_DENIED` (`createdAt != request.time`).
7. **Owner Reassignment on Update**: `update({ ownerId: "attacker_uid", updatedAt: serverTime })` -> `PERMISSION_DENIED` (`ownerId` immutable / not in `affectedKeys().hasOnly(...)`).
8. **CreatedAt Mutation on Update**: `update({ createdAt: serverTime, updatedAt: serverTime })` -> `PERMISSION_DENIED`.
9. **Oversized String DoS**: `{ ownerId: uid, name: "A".repeat(5000), ... }` -> `PERMISSION_DENIED` (`name.size() <= 200`).
10. **Invalid Enum Value**: `{ ownerId: uid, stage: "hacked_stage", ... }` -> `PERMISSION_DENIED`.
11. **Unscoped List Scraping**: Querying `/leads` without `where("ownerId", "==", uid)` -> `PERMISSION_DENIED` (`allow list: if isSignedIn() && resource.data.ownerId == request.auth.uid`).
12. **Cross-Tenant User PII Read**: Reading `/users/other_uid` -> `PERMISSION_DENIED`.
