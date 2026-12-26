/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  initializeFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import {
  SchoolData,
  SchoolSettings,
  Student,
  Teacher,
  Director,
  ClassSession,
  Assignment,
  AssignmentCompletion,
  Announcement,
  AttendanceRecord,
  GradeRecord,
  ClassEntity,
  SubjectEntity,
  CustomChallenge,
  GamePlayRecord,
  MonthlyChampion,
  StudentRegistrationRequest,
} from "../types";
import {
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_STUDENT_AVATAR,
  DEFAULT_TEACHER_AVATAR,
  DEFAULT_DIRECTOR_AVATAR,
  sanitizeImageUrl,
  clampText,
  clampNumber,
  toSafeDocId,
  normalizeDateString,
  hashEmailForInvite,
} from "../utils/validation";

export const BOOTSTRAPPED_DIRECTOR_EMAIL = "mor.j580@gmail.com";

export const DEFAULT_SETTINGS: SchoolSettings = {
  school_name_ar: "مدرسة الإمامين الجوادين (عليهما السلام) الدينية للبراعم والأولاد",
  school_name_en: "Al-Imamain Al-Jawadain School",
  logo_path: DEFAULT_SCHOOL_LOGO,
  alert_percent_1: 5,
  alert_percent_2: 10,
  alert_percent_3: 15,
};

export const EMPTY_SCHOOL_DATA: SchoolData = {
  settings: DEFAULT_SETTINGS,
  students: [],
  teachers: [],
  directors: [],
  classes: [],
  assignments: [],
  assignmentCompletions: [],
  announcements: [],
  attendance: [],
  grades: [],
  classesList: [],
  subjectsList: [],
  customChallenges: [],
  gamePlayRecords: [],
  publicGameRecords: [],
  monthlyChampions: [],
};

// Initialize Firebase using firebase-applet-config.json with explicit firestoreDatabaseId
const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalForceLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Structured Firestore Error Handling (Required by Firebase Integration Guidelines)
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity check against Firestore server
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

