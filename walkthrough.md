# Security Summary

### Reviewed Files
- `firestore.rules` & `firebase-blueprint.json`
- `src/lib/firebase.ts`
- `server.ts`
- `src/App.tsx`
- `src/components/LoginPortal.tsx`
- `src/components/DirectorDashboard.tsx`
- `src/components/DirectorAttendanceRegister.tsx`
- `src/components/TeacherDashboard.tsx`
- `src/components/StudentDashboard.tsx`
- `src/components/GamesPortal.tsx`
- `src/utils/validation.ts`
- `package.json`, `.env.example`, `eslint.config.mjs`

### Issues Resolved
| Finding | Risk | Resolution |
| --- | --- | --- |
| Open Firestore rules allowing any unauthenticated visitor to read or overwrite all school records | Critical | Replaced with default-deny rules requiring verified Firebase Auth, role-based access control, schema/type validation, field-size limits, immutable field protection, and split private PII subcollections (`students/{id}/private/info`, `teachers/{id}/private/info`). |
| Unauthenticated Express API endpoints and `/api/data` exposing all user passwords and personal data before login | Critical | Added signed Bearer token authentication (`requireAuth`) and strict role middleware (`requireRole`) across every `/api/*` route, stripped passwords and hashes from all responses, and scoped `/api/data` to the signed-in user's role. |
| Hardcoded Director password and plaintext password storage in `db.json` | Critical | Removed the hardcoded password, implemented salted `scrypt` password hashing with constant-time verification (`timingSafeEqual`), added automatic legacy plaintext scrubbing on load, and enforced a one-time first-run Director password claim or `ADMIN_PASSCODE` environment secret. |
| Client-side role and session state stored in `localStorage` (`school_role`, `school_user`) | High | Removed all `localStorage` session persistence; Firebase Auth now drives verified cloud identity while Express Bearer tokens remain strictly in React memory. |
| Single-document full-school overwrites (`school_data/main`) causing concurrent data loss and race conditions | High | Migrated to normalized Firestore collections (`students`, `teachers`, `classes`, `subjects`, `attendance`, `grades`, `assignments`, `assignment_completions`, `announcements`, `custom_challenges`, `game_play_records`, `monthly_champions`) with deterministic IDs and atomic `writeBatch` writes. |
| Unvalidated image URLs and CSV formula injection risk in exports | Medium | Added `sanitizeImageUrl` (enforcing `http://`/`https://` URLs only) across all dynamic image elements and `exportToArabicCsv` with UTF-8 BOM and formula-prefix neutralization. |
| Blocking browser dialogs (`alert`/`confirm`) and duplicate `vite` package dependency | Low | Replaced all native dialogs with an accessible React `ConfirmModal`, wrapped the app in an `ErrorBoundary`, and removed the duplicate `vite` entry from `package.json`. |

### Safeguards Verified
- **Verified Identity & Role Invites**: Firebase sign-in requires a verified email; Teachers and Students are linked via Director-issued hashed `role_invites/{emailHash}` records so users cannot self-assign elevated roles.
- **Per-Student Data Isolation**: Students can only query their own attendance, grades, private profile, and assignment completions, while Directors and Teachers operate within their authorized scopes.
- **Attendance Integrity**: Bulk attendance uses deterministic document IDs (`{date}_{subjectId}_{studentId}`) committed atomically alongside student percentage aggregates and streamed live to the Director Attendance Register. Deleting a teacher preserves all historical student attendance and grade records.
- **Game Points Integrity**: Completing a challenge updates student points/level and creates the play record in a single atomic batch, eliminating stale-state point overwrites.
- **Security Headers & Input Clamping**: Express responses include `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, and all text/numeric inputs are bounded on both client and server.
- **Transitive Dependency Audit Note**: `bun audit` reported transitive advisories in upstream Express/Vite/Firebase sub-dependencies; no unsafe automated major upgrades were applied to avoid breaking the framework build.

---

## PoC Verification

### 1. Open Firestore Access & Role Escalation Prevention
- **Before**: `firestore.rules` contained `allow read, write: if true;`, allowing anyone to read every student's phone/address/password or overwrite the entire school database.
- **After**:
  1. Unauthenticated reads/writes to any collection (`students`, `attendance`, `settings`, etc.) hit the default-deny rule and return `PERMISSION_DENIED`.
  2. A signed-in user attempting to create `/users/{uid}` with `role: "director"` (unless matching the bootstrapped Director email) or without a matching Director-issued `/role_invites/{emailHash}` is rejected by Firestore rules.
  3. Static validation via `npx eslint firestore.rules` with `@firebase/eslint-plugin-security-rules` passes with `0 errors, 0 warnings`, and the hardened rules are deployed to the active Firestore database.

### 2. Unauthenticated Express API & Plaintext Credential Exposure
- **Before**: `GET /api/data` and `POST /api/students` succeeded with no `Authorization` header and returned every student and teacher's plaintext password.
- **After**:
  1. Calling `GET /api/data`, `POST /api/students`, or `POST /api/attendance` without a valid `Authorization: Bearer <token>` header is blocked by `requireAuth` with HTTP `401`.
  2. Calling `POST /api/students` with a valid Student or Teacher token is blocked by `requireRole("director")` with HTTP `403`.
  3. `readDB()` automatically scrubs legacy plaintext passwords into `scrypt$<salt>$<hash>` and strips the hardcoded legacy Director password, requiring either `ADMIN_PASSCODE` or the one-time `/api/auth/claim-admin` setup.

### 3. Client-Side Session Tampering (`localStorage`)
- **Before**: Editing `localStorage.setItem("school_role", "director")` in DevTools immediately granted full Director dashboard access.
- **After**: `src/App.tsx` never reads or writes `school_role` or `school_user` in `localStorage`. Role state is derived exclusively from verified Firebase Auth + Firestore `/users/{uid}` or a server-verified HMAC-SHA256 Bearer token held only in memory.

### 4. Unsafe Image URL & CSV Formula Injection
- **Before**: Untrusted avatar/logo URLs were rendered directly into `<img src={...}>` without protocol checks.
- **After**: Every dynamic logo and avatar URL passes through `sanitizeImageUrl()` restricting schemes to `http:` / `https:` with safe fallback defaults. CSV exports in `DirectorAttendanceRegister` neutralize cells starting with `=`, `+`, `-`, or `@` and prepend UTF-8 BOM for Arabic Excel compatibility.

### 5. Concurrent Attendance Overwrites & Live Delivery to Director
- **Before**: Submitting attendance rewrote the entire `school_data/main` document, so two teachers submitting simultaneously overwrote each other's attendance sheets and edits on an existing date were not preloaded.
- **After**:
  1. `TeacherDashboard` automatically preloads previously saved attendance statuses whenever the teacher selects a subject or date.
  2. `fsSaveBulkAttendance` writes deterministic documents (`{date}_{subjectId}_{studentId}`) atomically in a single `writeBatch` along with updated student attendance aggregates.
  3. `subscribeAttendanceLive` streams updates immediately into `DirectorAttendanceRegister`, organizing records by class, subject, date, and alphabetically sorted student lists, plus a full Student × Subjects matrix per class.
