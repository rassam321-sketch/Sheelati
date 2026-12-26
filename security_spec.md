# SHEELATI AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every user profile (`/users/{userId}`) is strictly private to `request.auth.uid == userId` or a verified admin. Users can never self-assign `role != 'user'` or alter their own `credits` or `role`.
2. Every project, saved lyric, generation job, audio preview, order, payment, audio asset, video draft, subscription, and notification is strictly owned by `ownerId == request.auth.uid`.
3. Every single-document operation validates document IDs via `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`) and enforces strict string `.size()` and array `.size()` limits matching `firebase-blueprint.json`.
4. All `allow list` rules enforce `resource.data.ownerId == request.auth.uid || isAdmin()` directly in rules—never delegating filtering to the client.
5. All `create` operations require `incoming().createdAt == request.time`, and all `update` operations require `incoming().updatedAt == request.time` plus immutable `ownerId` and `createdAt`.
6. Unverified email tokens cannot write user-owned resources or claim bootstrapped admin privileges (`request.auth.token.email_verified == true` is mandatory).
7. `adminSettings` public catalog documents (`pricing`, `voices`, `platform`) are read-only (`get`) for visitors and writable exclusively by verified administrators.

## 2. The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Privilege Escalation on Registration**: Creating `/users/{uid}` with `role: "super_admin"` or `credits: 99999`.
2. **Self-Credit Inflation on Update**: Updating `/users/{uid}` with `affectedKeys` including `credits` or `role`.
3. **PII Cross-User Read**: Authenticated User B attempting `get` or `list` on `/users/{userA}`.
4. **Email Spoofing Admin Bypass**: Unverified token (`email_verified: false`) matching admin email attempting to read `/orders` or write `/adminSettings/pricing`.
5. **Shadow Field Injection**: Creating `/projects/{id}` with an undocumented ghost field `isPremiumUnlocked: true`.
6. **ID Poisoning**: Creating `/projects/../../../evil$id` or a 2KB document ID string.
7. **Identity Spoofing**: User A creating a `/projects/{id}` with `ownerId: "userB"`.
8. **Orphaned Sub-Resource Creation**: Creating `/previews/{id}` referencing a non-existent `projectId` or a project owned by another user.
9. **Client Timestamp Forgery**: Creating `/orders/{id}` with a backdated `createdAt` instead of `request.time`.
10. **Immutable Ownership Hijack**: Updating `/projects/{id}` to change `ownerId` or `createdAt`.
11. **Value Poisoning on Allowed Update Key**: Updating `/orders/{id}` setting `status: 12345` or a 5KB string.
12. **Blanket Collection Scraping**: Non-admin running an unfiltered `list` query on `/projects`, `/orders`, or `/lyrics`.