export function subscribeAuthState(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function firebaseSignOut(): Promise<void> {
  await signOut(auth);
}

export interface ResolvedFirebaseIdentity {
  role: "director" | "teacher" | "student";
  linkedEntityId: string;
  displayName: string;
  email: string;
  uid: string;
  migratedLegacy?: boolean;
}

/**
 * Resolves a verified Firebase Auth user to their strict DB-backed role.
 * Bootstrapped Director (mor.j580@gmail.com) is auto-provisioned and triggers safe one-time
 * migration of any legacy data from `school_data/main` into normalized collections.
 */
export async function resolveFirebaseUserRole(user: User): Promise<ResolvedFirebaseIdentity> {
  if (!user.email || !user.emailVerified) {
    throw new Error("يجب أن يكون البريد الإلكتروني موثقاً (Email Verified) للدخول.");
  }

  const emailLower = user.email.trim().toLowerCase();
  const userRef = doc(db, "users", user.uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  if (userSnap.exists()) {
    const profile = userSnap.data();
    const role = profile.role as "director" | "teacher" | "student";
    let migratedLegacy = false;
    if (role === "director") {
      migratedLegacy = await migrateLegacyDataIfNeeded(user.uid);
    }
    return {
      role,
      linkedEntityId: profile.linkedEntityId || user.uid,
      displayName: profile.displayName || user.displayName || "مستخدم",
      email: emailLower,
      uid: user.uid,
      migratedLegacy,
    };
  }

  // Case 1: Bootstrapped Director
  if (emailLower === BOOTSTRAPPED_DIRECTOR_EMAIL) {
    const displayName = clampText(user.displayName, 150, "المدير العام");
    try {
      await setDoc(userRef, {
        uid: user.uid,
        email: emailLower,
        displayName,
        role: "director",
        linkedEntityId: "director-main",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    }

    const migratedLegacy = await migrateLegacyDataIfNeeded(user.uid);
    return {
      role: "director",
      linkedEntityId: "director-main",
      displayName,
      email: emailLower,
      uid: user.uid,
      migratedLegacy,
    };
  }

  // Case 2: Director, Teacher, or Student pre-authorized via Director-issued role_invites/{emailHash}
  const inviteId = await hashEmailForInvite(emailLower);
  const inviteRef = doc(db, "role_invites", inviteId);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
  } catch {
    inviteSnap = null;
  }

  if (inviteSnap && inviteSnap.exists()) {
    const invite = inviteSnap.data();
    if (
      String(invite.email || "").trim().toLowerCase() === emailLower &&
      (invite.role === "director" || invite.role === "teacher" || invite.role === "student")
    ) {
      const displayName = clampText(invite.displayName || user.displayName, 150, "مستخدم");
      try {
        await setDoc(userRef, {
          uid: user.uid,
          email: emailLower,
          displayName,
          role: invite.role,
          linkedEntityId: invite.linkedEntityId,
          inviteId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
      }

      let migratedLegacy = false;
      if (invite.role === "director") {
        migratedLegacy = await migrateLegacyDataIfNeeded(user.uid);
      }

      return {
        role: invite.role,
        linkedEntityId: invite.linkedEntityId,
        displayName,
        email: emailLower,
        uid: user.uid,
        migratedLegacy,
      };
    }
  }

  throw new Error(
    `الحساب (${emailLower}) غير مرتبط بدعوة دخول فعّالة في المدرسة. يرجى الطلب من المدير التأكد من كتابة بريدك الإلكتروني (Gmail) بشكل مطابق في ملفك والضغط على زر «تفعيل ومزامنة دخول الطلاب القدامى».`
  );
}

export async function signInWithGoogleFirebase(): Promise<ResolvedFirebaseIdentity> {
  let result;
  try {
    result = await signInWithPopup(auth, googleProvider);
  } catch (err: any) {
    const code = err?.code || "";
    if (code === "auth/unauthorized-domain") {
      const host = typeof window !== "undefined" ? window.location.hostname : "";
      throw new Error(
        `هذا النطاق (${host}) غير مُضاف بعد في النطاقات المصرح بها (Authorized domains) داخل Firebase Authentication. أضف النطاق (${host}) في إعدادات Firebase ثم أعد المحاولة.`
      );
    }
    if (code === "auth/popup-blocked") {
      throw new Error("المتصفح منع نافذة تسجيل الدخول المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.");
    }
    if (code === "auth/popup-closed-by-user") {
      throw new Error("تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.");
    }
    throw err;
  }
  try {
    return await resolveFirebaseUserRole(result.user);
  } catch (err) {
    await signOut(auth).catch(() => {});
    throw err;
  }
}

/**
 * One-time safe migration from legacy single-document `school_data/main` into
 * normalized Firestore collections. Runs only for Directors if `settings/school` does not yet exist.
 */
async function migrateLegacyDataIfNeeded(directorUid: string): Promise<boolean> {
  try {
    const settingsRef = doc(db, "settings", "school");
    const [settingsSnap, existingStudentsSnap] = await Promise.all([
      getDoc(settingsRef),
      getDocs(query(collection(db, "students"), limit(1))).catch(() => null),
    ]);
    const hasSettings = settingsSnap.exists();
    const hasStudents = Boolean(existingStudentsSnap && !existingStudentsSnap.empty);
    if (hasSettings && hasStudents) {
      return false; // Already initialized & migrated
    }

    let legacyData: Partial<SchoolData> | null = null;
    try {
      const legacySnap = await getDoc(doc(db, "school_data", "main"));
      if (legacySnap.exists()) {
        legacyData = legacySnap.data() as Partial<SchoolData>;
      }
    } catch {
      // Legacy doc does not exist or not readable; initialize fresh settings
    }

    // 1. Write Settings only if not created yet
    if (!hasSettings) {
      const rawSettings = legacyData?.settings || DEFAULT_SETTINGS;
      await setDoc(settingsRef, {
        school_name_ar: clampText(rawSettings.school_name_ar, 200, DEFAULT_SETTINGS.school_name_ar),
        school_name_en: clampText(rawSettings.school_name_en, 200, DEFAULT_SETTINGS.school_name_en),
        logo_path: sanitizeImageUrl(rawSettings.logo_path || rawSettings.logoPath, DEFAULT_SCHOOL_LOGO),
        alert_percent_1: clampNumber(rawSettings.alert_percent_1, 1, 99, 5),
        alert_percent_2: clampNumber(rawSettings.alert_percent_2, 1, 99, 10),
        alert_percent_3: clampNumber(rawSettings.alert_percent_3, 1, 100, 15),
        updatedAt: serverTimestamp(),
      });
    }

    if (!legacyData) {
      return false;
    }

    // Helper to commit writes in chunks of 350 to respect Firestore 500-op batch cap
    const commitChunked = async (ops: ((batch: ReturnType<typeof writeBatch>) => void)[]) => {
      for (let i = 0; i < ops.length; i += 350) {
        const batch = writeBatch(db);
        ops.slice(i, i + 350).forEach((fn) => fn(batch));
        await batch.commit();
      }
    };

    // 2. Migrate Classes (must commit before Subjects because Subjects verify parent class exists)
    const classIdMap = new Map<string, string>();
    const classOps: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
    for (const cls of legacyData.classesList || []) {
      const safeId = toSafeDocId(cls.id, "class");
      classIdMap.set(cls.id, safeId);
      classOps.push((batch) => {
        batch.set(doc(db, "classes", safeId), {
          id: safeId,
          name: clampText(cls.name, 120, "صف دراسي"),
          gender: cls.gender === "girls" ? "girls" : "boys",
          createdAt: serverTimestamp(),
        });
      });
    }
    if (classOps.length > 0) await commitChunked(classOps);

    // Ensure a fallback archive class if legacy subjects/attendance reference deleted classes
    const subjectIdMap = new Map<string, string>();
    const subjectOps: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
    let archiveClassCreated = false;
    const ensureArchiveClass = async () => {
      if (!archiveClassCreated) {
        await setDoc(doc(db, "classes", "class-archive"), {
          id: "class-archive",
          name: "صف مؤرشف",
          gender: "boys",
          createdAt: serverTimestamp(),
        });
        archiveClassCreated = true;
      }
      return "class-archive";
    };

    // 3. Migrate Subjects
    for (const sub of legacyData.subjectsList || []) {
      const safeId = toSafeDocId(sub.id, "subject");
      const mappedClassId = classIdMap.get(sub.classId) || (await ensureArchiveClass());
      subjectIdMap.set(sub.id, safeId);
      subjectOps.push((batch) => {
        batch.set(doc(db, "subjects", safeId), {
          id: safeId,
          name: clampText(sub.name, 120, "مادة دراسية"),
          classId: mappedClassId,
          createdAt: serverTimestamp(),
        });
      });
    }
    if (subjectOps.length > 0) await commitChunked(subjectOps);

    // 4. Migrate Students (+ private PII + role_invites) & Teachers (+ private PII + role_invites)
    const studentIdMap = new Map<string, string>();
    const peopleOps: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];

    for (const s of legacyData.students || []) {
      const safeId = toSafeDocId(s.id, "student");
      studentIdMap.set(s.id, safeId);
      const emailLower = clampText(s.email, 200, `${safeId}@school.local`).toLowerCase();
      const mappedGrade = classIdMap.get(s.gradeLevel) || clampText(s.gradeLevel, 128, "عام");
      const inviteId = await hashEmailForInvite(emailLower);

      peopleOps.push((batch) => {
        batch.set(doc(db, "students", safeId), {
          id: safeId,
          name: clampText(s.name, 150, "طالب"),
          nickname: clampText(s.nickname, 100, ""),
          gradeLevel: mappedGrade,
          avatar: sanitizeImageUrl(s.avatar, DEFAULT_STUDENT_AVATAR),
          gender: s.gender === "female" ? "female" : "male",
          gamePoints: clampNumber(s.gamePoints, 0, 1000000, 0),
          gameLevel: clampNumber(s.gameLevel, 1, 1000, 1),
          currentRank: clampNumber(s.currentRank, 1, 100000, 1),
          attendancePercentage: clampNumber(s.attendancePercentage, 0, 100, 100),
          absentDaysCount: clampNumber(s.absentDaysCount, 0, 10000, 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, "students", safeId, "private", "info"), {
          email: emailLower,
          phoneNumber: clampText(s.phoneNumber, 40, ""),
          birthDate: clampText(s.birthDate, 30, ""),
          region: clampText(s.region, 100, ""),
          alley: clampText(s.alley, 60, ""),
          street: clampText(s.street, 60, ""),
          houseNumber: clampText(s.houseNumber, 60, ""),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, "role_invites", inviteId), {
          id: inviteId,
          email: emailLower,
          role: "student",
          linkedEntityId: safeId,
          displayName: clampText(s.name, 150, "طالب"),
          createdAt: serverTimestamp(),
        });
      });
    }

    for (const t of legacyData.teachers || []) {
      const safeId = toSafeDocId(t.id, "teacher");
      const emailLower = clampText(t.email, 200, `${safeId}@school.local`).toLowerCase();
      const inviteId = await hashEmailForInvite(emailLower);
      const mappedSubjects = (t.subjectsList || [])
        .map((sid) => subjectIdMap.get(sid) || toSafeDocId(sid, "subject"))
        .slice(0, 30);

      peopleOps.push((batch) => {
        batch.set(doc(db, "teachers", safeId), {
          id: safeId,
          name: clampText(t.name, 150, "أستاذ"),
          subject: clampText(t.subject, 300, ""),
          avatar: sanitizeImageUrl(t.avatar, DEFAULT_TEACHER_AVATAR),
          assignedClasses: (t.assignedClasses || []).slice(0, 30).map((c) => toSafeDocId(c, "class")),
          subjectsList: mappedSubjects,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, "teachers", safeId, "private", "info"), {
          email: emailLower,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, "role_invites", inviteId), {
          id: inviteId,
          email: emailLower,
          role: "teacher",
          linkedEntityId: safeId,
          displayName: clampText(t.name, 150, "أستاذ"),
          createdAt: serverTimestamp(),
        });
      });
    }

    if (peopleOps.length > 0) await commitChunked(peopleOps);

    // 5. Migrate Attendance, Grades, Assignments, Announcements, Challenges, GameRecords, Champions
    const secondaryOps: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
    const seenAttendance = new Set<string>();
    for (const att of legacyData.attendance || []) {
      const sid = studentIdMap.get(att.studentId);
      const subId = subjectIdMap.get(att.subjectId);
      if (!sid || !subId) continue;
      const dateStr = normalizeDateString(att.date);
      const detId = toSafeDocId(`${dateStr}_${subId}_${sid}`, "att");
      if (seenAttendance.has(detId)) continue;
      seenAttendance.add(detId);
      secondaryOps.push((batch) => {
        batch.set(doc(db, "attendance", detId), {
          id: detId,
          studentId: sid,
          classId: att.classId ? classIdMap.get(att.classId) || "" : "",
          subjectId: subId,
          date: dateStr,
          status: att.status === "absent" || att.status === "late" ? att.status : "present",
          teacherName: clampText(att.teacherName, 150, "الأستاذ"),
          recordedByUid: directorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    const seenGrades = new Set<string>();
    for (const g of legacyData.grades || []) {
      const sid = studentIdMap.get(g.studentId);
      const subId = subjectIdMap.get(g.subjectId);
      if (!sid || !subId) continue;
      const examType =
        g.examType === "daily" || g.examType === "monthly" || g.examType === "final" || g.examType === "course_work"
          ? g.examType
          : "daily";
      const detId = toSafeDocId(`${sid}_${subId}_${examType}`, "grd");
      if (seenGrades.has(detId)) continue;
      seenGrades.add(detId);
      const maxScore = examType === "daily" || examType === "monthly" ? 50 : 100;
      secondaryOps.push((batch) => {
        batch.set(doc(db, "grades", detId), {
          id: detId,
          studentId: sid,
          subjectId: subId,
          examType,
          score: clampNumber(g.score, 0, maxScore, 0),
          recordedByUid: directorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    for (const task of legacyData.assignments || []) {
      const safeId = toSafeDocId(task.id, "task");
      secondaryOps.push((batch) => {
        batch.set(doc(db, "assignments", safeId), {
          id: safeId,
          title: clampText(task.title, 200, "واجب"),
          subject: clampText(task.subject, 120, "عام"),
          subjectId: subjectIdMap.get(task.subjectId) || toSafeDocId(task.subjectId, "sub"),
          dueDate: clampText(task.dueDate, 60, "قريباً"),
          colorType: task.colorType === "red" || task.colorType === "yellow" ? task.colorType : "blue",
          createdByUid: directorUid,
          createdAt: serverTimestamp(),
        });
      });
    }

    for (const ann of legacyData.announcements || []) {
      const safeId = toSafeDocId(ann.id, "ann");
      secondaryOps.push((batch) => {
        batch.set(doc(db, "announcements", safeId), {
          id: safeId,
          title: clampText(ann.title, 200, "إعلان"),
          content: clampText(ann.content, 2000, ""),
          date: clampText(ann.date, 40, "الآن"),
          sender: clampText(ann.sender, 150, "الإدارة"),
          classId: ann.classId ? classIdMap.get(ann.classId) || "" : "",
          subjectId: ann.subjectId ? subjectIdMap.get(ann.subjectId) || "" : "",
          createdByUid: directorUid,
          createdAt: serverTimestamp(),
        });
      });
    }

    for (const ch of legacyData.customChallenges || []) {
      const safeId = toSafeDocId(ch.id, "challenge");
      if (!Array.isArray(ch.questions) || ch.questions.length === 0) continue;
      secondaryOps.push((batch) => {
        batch.set(doc(db, "custom_challenges", safeId), {
          id: safeId,
          title: clampText(ch.title, 150, "تحدي"),
          description: clampText(ch.description, 500, ""),
          pointsPerQuestion: clampNumber(ch.pointsPerQuestion, 5, 20, 15),
          timePerQuestion: clampNumber(ch.timePerQuestion, 5, 60, 12),
          questionsCount: clampNumber(ch.questionsCount, 5, 15, Math.max(5, ch.questions.length)),
          iconType: ["brain", "code", "science", "math", "trophy"].includes(ch.iconType) ? ch.iconType : "brain",
          badgeText: clampText(ch.badgeText, 120, ""),
          allowMultipleAttempts: Boolean(ch.allowMultipleAttempts),
          visibility: ch.visibility === "public" ? "public" : "school_only",
          colorTheme: ["amber", "blue", "emerald", "purple", "rose"].includes(ch.colorTheme) ? ch.colorTheme : "amber",
          questions: ch.questions.slice(0, 15),
          createdByUid: directorUid,
          createdAt: serverTimestamp(),
        });
      });
    }

    for (const champ of legacyData.monthlyChampions || []) {
      const safeId = toSafeDocId(champ.id, "champ");
      const entry: Record<string, unknown> = {
        id: safeId,
        monthName: clampText(champ.monthName, 80, "دورة سابقة"),
        year: clampNumber(champ.year, 2020, 2100, new Date().getFullYear()),
        date: normalizeDateString(champ.date),
        champion: {
          id: toSafeDocId(champ.champion?.id || "unknown", "stu"),
          name: clampText(champ.champion?.name, 150, "بطل"),
          avatar: sanitizeImageUrl(champ.champion?.avatar, DEFAULT_STUDENT_AVATAR),
          points: clampNumber(champ.champion?.points, 0, 1000000, 0),
        },
        createdByUid: directorUid,
        createdAt: serverTimestamp(),
      };
      if (champ.runnerUp) {
        entry.runnerUp = {
          id: toSafeDocId(champ.runnerUp.id, "stu"),
          name: clampText(champ.runnerUp.name, 150, "الوصيف"),
          avatar: sanitizeImageUrl(champ.runnerUp.avatar, DEFAULT_STUDENT_AVATAR),
          points: clampNumber(champ.runnerUp.points, 0, 1000000, 0),
        };
      }
      if (champ.thirdPlace) {
        entry.thirdPlace = {
          id: toSafeDocId(champ.thirdPlace.id, "stu"),
          name: clampText(champ.thirdPlace.name, 150, "الثالث"),
          avatar: sanitizeImageUrl(champ.thirdPlace.avatar, DEFAULT_STUDENT_AVATAR),
          points: clampNumber(champ.thirdPlace.points, 0, 1000000, 0),
        };
      }
      secondaryOps.push((batch) => {
        batch.set(doc(db, "monthly_champions", safeId), entry);
      });
    }

    if (secondaryOps.length > 0) await commitChunked(secondaryOps);
    return true;
  } catch (err) {
    console.warn("Legacy migration check encountered an issue:", err);
    return false;
  }
}

/**
 * Loads role-scoped school data from normalized Firestore collections with bounded limits.
 */
export async function loadRoleSchoolData(
  role: "director" | "teacher" | "student",
  linkedEntityId: string
): Promise<SchoolData> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error("غير مصرح بتحميل البيانات قبل تسجيل الدخول.");
  }

  // 1. Settings
  let settings: SchoolSettings = { ...DEFAULT_SETTINGS };
  try {
    const sSnap = await getDoc(doc(db, "settings", "school"));
    if (sSnap.exists()) {
      const d = sSnap.data();
      settings = {
        school_name_ar: d.school_name_ar || DEFAULT_SETTINGS.school_name_ar,
        school_name_en: d.school_name_en || DEFAULT_SETTINGS.school_name_en,
        logo_path: sanitizeImageUrl(d.logo_path, DEFAULT_SCHOOL_LOGO),
        alert_percent_1: Number(d.alert_percent_1 ?? 5),
        alert_percent_2: Number(d.alert_percent_2 ?? 10),
        alert_percent_3: Number(d.alert_percent_3 ?? 15),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, "settings/school");
  }

  // 2. Shared Academic Catalog (bounded queries)
  const [classesSnap, subjectsSnap, sessionsSnap, assignmentsSnap, announcementsSnap] =
    await Promise.all([
      getDocs(query(collection(db, "classes"), limit(200))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "classes")
      ),
      getDocs(query(collection(db, "subjects"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "subjects")
      ),
      getDocs(query(collection(db, "class_sessions"), limit(200))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "class_sessions")
      ),
      getDocs(query(collection(db, "assignments"), limit(300))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "assignments")
      ),
      getDocs(query(collection(db, "announcements"), limit(200))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "announcements")
      ),
    ]);

  const classesList: ClassEntity[] = classesSnap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, name: x.name, gender: x.gender };
  });

  const subjectsList: SubjectEntity[] = subjectsSnap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, name: x.name, classId: x.classId };
  });

  const classes: ClassSession[] = sessionsSnap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      subject: x.subject,
      subjectId: x.subjectId,
      teacherName: x.teacherName,
      room: x.room,
      startTime: x.startTime,
      durationMinutes: x.durationMinutes,
      day: x.day,
      isActive: Boolean(x.isActive),
    };
  });

  const announcements: Announcement[] = announcementsSnap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      title: x.title,
      content: x.content,
      date: x.date,
      sender: x.sender,
      classId: x.classId || undefined,
      subjectId: x.subjectId || undefined,
      createdByUid: x.createdByUid,
    };
  });

  // 3. Role-scoped Students, Teachers, Attendance, Grades, Completions, Games
  let students: Student[] = [];
  let teachers: Teacher[] = [];
  let directors: Director[] = [];
  let attendance: AttendanceRecord[] = [];
  let grades: GradeRecord[] = [];
  let assignmentCompletions: AssignmentCompletion[] = [];
  let customChallenges: CustomChallenge[] = [];
  let gamePlayRecords: GamePlayRecord[] = [];
  let publicGameRecords: GamePlayRecord[] = [];
  let monthlyChampions: MonthlyChampion[] = [];
  let registrationRequests: StudentRegistrationRequest[] = [];

  if (role === "director") {
    const [
      studSnap,
      teachSnap,
      dirSnap,
      attSnap,
      gradeSnap,
      compSnap,
      chSnap,
      gpSnap,
      pubGpSnap,
      mcSnap,
      regSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, "students"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "students")
      ),
      getDocs(query(collection(db, "teachers"), limit(200))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "teachers")
      ),
      getDocs(query(collection(db, "directors"), limit(50))).catch(() => null),
      getDocs(query(collection(db, "attendance"), limit(1500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "attendance")
      ),
      getDocs(query(collection(db, "grades"), limit(1500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "grades")
      ),
      getDocs(query(collection(db, "assignment_completions"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "assignment_completions")
      ),
      getDocs(query(collection(db, "custom_challenges"), limit(100))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "custom_challenges")
      ),
      getDocs(query(collection(db, "game_play_records"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "game_play_records")
      ),
      getDocs(query(collection(db, "public_game_records"), limit(500))).catch(() => null),
      getDocs(query(collection(db, "monthly_champions"), limit(100))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "monthly_champions")
      ),
      getDocs(query(collection(db, "registration_requests"), limit(300))).catch(() => null),
    ]);

    if (regSnap) {
      registrationRequests = regSnap.docs
        .map(mapRegistrationRequestDoc)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }

    if (dirSnap) {
      directors = await Promise.all(
        dirSnap.docs.map(async (d) => {
          const x = d.data();
          let priv: Record<string, any> = {};
          try {
            const pSnap = await getDoc(doc(db, "directors", d.id, "private", "info"));
            if (pSnap.exists()) priv = pSnap.data();
          } catch {
            // Optional private doc
          }
          const emailVal = String(priv.email || "").toLowerCase();
          return {
            id: d.id,
            uid: x.uid || undefined,
            name: x.name || "المدير العام",
            email: emailVal,
            avatar: sanitizeImageUrl(x.avatar, DEFAULT_DIRECTOR_AVATAR),
            isPrimary: Boolean(x.isPrimary || d.id === "director-main" || emailVal === BOOTSTRAPPED_DIRECTOR_EMAIL),
          };
        })
      );
    }

    // Ensure primary bootstrapped director is always represented
    if (!directors.some((d) => d.id === "director-main" || d.email.toLowerCase() === BOOTSTRAPPED_DIRECTOR_EMAIL)) {
      const primaryDir: Director = {
        id: "director-main",
        uid: auth.currentUser?.email?.toLowerCase() === BOOTSTRAPPED_DIRECTOR_EMAIL ? uid : undefined,
        name:
          auth.currentUser?.email?.toLowerCase() === BOOTSTRAPPED_DIRECTOR_EMAIL
            ? clampText(auth.currentUser?.displayName, 150, "المدير العام")
            : "المدير العام",
        email: BOOTSTRAPPED_DIRECTOR_EMAIL,
        avatar: sanitizeImageUrl(
          auth.currentUser?.email?.toLowerCase() === BOOTSTRAPPED_DIRECTOR_EMAIL ? auth.currentUser?.photoURL : undefined,
          DEFAULT_DIRECTOR_AVATAR
        ),
        isPrimary: true,
      };
      directors = [primaryDir, ...directors];
      try {
        const initBatch = writeBatch(db);
        initBatch.set(doc(db, "directors", "director-main"), {
          id: "director-main",
          name: primaryDir.name,
          avatar: primaryDir.avatar,
          isPrimary: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        initBatch.set(doc(db, "directors", "director-main", "private", "info"), {
          email: BOOTSTRAPPED_DIRECTOR_EMAIL,
          updatedAt: serverTimestamp(),
        });
        await initBatch.commit();
      } catch {
        // Non-fatal if already written concurrently
      }
    }

    // Merge Director-only isolated PII private docs
    students = await Promise.all(
      studSnap.docs.map(async (d) => {
        const x = d.data();
        let priv: Record<string, any> = {};
        try {
          const pSnap = await getDoc(doc(db, "students", d.id, "private", "info"));
          if (pSnap.exists()) priv = pSnap.data();
        } catch {
          // Optional private doc
        }
        return {
          id: d.id,
          uid: x.uid || undefined,
          name: x.name,
          nickname: x.nickname || "",
          email: priv.email || "",
          gradeLevel: x.gradeLevel,
          avatar: sanitizeImageUrl(x.avatar, DEFAULT_STUDENT_AVATAR),
          gender: x.gender === "female" ? "female" : "male",
          birthDate: priv.birthDate || "",
          phoneNumber: priv.phoneNumber || "",
          region: priv.region || "",
          alley: priv.alley || "",
          street: priv.street || "",
          houseNumber: priv.houseNumber || "",
          gamePoints: Number(x.gamePoints || 0),
          gameLevel: Number(x.gameLevel || 1),
          currentRank: Number(x.currentRank || 1),
          attendancePercentage: x.attendancePercentage,
          absentDaysCount: x.absentDaysCount,
        };
      })
    );

    teachers = await Promise.all(
      teachSnap.docs.map(async (d) => {
        const x = d.data();
        let priv: Record<string, any> = {};
        try {
          const pSnap = await getDoc(doc(db, "teachers", d.id, "private", "info"));
          if (pSnap.exists()) priv = pSnap.data();
        } catch {
          // Optional private doc
        }
        return {
          id: d.id,
          uid: x.uid || undefined,
          name: x.name,
          email: priv.email || "",
          subject: x.subject || "",
          avatar: sanitizeImageUrl(x.avatar, DEFAULT_TEACHER_AVATAR),
          assignedClasses: Array.isArray(x.assignedClasses) ? x.assignedClasses : [],
          subjectsList: Array.isArray(x.subjectsList) ? x.subjectsList : [],
        };
      })
    );

    attendance = attSnap.docs.map(mapAttendanceDoc);
    grades = gradeSnap.docs.map(mapGradeDoc);
    assignmentCompletions = compSnap.docs.map(mapCompletionDoc);
    customChallenges = chSnap.docs.map(mapChallengeDoc);
    gamePlayRecords = gpSnap.docs.map(mapGamePlayDoc);
    publicGameRecords = pubGpSnap ? pubGpSnap.docs.map(mapPublicGamePlayDoc) : [];
    monthlyChampions = mcSnap.docs.map(mapChampionDoc);
  } else if (role === "teacher") {
    const [studSnap, teacherSnap, teacherPrivSnap, attSnap, gradeSnap] = await Promise.all([
      getDocs(query(collection(db, "students"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "students")
      ),
      getDoc(doc(db, "teachers", linkedEntityId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `teachers/${linkedEntityId}`)
      ),
      getDoc(doc(db, "teachers", linkedEntityId, "private", "info")).catch(() => null),
      getDocs(query(collection(db, "attendance"), limit(1500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "attendance")
      ),
      getDocs(query(collection(db, "grades"), limit(1500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "grades")
      ),
    ]);

    students = studSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: x.name,
        nickname: x.nickname || "",
        email: "",
        gradeLevel: x.gradeLevel,
        avatar: sanitizeImageUrl(x.avatar, DEFAULT_STUDENT_AVATAR),
        gender: x.gender === "female" ? "female" : "male",
        gamePoints: Number(x.gamePoints || 0),
        gameLevel: Number(x.gameLevel || 1),
        currentRank: Number(x.currentRank || 1),
        attendancePercentage: x.attendancePercentage,
        absentDaysCount: x.absentDaysCount,
      };
    });

    if (teacherSnap.exists()) {
      const x = teacherSnap.data();
      const priv = teacherPrivSnap && teacherPrivSnap.exists() ? teacherPrivSnap.data() : {};
      teachers = [
        {
          id: teacherSnap.id,
          uid: x.uid || uid,
          name: x.name,
          email: priv.email || auth.currentUser?.email || "",
          subject: x.subject || "",
          avatar: sanitizeImageUrl(x.avatar, DEFAULT_TEACHER_AVATAR),
          assignedClasses: Array.isArray(x.assignedClasses) ? x.assignedClasses : [],
          subjectsList: Array.isArray(x.subjectsList) ? x.subjectsList : [],
        },
      ];
    }

    attendance = attSnap.docs.map(mapAttendanceDoc);
    grades = gradeSnap.docs.map(mapGradeDoc);
  } else {
    // Student: strictly scoped to own profile, own attendance, own grades, own completions
    const [
      studentSnap,
      studentPrivSnap,
      attSnap,
      gradeSnap,
      compSnap,
      chSnap,
      gpSnap,
      pubGpSnap,
      mcSnap,
    ] = await Promise.all([
      getDoc(doc(db, "students", linkedEntityId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `students/${linkedEntityId}`)
      ),
      getDoc(doc(db, "students", linkedEntityId, "private", "info")).catch(() => null),
      getDocs(
        query(collection(db, "attendance"), where("studentId", "==", linkedEntityId), limit(500))
      ).catch((e) => handleFirestoreError(e, OperationType.LIST, "attendance")),
      getDocs(
        query(collection(db, "grades"), where("studentId", "==", linkedEntityId), limit(500))
      ).catch((e) => handleFirestoreError(e, OperationType.LIST, "grades")),
      getDocs(
        query(
          collection(db, "assignment_completions"),
          where("studentUid", "==", uid),
          limit(300)
        )
      ).catch((e) => handleFirestoreError(e, OperationType.LIST, "assignment_completions")),
      getDocs(query(collection(db, "custom_challenges"), limit(100))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "custom_challenges")
      ),
      getDocs(query(collection(db, "game_play_records"), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "game_play_records")
      ),
      getDocs(query(collection(db, "public_game_records"), limit(500))).catch(() => null),
      getDocs(query(collection(db, "monthly_champions"), limit(100))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, "monthly_champions")
      ),
    ]);

    if (studentSnap.exists()) {
      const x = studentSnap.data();
      const priv = studentPrivSnap && studentPrivSnap.exists() ? studentPrivSnap.data() : {};
      students = [
        {
          id: studentSnap.id,
          uid: x.uid || uid,
          name: x.name,
          nickname: x.nickname || "",
          email: priv.email || auth.currentUser?.email || "",
          gradeLevel: x.gradeLevel,
          avatar: sanitizeImageUrl(x.avatar, DEFAULT_STUDENT_AVATAR),
          gender: x.gender === "female" ? "female" : "male",
          birthDate: priv.birthDate || "",
          phoneNumber: priv.phoneNumber || "",
          region: priv.region || "",
          alley: priv.alley || "",
          street: priv.street || "",
          houseNumber: priv.houseNumber || "",
          gamePoints: Number(x.gamePoints || 0),
          gameLevel: Number(x.gameLevel || 1),
          currentRank: Number(x.currentRank || 1),
          attendancePercentage: x.attendancePercentage,
          absentDaysCount: x.absentDaysCount,
        },
      ];
    }

    attendance = attSnap.docs.map(mapAttendanceDoc);
    grades = gradeSnap.docs.map(mapGradeDoc);
    assignmentCompletions = compSnap.docs.map(mapCompletionDoc);
    customChallenges = chSnap.docs.map(mapChallengeDoc);
    gamePlayRecords = gpSnap.docs.map(mapGamePlayDoc);
    publicGameRecords = pubGpSnap ? pubGpSnap.docs.map(mapPublicGamePlayDoc) : [];
    monthlyChampions = mcSnap.docs.map(mapChampionDoc);
  }

  const completedMap = new Map(
    assignmentCompletions
      .filter((c) => c.studentId === linkedEntityId)
      .map((c) => [c.assignmentId, c.isCompleted])
  );

  const assignments: Assignment[] = assignmentsSnap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      title: x.title,
      subject: x.subject,
      subjectId: x.subjectId,
      dueDate: x.dueDate,
      isCompleted: Boolean(completedMap.get(d.id)),
      colorType: x.colorType || "blue",
      createdByUid: x.createdByUid,
    };
  });

  if (role === "director" && directors.length === 0) {
    directors = [
      {
        id: linkedEntityId || "director-main",
        uid,
        name: auth.currentUser?.displayName || "المدير العام",
        email: auth.currentUser?.email || BOOTSTRAPPED_DIRECTOR_EMAIL,
        avatar: sanitizeImageUrl(auth.currentUser?.photoURL, DEFAULT_DIRECTOR_AVATAR),
        isPrimary: (auth.currentUser?.email || "").toLowerCase() === BOOTSTRAPPED_DIRECTOR_EMAIL,
      },
    ];
  }

  return {
    settings,
    students,
    teachers,
    directors,
    classes,
    assignments,
    assignmentCompletions,
    announcements,
    attendance,
    grades,
    classesList,
    subjectsList,
    customChallenges,
    gamePlayRecords,
    publicGameRecords,
    monthlyChampions,
    registrationRequests,
    _isFromCloud: true,
  };
}

