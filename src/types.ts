/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SchoolSettings {
  school_name_ar: string;
  school_name_en: string;
  logo_path: string;
  logoPath?: string;
  alert_percent_1: number; // Warning 1
  alert_percent_2: number; // Warning 2
  alert_percent_3: number; // Exclusion Warning
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classId?: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  status: "present" | "late" | "absent";
  teacherName?: string;
  recordedByUid?: string;
  updatedAt?: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  subjectId: string;
  examType: "daily" | "monthly" | "final" | "course_work";
  score: number;
  recordedByUid?: string;
}

export interface Student {
  id: string;
  uid?: string;
  name: string;
  nickname?: string;
  email: string;
  password?: string; // Only used transiently in create/edit form payload; never persisted in plaintext
  gradeLevel: string;
  avatar: string;
  gender: "male" | "female";
  birthDate?: string;
  phoneNumber?: string;
  region?: string;
  alley?: string;
  street?: string;
  houseNumber?: string;
  gamePoints: number;
  gameLevel: number;
  currentRank: number;
  attendancePercentage?: number;
  absentDaysCount?: number;
}

export interface Teacher {
  id: string;
  uid?: string;
  name: string;
  email: string;
  password?: string; // Transient form input only; never returned or persisted in plaintext
  subject: string;
  avatar: string;
  assignedClasses: string[];
  subjectsList?: string[];
}

export interface Director {
  id: string;
  uid?: string;
  name: string;
  email: string;
  password?: string;
  avatar: string;
  isPrimary?: boolean;
}

export interface ClassSession {
  id: string;
  subject: string;
  subjectId: string;
  teacherName: string;
  room: string;
  startTime: string;
  durationMinutes: number;
  day: string;
  isActive: boolean;
}

export interface Assignment {
  id: string;
  title: string;
  subject: string;
  subjectId: string;
  dueDate: string;
  isCompleted: boolean;
  colorType: "red" | "yellow" | "blue";
  createdByUid?: string;
}

export interface AssignmentCompletion {
  id: string;
  assignmentId: string;
  studentId: string;
  studentUid?: string;
  isCompleted: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
  sender: string;
  classId?: string;
  subjectId?: string;
  createdByUid?: string;
}

export interface ClassEntity {
  id: string;
  name: string;
  gender: "boys" | "girls";
}

export interface SubjectEntity {
  id: string;
  name: string;
  classId: string;
}

export interface GameQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CustomChallenge {
  id: string;
  title: string;
  description: string;
  pointsPerQuestion: number; // 5 to 20
  timePerQuestion: number; // default 12s
  questionsCount: number; // 5 to 15
  iconType: "brain" | "code" | "science" | "math" | "trophy";
  badgeText: string;
  allowMultipleAttempts: boolean;
  visibility?: "public" | "school_only";
  colorTheme: "amber" | "blue" | "emerald" | "purple" | "rose";
  questions: GameQuestion[];
  createdAt: string;
}

export interface GamePlayRecord {
  id: string;
  gameId: string;
  studentId: string;
  studentUid?: string;
  studentName: string;
  studentAvatar: string;
  playerType?: "school" | "guest";
  playerNote?: string;
  score: number;
  correctCount?: number;
  totalQuestions?: number;
  date: string;
  timeSpentSeconds?: number;
}

export interface MonthlyChampion {
  id: string;
  monthName: string;
  year?: number;
  date: string;
  champion: {
    id: string;
    name: string;
    avatar: string;
    points: number;
    gradeLevel?: string;
  };
  runnerUp?: {
    id: string;
    name: string;
    avatar: string;
    points: number;
  };
  thirdPlace?: {
    id: string;
    name: string;
    avatar: string;
    points: number;
  };
}

export interface StudentRegistrationRequest {
  id: string;
  name: string;
  nickname?: string;
  email: string;
  gradeLevel: string;
  gradeLevelName?: string;
  gender: "male" | "female";
  birthDate?: string;
  phoneNumber: string;
  guardianName?: string;
  region?: string;
  alley?: string;
  street?: string;
  houseNumber?: string;
  notes?: string;
  status: "pending" | "approved" | "rejected";
  reviewedByName?: string;
  reviewedByUid?: string;
  rejectionReason?: string;
  approvedStudentId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SchoolData {
  students: Student[];
  teachers: Teacher[];
  directors: Director[];
  classes: ClassSession[];
  assignments: Assignment[];
  assignmentCompletions?: AssignmentCompletion[];
  announcements: Announcement[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  settings: SchoolSettings;
  classesList?: ClassEntity[];
  subjectsList?: SubjectEntity[];
  customChallenges?: CustomChallenge[];
  gamePlayRecords?: GamePlayRecord[];
  publicGameRecords?: GamePlayRecord[];
  monthlyChampions?: MonthlyChampion[];
  registrationRequests?: StudentRegistrationRequest[];
  _isFromCloud?: boolean;
}
