# Security Specification — Build to Compete (Team Access RBAC & Rules)

## 1. Data Invariants
1. **Default Deny & RBAC Gate**: Every Firestore collection is denied by default. Admin operations require either a verified custom claim (`request.auth.token.admin == true && email_verified == true`) not revoked/expired in `/admins/{email}` OR a verified Google account listed in `/admins/{email}` with `status in ['invited', 'active']` and unexpired `expiresAt`.
2. **Strict 5-Role Separation**:
   - `owner`: Full control over everything, including managing the team (`/admins`), sending account (`/settings/operations`), deleting registrants, exporting CSVs, editing registrants, Emails, Check-in, and Event Settings. Cannot remove, revoke, or demote self or the primary owner (`kickstartcong@gmail.com`).
   - `admin`: Everything except Team (`/admins` list/writes), Sending Account (`/settings/operations`), and deleting registrants (`/registrations` & `/tickets` deletes blocked).
   - `editor` (**Email manager**): Emails tab (`/emailTemplates`, `/emailQueue`, `/email_logs`, `/confirmation_resends`) and Registrants tab (read-only; cannot edit, delete, or export CSV).
   - `checkin` (**Check-in**): Check-in tab only (read `/registrations` for desk lookup, update ONLY `attendance.{day1,day2,day3}`). Blocked from settings, emails, auditLog, exports, and deletes.
   - `viewer` (**Viewer**): Overview & Channels only via non-PII `/registration_stats`, `/visits`, and `/funnel_events`. Strictly denied access to `/registrations` (zero personal data).
3. **Invite Activation & Instant Revoke**: New teammates are created as `status: 'invited'`. On their first Google sign-in with that exact verified email, they may transition ONLY their own doc from `invited` -> `active` and record `lastSignInAt == request.time`. Owner revoking a teammate sets `status: 'revoked'` and `revokedAtMs`, causing immediate client sign-out and server/rules denial.
4. **Immutable Audit Log (`/auditLog/{logId}`)**: Owner and Admin can list/read `auditLog`. `update` and `delete` are strictly forbidden (`false`) for everyone. Team invites, role changes, expiry changes, revocations, PII reveals, exports, resends, and logins append immutable records.

## 2. Adversarial Payloads ("Dirty Dozen") Tested Against Rules
1. `viewer` role attempting `list` or `get` on `/registrations` -> `PERMISSION_DENIED`
2. `admin` role attempting `create`, `update`, or `delete` on `/admins/{email}` -> `PERMISSION_DENIED`
3. `admin` role attempting `delete` on `/registrations/{id}` -> `PERMISSION_DENIED`
4. `admin` role attempting `get` or `update` on `/settings/operations` -> `PERMISSION_DENIED`
5. `editor` (Email manager) attempting `update` or `delete` on `/registrations/{id}` -> `PERMISSION_DENIED`
6. `checkin` role attempting `get` on `/emailTemplates/{id}` or `/auditLog/{id}` -> `PERMISSION_DENIED`
7. Revoked teammate (`status == 'revoked'`) attempting `get` or `list` on any admin collection -> `PERMISSION_DENIED`
8. Expired teammate (`expiresAt <= request.time`) attempting `get` or `list` on any admin collection -> `PERMISSION_DENIED`
9. Invited teammate attempting to escalate their own `/admins/{email}` `role` field during first sign-in -> `PERMISSION_DENIED`
10. `owner` attempting to delete or demote `kickstartcong@gmail.com` or self from `/admins` -> `PERMISSION_DENIED`
11. Unauthenticated `list` on `/registration_stats` or `/auditLog` -> `PERMISSION_DENIED`
12. `owner` attempting `update` or `delete` on `/auditLog/{logId}` -> `PERMISSION_DENIED`