function mapAttendanceDoc(d: any): AttendanceRecord {
  const x = d.data();
  return {
    id: d.id,
    studentId: x.studentId,
    classId: x.classId || undefined,
    subjectId: x.subjectId,
    date: x.date,
    status: x.status,
    teacherName: x.teacherName,
    recordedByUid: x.recordedByUid,
    updatedAt: x.updatedAt?.toDate ? x.updatedAt.toDate().toISOString() : undefined,
  };
}

function mapGradeDoc(d: any): GradeRecord {
  const x = d.data();
  return {
    id: d.id,
    studentId: x.studentId,
    subjectId: x.subjectId,
    examType: x.examType,
    score: Number(x.score),
    recordedByUid: x.recordedByUid,
  };
}

function mapCompletionDoc(d: any): AssignmentCompletion {
  const x = d.data();
  return {
    id: d.id,
    assignmentId: x.assignmentId,
    studentId: x.studentId,
    studentUid: x.studentUid,
    isCompleted: Boolean(x.isCompleted),
  };
}

function mapChallengeDoc(d: any): CustomChallenge {
  const x = d.data();
  return {
    id: d.id,
    title: x.title,
    description: x.description || "",
    pointsPerQuestion: Number(x.pointsPerQuestion || 15),
    timePerQuestion: Number(x.timePerQuestion || 12),
    questionsCount: Number(x.questionsCount || 5),
    iconType: x.iconType || "brain",
    badgeText: x.badgeText || "",
    allowMultipleAttempts: Boolean(x.allowMultipleAttempts),
    visibility: x.visibility === "public" ? "public" : "school_only",
    colorTheme: x.colorTheme || "amber",
    questions: Array.isArray(x.questions) ? x.questions : [],
    createdAt: x.createdAt?.toDate ? x.createdAt.toDate().toISOString().split("T")[0] : "",
  };
}

