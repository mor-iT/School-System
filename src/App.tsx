/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from "react";
import { RefreshCw } from "lucide-react";
import {
  SchoolData,
  Student,
  Teacher,
  Director,
  SchoolSettings,
  CustomChallenge,
  GamePlayRecord,
  AttendanceRecord,
  GradeRecord,
  ClassEntity,
  StudentRegistrationRequest,
} from "./types";
import LoginPortal from "./components/LoginPortal";
import StudentRegistrationView, {
  StudentRegistrationPayload,
} from "./components/StudentRegistrationView";
import StudentDashboard from "./components/StudentDashboard";
import TeacherDashboard from "./components/TeacherDashboard";
import DirectorDashboard from "./components/DirectorDashboard";
import GamesPortal, {
  ChallengeCompletionMeta,
  GuestChallengeSubmission,
} from "./components/GamesPortal";
import {
  DEFAULT_SETTINGS,
  EMPTY_SCHOOL_DATA,
  subscribeAuthState,
  signInWithGoogleFirebase,
  resolveFirebaseUserRole,
  firebaseSignOut,
  loadRoleSchoolData,
  subscribeAttendanceLive,
  subscribeRegistrationRequestsLive,
  fsLoadPublicGamesPortalData,
  fsSubmitGuestGameRecord,
  fsDeletePublicGameRecord,
  fsSaveSettings,
  fsAddClass,
  fsDeleteClass,
  fsAddSubject,
  fsDeleteSubject,
  fsAddStudent,
  fsEditStudent,
  fsDeleteStudent,
  fsAddTeacher,
  fsDeleteTeacher,
  fsAddDirector,
  fsDeleteDirector,
  fsSyncAllRoleInvites,
  InviteSyncReport,
  fsSaveBulkAttendance,
  fsSaveGrade,
  fsDeleteGrade,
  fsAddAssignment,
  fsToggleAssignmentCompletion,
  fsAddAnnouncement,
  fsAddCustomChallenge,
  fsDeleteCustomChallenge,
  fsCompleteGameAtomic,
  fsResetMonthlyPoints,
  fsSubmitStudentRegistrationRequest,
  fsApproveStudentRegistrationRequest,
  fsRejectStudentRegistrationRequest,
  fsDeleteStudentRegistrationRequest,
} from "./lib/firebase";
import {
  DEFAULT_DIRECTOR_AVATAR,
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_STUDENT_AVATAR,
  DEFAULT_TEACHER_AVATAR,
  sanitizeImageUrl,
} from "./utils/validation";

type UserRole = "student" | "teacher" | "director";
type SessionMode = "firebase" | "server" | null;

function recalculateRanks(students: Student[]): Student[] {
  const sorted = [...students].sort((a, b) => b.gamePoints - a.gamePoints);
  return students.map((student) => {
    const idx = sorted.findIndex((s) => s.id === student.id);
    return {
      ...student,
      currentRank: idx + 1,
    };
  });
}

function recalculateAttendanceAggregates(
  students: Student[],
  attendance: AttendanceRecord[]
): Student[] {
  return students.map((s) => {
    const studentAtts = attendance.filter((a) => a.studentId === s.id);
    if (studentAtts.length === 0) {
      return { ...s, absentDaysCount: 0, attendancePercentage: 100 };
    }
    const absentCount = studentAtts.filter((a) => a.status === "absent").length;
    const presentCount = studentAtts.filter(
      (a) => a.status === "present" || a.status === "late"
    ).length;
    return {
      ...s,
      absentDaysCount: absentCount,
      attendancePercentage: Math.round((presentCount / studentAtts.length) * 100),
    };
  });
}

