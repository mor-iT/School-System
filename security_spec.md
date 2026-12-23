# Security Specification & Payload-First TDD (Phase 0)

## 1. Data Invariants
1. **Default-Deny Baseline**: Any path not explicitly matched is denied for both reads and writes (`allow read, write: if false`).
2. **Verified Identity**: All writes and role-gated reads require an authenticated Firebase user with `request.auth.token.email_verified == true`.
3. **Immutable RBAC**: Users cannot self-assign `role: "director"` or `role: "teacher"` in `/users/{uid}` and cannot mutate their own `role` or `uid` after creation. Only the bootstrapped Director (`mor.j580@gmail.com` with `email_verified == true`) or an existing Director stored in `/users/{uid}` can create/update roles.
4. **PII Isolation**: Sensitive fields (`email`, `phoneNumber`, `birthDate`, `region`, `alley`, `street`, `houseNumber`) reside exclusively in `/students/{studentId}/private/info` and `/teachers/{teacherId}/private/info`, readable only by Directors or the linked owner. Plaintext passwords are never stored in Firestore.
5. **Relational Integrity**: Subjects require an existing parent class (`exists(/classes/{classId})`). Attendance and Grade records require existing `studentId` and `subjectId` documents and can only be written by verified Directors or Teachers.
6. **Temporal & Schema Integrity**: Every document enforces strict `hasAll` + `hasOnly` keys on create, `affectedKeys().hasOnly(...)` on update, bounded string/array `.size()` limits, `isValidId()` regex validation on document IDs, and server timestamps (`request.time`).
7. **Scoped List Queries**: Every `allow list` rule enforces explicit role or ownership evaluation (`isDirector()`, `isTeacher()`, or `resource.data.studentUid == request.auth.uid`), never delegating filtering solely to the client.
8. **Safe URL Schemes**: All `avatar` and `logo_path` URLs must match `^https?://` and stay within 500 characters.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Class | Target Path & Operation | Adversarial Payload | Expected Result |
|---|---|---|---|---|
| 1 | Unauthenticated Read | `GET /students/student-1` | `auth = null` | `PERMISSION_DENIED` |
| 2 | Unverified Email Spoofing | `GET /attendance/att-1` | `auth = { uid: "u1", token: { email: "mor.j580@gmail.com", email_verified: false } }` | `PERMISSION_DENIED` |
| 3 | Privilege Escalation on Create | `CREATE /users/studentUid` | `{ uid: "studentUid", email: "s@x.com", displayName: "S", role: "director", createdAt: NOW, updatedAt: NOW }` | `PERMISSION_DENIED` |
| 4 | Role Mutation on Update | `UPDATE /users/studentUid` | `{ role: "teacher", updatedAt: NOW }` | `PERMISSION_DENIED` |
| 5 | Shadow Field Injection | `CREATE /classes/cls-1` | `{ id: "cls-1", name: "Grade 1", gender: "boys", isVerified: true, createdAt: NOW }` | `PERMISSION_DENIED` |
| 6 | Cross-Student PII Theft | `GET /students/student-2/private/info` | Signed-in as `student-1` | `PERMISSION_DENIED` |
| 7 | Student Grade Forgery | `CREATE /grades/student-1_math_final` | Signed-in as `student-1`, `{ score: 100, ... }` | `PERMISSION_DENIED` |
| 8 | Student Attendance Forgery | `CREATE /attendance/2026-01-01_math_student-1` | Signed-in as `student-1`, `{ status: "present", ... }` | `PERMISSION_DENIED` |
| 9 | Out-of-Range Grade Score | `CREATE /grades/student-1_math_daily` | Signed-in as Teacher, `{ examType: "daily", score: 95, ... }` (max 50) | `PERMISSION_DENIED` |
| 10 | ID Poisoning / Resource Exhaustion | `CREATE /classes/<200-char-id>` | Document ID > 128 chars or containing invalid symbols | `PERMISSION_DENIED` |
| 11 | Javascript URL Injection | `CREATE /students/student-9` | `{ avatar: "javascript:alert(1)", ... }` | `PERMISSION_DENIED` |
| 12 | Client Timestamp Forgery | `CREATE /announcements/ann-1` | Signed-in as Director, `{ createdAt: Timestamp(2020-01-01) }` (not `request.time`) | `PERMISSION_DENIED` |