function mapGamePlayDoc(d: any): GamePlayRecord {
  const x = d.data();
  return {
    id: d.id,
    gameId: x.gameId,
    studentId: x.studentId,
    studentUid: x.studentUid,
    studentName: x.studentName,
    studentAvatar: sanitizeImageUrl(x.studentAvatar, DEFAULT_STUDENT_AVATAR),
    playerType: "school",
    score: Number(x.score || 0),
    correctCount: x.correctCount !== undefined ? Number(x.correctCount) : undefined,
    totalQuestions: x.totalQuestions !== undefined ? Number(x.totalQuestions) : undefined,
    date: x.date,
    timeSpentSeconds: x.timeSpentSeconds,
  };
}

function mapPublicGamePlayDoc(d: any): GamePlayRecord {
  const x = d.data();
  return {
    id: d.id,
    gameId: x.gameId,
    studentId: x.playerId,
    studentUid: x.playerUid || undefined,
    studentName: x.playerName,
    studentAvatar: sanitizeImageUrl(x.playerAvatar, DEFAULT_STUDENT_AVATAR),
    playerType: x.playerType === "school" ? "school" : "guest",
    playerNote: x.playerNote || "",
    score: Number(x.score || 0),
    correctCount: x.correctCount !== undefined ? Number(x.correctCount) : undefined,
    totalQuestions: x.totalQuestions !== undefined ? Number(x.totalQuestions) : undefined,
    date: x.date,
  };
}

function mapChampionDoc(d: any): MonthlyChampion {
  const x = d.data();
  return {
    id: d.id,
    monthName: x.monthName,
    year: x.year,
    date: x.date,
    champion: x.champion,
    runnerUp: x.runnerUp,
    thirdPlace: x.thirdPlace,
  };
}

/**
 * Live bounded onSnapshot subscription for Attendance records.
 * Enables instant delivery to the Director Attendance Register when any teacher submits.
 */
export function subscribeAttendanceLive(
  role: "director" | "teacher" | "student",
  linkedEntityId: string,
  onData: (records: AttendanceRecord[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const q =
    role === "student"
      ? query(collection(db, "attendance"), where("studentId", "==", linkedEntityId), limit(500))
      : query(collection(db, "attendance"), limit(1500));

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map(mapAttendanceDoc));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, "attendance");
      } catch (wrapped) {
        if (onErr && wrapped instanceof Error) onErr(wrapped);
      }
    }
  );
}

function mapRegistrationRequestDoc(d: any): StudentRegistrationRequest {
  const x = d.data();
  return {
    id: d.id,
    name: x.name || "",
    nickname: x.nickname || "",
    email: String(x.email || "").toLowerCase(),
    gradeLevel: x.gradeLevel || "",
    gradeLevelName: x.gradeLevelName || "",
    gender: x.gender === "female" ? "female" : "male",
    birthDate: x.birthDate || "",
    phoneNumber: x.phoneNumber || "",
    guardianName: x.guardianName || "",
    region: x.region || "",
    alley: x.alley || "",
    street: x.street || "",
    houseNumber: x.houseNumber || "",
    notes: x.notes || "",
    status: x.status === "approved" || x.status === "rejected" ? x.status : "pending",
    reviewedByName: x.reviewedByName || undefined,
    reviewedByUid: x.reviewedByUid || undefined,
    rejectionReason: x.rejectionReason || undefined,
    approvedStudentId: x.approvedStudentId || undefined,
    createdAt: x.createdAt?.toDate ? x.createdAt.toDate().toISOString() : undefined,
    updatedAt: x.updatedAt?.toDate ? x.updatedAt.toDate().toISOString() : undefined,
  };
}

/**
 * Live bounded onSnapshot subscription for incoming student registration requests (Director only).
 */
export function subscribeRegistrationRequestsLive(
  onData: (requests: StudentRegistrationRequest[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, "registration_requests"), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map(mapRegistrationRequestDoc)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, "registration_requests");
      } catch (wrapped) {
        if (onErr && wrapped instanceof Error) onErr(wrapped);
      }
    }
  );
}

// ============================================================================
// Targeted, Schema-Validated Firestore Mutations (Synced with firestore.rules)
// ============================================================================

export async function fsSaveSettings(settings: SchoolSettings): Promise<SchoolSettings> {
  const sanitized: SchoolSettings = {
    school_name_ar: clampText(settings.school_name_ar, 200, DEFAULT_SETTINGS.school_name_ar),
    school_name_en: clampText(settings.school_name_en, 200, DEFAULT_SETTINGS.school_name_en),
    logo_path: sanitizeImageUrl(settings.logo_path, DEFAULT_SCHOOL_LOGO),
    alert_percent_1: clampNumber(settings.alert_percent_1, 1, 99, 5),
    alert_percent_2: clampNumber(settings.alert_percent_2, 1, 99, 10),
    alert_percent_3: clampNumber(settings.alert_percent_3, 1, 100, 15),
  };
  try {
    await setDoc(doc(db, "settings", "school"), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "settings/school");
  }
}

export async function fsAddClass(classObj: { name: string; gender: "boys" | "girls" }): Promise<ClassEntity> {
  const id = toSafeDocId(`class-${Date.now()}`, "class");
  const entity: ClassEntity = {
    id,
    name: clampText(classObj.name, 120, "صف جديد"),
    gender: classObj.gender === "girls" ? "girls" : "boys",
  };
  try {
    await setDoc(doc(db, "classes", id), {
      ...entity,
      createdAt: serverTimestamp(),
    });
    return entity;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${id}`);
  }
}

export async function fsDeleteClass(classId: string, subjectIdsInClass: string[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "classes", classId));
    subjectIdsInClass.forEach((sid) => {
      batch.delete(doc(db, "subjects", sid));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
  }
}

export async function fsAddSubject(subjectObj: { name: string; classId: string }): Promise<SubjectEntity> {
  const id = toSafeDocId(`subject-${Date.now()}`, "subject");
  const entity: SubjectEntity = {
    id,
    name: clampText(subjectObj.name, 120, "مادة جديدة"),
    classId: toSafeDocId(subjectObj.classId, "class"),
  };
  try {
    await setDoc(doc(db, "subjects", id), {
      ...entity,
      createdAt: serverTimestamp(),
    });
    return entity;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `subjects/${id}`);
  }
}

export async function fsDeleteSubject(subjectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "subjects", subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function fsAddStudent(input: Partial<Student>, currentCount: number): Promise<Student> {
  const id = toSafeDocId(`student-${Date.now()}`, "student");
  const emailLower = clampText(input.email, 200, `${id}@school.local`).toLowerCase();
  const inviteId = await hashEmailForInvite(emailLower);

  const student: Student = {
    id,
    name: clampText(input.name, 150, "طالب جديد"),
    nickname: clampText(input.nickname, 100, ""),
    email: emailLower,
    gradeLevel: clampText(input.gradeLevel, 128, "عام"),
    avatar: sanitizeImageUrl(input.avatar, DEFAULT_STUDENT_AVATAR),
    gender: input.gender === "female" ? "female" : "male",
    birthDate: clampText(input.birthDate, 30, ""),
    phoneNumber: clampText(input.phoneNumber, 40, ""),
    region: clampText(input.region, 100, ""),
    alley: clampText(input.alley, 60, ""),
    street: clampText(input.street, 60, ""),
    houseNumber: clampText(input.houseNumber, 60, ""),
    gamePoints: 0,
    gameLevel: 1,
    currentRank: Math.max(1, currentCount + 1),
    attendancePercentage: 100,
    absentDaysCount: 0,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "students", id), {
      id: student.id,
      name: student.name,
      nickname: student.nickname,
      gradeLevel: student.gradeLevel,
      avatar: student.avatar,
      gender: student.gender,
      gamePoints: student.gamePoints,
      gameLevel: student.gameLevel,
      currentRank: student.currentRank,
      attendancePercentage: 100,
      absentDaysCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "students", id, "private", "info"), {
      email: emailLower,
      phoneNumber: student.phoneNumber,
      birthDate: student.birthDate,
      region: student.region,
      alley: student.alley,
      street: student.street,
      houseNumber: student.houseNumber,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "role_invites", inviteId), {
      id: inviteId,
      email: emailLower,
      role: "student",
      linkedEntityId: id,
      displayName: student.name,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return student;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${id}`);
  }
}