function resolveUserEntity(
  role: UserRole,
  linkedEntityId: string,
  schoolData: SchoolData,
  fallbackName: string,
  fallbackEmail: string,
  fallbackAvatar?: string
): Student | Teacher | Director {
  if (role === "student") {
    const found = schoolData.students.find((s) => s.id === linkedEntityId) || schoolData.students[0];
    if (found) return found;
    return {
      id: linkedEntityId,
      name: fallbackName,
      email: fallbackEmail,
      gradeLevel: "",
      avatar: sanitizeImageUrl(fallbackAvatar, DEFAULT_STUDENT_AVATAR),
      gamePoints: 0,
      gameLevel: 1,
      currentRank: 1,
    };
  }
  if (role === "teacher") {
    const found = schoolData.teachers.find((t) => t.id === linkedEntityId) || schoolData.teachers[0];
    if (found) return found;
    return {
      id: linkedEntityId,
      name: fallbackName,
      email: fallbackEmail,
      subject: "",
      avatar: sanitizeImageUrl(fallbackAvatar, DEFAULT_TEACHER_AVATAR),
      assignedClasses: [],
      subjectsList: [],
    };
  }
  const found = schoolData.directors.find((d) => d.id === linkedEntityId) || schoolData.directors[0];
  if (found) return found;
  return {
    id: linkedEntityId || "director-main",
    name: fallbackName || "المدير العام",
    email: fallbackEmail,
    avatar: sanitizeImageUrl(fallbackAvatar, DEFAULT_DIRECTOR_AVATAR),
  };
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [sessionMode, setSessionMode] = useState<SessionMode>(null);
  // Bearer token is stored strictly in React memory (never persisted to localStorage)
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [linkedEntityId, setLinkedEntityId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<Student | Teacher | Director | null>(null);
  const [data, setData] = useState<SchoolData>(EMPTY_SCHOOL_DATA);
  const [publicSettings, setPublicSettings] = useState<SchoolSettings>(DEFAULT_SETTINGS);
  const [publicChallenges, setPublicChallenges] = useState<CustomChallenge[]>([]);
  const [publicGameRecords, setPublicGameRecords] = useState<GamePlayRecord[]>([]);
  const [publicClassesList, setPublicClassesList] = useState<ClassEntity[]>([]);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [serverAuthAvailable, setServerAuthAvailable] = useState(false);
  const [viewingGames, setViewingGames] = useState(false);
  const [viewingPublicGames, setViewingPublicGames] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get("mode") === "games";
    } catch {
      return false;
    }
  });
  const [viewingRegistration, setViewingRegistration] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get("mode") === "register";
    } catch {
      return false;
    }
  });
  const [isLiveSynced, setIsLiveSynced] = useState(false);
  const [flashMsg, setFlashMsg] = useState<string | null>(null);

  const triggerFlashMessage = useCallback((msg: string) => {
    setFlashMsg(msg);
    setTimeout(() => {
      setFlashMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Load non-PII school branding, public competitions, classes list, and public leaderboard for guests
  const loadPublicPortal = useCallback(async () => {
    try {
      const cloudPub = await fsLoadPublicGamesPortalData();
      setPublicSettings((prev) => ({ ...prev, ...cloudPub.settings }));
      setPublicChallenges(cloudPub.customChallenges);
      setPublicGameRecords(cloudPub.publicGameRecords);
      if (Array.isArray(cloudPub.classesList)) {
        setPublicClassesList(cloudPub.classesList);
      }
    } catch {
      // Ignore cloud read error and attempt optional Express API fallback
    }

    try {
      const res = await fetch("/api/public/games");
      if (res.ok) {
        const srv = await res.json();
        if (srv?.settings) {
          setPublicSettings((prev) => ({ ...prev, ...srv.settings }));
        }
        if (Array.isArray(srv?.customChallenges) && srv.customChallenges.length > 0) {
          setPublicChallenges((prev) => (prev.length > 0 ? prev : srv.customChallenges));
        }
        if (Array.isArray(srv?.publicGameRecords) && srv.publicGameRecords.length > 0) {
          setPublicGameRecords((prev) => (prev.length > 0 ? prev : srv.publicGameRecords));
        }
        if (Array.isArray(srv?.classesList) && srv.classesList.length > 0) {
          setPublicClassesList((prev) => (prev.length > 0 ? prev : srv.classesList));
        }
      }
    } catch {
      // Expected on static Vercel deployments
    }
  }, []);

  // Authenticated helper for Express server mode
  const serverRequest = useCallback(
    async (path: string, options: RequestInit = {}, tokenOverride?: string) => {
      const token = tokenOverride ?? serverToken;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...((options.headers as Record<string, string>) || {}),
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await fetch(path, { ...options, headers });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || "تعذر تنفيذ العملية على الخادم.");
      }
      return payload;
    },
    [serverToken]
  );

  // Check optional Express backend auth status & load public games portal data on mount
  useEffect(() => {
    let active = true;
    loadPublicPortal();
    fetch("/api/auth/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (!active || !info) return;
        setServerAuthAvailable(true);
        setNeedsAdminSetup(Boolean(info.needsAdminSetup));
        if (info.settings) {
          setPublicSettings((prev) => ({ ...prev, ...info.settings }));
        }
      })
      .catch(() => {
        if (active) setServerAuthAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [loadPublicPortal]);

  // Restore verified Firebase Auth session cleanly on mount
  useEffect(() => {
    const unsubscribe = subscribeAuthState(async (fbUser) => {
      if (!fbUser) {
        setSessionMode((prev) => {
          if (prev === "firebase") {
            setUserRole(null);
            setLinkedEntityId(null);
            setCurrentUser(null);
            setViewingGames(false);
            setData(EMPTY_SCHOOL_DATA);
            return null;
          }
          return prev;
        });
        setAuthReady(true);
        return;
      }

      try {
        const identity = await resolveFirebaseUserRole(fbUser);
        const loaded = await loadRoleSchoolData(identity.role, identity.linkedEntityId);
        const entity = resolveUserEntity(
          identity.role,
          identity.linkedEntityId,
          loaded,
          identity.displayName,
          identity.email,
          fbUser.photoURL || undefined
        );
        setSessionMode("firebase");
        setUserRole(identity.role);
        setLinkedEntityId(identity.linkedEntityId);
        setCurrentUser(entity);
        setData(loaded);
        setPublicSettings(loaded.settings);
      } catch (err) {
        console.warn("Firebase session restore skipped:", err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Realtime Attendance stream in Firebase mode so Director receives teacher uploads instantly
  useEffect(() => {
    if (sessionMode !== "firebase" || !userRole || !linkedEntityId) {
      setIsLiveSynced(false);
      return;
    }

    const unsubscribe = subscribeAttendanceLive(
      userRole,
      linkedEntityId,
      (liveAttendance) => {
        setIsLiveSynced(true);
        setData((prev) => ({
          ...prev,
          attendance: liveAttendance,
          students: recalculateAttendanceAggregates(prev.students, liveAttendance),
        }));
      },
      (err) => {
        console.warn("Attendance live stream interrupted:", err);
        setIsLiveSynced(false);
      }
    );

    return () => {
      unsubscribe();
      setIsLiveSynced(false);
    };
  }, [sessionMode, userRole, linkedEntityId]);

  // Realtime incoming student registration requests stream for Director in Firebase mode
  useEffect(() => {
    if (sessionMode !== "firebase" || userRole !== "director") {
      return;
    }

    const unsubscribe = subscribeRegistrationRequestsLive(
      (liveRequests) => {
        setData((prev) => ({
          ...prev,
          registrationRequests: liveRequests,
        }));
      },
      (err) => {
        console.warn("Registration requests live stream interrupted:", err);
      }
    );

    return () => unsubscribe();
  }, [sessionMode, userRole]);

  const handleGoogleLogin = async () => {
    const identity = await signInWithGoogleFirebase();
    const loaded = await loadRoleSchoolData(identity.role, identity.linkedEntityId);
    const entity = resolveUserEntity(
      identity.role,
      identity.linkedEntityId,
      loaded,
      identity.displayName,
      identity.email
    );
    setSessionMode("firebase");
    setServerToken(null);
    setUserRole(identity.role);
    setLinkedEntityId(identity.linkedEntityId);
    setCurrentUser(entity);
    setData(loaded);
    setPublicSettings(loaded.settings);
    triggerFlashMessage(
      identity.migratedLegacy
        ? "تم تسجيل الدخول وترحيل بيانات المدرسة السابقة بأمان إلى القاعدة المحمية."
        : `أهلاً بك، ${entity.name}!`
    );
  };

  const handlePasswordLogin = async (email: string, password: string) => {
    const loginRes = await serverRequest("/api/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const token = loginRes.token as string;
    const role = loginRes.role as UserRole;
    const user = loginRes.user as Student | Teacher | Director;
    const loaded = (await serverRequest("/api/data", { method: "GET" }, token)) as SchoolData;

    setSessionMode("server");
    setServerToken(token);
    setUserRole(role);
    setLinkedEntityId(user.id);
    setCurrentUser(user);
    setData(loaded);
    setPublicSettings(loaded.settings);
    triggerFlashMessage(`أهلاً بك، ${user.name}!`);
  };

  const handleClaimAdmin = async (name: string, email: string, password: string) => {
    const claimRes = await serverRequest("/api/auth/claim-admin", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    const token = claimRes.token as string;
    const user = claimRes.user as Director;
    const loaded = (await serverRequest("/api/data", { method: "GET" }, token)) as SchoolData;

    setNeedsAdminSetup(false);
    setSessionMode("server");
    setServerToken(token);
    setUserRole("director");
    setLinkedEntityId(user.id);
    setCurrentUser(user);
    setData(loaded);
    setPublicSettings(loaded.settings);
    triggerFlashMessage("تم إعداد حساب المدير وتشفير كلمة المرور بنجاح.");
  };

  const handleLogout = async () => {
    const prevMode = sessionMode;
    setSessionMode(null);
    setServerToken(null);
    setUserRole(null);
    setLinkedEntityId(null);
    setCurrentUser(null);
    setViewingGames(false);
    setIsLiveSynced(false);
    setData(EMPTY_SCHOOL_DATA);
    if (prevMode === "firebase") {
      await firebaseSignOut().catch(() => {});
    }
  };

  // ============================================================================
  // Domain Actions (Firebase Atomic Collections or Authenticated Express API)
  // ============================================================================

  const handleToggleTask = async (assignmentId: string) => {
    if (!currentUser || userRole !== "student") return;
    try {
      if (sessionMode === "firebase") {
        const existingComp = (data.assignmentCompletions || []).find(
          (c) => c.assignmentId === assignmentId && c.studentId === currentUser.id
        );
        const currentAssignment = data.assignments.find((a) => a.id === assignmentId);
        const currentlyCompleted = existingComp
          ? existingComp.isCompleted
          : Boolean(currentAssignment?.isCompleted);
        const savedComp = await fsToggleAssignmentCompletion(
          assignmentId,
          currentUser.id,
          currentlyCompleted,
          Boolean(existingComp)
        );
        setData((prev) => ({
          ...prev,
          assignmentCompletions: [
            ...(prev.assignmentCompletions || []).filter((c) => c.id !== savedComp.id),
            savedComp,
          ],
          assignments: prev.assignments.map((a) =>
            a.id === assignmentId ? { ...a, isCompleted: savedComp.isCompleted } : a
          ),
        }));
      } else if (sessionMode === "server") {
        const res = await serverRequest(`/api/assignments/${assignmentId}/toggle`, {
          method: "POST",
        });
        const nextVal = Boolean(res.isCompleted);
        setData((prev) => ({
          ...prev,
          assignments: prev.assignments.map((a) =>
            a.id === assignmentId ? { ...a, isCompleted: nextVal } : a
          ),
        }));
      }
      triggerFlashMessage("تم تحديث حالة الواجب بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر تحديث حالة الواجب.");
    }
  };

  const handleSaveGrade = async (grade: {
    studentId: string;
    subjectId: string;
    examType: "daily" | "monthly" | "final" | "course_work";
    score: number;
  }) => {
    try {
      let saved: GradeRecord;
      if (sessionMode === "firebase") {
        saved = await fsSaveGrade(grade, data.grades);
      } else {
        saved = await serverRequest("/api/grades", {
          method: "POST",
          body: JSON.stringify(grade),
        });
      }
      setData((prev) => {
        const exists = prev.grades.some((g) => g.id === saved.id);
        return {
          ...prev,
          grades: exists
            ? prev.grades.map((g) => (g.id === saved.id ? saved : g))
            : [...prev.grades, saved],
        };
      });
      triggerFlashMessage("تم حفظ الدرجة الأكاديمية بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حفظ الدرجة.");
    }
  };

  const handleDeleteGrade = async (id: string) => {
    try {
      if (sessionMode === "firebase") {
        await fsDeleteGrade(id);
      } else {
        await serverRequest(`/api/grades/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        grades: prev.grades.filter((g) => g.id !== id),
      }));
      triggerFlashMessage("تم حذف الدرجة بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف الدرجة.");
    }
  };

  const handleSaveBulkAttendance = async (
    records: {
      studentId: string;
      classId?: string;
      subjectId: string;
      date: string;
      status: "present" | "late" | "absent";
      teacherName: string;
    }[]
  ) => {
    if (records.length === 0) return;
    try {
      if (sessionMode === "firebase") {
        const saved = await fsSaveBulkAttendance(records, data.attendance);
        const byId = new Map<string, AttendanceRecord>(data.attendance.map((a) => [a.id, a]));
        saved.forEach((rec) => byId.set(rec.id, rec));
        const mergedAttendance: AttendanceRecord[] = Array.from(byId.values());
        setData((prev) => ({
          ...prev,
          attendance: mergedAttendance,
          students: recalculateAttendanceAggregates(prev.students, mergedAttendance),
        }));
      } else {
        const res = await serverRequest("/api/attendance", {
          method: "POST",
          body: JSON.stringify({ records }),
        });
        const savedList: AttendanceRecord[] = Array.isArray(res.records) ? res.records : [res];
        const byId = new Map<string, AttendanceRecord>(data.attendance.map((a) => [a.id, a]));
        savedList.forEach((rec) => byId.set(rec.id, rec));
        const mergedAttendance: AttendanceRecord[] = Array.from(byId.values());
        setData((prev) => ({
          ...prev,
          attendance: mergedAttendance,
          students: recalculateAttendanceAggregates(prev.students, mergedAttendance),
        }));
      }
      triggerFlashMessage("تم رفع كشف الحضور والغياب وإرساله مباشرة إلى سجل المدير.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حفظ كشف الحضور والغياب.");
    }
  };

  const handleSaveAttendance = async (att: {
    studentId: string;
    classId?: string;
    subjectId: string;
    date: string;
    status: "present" | "late" | "absent";
    teacherName: string;
  }) => {
    await handleSaveBulkAttendance([att]);
  };

  const handleAddStudent = async (student: any) => {
    try {
      let created: Student;
      if (sessionMode === "firebase") {
        created = await fsAddStudent(student, data.students.length);
      } else {
        created = await serverRequest("/api/students", {
          method: "POST",
          body: JSON.stringify(student),
        });
      }
      setData((prev) => ({
        ...prev,
        students: recalculateRanks([...prev.students, created]),
      }));
      triggerFlashMessage("تمت إضافة حساب الطالب بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر إضافة الطالب.");
    }
  };

  const handleEditStudent = async (id: string, updates: any) => {
    const existing = data.students.find((s) => s.id === id);
    if (!existing) return;
    try {
      let updated: Student;
      if (sessionMode === "firebase") {
        updated = await fsEditStudent(id, updates, existing);
      } else {
        updated = await serverRequest(`/api/students/${id}`, {
          method: "PUT",
          body: JSON.stringify(updates),
        });
      }
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === id ? updated : s)),
      }));
      triggerFlashMessage("تم تحديث بيانات الطالب بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر تحديث بيانات الطالب.");
    }
  };

  const handleDeleteStudent = async (id: string) => {
    const target = data.students.find((s) => s.id === id);
    try {
      if (sessionMode === "firebase") {
        const attIds = data.attendance.filter((a) => a.studentId === id).map((a) => a.id);
        const gradeIds = data.grades.filter((g) => g.studentId === id).map((g) => g.id);
        await fsDeleteStudent(id, target?.email || "", attIds, gradeIds);
      } else {
        await serverRequest(`/api/students/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        students: recalculateRanks(prev.students.filter((s) => s.id !== id)),
        attendance: prev.attendance.filter((a) => a.studentId !== id),
        grades: prev.grades.filter((g) => g.studentId !== id),
      }));
      triggerFlashMessage("تم حذف حساب الطالب بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف الطالب.");
    }
  };

  const handleAddTeacher = async (teacher: any) => {
    try {
      let created: Teacher;
      if (sessionMode === "firebase") {
        created = await fsAddTeacher(teacher, data.subjectsList || [], data.classesList || []);
      } else {
        created = await serverRequest("/api/teachers", {
          method: "POST",
          body: JSON.stringify(teacher),
        });
      }
      setData((prev) => ({
        ...prev,
        teachers: [...prev.teachers, created],
      }));
      triggerFlashMessage("تمت إضافة حساب الأستاذ بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر إضافة الأستاذ.");
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    const target = data.teachers.find((t) => t.id === id);
    try {
      if (sessionMode === "firebase") {
        await fsDeleteTeacher(id, target?.email || "");
      } else {
        await serverRequest(`/api/teachers/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== id),
      }));
      triggerFlashMessage("تم حذف حساب الأستاذ مع الاحتفاظ بسجلات حضور ودرجات الطلاب.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف الأستاذ.");
    }
  };

  const handleAddDirector = async (directorInput: {
    name: string;
    email: string;
    password?: string;
  }) => {
    try {
      let created: Director;
      if (sessionMode === "firebase") {
        created = await fsAddDirector({
          name: directorInput.name,
          email: directorInput.email,
        });
      } else {
        created = await serverRequest("/api/directors", {
          method: "POST",
          body: JSON.stringify(directorInput),
        });
      }
      setData((prev) => ({
        ...prev,
        directors: [...(prev.directors || []).filter((d) => d.id !== created.id), created],
      }));
      triggerFlashMessage(`تمت إضافة المدير (${created.name}) ومنحه صلاحيات الإدارة بنجاح.`);
    } catch (err: any) {
      const msg = err?.message || "تعذر إضافة حساب المدير.";
      triggerFlashMessage(msg);
      throw new Error(msg);
    }
  };

  const handleDeleteDirector = async (id: string) => {
    const target = (data.directors || []).find((d) => d.id === id);
    try {
      if (sessionMode === "firebase") {
        await fsDeleteDirector(id, target?.email || "");
      } else {
        await serverRequest(`/api/directors/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        directors: (prev.directors || []).filter((d) => d.id !== id),
      }));
      triggerFlashMessage("تم حذف حساب المدير وسحب صلاحياته فوراً.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف حساب المدير.");
    }
  };

  const handleSyncLegacyInvites = async (): Promise<InviteSyncReport | null> => {
    try {
      if (sessionMode === "firebase") {
        const report = await fsSyncAllRoleInvites(
          data.students,
          data.teachers,
          data.directors || []
        );
        if (report.importedLegacyStudents > 0 || report.importedLegacyTeachers > 0) {
          const refreshed = await loadRoleSchoolData("director", linkedEntityId || "director-main");
          setData(refreshed);
        }
        triggerFlashMessage(
          `تمت مزامنة وتفعيل دخول ${report.syncedCount} حساباً بنجاح${
            report.importedLegacyStudents > 0
              ? ` (واستيراد ${report.importedLegacyStudents} طالب من السجل القديم)`
              : ""
          }.`
        );
        return report;
      }

      const isPlaceholder = (em: string) => {
        const low = (em || "").trim().toLowerCase();
        return (
          !low ||
          !low.includes("@") ||
          low.endsWith("@school.local") ||
          low.endsWith("@school.com") ||
          low.endsWith("@jawadain.com") ||
          low.endsWith("@example.com")
        );
      };
      const nonGoogleAccounts: InviteSyncReport["nonGoogleAccounts"] = [
        ...data.students
          .filter((s) => isPlaceholder(s.email))
          .map((s) => ({ name: s.name, email: s.email, role: "student" as const })),
        ...data.teachers
          .filter((t) => isPlaceholder(t.email))
          .map((t) => ({ name: t.name, email: t.email, role: "teacher" as const })),
      ];
      const report: InviteSyncReport = {
        syncedCount: data.students.length + data.teachers.length + (data.directors || []).length,
        importedLegacyStudents: 0,
        importedLegacyTeachers: 0,
        nonGoogleAccounts,
      };
      triggerFlashMessage(`تم فحص ${report.syncedCount} حساباً في النظام المحلي بنجاح.`);
      return report;
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر مزامنة صلاحيات الدخول للحسابات القديمة.");
      return null;
    }
  };

  const handleAddClass = async (classObj: { name: string; gender: "boys" | "girls" }) => {
    try {
      const created =
        sessionMode === "firebase"
          ? await fsAddClass(classObj)
          : await serverRequest("/api/classes-list", {
              method: "POST",
              body: JSON.stringify(classObj),
            });
      setData((prev) => ({
        ...prev,
        classesList: [...(prev.classesList || []), created],
      }));
      triggerFlashMessage("تمت إضافة الصف الدراسي بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر إضافة الصف الدراسي.");
    }
  };

  const handleDeleteClass = async (id: string) => {
    try {
      if (sessionMode === "firebase") {
        const subIds = (data.subjectsList || []).filter((s) => s.classId === id).map((s) => s.id);
        await fsDeleteClass(id, subIds);
      } else {
        await serverRequest(`/api/classes-list/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        classesList: (prev.classesList || []).filter((c) => c.id !== id),
        subjectsList: (prev.subjectsList || []).filter((s) => s.classId !== id),
      }));
      triggerFlashMessage("تم حذف الصف الدراسي بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف الصف الدراسي.");
    }
  };

  const handleAddSubject = async (subjectObj: { name: string; classId: string }) => {
    try {
      const created =
        sessionMode === "firebase"
          ? await fsAddSubject(subjectObj)
          : await serverRequest("/api/subjects-list", {
              method: "POST",
              body: JSON.stringify(subjectObj),
            });
      setData((prev) => ({
        ...prev,
        subjectsList: [...(prev.subjectsList || []), created],
      }));
      triggerFlashMessage("تمت إضافة المادة الدراسية بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر إضافة المادة.");
    }
  };

  const handleDeleteSubject = async (id: string) => {
    try {
      if (sessionMode === "firebase") {
        await fsDeleteSubject(id);
      } else {
        await serverRequest(`/api/subjects-list/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        subjectsList: (prev.subjectsList || []).filter((s) => s.id !== id),
      }));
      triggerFlashMessage("تم حذف المادة الدراسية بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف المادة.");
    }
  };

  const handleAddAssignment = async (assignment: any) => {
    try {
      const created =
        sessionMode === "firebase"
          ? await fsAddAssignment(assignment)
          : await serverRequest("/api/assignments", {
              method: "POST",
              body: JSON.stringify(assignment),
            });
      setData((prev) => ({
        ...prev,
        assignments: [created, ...prev.assignments],
      }));
      triggerFlashMessage("تم نشر الواجب الدراسي بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر نشر الواجب.");
    }
  };

  const handleAddAnnouncement = async (announcement: any) => {
    try {
      const created =
        sessionMode === "firebase"
          ? await fsAddAnnouncement(announcement)
          : await serverRequest("/api/announcements", {
              method: "POST",
              body: JSON.stringify(announcement),
            });
      setData((prev) => ({
        ...prev,
        announcements: [created, ...prev.announcements],
      }));
      triggerFlashMessage("تم نشر الإعلان بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر نشر الإعلان.");
    }
  };

  const handleSaveSettings = async (settings: SchoolSettings) => {
    try {
      const saved =
        sessionMode === "firebase"
          ? await fsSaveSettings(settings)
          : await serverRequest("/api/settings", {
              method: "POST",
              body: JSON.stringify(settings),
            });
      setData((prev) => ({ ...prev, settings: saved }));
      setPublicSettings(saved);
      triggerFlashMessage("تم تحديث إعدادات المدرسة بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حفظ الإعدادات.");
    }
  };

  // Single atomic completion for signed-in student in GamesPortal
  const handleCompleteChallenge = async (
    points: number,
    gameId: string,
    meta?: ChallengeCompletionMeta
  ) => {
    if (!currentUser || userRole !== "student") return;
    try {
      if (sessionMode === "firebase") {
        const { updatedStudent, playRecord, publicRecord } = await fsCompleteGameAtomic(
          currentUser as Student,
          points,
          gameId,
          meta
        );
        setData((prev) => {
          const updatedStudents = recalculateRanks(
            prev.students.map((s) => (s.id === updatedStudent.id ? updatedStudent : s))
          );
          const refreshedSelf = updatedStudents.find((s) => s.id === updatedStudent.id);
          if (refreshedSelf) setCurrentUser(refreshedSelf);
          return {
            ...prev,
            students: updatedStudents,
            gamePlayRecords: [playRecord, ...(prev.gamePlayRecords || [])],
            publicGameRecords: publicRecord
              ? [publicRecord, ...(prev.publicGameRecords || [])]
              : prev.publicGameRecords || [],
          };
        });
        if (publicRecord) {
          setPublicGameRecords((prev) => [publicRecord, ...prev]);
        }
      } else {
        const res = await serverRequest(`/api/students/${currentUser.id}/game-points`, {
          method: "POST",
          body: JSON.stringify({
            points,
            gameId,
            isPublicChallenge: meta?.isPublicChallenge !== false,
            correctCount: meta?.correctCount,
            totalQuestions: meta?.totalQuestions,
          }),
        });
        const updatedStudent = res.student as Student;
        const playRecord = res.playRecord;
        const publicRecord = res.publicRecord;
        setCurrentUser(updatedStudent);
        setData((prev) => ({
          ...prev,
          students: recalculateRanks(
            prev.students.map((s) => (s.id === updatedStudent.id ? updatedStudent : s))
          ),
          gamePlayRecords: playRecord
            ? [playRecord, ...(prev.gamePlayRecords || [])]
            : prev.gamePlayRecords || [],
          publicGameRecords: publicRecord
            ? [publicRecord, ...(prev.publicGameRecords || [])]
            : prev.publicGameRecords || [],
        }));
        if (publicRecord) {
          setPublicGameRecords((prev) => [publicRecord, ...prev]);
        }
      }
      triggerFlashMessage(`عمل رائع! كسبت ${points} نقطة إضافية في رصيدك.`);
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر تسجيل نقاط التحدي.");
    }
  };

  // Unauthenticated external guest competition submission
  const handleCompleteGuestChallenge = async (submission: GuestChallengeSubmission) => {
    let savedRecord: GamePlayRecord | null = null;
    try {
      savedRecord = await fsSubmitGuestGameRecord(submission);
    } catch (fbErr) {
      if (serverAuthAvailable) {
        const res = await fetch("/api/public/games/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(submission),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload?.error || "تعذر حفظ نتيجتك في لوحة المتصدرين.");
        }
        savedRecord = payload.record as GamePlayRecord;
      } else {
        throw fbErr;
      }
    }

    if (savedRecord) {
      const finalRec = savedRecord;
      setPublicGameRecords((prev) => [finalRec, ...prev]);
      triggerFlashMessage(`تم حفظ نتيجتك (+${finalRec.score} نقطة) في لوحة المتصدرين باسم ${finalRec.studentName}.`);
    }
  };

  const handleDeletePublicGameRecord = async (recordId: string) => {
    try {
      if (sessionMode === "firebase") {
        await fsDeletePublicGameRecord(recordId);
      } else {
        await serverRequest(`/api/public/games/records/${recordId}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        publicGameRecords: (prev.publicGameRecords || []).filter((r) => r.id !== recordId),
      }));
      setPublicGameRecords((prev) => prev.filter((r) => r.id !== recordId));
      triggerFlashMessage("تم حذف النتيجة من لوحة المسابقات بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف النتيجة.");
    }
  };

  const handleAddCustomChallenge = async (challenge: CustomChallenge) => {
    try {
      const created =
        sessionMode === "firebase"
          ? await fsAddCustomChallenge(challenge)
          : await serverRequest("/api/challenges", {
              method: "POST",
              body: JSON.stringify(challenge),
            });
      setData((prev) => ({
        ...prev,
        customChallenges: [created, ...(prev.customChallenges || [])],
      }));
      if (created.visibility === "public") {
        setPublicChallenges((prev) => [created, ...prev]);
      }
      triggerFlashMessage(
        created.visibility === "public"
          ? "تم نشر المسابقة العامة بنجاح للطلاب والزوار."
          : "تم نشر المسابقة بنجاح لطلاب المدرسة فقط."
      );
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر نشر التحدي.");
    }
  };

  const handleDeleteCustomChallenge = async (challengeId: string) => {
    try {
      if (sessionMode === "firebase") {
        await fsDeleteCustomChallenge(challengeId);
      } else {
        await serverRequest(`/api/challenges/${challengeId}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        customChallenges: (prev.customChallenges || []).filter((c) => c.id !== challengeId),
      }));
      setPublicChallenges((prev) => prev.filter((c) => c.id !== challengeId));
      triggerFlashMessage("تم حذف التحدي بنجاح.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف التحدي.");
    }
  };

  const handleResetMonthlyPoints = async (monthName: string) => {
    try {
      if (sessionMode === "firebase") {
        const playIds = (data.gamePlayRecords || []).map((r) => r.id);
        const { championRecord, resetStudents } = await fsResetMonthlyPoints(
          monthName,
          data.students,
          playIds
        );
        setData((prev) => ({
          ...prev,
          students: resetStudents,
          monthlyChampions: [championRecord, ...(prev.monthlyChampions || [])],
          gamePlayRecords: [],
        }));
      } else {
        const res = await serverRequest("/api/monthly-reset", {
          method: "POST",
          body: JSON.stringify({ monthName }),
        });
        setData((prev) => ({
          ...prev,
          students: prev.students.map((s, idx) => ({
            ...s,
            gamePoints: 0,
            gameLevel: 1,
            currentRank: idx + 1,
          })),
          monthlyChampions: res.championRecord
            ? [res.championRecord, ...(prev.monthlyChampions || [])]
            : prev.monthlyChampions || [],
          gamePlayRecords: [],
        }));
      }
      triggerFlashMessage(`تم تتويج بطل شهر (${monthName}) وتصفير النقاط للموسم الجديد.`);
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر تتويج بطل الشهر.");
    }
  };

  // ============================================================================
  // Public Student Self-Registration & Director Review Actions
  // ============================================================================

  const handleSubmitRegistrationRequest = async (
    payload: StudentRegistrationPayload
  ): Promise<StudentRegistrationRequest> => {
    try {
      return await fsSubmitStudentRegistrationRequest(payload);
    } catch (fbErr) {
      if (serverAuthAvailable) {
        const res = await fetch("/api/public/registration-requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body?.error || "تعذر إرسال طلب التسجيل حالياً.");
        }
        return body.request as StudentRegistrationRequest;
      }
      throw fbErr;
    }
  };

  const handleApproveRegistrationRequest = async (
    req: StudentRegistrationRequest,
    gradeLevelOverride?: string
  ) => {
    const emailLower = (req.email || "").trim().toLowerCase();
    const duplicate = data.students.some(
      (s) => (s.email || "").trim().toLowerCase() === emailLower
    );
    if (duplicate) {
      triggerFlashMessage(
        "يوجد طالب مسجل مسبقاً بنفس البريد الإلكتروني. يرجى مراجعة قائمة الطلاب أو رفض الطلب المكرر."
      );
      return;
    }

    const resolvedClassId = gradeLevelOverride || req.gradeLevel;
    const matchedClass = (data.classesList || []).find((c) => c.id === resolvedClassId);
    const reviewerName = currentUser?.name || "المدير العام";

    try {
      if (sessionMode === "firebase") {
        const { student, updatedRequest } = await fsApproveStudentRegistrationRequest(req, {
          gradeLevelOverride: resolvedClassId,
          gradeLevelNameOverride: matchedClass?.name || req.gradeLevelName || resolvedClassId,
          reviewerName,
          currentStudentCount: data.students.length,
        });
        setData((prev) => ({
          ...prev,
          students: recalculateRanks([...prev.students, student]),
          registrationRequests: (prev.registrationRequests || []).map((r) =>
            r.id === req.id ? updatedRequest : r
          ),
        }));
      } else {
        const res = await serverRequest(`/api/registration-requests/${req.id}/approve`, {
          method: "POST",
          body: JSON.stringify({
            gradeLevel: resolvedClassId,
            gradeLevelName: matchedClass?.name || req.gradeLevelName || resolvedClassId,
          }),
        });
        const createdStudent = res.student as Student;
        const updatedRequest = res.request as StudentRegistrationRequest;
        setData((prev) => ({
          ...prev,
          students: recalculateRanks([...prev.students, createdStudent]),
          registrationRequests: (prev.registrationRequests || []).map((r) =>
            r.id === req.id ? updatedRequest : r
          ),
        }));
      }
      triggerFlashMessage(
        `تمت الموافقة على الطالب (${req.name}) وإنشاء حسابه وتفعيل دخوله بحساب Google بنجاح.`
      );
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر اعتماد طلب تسجيل الطالب.");
    }
  };

  const handleRejectRegistrationRequest = async (
    req: StudentRegistrationRequest,
    reason?: string
  ) => {
    const reviewerName = currentUser?.name || "المدير العام";
    try {
      let updated: StudentRegistrationRequest;
      if (sessionMode === "firebase") {
        updated = await fsRejectStudentRegistrationRequest(req, reviewerName, reason);
      } else {
        const res = await serverRequest(`/api/registration-requests/${req.id}/reject`, {
          method: "POST",
          body: JSON.stringify({ rejectionReason: reason || "" }),
        });
        updated = res.request as StudentRegistrationRequest;
      }
      setData((prev) => ({
        ...prev,
        registrationRequests: (prev.registrationRequests || []).map((r) =>
          r.id === req.id ? updated : r
        ),
      }));
      triggerFlashMessage(`تم رفض طلب الطالب (${req.name}).`);
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر رفض طلب التسجيل.");
    }
  };

  const handleDeleteRegistrationRequest = async (id: string) => {
    try {
      if (sessionMode === "firebase") {
        await fsDeleteStudentRegistrationRequest(id);
      } else {
        await serverRequest(`/api/registration-requests/${id}`, { method: "DELETE" });
      }
      setData((prev) => ({
        ...prev,
        registrationRequests: (prev.registrationRequests || []).filter((r) => r.id !== id),
      }));
      triggerFlashMessage("تم حذف طلب التسجيل من السجل.");
    } catch (err: any) {
      triggerFlashMessage(err?.message || "تعذر حذف طلب التسجيل.");
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-10 h-10 text-[#0E3B33] animate-spin mb-4" />
        <h2 className="text-base font-semibold text-[#1E2A27]">جاري تجهيز البوابة الأكاديمية...</h2>
        <p className="text-xs text-[#5B6B66] mt-1">التحقق الآمن من جلسة المستخدم</p>
      </div>
    );
  }

  const activeSettings = userRole ? data.settings : publicSettings;
  const headerLogo = sanitizeImageUrl(
    activeSettings.logoPath || activeSettings.logo_path,
    DEFAULT_SCHOOL_LOGO
  );
  const userAvatarFallback =
    userRole === "teacher"
      ? DEFAULT_TEACHER_AVATAR
      : userRole === "director"
      ? DEFAULT_DIRECTOR_AVATAR
      : DEFAULT_STUDENT_AVATAR;
  const isLoginScreen =
    (userRole === null || !currentUser) && (!viewingPublicGames || viewingRegistration);

  return (
    <div
      className={`min-h-screen flex flex-col ${isLoginScreen ? "bg-[#FAF8F3]" : "bg-slate-50"}`}
      id="app-root"
    >
      {/* Persistent Top Header (Hidden on full-bleed Login Portal & Student Registration) */}
      {!isLoginScreen && (
        <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-50 print:hidden">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col sm:flex-row justify-between items-center gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-white flex items-center justify-center border border-slate-700 shrink-0">
                <img
                  src={headerLogo}
                  alt="Logo"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="text-right">
                <h1 className="text-xs font-black text-white">{activeSettings.school_name_ar}</h1>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  البوابة الأكاديمية والتربوية الشاملة والموحدة
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {currentUser && userRole ? (
                <div className="flex items-center gap-2 bg-slate-800 py-1.5 px-3 rounded-xl border border-slate-700">
                  <div className="w-5 h-5 rounded-full overflow-hidden shrink-0 border border-slate-600">
                    <img
                      src={sanitizeImageUrl(currentUser.avatar, userAvatarFallback)}
                      alt=""
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-200">
                    {currentUser.name} (
                    {userRole === "student" ? "طالب" : userRole === "teacher" ? "أستاذ" : "مدير"})
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-[10px] text-red-400 hover:text-red-300 font-bold border-r border-slate-700 pr-2 mr-1"
                  >
                    تسجيل الخروج
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setViewingPublicGames(false)}
                  className="bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition cursor-pointer"
                >
                  تسجيل الدخول
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Action feedback toast */}
      {flashMsg && (
        <div className="bg-blue-950 border-b border-blue-800 text-blue-100 text-center font-bold text-xs py-2 px-4 print:hidden">
          {flashMsg}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-grow">
        {userRole === null || !currentUser ? (
          viewingRegistration ? (
            <StudentRegistrationView
              settings={publicSettings}
              classesList={publicClassesList}
              onSubmit={handleSubmitRegistrationRequest}
              onBackToLogin={() => setViewingRegistration(false)}
            />
          ) : viewingPublicGames ? (
            <GamesPortal
              currentStudent={null}
              isGuestMode={true}
              settings={publicSettings}
              customChallenges={publicChallenges}
              publicGameRecords={publicGameRecords}
              onCompleteGuestChallenge={handleCompleteGuestChallenge}
              onBackToDashboard={() => setViewingPublicGames(false)}
            />
          ) : (
            <LoginPortal
              settings={publicSettings}
              needsAdminSetup={needsAdminSetup}
              serverAuthAvailable={serverAuthAvailable}
              publicChallengesCount={publicChallenges.length}
              onGoogleLogin={handleGoogleLogin}
              onPasswordLogin={handlePasswordLogin}
              onClaimAdmin={handleClaimAdmin}
              onOpenPublicGames={() => {
                setViewingPublicGames(true);
                loadPublicPortal();
              }}
              onOpenStudentRegistration={() => {
                setViewingRegistration(true);
                loadPublicPortal();
              }}
            />
          )
        ) : viewingGames && userRole === "student" ? (
          <GamesPortal
            currentStudent={currentUser as Student}
            settings={data.settings}
            students={data.students}
            customChallenges={data.customChallenges || []}
            gamePlayRecords={data.gamePlayRecords || []}
            publicGameRecords={data.publicGameRecords || []}
            monthlyChampions={data.monthlyChampions || []}
            onCompleteChallenge={handleCompleteChallenge}
            onBackToDashboard={() => setViewingGames(false)}
          />
        ) : (
          <>
            {userRole === "student" && (
              <StudentDashboard
                student={currentUser as Student}
                classes={data.classes}
                assignments={data.assignments}
                announcements={data.announcements}
                attendance={data.attendance}
                grades={data.grades}
                settings={data.settings}
                classesList={data.classesList || []}
                subjectsList={data.subjectsList || []}
                onToggleTask={handleToggleTask}
                onOpenGames={() => setViewingGames(true)}
                onLogout={handleLogout}
              />
            )}

            {userRole === "teacher" && (
              <TeacherDashboard
                teacher={currentUser as Teacher}
                students={data.students}
                classes={data.classes}
                assignments={data.assignments}
                announcements={data.announcements}
                attendance={data.attendance}
                grades={data.grades}
                settings={data.settings}
                classesList={data.classesList || []}
                subjectsList={data.subjectsList || []}
                onAddAssignment={handleAddAssignment}
                onAddAnnouncement={handleAddAnnouncement}
                onSaveGrade={handleSaveGrade}
                onDeleteGrade={handleDeleteGrade}
                onSaveAttendance={handleSaveAttendance}
                onSaveBulkAttendance={handleSaveBulkAttendance}
                onLogout={handleLogout}
              />
            )}

            {userRole === "director" && (
              <DirectorDashboard
                director={currentUser as Director}
                directors={data.directors || []}
                students={data.students}
                teachers={data.teachers}
                classes={data.classes}
                announcements={data.announcements}
                attendance={data.attendance}
                grades={data.grades}
                settings={data.settings}
                classesList={data.classesList || []}
                subjectsList={data.subjectsList || []}
                customChallenges={data.customChallenges || []}
                gamePlayRecords={data.gamePlayRecords || []}
                publicGameRecords={data.publicGameRecords || []}
                monthlyChampions={data.monthlyChampions || []}
                registrationRequests={data.registrationRequests || []}
                onAddStudent={handleAddStudent}
                onDeleteStudent={handleDeleteStudent}
                onEditStudent={handleEditStudent}
                onAddTeacher={handleAddTeacher}
                onDeleteTeacher={handleDeleteTeacher}
                onAddDirector={handleAddDirector}
                onDeleteDirector={handleDeleteDirector}
                onSyncLegacyInvites={handleSyncLegacyInvites}
                onAddClass={handleAddClass}
                onDeleteClass={handleDeleteClass}
                onAddSubject={handleAddSubject}
                onDeleteSubject={handleDeleteSubject}
                onAddAnnouncement={handleAddAnnouncement}
                onSaveSettings={handleSaveSettings}
                onResetMonthlyPoints={handleResetMonthlyPoints}
                onAddCustomChallenge={handleAddCustomChallenge}
                onDeleteCustomChallenge={handleDeleteCustomChallenge}
                onDeletePublicGameRecord={handleDeletePublicGameRecord}
                onApproveRegistrationRequest={handleApproveRegistrationRequest}
                onRejectRegistrationRequest={handleRejectRegistrationRequest}
                onDeleteRegistrationRequest={handleDeleteRegistrationRequest}
                isLiveSynced={isLiveSynced}
                onLogout={handleLogout}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
