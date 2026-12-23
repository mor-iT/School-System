/**
 * Phase 0: Payload-First Security TDD Specification for Firestore Security Rules.
 * Verifies that all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Designed to run against the Firebase Firestore Rules Emulator (@firebase/rules-unit-testing).
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
    role?: 'director' | 'teacher' | 'student';
  };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read of Students Collection',
    operation: 'get',
    path: '/students/student-1',
    actor: { uid: null },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Email Spoofing Without email_verified == true',
    operation: 'get',
    path: '/attendance/2026-12-08_sub-1_student-1',
    actor: { uid: 'spoof-uid', email: 'mor.j580@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned Director Role on User Profile Create',
    operation: 'create',
    path: '/users/student-uid-1',
    actor: { uid: 'student-uid-1', email: 'student@school.com', email_verified: true },
    payload: {
      uid: 'student-uid-1',
      email: 'student@school.com',
      displayName: 'Attacker',
      role: 'director',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Privilege Escalation via Role Update',
    operation: 'update',
    path: '/users/student-uid-1',
    actor: { uid: 'student-uid-1', email: 'student@school.com', email_verified: true, role: 'student' },
    payload: {
      role: 'teacher',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Class Creation',
    operation: 'create',
    path: '/classes/class-1',
    actor: { uid: 'director-uid', email: 'mor.j580@gmail.com', email_verified: true, role: 'director' },
    payload: {
      id: 'class-1',
      name: 'الصف الأول',
      gender: 'boys',
      isVerified: true,
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-Student PII Theft',
    operation: 'get',
    path: '/students/student-2/private/info',
    actor: { uid: 'student-uid-1', email: 's1@school.com', email_verified: true, role: 'student' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Student Forging Own Final Grade',
    operation: 'create',
    path: '/grades/student-1_sub-1_final',
    actor: { uid: 'student-uid-1', email: 's1@school.com', email_verified: true, role: 'student' },
    payload: {
      id: 'student-1_sub-1_final',
      studentId: 'student-1',
      subjectId: 'sub-1',
      examType: 'final',
      score: 100,
      recordedByUid: 'student-uid-1',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Student Forging Attendance Record',
    operation: 'create',
    path: '/attendance/2026-12-08_sub-1_student-1',
    actor: { uid: 'student-uid-1', email: 's1@school.com', email_verified: true, role: 'student' },
    payload: {
      id: '2026-12-08_sub-1_student-1',
      studentId: 'student-1',
      classId: 'class-1',
      subjectId: 'sub-1',
      date: '2026-12-08',
      status: 'present',
      teacherName: 'Fake Teacher',
      recordedByUid: 'student-uid-1',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Out-of-Range Daily Exam Score (> 50)',
    operation: 'create',
    path: '/grades/student-1_sub-1_daily',
    actor: { uid: 'teacher-uid-1', email: 't1@school.com', email_verified: true, role: 'teacher' },
    payload: {
      id: 'student-1_sub-1_daily',
      studentId: 'student-1',
      subjectId: 'sub-1',
      examType: 'daily',
      score: 95,
      recordedByUid: 'teacher-uid-1',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Document ID Poisoning (> 128 chars / invalid characters)',
    operation: 'create',
    path: '/classes/' + 'a'.repeat(160),
    actor: { uid: 'director-uid', email: 'mor.j580@gmail.com', email_verified: true, role: 'director' },
    payload: {
      id: 'a'.repeat(160),
      name: 'Overflow Class',
      gender: 'boys',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unsafe javascript: Protocol in Student Avatar URL',
    operation: 'create',
    path: '/students/student-9',
    actor: { uid: 'director-uid', email: 'mor.j580@gmail.com', email_verified: true, role: 'director' },
    payload: {
      id: 'student-9',
      name: 'Test',
      nickname: '',
      gradeLevel: 'class-1',
      avatar: 'javascript:alert(1)',
      gender: 'male',
      gamePoints: 0,
      gameLevel: 1,
      currentRank: 1,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery on Announcement Create',
    operation: 'create',
    path: '/announcements/ann-1',
    actor: { uid: 'director-uid', email: 'mor.j580@gmail.com', email_verified: true, role: 'director' },
    payload: {
      id: 'ann-1',
      title: 'Backdated Notice',
      content: 'Forged timestamp',
      date: '2020-01-01',
      sender: 'Admin',
      createdByUid: 'director-uid',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
];