export async function fsEditStudent(
  id: string,
  updates: Partial<Student>,
  existing: Student
): Promise<Student> {
  const newEmail = clampText(updates.email || existing.email, 200, existing.email).toLowerCase();
  const updated: Student = {
    ...existing,
    name: clampText(updates.name || existing.name, 150, existing.name),
    nickname: updates.nickname !== undefined ? clampText(updates.nickname, 100, "") : existing.nickname || "",
    email: newEmail,
    gradeLevel: clampText(updates.gradeLevel || existing.gradeLevel, 128, existing.gradeLevel),
    avatar: sanitizeImageUrl(updates.avatar || existing.avatar, DEFAULT_STUDENT_AVATAR),
    gender: (updates.gender || existing.gender) === "female" ? "female" : "male",
    birthDate: updates.birthDate !== undefined ? clampText(updates.birthDate, 30, "") : existing.birthDate || "",
    phoneNumber: updates.phoneNumber !== undefined ? clampText(updates.phoneNumber, 40, "") : existing.phoneNumber || "",
    region: updates.region !== undefined ? clampText(updates.region, 100, "") : existing.region || "",
    alley: updates.alley !== undefined ? clampText(updates.alley, 60, "") : existing.alley || "",
    street: updates.street !== undefined ? clampText(updates.street, 60, "") : existing.street || "",
    houseNumber: updates.houseNumber !== undefined ? clampText(updates.houseNumber, 60, "") : existing.houseNumber || "",
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "students", id), {
      name: updated.name,
      nickname: updated.nickname,
      gradeLevel: updated.gradeLevel,
      avatar: updated.avatar,
      gender: updated.gender,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, "students", id, "private", "info"),
      {
        email: updated.email,
        phoneNumber: updated.phoneNumber,
        birthDate: updated.birthDate,
        region: updated.region,
        alley: updated.alley,
        street: updated.street,
        houseNumber: updated.houseNumber,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Always refresh role_invites on edit so legacy students without invites are immediately repaired
    const prevEmailLower = (existing.email || "").trim().toLowerCase();
    if (prevEmailLower && prevEmailLower !== newEmail) {
      const oldInviteId = await hashEmailForInvite(prevEmailLower);
      batch.delete(doc(db, "role_invites", oldInviteId));
    }
    if (newEmail && newEmail.includes("@")) {
      const newInviteId = await hashEmailForInvite(newEmail);
      batch.set(doc(db, "role_invites", newInviteId), {
        id: newInviteId,
        email: newEmail,
        role: "student",
        linkedEntityId: id,
        displayName: updated.name,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // If email changed, revoke any stale users/{uid} mapping pointing to the old email
    if (prevEmailLower && prevEmailLower !== newEmail) {
      try {
        const oldUsersSnap = await getDocs(
          query(collection(db, "users"), where("linkedEntityId", "==", id), limit(5))
        );
        for (const uDoc of oldUsersSnap.docs) {
          const uEmail = String(uDoc.data().email || "").toLowerCase();
          if (uEmail !== newEmail && uEmail !== BOOTSTRAPPED_DIRECTOR_EMAIL) {
            await deleteDoc(uDoc.ref).catch(() => {});
          }
        }
      } catch {
        // Non-fatal cleanup
      }
    }
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${id}`);
  }
}

export async function fsDeleteStudent(
  id: string,
  email: string,
  attendanceIds: string[],
  gradeIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "students", id));
    batch.delete(doc(db, "students", id, "private", "info"));
    if (email) {
      const inviteId = await hashEmailForInvite(email);
      batch.delete(doc(db, "role_invites", inviteId));
    }
    attendanceIds.slice(0, 200).forEach((aid) => batch.delete(doc(db, "attendance", aid)));
    gradeIds.slice(0, 200).forEach((gid) => batch.delete(doc(db, "grades", gid)));
    await batch.commit();

    // Revoke any linked users/{uid} profile immediately
    try {
      const linkedUsers = await getDocs(
        query(collection(db, "users"), where("linkedEntityId", "==", id), limit(5))
      );
      for (const uDoc of linkedUsers.docs) {
        if (String(uDoc.data().email || "").toLowerCase() !== BOOTSTRAPPED_DIRECTOR_EMAIL) {
          await deleteDoc(uDoc.ref).catch(() => {});
        }
      }
    } catch {
      // Non-fatal cleanup
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${id}`);
  }
}

export async function fsAddTeacher(
  input: Partial<Teacher>,
  subjectsList: SubjectEntity[],
  classesList: ClassEntity[]
): Promise<Teacher> {
  const id = toSafeDocId(`teacher-${Date.now()}`, "teacher");
  const emailLower = clampText(input.email, 200, `${id}@school.local`).toLowerCase();
  const inviteId = await hashEmailForInvite(emailLower);

  const selectedSubs = (input.subjectsList || []).slice(0, 30);
  let subjectDisplay = clampText(input.subject, 300, "");
  if (selectedSubs.length > 0) {
    subjectDisplay = selectedSubs
      .map((sid) => {
        const found = subjectsList.find((s) => s.id === sid);
        if (!found) return sid;
        const cls = classesList.find((c) => c.id === found.classId);
        return cls ? `${found.name} (${cls.name})` : found.name;
      })
      .join("، ")
      .slice(0, 300);
  }

  const teacher: Teacher = {
    id,
    name: clampText(input.name, 150, "أستاذ"),
    email: emailLower,
    subject: subjectDisplay,
    avatar: sanitizeImageUrl(input.avatar, DEFAULT_TEACHER_AVATAR),
    assignedClasses: [],
    subjectsList: selectedSubs,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "teachers", id), {
      id: teacher.id,
      name: teacher.name,
      subject: teacher.subject,
      avatar: teacher.avatar,
      assignedClasses: [],
      subjectsList: teacher.subjectsList,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "teachers", id, "private", "info"), {
      email: emailLower,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "role_invites", inviteId), {
      id: inviteId,
      email: emailLower,
      role: "teacher",
      linkedEntityId: id,
      displayName: teacher.name,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return teacher;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teachers/${id}`);
  }
}

/**
 * Deletes only the teacher profile and invite; strictly preserves all historical
 * student attendance and grade records entered by this teacher.
 */
export async function fsDeleteTeacher(id: string, email: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "teachers", id));
    batch.delete(doc(db, "teachers", id, "private", "info"));
    if (email) {
      const inviteId = await hashEmailForInvite(email);
      batch.delete(doc(db, "role_invites", inviteId));
    }
    await batch.commit();

    try {
      const linkedUsers = await getDocs(
        query(collection(db, "users"), where("linkedEntityId", "==", id), limit(5))
      );
      for (const uDoc of linkedUsers.docs) {
        if (String(uDoc.data().email || "").toLowerCase() !== BOOTSTRAPPED_DIRECTOR_EMAIL) {
          await deleteDoc(uDoc.ref).catch(() => {});
        }
      }
    } catch {
      // Non-fatal cleanup
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teachers/${id}`);
  }
}

/**
 * Adds an additional Director with full RBAC privileges and pre-authorized Google Sign-In invite.
 * If the email already signed in earlier under another role, upgrades their `users/{uid}` immediately.
 */
export async function fsAddDirector(input: {
  name: string;
  email: string;
  avatar?: string;
}): Promise<Director> {
  const name = clampText(input.name, 150, "");
  const emailLower = clampText(input.email, 200, "").toLowerCase();
  if (!name || !emailLower || !emailLower.includes("@") || !emailLower.includes(".")) {
    throw new Error("يرجى إدخال اسم المدير وبريد إلكتروني صالح (مثل حساب Gmail).");
  }

  const id = toSafeDocId(`director-${Date.now()}`, "director");
  const inviteId = await hashEmailForInvite(emailLower);
  const director: Director = {
    id,
    name,
    email: emailLower,
    avatar: sanitizeImageUrl(input.avatar, DEFAULT_DIRECTOR_AVATAR),
    isPrimary: false,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "directors", id), {
      id: director.id,
      name: director.name,
      avatar: director.avatar,
      isPrimary: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "directors", id, "private", "info"), {
      email: emailLower,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "role_invites", inviteId), {
      id: inviteId,
      email: emailLower,
      role: "director",
      linkedEntityId: id,
      displayName: director.name,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    // If this email already has an active users/{uid} profile (e.g. promoted teacher), upgrade immediately
    try {
      const existingUsers = await getDocs(
        query(collection(db, "users"), where("email", "==", emailLower), limit(5))
      );
      for (const uDoc of existingUsers.docs) {
        await updateDoc(uDoc.ref, {
          role: "director",
          linkedEntityId: id,
          displayName: director.name,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      // Non-fatal if user has not signed in yet
    }

    return director;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `directors/${id}`);
  }
}

/**
 * Removes an additional Director and immediately revokes their `role_invites` and `users/{uid}` session.
 * Primary bootstrapped Director (`director-main` / `mor.j580@gmail.com`) can never be removed.
 */
export async function fsDeleteDirector(id: string, email: string): Promise<void> {
  const emailLower = (email || "").trim().toLowerCase();
  if (id === "director-main" || emailLower === BOOTSTRAPPED_DIRECTOR_EMAIL) {
    throw new Error("لا يمكن حذف المدير الرئيسي للنظام.");
  }
  if (auth.currentUser?.email?.trim().toLowerCase() === emailLower) {
    throw new Error("لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول.");
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "directors", id));
    batch.delete(doc(db, "directors", id, "private", "info"));
    if (emailLower) {
      const inviteId = await hashEmailForInvite(emailLower);
      batch.delete(doc(db, "role_invites", inviteId));
    }
    await batch.commit();

    // Instant RBAC revocation: remove any users/{uid} doc linked to this director
    try {
      const [byEntity, byEmail] = await Promise.all([
        getDocs(query(collection(db, "users"), where("linkedEntityId", "==", id), limit(5))),
        emailLower
          ? getDocs(query(collection(db, "users"), where("email", "==", emailLower), limit(5)))
          : Promise.resolve(null),
      ]);
      const refs = new Map<string, any>();
      byEntity.docs.forEach((d) => refs.set(d.id, d));
      byEmail?.docs.forEach((d) => refs.set(d.id, d));
      for (const uDoc of refs.values()) {
        if (String(uDoc.data().email || "").toLowerCase() !== BOOTSTRAPPED_DIRECTOR_EMAIL) {
          await deleteDoc(uDoc.ref).catch(() => {});
        }
      }
    } catch {
      // Non-fatal cleanup
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `directors/${id}`);
  }
}

export interface InviteSyncReport {
  syncedCount: number;
  importedLegacyStudents: number;
  importedLegacyTeachers: number;
  nonGoogleAccounts: { name: string; email: string; role: "student" | "teacher" }[];
}

/**
 * Repairs and synchronizes `role_invites` for ALL students, teachers, and directors so legacy
 * accounts can sign in cleanly via Google Sign-In, and also imports any unmigrated records
 * from legacy `school_data/main` if present.
 */
export async function fsSyncAllRoleInvites(
  students: Student[],
  teachers: Teacher[],
  directors: Director[]
): Promise<InviteSyncReport> {
  const existingStudentEmails = new Set(
    students.map((s) => (s.email || "").trim().toLowerCase()).filter(Boolean)
  );
  const existingTeacherEmails = new Set(
    teachers.map((t) => (t.email || "").trim().toLowerCase()).filter(Boolean)
  );

  const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
  let syncedCount = 0;
  let importedLegacyStudents = 0;
  let importedLegacyTeachers = 0;
  const nonGoogleAccounts: { name: string; email: string; role: "student" | "teacher" }[] = [];

  const isPlaceholderOrLocalEmail = (em: string) =>
    !em ||
    !em.includes("@") ||
    em.endsWith("@school.local") ||
    em.endsWith("@school.com") ||
    em.endsWith("@jawadain.com") ||
    em.endsWith("@example.com");

  // 1. Check if legacy school_data/main still has unmigrated students or teachers
  try {
    const legacySnap = await getDoc(doc(db, "school_data", "main"));
    if (legacySnap.exists()) {
      const legacy = legacySnap.data() as Partial<SchoolData>;
      for (const s of legacy.students || []) {
        const emailLower = clampText(s.email, 200, "").toLowerCase();
        if (!emailLower || existingStudentEmails.has(emailLower)) continue;
        const safeId = toSafeDocId(s.id || `student-${Date.now()}`, "student");
        const inviteId = await hashEmailForInvite(emailLower);
        existingStudentEmails.add(emailLower);
        importedLegacyStudents += 1;
        syncedCount += 1;
        if (isPlaceholderOrLocalEmail(emailLower)) {
          nonGoogleAccounts.push({ name: s.name || "طالب", email: emailLower, role: "student" });
        }
        ops.push((batch) => {
          batch.set(doc(db, "students", safeId), {
            id: safeId,
            name: clampText(s.name, 150, "طالب"),
            nickname: clampText(s.nickname, 100, ""),
            gradeLevel: clampText(s.gradeLevel, 128, "عام"),
            avatar: sanitizeImageUrl(s.avatar, DEFAULT_STUDENT_AVATAR),
            gender: s.gender === "female" ? "female" : "male",
            gamePoints: clampNumber(s.gamePoints, 0, 1000000, 0),
            gameLevel: clampNumber(s.gameLevel, 1, 1000, 1),
            currentRank: clampNumber(s.currentRank, 1, 100000, 1),
            attendancePercentage: clampNumber(s.attendancePercentage, 0, 100, 100),
            absentDaysCount: clampNumber(s.absentDaysCount, 0, 10000, 0),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, "students", safeId, "private", "info"), {
            email: emailLower,
            phoneNumber: clampText(s.phoneNumber, 40, ""),
            birthDate: clampText(s.birthDate, 30, ""),
            region: clampText(s.region, 100, ""),
            alley: clampText(s.alley, 60, ""),
            street: clampText(s.street, 60, ""),
            houseNumber: clampText(s.houseNumber, 60, ""),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, "role_invites", inviteId), {
            id: inviteId,
            email: emailLower,
            role: "student",
            linkedEntityId: safeId,
            displayName: clampText(s.name, 150, "طالب"),
            createdAt: serverTimestamp(),
          });
        });
      }

      for (const t of legacy.teachers || []) {
        const emailLower = clampText(t.email, 200, "").toLowerCase();
        if (!emailLower || existingTeacherEmails.has(emailLower)) continue;
        const safeId = toSafeDocId(t.id || `teacher-${Date.now()}`, "teacher");
        const inviteId = await hashEmailForInvite(emailLower);
        existingTeacherEmails.add(emailLower);
        importedLegacyTeachers += 1;
        syncedCount += 1;
        if (isPlaceholderOrLocalEmail(emailLower)) {
          nonGoogleAccounts.push({ name: t.name || "أستاذ", email: emailLower, role: "teacher" });
        }
        ops.push((batch) => {
          batch.set(doc(db, "teachers", safeId), {
            id: safeId,
            name: clampText(t.name, 150, "أستاذ"),
            subject: clampText(t.subject, 300, ""),
            avatar: sanitizeImageUrl(t.avatar, DEFAULT_TEACHER_AVATAR),
            assignedClasses: (t.assignedClasses || []).slice(0, 30),
            subjectsList: (t.subjectsList || []).slice(0, 30),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, "teachers", safeId, "private", "info"), {
            email: emailLower,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, "role_invites", inviteId), {
            id: inviteId,
            email: emailLower,
            role: "teacher",
            linkedEntityId: safeId,
            displayName: clampText(t.name, 150, "أستاذ"),
            createdAt: serverTimestamp(),
          });
        });
      }
    }
  } catch {
    // Legacy doc absent or unreadable — proceed to sync active normalized collections
  }

  // 2. Refresh role_invites for every existing student, teacher, and director
  for (const s of students) {
    const emailLower = (s.email || "").trim().toLowerCase();
    if (!emailLower || !emailLower.includes("@")) {
      nonGoogleAccounts.push({ name: s.name, email: s.email || "بلا بريد", role: "student" });
      continue;
    }
    if (isPlaceholderOrLocalEmail(emailLower)) {
      nonGoogleAccounts.push({ name: s.name, email: emailLower, role: "student" });
    }
    const inviteId = await hashEmailForInvite(emailLower);
    syncedCount += 1;
    ops.push((batch) => {
      batch.set(doc(db, "role_invites", inviteId), {
        id: inviteId,
        email: emailLower,
        role: "student",
        linkedEntityId: s.id,
        displayName: clampText(s.name, 150, "طالب"),
        createdAt: serverTimestamp(),
      });
    });
  }

  for (const t of teachers) {
    const emailLower = (t.email || "").trim().toLowerCase();
    if (!emailLower || !emailLower.includes("@")) {
      nonGoogleAccounts.push({ name: t.name, email: t.email || "بلا بريد", role: "teacher" });
      continue;
    }
    if (isPlaceholderOrLocalEmail(emailLower)) {
      nonGoogleAccounts.push({ name: t.name, email: emailLower, role: "teacher" });
    }
    const inviteId = await hashEmailForInvite(emailLower);
    syncedCount += 1;
    ops.push((batch) => {
      batch.set(doc(db, "role_invites", inviteId), {
        id: inviteId,
        email: emailLower,
        role: "teacher",
        linkedEntityId: t.id,
        displayName: clampText(t.name, 150, "أستاذ"),
        createdAt: serverTimestamp(),
      });
    });
  }

  for (const d of directors) {
    const emailLower = (d.email || "").trim().toLowerCase();
    if (!emailLower || !emailLower.includes("@") || emailLower === BOOTSTRAPPED_DIRECTOR_EMAIL) continue;
    const inviteId = await hashEmailForInvite(emailLower);
    syncedCount += 1;
    ops.push((batch) => {
      batch.set(doc(db, "role_invites", inviteId), {
        id: inviteId,
        email: emailLower,
        role: "director",
        linkedEntityId: d.id,
        displayName: clampText(d.name, 150, "مدير"),
        createdAt: serverTimestamp(),
      });
    });
  }

  try {
    for (let i = 0; i < ops.length; i += 350) {
      const batch = writeBatch(db);
      ops.slice(i, i + 350).forEach((fn) => fn(batch));
      await batch.commit();
    }
    return {
      syncedCount,
      importedLegacyStudents,
      importedLegacyTeachers,
      nonGoogleAccounts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "role_invites");
  }
}

/**
 * Atomic bulk attendance submission with deterministic IDs `${date}_${subjectId}_${studentId}`.
 * Eliminates concurrent write loss and updates student attendance aggregates in the same batch.
 */
export async function fsSaveBulkAttendance(
  records: {
    studentId: string;
    classId?: string;
    subjectId: string;
    date: string;
    status: "present" | "late" | "absent";
    teacherName: string;
  }[],
  existingAttendance: AttendanceRecord[]
): Promise<AttendanceRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");

  const existingById = new Map(existingAttendance.map((a) => [a.id, a]));
  const updatedAttendanceMap = new Map(existingAttendance.map((a) => [a.id, a]));
  const savedRecords: AttendanceRecord[] = [];
  const affectedStudentIds = new Set<string>();

  try {
    const batch = writeBatch(db);

    for (const rec of records) {
      const dateStr = normalizeDateString(rec.date);
      const detId = toSafeDocId(`${dateStr}_${rec.subjectId}_${rec.studentId}`, "att");
      const status =
        rec.status === "absent" || rec.status === "late" ? rec.status : "present";
      const teacherName = clampText(rec.teacherName, 150, "الأستاذ");
      const classId = rec.classId ? toSafeDocId(rec.classId, "class") : "";

      const recordObj: AttendanceRecord = {
        id: detId,
        studentId: rec.studentId,
        classId: classId || undefined,
        subjectId: rec.subjectId,
        date: dateStr,
        status,
        teacherName,
        recordedByUid: uid,
        updatedAt: new Date().toISOString(),
      };

      const ref = doc(db, "attendance", detId);
      if (existingById.has(detId)) {
        batch.update(ref, {
          status,
          teacherName,
          classId,
          recordedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          id: detId,
          studentId: rec.studentId,
          classId,
          subjectId: rec.subjectId,
          date: dateStr,
          status,
          teacherName,
          recordedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      updatedAttendanceMap.set(detId, recordObj);
      savedRecords.push(recordObj);
      affectedStudentIds.add(rec.studentId);
    }

    // Update student aggregate percentages atomically
    const allUpdated = Array.from(updatedAttendanceMap.values());
    affectedStudentIds.forEach((studentId) => {
      const studAtts = allUpdated.filter((a) => a.studentId === studentId);
      const absentCount = studAtts.filter((a) => a.status === "absent").length;
      const presentCount = studAtts.filter((a) => a.status === "present" || a.status === "late").length;
      const total = studAtts.length || 1;
      batch.update(doc(db, "students", studentId), {
        absentDaysCount: absentCount,
        attendancePercentage: Math.round((presentCount / total) * 100),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return savedRecords;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "attendance");
  }
}

/**
 * Deterministic grade save keyed by `${studentId}_${subjectId}_${examType}` (updates existing instead of duplicating).
 */
export async function fsSaveGrade(
  grade: {
    studentId: string;
    subjectId: string;
    examType: "daily" | "monthly" | "final" | "course_work";
    score: number;
  },
  existingGrades: GradeRecord[]
): Promise<GradeRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");

  const maxScore = grade.examType === "daily" || grade.examType === "monthly" ? 50 : 100;
  const clampedScore = clampNumber(grade.score, 0, maxScore, 0);
  const detId = toSafeDocId(`${grade.studentId}_${grade.subjectId}_${grade.examType}`, "grd");
  const exists = existingGrades.some((g) => g.id === detId);

  const record: GradeRecord = {
    id: detId,
    studentId: grade.studentId,
    subjectId: grade.subjectId,
    examType: grade.examType,
    score: clampedScore,
    recordedByUid: uid,
  };

  try {
    const ref = doc(db, "grades", detId);
    if (exists) {
      await updateDoc(ref, {
        score: clampedScore,
        recordedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `grades/${detId}`);
  }
}

export async function fsDeleteGrade(gradeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "grades", gradeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `grades/${gradeId}`);
  }
}

export async function fsAddAssignment(input: {
  title: string;
  subject: string;
  subjectId: string;
  dueDate: string;
  colorType: "red" | "yellow" | "blue";
}): Promise<Assignment> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");
  const id = toSafeDocId(`task-${Date.now()}`, "task");
  const entity: Assignment = {
    id,
    title: clampText(input.title, 200, "واجب دراسي"),
    subject: clampText(input.subject, 120, "عام"),
    subjectId: toSafeDocId(input.subjectId, "sub"),
    dueDate: clampText(input.dueDate, 60, "قريباً"),
    isCompleted: false,
    colorType: input.colorType === "red" || input.colorType === "yellow" ? input.colorType : "blue",
    createdByUid: uid,
  };
  try {
    await setDoc(doc(db, "assignments", id), {
      id: entity.id,
      title: entity.title,
      subject: entity.subject,
      subjectId: entity.subjectId,
      dueDate: entity.dueDate,
      colorType: entity.colorType,
      createdByUid: uid,
      createdAt: serverTimestamp(),
    });
    return entity;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignments/${id}`);
  }
}

/**
 * Per-student assignment completion toggle stored in `assignment_completions/{assignmentId}_{studentId}`.
 */
export async function fsToggleAssignmentCompletion(
  assignmentId: string,
  studentId: string,
  currentlyCompleted: boolean,
  existingCompletionExists: boolean
): Promise<AssignmentCompletion> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");
  const detId = toSafeDocId(`${assignmentId}_${studentId}`, "comp");
  const nextState = !currentlyCompleted;
  const ref = doc(db, "assignment_completions", detId);

  try {
    if (existingCompletionExists) {
      await updateDoc(ref, {
        isCompleted: nextState,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: detId,
        assignmentId,
        studentId,
        studentUid: uid,
        isCompleted: nextState,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: detId,
      assignmentId,
      studentId,
      studentUid: uid,
      isCompleted: nextState,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `assignment_completions/${detId}`);
  }
}

export async function fsAddAnnouncement(input: {
  title: string;
  content: string;
  sender: string;
  classId?: string;
  subjectId?: string;
}): Promise<Announcement> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");
  const id = toSafeDocId(`ann-${Date.now()}`, "ann");
  const dateStr = new Date().toISOString().split("T")[0];
  const entity: Announcement = {
    id,
    title: clampText(input.title, 200, "إعلان"),
    content: clampText(input.content, 2000, ""),
    date: dateStr,
    sender: clampText(input.sender, 150, "الإدارة"),
    classId: input.classId ? toSafeDocId(input.classId, "class") : undefined,
    subjectId: input.subjectId ? toSafeDocId(input.subjectId, "sub") : undefined,
    createdByUid: uid,
  };
  try {
    await setDoc(doc(db, "announcements", id), {
      id: entity.id,
      title: entity.title,
      content: entity.content,
      date: entity.date,
      sender: entity.sender,
      classId: entity.classId || "",
      subjectId: entity.subjectId || "",
      createdByUid: uid,
      createdAt: serverTimestamp(),
    });
    return entity;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function fsAddCustomChallenge(challenge: CustomChallenge): Promise<CustomChallenge> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");
  const id = toSafeDocId(challenge.id || `challenge-${Date.now()}`, "challenge");
  const visibility: "public" | "school_only" =
    challenge.visibility === "public" ? "public" : "school_only";
  const sanitized: CustomChallenge = {
    ...challenge,
    id,
    title: clampText(challenge.title, 150, "تحدي"),
    description: clampText(challenge.description, 500, ""),
    pointsPerQuestion: clampNumber(challenge.pointsPerQuestion, 5, 20, 15),
    timePerQuestion: clampNumber(challenge.timePerQuestion, 5, 60, 12),
    questionsCount: clampNumber(challenge.questionsCount, 5, 15, 5),
    badgeText: clampText(challenge.badgeText, 120, ""),
    visibility,
    questions: challenge.questions.slice(0, 15),
    createdAt: new Date().toISOString().split("T")[0],
  };
  try {
    await setDoc(doc(db, "custom_challenges", id), {
      id: sanitized.id,
      title: sanitized.title,
      description: sanitized.description,
      pointsPerQuestion: sanitized.pointsPerQuestion,
      timePerQuestion: sanitized.timePerQuestion,
      questionsCount: sanitized.questionsCount,
      iconType: sanitized.iconType,
      badgeText: sanitized.badgeText,
      allowMultipleAttempts: Boolean(sanitized.allowMultipleAttempts),
      visibility,
      colorTheme: sanitized.colorTheme,
      questions: sanitized.questions,
      createdByUid: uid,
      createdAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `custom_challenges/${id}`);
  }
}

export async function fsDeleteCustomChallenge(challengeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "custom_challenges", challengeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `custom_challenges/${challengeId}`);
  }
}

/**
 * Loads non-PII school branding, public challenges, and public competition leaderboards
 * without requiring sign-in so external guests can participate directly.
 */
export async function fsLoadPublicGamesPortalData(): Promise<{
  settings: SchoolSettings;
  customChallenges: CustomChallenge[];
  publicGameRecords: GamePlayRecord[];
  classesList: ClassEntity[];
}> {
  let settings: SchoolSettings = { ...DEFAULT_SETTINGS };
  try {
    const sSnap = await getDoc(doc(db, "settings", "school"));
    if (sSnap.exists()) {
      const d = sSnap.data();
      settings = {
        school_name_ar: d.school_name_ar || DEFAULT_SETTINGS.school_name_ar,
        school_name_en: d.school_name_en || DEFAULT_SETTINGS.school_name_en,
        logo_path: sanitizeImageUrl(d.logo_path, DEFAULT_SCHOOL_LOGO),
        alert_percent_1: Number(d.alert_percent_1 ?? 5),
        alert_percent_2: Number(d.alert_percent_2 ?? 10),
        alert_percent_3: Number(d.alert_percent_3 ?? 15),
      };
    }
  } catch {
    // Fallback to default branding when Firestore settings doc isn't created yet
  }

  let customChallenges: CustomChallenge[] = [];
  let publicGameRecords: GamePlayRecord[] = [];
  let classesList: ClassEntity[] = [];
  try {
    const [chSnap, pubSnap, clsSnap] = await Promise.all([
      getDocs(
        query(collection(db, "custom_challenges"), where("visibility", "==", "public"), limit(100))
      ).catch(() => null),
      getDocs(
        query(
          collection(db, "public_game_records"),
          where("playerType", "in", ["school", "guest"]),
          limit(500)
        )
      ).catch(() => null),
      getDocs(
        query(collection(db, "classes"), where("gender", "in", ["boys", "girls"]), limit(200))
      ).catch(() => null),
    ]);
    if (chSnap) customChallenges = chSnap.docs.map(mapChallengeDoc);
    if (pubSnap) publicGameRecords = pubSnap.docs.map(mapPublicGamePlayDoc);
    if (clsSnap) {
      classesList = clsSnap.docs.map((d) => {
        const x = d.data();
        return { id: d.id, name: x.name, gender: x.gender === "girls" ? "girls" : "boys" };
      });
    }
  } catch {
    // Ignore transient offline errors
  }

  return { settings, customChallenges, publicGameRecords, classesList };
}

/**
 * Submits a guest competition score into `public_game_records`.
 * Strictly tagged as `playerType: "guest"` with empty `playerUid` (enforced by Firestore rules).
 */
export async function fsSubmitGuestGameRecord(payload: {
  gameId: string;
  playerId: string;
  playerName: string;
  playerNote?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
}): Promise<GamePlayRecord> {
  const safeName = clampText(payload.playerName, 80, "");
  if (safeName.length < 2) {
    throw new Error("يرجى كتابة اسم من حرفين على الأقل لحفظ النتيجة.");
  }
  const safeTotal = clampNumber(payload.totalQuestions, 1, 15, 5);
  const safeCorrect = clampNumber(payload.correctCount, 0, safeTotal, 0);
  const safeScore = clampNumber(payload.score, 0, 350, 0);
  const safeNote = clampText(payload.playerNote, 60, "");
  const recordId = toSafeDocId(`pub-${Date.now()}-${Math.floor(Math.random() * 10000)}`, "pub");
  const safeGameId = toSafeDocId(payload.gameId, "game");
  const safePlayerId = toSafeDocId(payload.playerId, "guest");
  const dateStr = new Date().toISOString().split("T")[0];

  const docPayload: Record<string, unknown> = {
    id: recordId,
    gameId: safeGameId,
    playerId: safePlayerId,
    playerUid: "",
    playerName: safeName,
    playerAvatar: DEFAULT_STUDENT_AVATAR,
    playerType: "guest",
    score: safeScore,
    correctCount: safeCorrect,
    totalQuestions: safeTotal,
    date: dateStr,
    createdAt: serverTimestamp(),
  };
  if (safeNote) {
    docPayload.playerNote = safeNote;
  }

  try {
    await setDoc(doc(db, "public_game_records", recordId), docPayload);
    return {
      id: recordId,
      gameId: safeGameId,
      studentId: safePlayerId,
      studentName: safeName,
      studentAvatar: DEFAULT_STUDENT_AVATAR,
      playerType: "guest",
      playerNote: safeNote,
      score: safeScore,
      correctCount: safeCorrect,
      totalQuestions: safeTotal,
      date: dateStr,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `public_game_records/${recordId}`);
  }
}

export async function fsDeletePublicGameRecord(recordId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "public_game_records", recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `public_game_records/${recordId}`);
  }
}

/**
 * Atomic single-batch game completion: awards student points + level, writes school play record,
 * and (for public competitions) also records a verified `playerType: "school"` entry on the public board.
 */
export async function fsCompleteGameAtomic(
  student: Student,
  pointsEarned: number,
  gameId: string,
  meta?: { isPublicChallenge?: boolean; correctCount?: number; totalQuestions?: number }
): Promise<{ updatedStudent: Student; playRecord: GamePlayRecord; publicRecord?: GamePlayRecord }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");

  const safePoints = clampNumber(pointsEarned, 0, 350, 0);
  const safeTotal = clampNumber(meta?.totalQuestions ?? 5, 1, 15, 5);
  const safeCorrect = clampNumber(meta?.correctCount ?? 0, 0, safeTotal, 0);
  const newPoints = student.gamePoints + safePoints;
  const newLevel = Math.max(1, Math.floor(newPoints / 120) + 1);
  const recordId = toSafeDocId(`rec-${Date.now()}-${student.id.slice(-4)}`, "rec");
  const dateStr = new Date().toISOString().split("T")[0];
  const safeAvatar = sanitizeImageUrl(student.avatar, DEFAULT_STUDENT_AVATAR);
  const safeGameId = toSafeDocId(gameId, "game");
  const safeStudentName = clampText(student.name, 80, "طالب");

  const playRecord: GamePlayRecord = {
    id: recordId,
    gameId: safeGameId,
    studentId: student.id,
    studentUid: uid,
    studentName: safeStudentName,
    studentAvatar: safeAvatar,
    playerType: "school",
    score: safePoints,
    correctCount: safeCorrect,
    totalQuestions: safeTotal,
    date: dateStr,
  };

  let publicRecord: GamePlayRecord | undefined;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "students", student.id), {
      gamePoints: newPoints,
      gameLevel: newLevel,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "game_play_records", recordId), {
      id: playRecord.id,
      gameId: playRecord.gameId,
      studentId: playRecord.studentId,
      studentUid: uid,
      studentName: playRecord.studentName,
      studentAvatar: playRecord.studentAvatar,
      score: playRecord.score,
      correctCount: safeCorrect,
      totalQuestions: safeTotal,
      date: playRecord.date,
      createdAt: serverTimestamp(),
    });

    if (meta?.isPublicChallenge !== false && safeStudentName.length >= 2) {
      const pubId = toSafeDocId(`pub-${recordId}`, "pub");
      const pubNote = clampText(student.gradeLevel, 60, "");
      const pubPayload: Record<string, unknown> = {
        id: pubId,
        gameId: safeGameId,
        playerId: student.id,
        playerUid: uid,
        playerName: safeStudentName,
        playerAvatar: safeAvatar,
        playerType: "school",
        score: safePoints,
        correctCount: safeCorrect,
        totalQuestions: safeTotal,
        date: dateStr,
        createdAt: serverTimestamp(),
      };
      if (pubNote) pubPayload.playerNote = pubNote;
      batch.set(doc(db, "public_game_records", pubId), pubPayload);
      publicRecord = {
        id: pubId,
        gameId: safeGameId,
        studentId: student.id,
        studentUid: uid,
        studentName: safeStudentName,
        studentAvatar: safeAvatar,
        playerType: "school",
        playerNote: pubNote,
        score: safePoints,
        correctCount: safeCorrect,
        totalQuestions: safeTotal,
        date: dateStr,
      };
    }

    await batch.commit();

    return {
      updatedStudent: {
        ...student,
        gamePoints: newPoints,
        gameLevel: newLevel,
      },
      playRecord,
      publicRecord,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "game_play_records");
  }
}

export async function fsResetMonthlyPoints(
  monthName: string,
  students: Student[],
  playRecordIds: string[]
): Promise<{ championRecord: MonthlyChampion; resetStudents: Student[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("يجب تسجيل الدخول أولاً.");

  const sorted = [...students].sort((a, b) => b.gamePoints - a.gamePoints);
  const top1 = sorted[0];
  const top2 = sorted[1];
  const top3 = sorted[2];
  const champId = toSafeDocId(`champ-${Date.now()}`, "champ");
  const dateStr = new Date().toISOString().split("T")[0];

  const championRecord: MonthlyChampion = {
    id: champId,
    monthName: clampText(monthName, 80, "دورة شهرية"),
    year: new Date().getFullYear(),
    date: dateStr,
    champion: {
      id: top1?.id || "unknown",
      name: clampText(top1?.name, 150, "بطل مجهول"),
      avatar: sanitizeImageUrl(top1?.avatar, DEFAULT_STUDENT_AVATAR),
      points: clampNumber(top1?.gamePoints, 0, 1000000, 0),
    },
    runnerUp:
      top2 && top2.gamePoints > 0
        ? {
            id: top2.id,
            name: clampText(top2.name, 150, "الوصيف"),
            avatar: sanitizeImageUrl(top2.avatar, DEFAULT_STUDENT_AVATAR),
            points: clampNumber(top2.gamePoints, 0, 1000000, 0),
          }
        : undefined,
    thirdPlace:
      top3 && top3.gamePoints > 0
        ? {
            id: top3.id,
            name: clampText(top3.name, 150, "الثالث"),
            avatar: sanitizeImageUrl(top3.avatar, DEFAULT_STUDENT_AVATAR),
            points: clampNumber(top3.gamePoints, 0, 1000000, 0),
          }
        : undefined,
  };

  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      id: championRecord.id,
      monthName: championRecord.monthName,
      year: championRecord.year,
      date: championRecord.date,
      champion: championRecord.champion,
      createdByUid: uid,
      createdAt: serverTimestamp(),
    };
    if (championRecord.runnerUp) payload.runnerUp = championRecord.runnerUp;
    if (championRecord.thirdPlace) payload.thirdPlace = championRecord.thirdPlace;

    batch.set(doc(db, "monthly_champions", champId), payload);

    const resetStudents = students.map((s, idx) => {
      batch.update(doc(db, "students", s.id), {
        gamePoints: 0,
        gameLevel: 1,
        currentRank: idx + 1,
        updatedAt: serverTimestamp(),
      });
      return { ...s, gamePoints: 0, gameLevel: 1, currentRank: idx + 1 };
    });

    playRecordIds.slice(0, 200).forEach((rid) => {
      batch.delete(doc(db, "game_play_records", rid));
    });

    await batch.commit();
    return { championRecord, resetStudents };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "monthly_champions");
  }
}

// ============================================================================
// Public Student Registration Requests & Director Approval Workflow
// ============================================================================

export async function fsSubmitStudentRegistrationRequest(input: {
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
}): Promise<StudentRegistrationRequest> {
  const name = clampText(input.name, 150, "");
  const emailLower = clampText(input.email, 200, "").toLowerCase();
  const phoneNumber = clampText(input.phoneNumber, 40, "");
  const gradeLevel = clampText(input.gradeLevel, 128, "");

  if (name.length < 2) {
    throw new Error("يرجى إدخال اسم الطالب الكامل (حرفين على الأقل).");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error("يرجى إدخال بريد إلكتروني صحيح (يُفضّل حساب Gmail حقيقي للدخول عبر Google).");
  }
  if (phoneNumber.length < 6) {
    throw new Error("يرجى إدخال رقم هاتف صالح للتواصل.");
  }
  if (!gradeLevel) {
    throw new Error("يرجى اختيار الصف الدراسي المطلوب.");
  }

  const requestId = toSafeDocId(
    `req-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    "req"
  );

  const payload: Record<string, unknown> = {
    id: requestId,
    name,
    nickname: clampText(input.nickname, 100, ""),
    email: emailLower,
    gradeLevel,
    gradeLevelName: clampText(input.gradeLevelName, 120, ""),
    gender: input.gender === "female" ? "female" : "male",
    birthDate: clampText(input.birthDate, 30, ""),
    phoneNumber,
    guardianName: clampText(input.guardianName, 150, ""),
    region: clampText(input.region, 100, ""),
    alley: clampText(input.alley, 60, ""),
    street: clampText(input.street, 60, ""),
    houseNumber: clampText(input.houseNumber, 60, ""),
    notes: clampText(input.notes, 500, ""),
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "registration_requests", requestId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: requestId,
      name,
      nickname: String(payload.nickname),
      email: emailLower,
      gradeLevel,
      gradeLevelName: String(payload.gradeLevelName),
      gender: payload.gender as "male" | "female",
      birthDate: String(payload.birthDate),
      phoneNumber,
      guardianName: String(payload.guardianName),
      region: String(payload.region),
      alley: String(payload.alley),
      street: String(payload.street),
      houseNumber: String(payload.houseNumber),
      notes: String(payload.notes),
      status: "pending",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `registration_requests/${requestId}`);
  }
}

export async function fsApproveStudentRegistrationRequest(
  req: StudentRegistrationRequest,
  options: {
    gradeLevelOverride?: string;
    gradeLevelNameOverride?: string;
    reviewerName: string;
    currentStudentCount: number;
  }
): Promise<{ student: Student; updatedRequest: StudentRegistrationRequest }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error("غير مصرح بتنفيذ هذه العملية قبل تسجيل الدخول.");
  }

  const emailLower = clampText(req.email, 200, "").toLowerCase();
  const gradeLevel = clampText(options.gradeLevelOverride || req.gradeLevel, 128, "عام");
  const gradeLevelName = clampText(
    options.gradeLevelNameOverride !== undefined ? options.gradeLevelNameOverride : req.gradeLevelName,
    120,
    ""
  );
  const reviewerName = clampText(options.reviewerName, 150, "المدير العام");
  const newStudentId = toSafeDocId(`student-${Date.now()}-${Math.floor(Math.random() * 1000)}`, "student");
  const inviteId = await hashEmailForInvite(emailLower);

  const student: Student = {
    id: newStudentId,
    name: clampText(req.name, 150, "طالب جديد"),
    nickname: clampText(req.nickname, 100, ""),
    email: emailLower,
    gradeLevel,
    avatar: DEFAULT_STUDENT_AVATAR,
    gender: req.gender === "female" ? "female" : "male",
    birthDate: clampText(req.birthDate, 30, ""),
    phoneNumber: clampText(req.phoneNumber, 40, ""),
    region: clampText(req.region, 100, ""),
    alley: clampText(req.alley, 60, ""),
    street: clampText(req.street, 60, ""),
    houseNumber: clampText(req.houseNumber, 60, ""),
    gamePoints: 0,
    gameLevel: 1,
    currentRank: options.currentStudentCount + 1,
    attendancePercentage: 100,
    absentDaysCount: 0,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "students", newStudentId), {
      id: student.id,
      name: student.name,
      nickname: student.nickname || "",
      gradeLevel: student.gradeLevel,
      avatar: student.avatar,
      gender: student.gender,
      gamePoints: 0,
      gameLevel: 1,
      currentRank: student.currentRank,
      attendancePercentage: 100,
      absentDaysCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "students", newStudentId, "private", "info"), {
      email: emailLower,
      phoneNumber: student.phoneNumber || "",
      birthDate: student.birthDate || "",
      region: student.region || "",
      alley: student.alley || "",
      street: student.street || "",
      houseNumber: student.houseNumber || "",
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "role_invites", inviteId), {
      id: inviteId,
      email: emailLower,
      role: "student",
      linkedEntityId: newStudentId,
      displayName: student.name,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, "registration_requests", req.id), {
      gradeLevel,
      gradeLevelName,
      status: "approved",
      reviewedByUid: uid,
      reviewedByName: reviewerName,
      approvedStudentId: newStudentId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      student,
      updatedRequest: {
        ...req,
        gradeLevel,
        gradeLevelName,
        status: "approved",
        reviewedByUid: uid,
        reviewedByName: reviewerName,
        approvedStudentId: newStudentId,
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `registration_requests/${req.id}`);
  }
}

export async function fsRejectStudentRegistrationRequest(
  req: StudentRegistrationRequest,
  reviewerName: string,
  rejectionReason?: string
): Promise<StudentRegistrationRequest> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error("غير مصرح بتنفيذ هذه العملية قبل تسجيل الدخول.");
  }
  const safeReviewer = clampText(reviewerName, 150, "المدير العام");
  const safeReason = clampText(rejectionReason, 300, "");
  try {
    await updateDoc(doc(db, "registration_requests", req.id), {
      status: "rejected",
      reviewedByUid: uid,
      reviewedByName: safeReviewer,
      rejectionReason: safeReason,
      updatedAt: serverTimestamp(),
    });
    return {
      ...req,
      status: "rejected",
      reviewedByUid: uid,
      reviewedByName: safeReviewer,
      rejectionReason: safeReason,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registration_requests/${req.id}`);
  }
}

export async function fsDeleteStudentRegistrationRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "registration_requests", requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `registration_requests/${requestId}`);
  }
}
