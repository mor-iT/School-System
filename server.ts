/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import {
  Student,
  Teacher,
  Director,
  ClassSession,
  Assignment,
  AssignmentCompletion,
  Announcement,
  SchoolData,
  AttendanceRecord,
  GradeRecord,
  SchoolSettings,
  ClassEntity,
  SubjectEntity,
  CustomChallenge,
  GamePlayRecord,
  MonthlyChampion,
  StudentRegistrationRequest,
} from "./src/types";

interface StoredDirector extends Director {
  passwordHash?: string;
}
interface StoredTeacher extends Teacher {
  passwordHash?: string;
}
interface StoredStudent extends Student {
  passwordHash?: string;
}

interface StoredSchoolDB extends Omit<SchoolData, "directors" | "teachers" | "students"> {
  directors: StoredDirector[];
  teachers: StoredTeacher[];
  students: StoredStudent[];
  assignmentCompletions: AssignmentCompletion[];
  customChallenges: CustomChallenge[];
  gamePlayRecords: GamePlayRecord[];
  publicGameRecords: GamePlayRecord[];
  monthlyChampions: MonthlyChampion[];
  registrationRequests?: StudentRegistrationRequest[];
}

interface SessionPayload {
  sub: string;
  role: "director" | "teacher" | "student";
  email: string;
  name: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

const DB_FILE = path.resolve(process.cwd(), "db.json");
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const DEFAULT_LOGO = "https://i.ibb.co/jvMw1KJQ/photo-2026-05-22-17-42-26.jpg";
const DEFAULT_STUDENT_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";
const DEFAULT_TEACHER_AVATAR = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200";
const DEFAULT_DIRECTOR_AVATAR = "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=300";

const DEFAULT_SETTINGS: SchoolSettings = {
  school_name_ar: "مدرسة الإمامين الجوادين (عليهما السلام) الدينية للبراعم والأولاد",
  school_name_en: "Al-Imamain Al-Jawadain School",
  logo_path: DEFAULT_LOGO,
  alert_percent_1: 5,
  alert_percent_2: 10,
  alert_percent_3: 15,
};

// ============================================================================
// Security Utilities: scrypt Hashing, Signed Bearer Tokens, Input Validation
// ============================================================================

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || typeof password !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, keyHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derivedBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, keyBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeUrl(url: unknown, fallback: string): string {
  if (typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (trimmed.length < 8 || trimmed.length > 500 || !/^https?:\/\//i.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

function clampStr(val: unknown, maxLen: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function stripSecrets<T extends { password?: string; passwordHash?: string }>(obj: T): Omit<T, "password" | "passwordHash"> {
  const clone = { ...obj };
  delete clone.password;
  delete clone.passwordHash;
  return clone;
}

// ============================================================================
// Database Read/Write with Automatic Legacy Plaintext Password Scrubbing
// ============================================================================

function createInitialDB(): StoredSchoolDB {
  return {
    settings: { ...DEFAULT_SETTINGS },
    students: [],
    teachers: [],
    directors: [
      {
        id: "director-1",
        name: "المدير العام",
        email: "mor.j580@gmail.com",
        avatar: DEFAULT_DIRECTOR_AVATAR,
      },
    ],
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
}

function readDB(): StoredSchoolDB {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, "utf-8");
      const raw = JSON.parse(content) as Partial<StoredSchoolDB>;
      const db: StoredSchoolDB = {
        ...createInitialDB(),
        ...raw,
        settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
        students: Array.isArray(raw.students) ? raw.students : [],
        teachers: Array.isArray(raw.teachers) ? raw.teachers : [],
        directors: Array.isArray(raw.directors) && raw.directors.length > 0 ? raw.directors : createInitialDB().directors,
        classes: Array.isArray(raw.classes) ? raw.classes : [],
        assignments: Array.isArray(raw.assignments) ? raw.assignments : [],
        assignmentCompletions: Array.isArray(raw.assignmentCompletions) ? raw.assignmentCompletions : [],
        announcements: Array.isArray(raw.announcements) ? raw.announcements : [],
        attendance: Array.isArray(raw.attendance) ? raw.attendance : [],
        grades: Array.isArray(raw.grades) ? raw.grades : [],
        classesList: Array.isArray(raw.classesList) ? raw.classesList : [],
        subjectsList: Array.isArray(raw.subjectsList) ? raw.subjectsList : [],
        customChallenges: Array.isArray(raw.customChallenges) ? raw.customChallenges : [],
        gamePlayRecords: Array.isArray(raw.gamePlayRecords) ? raw.gamePlayRecords : [],
        publicGameRecords: Array.isArray(raw.publicGameRecords) ? raw.publicGameRecords : [],
        monthlyChampions: Array.isArray(raw.monthlyChampions) ? raw.monthlyChampions : [],
      };

      // Scrub any legacy plaintext passwords into scrypt hashes (never keep hardcoded defaults)
      let mutated = false;
      db.directors.forEach((d) => {
        if (d.password) {
          delete d.password;
          mutated = true;
        }
      });
      db.teachers.forEach((t) => {
        if (t.password) {
          if (!t.passwordHash) t.passwordHash = hashPassword(t.password);
          delete t.password;
          mutated = true;
        }
      });
      db.students.forEach((s) => {
        if (s.password) {
          if (!s.passwordHash) s.passwordHash = hashPassword(s.password);
          delete s.password;
          mutated = true;
        }
      });

      if (mutated) writeDB(db);
      return db;
    }
  } catch (error) {
    console.error("Error reading database file, using defaults:", error);
  }

  const init = createInitialDB();
  writeDB(init);
  return init;
}

function writeDB(data: StoredSchoolDB) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing database file:", error);
  }
}

function recalculateRanks(students: StoredStudent[]): StoredStudent[] {
  const sorted = [...students].sort((a, b) => b.gamePoints - a.gamePoints);
  return students.map((student) => ({
    ...student,
    currentRank: sorted.findIndex((s) => s.id === student.id) + 1,
  }));
}

function buildRoleScopedSchoolData(db: StoredSchoolDB, session: SessionPayload): SchoolData {
  const cleanDirectors = session.role === "director" ? db.directors.map(stripSecrets) : [];
  const cleanTeachers =
    session.role === "director"
      ? db.teachers.map(stripSecrets)
      : session.role === "teacher"
      ? db.teachers.filter((t) => t.id === session.sub).map(stripSecrets)
      : [];

  const cleanStudents =
    session.role === "director"
      ? db.students.map(stripSecrets)
      : session.role === "teacher"
      ? db.students.map((s) => {
          const pub = stripSecrets(s);
          return {
            ...pub,
            email: "",
            phoneNumber: "",
            region: "",
            alley: "",
            street: "",
            houseNumber: "",
          };
        })
      : db.students.filter((s) => s.id === session.sub).map(stripSecrets);

  const scopedAttendance =
    session.role === "student"
      ? db.attendance.filter((a) => a.studentId === session.sub)
      : db.attendance;

  const scopedGrades =
    session.role === "student"
      ? db.grades.filter((g) => g.studentId === session.sub)
      : db.grades;

  const completionsMap = new Map(
    db.assignmentCompletions
      .filter((c) => c.studentId === session.sub)
      .map((c) => [c.assignmentId, c.isCompleted])
  );

  const assignments = db.assignments.map((a) => ({
    ...a,
    isCompleted: session.role === "student" ? Boolean(completionsMap.get(a.id)) : false,
  }));

  return {
    settings: db.settings,
    directors: cleanDirectors,
    teachers: cleanTeachers,
    students: cleanStudents,
    classes: db.classes,
    assignments,
    assignmentCompletions:
      session.role === "student"
        ? db.assignmentCompletions.filter((c) => c.studentId === session.sub)
        : db.assignmentCompletions,
    announcements: db.announcements,
    attendance: scopedAttendance,
    grades: scopedGrades,
    classesList: db.classesList || [],
    subjectsList: db.subjectsList || [],
    customChallenges: db.customChallenges || [],
    gamePlayRecords: db.gamePlayRecords || [],
    publicGameRecords: db.publicGameRecords || [],
    monthlyChampions: db.monthlyChampions || [],
    registrationRequests: session.role === "director" ? (db.registrationRequests || []) : [],
  };
}

function isAdminSetupNeeded(db: StoredSchoolDB): boolean {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return false;
  }
  return !db.directors.some((d) => Boolean(d.passwordHash));
}

// ============================================================================
// Auth & RBAC Middleware
// ============================================================================

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "غير مصرح: يرجى تسجيل الدخول أولاً" });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: "انتهت صلاحية الجلسة أو الرمز غير صالح" });
    return;
  }
  req.session = session;
  next();
}

function requireRole(...allowed: Array<"director" | "teacher" | "student">) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session || !allowed.includes(req.session.role)) {
      res.status(403).json({ error: "ممنوع: لا تملك الصلاحية لتنفيذ هذا الإجراء" });
      return;
    }
    next();
  };
}

// ============================================================================
// Express Application Bootstrap
// ============================================================================

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "1mb" }));

  // Baseline security headers (avoid X-Frame-Options because AI Studio runs inside an iframe)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  // Public auth status & non-sensitive branding only (zero PII, zero passwords)
  app.get("/api/auth/status", (_req, res) => {
    const db = readDB();
    res.json({
      needsAdminSetup: isAdminSetupNeeded(db),
      settings: {
        school_name_ar: db.settings.school_name_ar,
        school_name_en: db.settings.school_name_en,
        logo_path: sanitizeUrl(db.settings.logo_path, DEFAULT_LOGO),
      },
    });
  });

  // Public Games & Competitions Portal (No login required; strictly non-PII + visibility === 'public')
  app.get("/api/public/games", (_req, res) => {
    const db = readDB();
    const publicChallenges = (db.customChallenges || []).filter((c) => c.visibility === "public");
    res.json({
      settings: {
        school_name_ar: db.settings.school_name_ar,
        school_name_en: db.settings.school_name_en,
        logo_path: sanitizeUrl(db.settings.logo_path, DEFAULT_LOGO),
        alert_percent_1: db.settings.alert_percent_1,
        alert_percent_2: db.settings.alert_percent_2,
        alert_percent_3: db.settings.alert_percent_3,
      },
      customChallenges: publicChallenges,
      publicGameRecords: (db.publicGameRecords || []).slice(0, 500),
      classesList: db.classesList || [],
    });
  });

  // Public Student Registration Application (Blind drop-box: strictly creates pending request)
  app.post("/api/public/registration-requests", (req, res) => {
    const name = clampStr(req.body?.name, 150);
    const email = clampStr(req.body?.email, 200).toLowerCase();
    const phoneNumber = clampStr(req.body?.phoneNumber, 40);
    const gradeLevel = clampStr(req.body?.gradeLevel, 128);
    if (name.length < 2) {
      res.status(400).json({ error: "يرجى إدخال اسم الطالب الكامل (حرفين على الأقل)" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "يرجى إدخال بريد إلكتروني صحيح" });
      return;
    }
    if (phoneNumber.length < 6) {
      res.status(400).json({ error: "يرجى إدخال رقم هاتف صالح للتواصل" });
      return;
    }
    if (!gradeLevel) {
      res.status(400).json({ error: "يرجى اختيار الصف الدراسي المطلوب" });
      return;
    }

    const db = readDB();
    const nowIso = new Date().toISOString();
    const requestDoc: StudentRegistrationRequest = {
      id: `req-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      name,
      nickname: clampStr(req.body?.nickname, 100),
      email,
      gradeLevel,
      gradeLevelName: clampStr(req.body?.gradeLevelName, 120),
      gender: req.body?.gender === "female" ? "female" : "male",
      birthDate: clampStr(req.body?.birthDate, 30),
      phoneNumber,
      guardianName: clampStr(req.body?.guardianName, 150),
      region: clampStr(req.body?.region, 100),
      alley: clampStr(req.body?.alley, 60),
      street: clampStr(req.body?.street, 60),
      houseNumber: clampStr(req.body?.houseNumber, 60),
      notes: clampStr(req.body?.notes, 500),
      status: "pending",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.registrationRequests = [requestDoc, ...(db.registrationRequests || [])].slice(0, 500);
    writeDB(db);
    res.json({ message: "تم إرسال طلب التسجيل إلى إدارة المدرسة بنجاح", request: requestDoc });
  });

  // Director Review Actions on Student Registration Requests
  app.post("/api/registration-requests/:id/approve", requireAuth, requireRole("director"), (req: AuthedRequest, res) => {
    const db = readDB();
    const requests = db.registrationRequests || [];
    const idx = requests.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "طلب التسجيل غير موجود" });
      return;
    }
    const target = requests[idx];
    if (target.status !== "pending") {
      res.status(409).json({ error: "تمت معالجة هذا الطلب مسبقاً" });
      return;
    }
    if (db.students.some((s) => s.email.trim().toLowerCase() === target.email.trim().toLowerCase())) {
      res.status(409).json({ error: "يوجد طالب مسجل مسبقاً بهذا البريد الإلكتروني" });
      return;
    }

    const gradeLevel = clampStr(req.body?.gradeLevel || target.gradeLevel, 128, "عام");
    const gradeLevelName = clampStr(
      req.body?.gradeLevelName !== undefined ? req.body.gradeLevelName : target.gradeLevelName,
      120
    );
    const newStudent: StoredStudent = {
      id: `student-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: target.name,
      nickname: target.nickname || "",
      email: target.email.toLowerCase(),
      passwordHash: hashPassword(crypto.randomBytes(12).toString("hex")),
      gradeLevel,
      avatar: DEFAULT_STUDENT_AVATAR,
      gender: target.gender === "female" ? "female" : "male",
      birthDate: target.birthDate || "",
      phoneNumber: target.phoneNumber || "",
      region: target.region || "",
      alley: target.alley || "",
      street: target.street || "",
      houseNumber: target.houseNumber || "",
      gamePoints: 0,
      gameLevel: 1,
      currentRank: db.students.length + 1,
      attendancePercentage: 100,
      absentDaysCount: 0,
    };

    const updatedReq: StudentRegistrationRequest = {
      ...target,
      gradeLevel,
      gradeLevelName,
      status: "approved",
      reviewedByUid: req.session?.sub || "director",
      reviewedByName: req.session?.name || "المدير العام",
      approvedStudentId: newStudent.id,
      updatedAt: new Date().toISOString(),
    };

    db.students.push(newStudent);
    requests[idx] = updatedReq;
    db.registrationRequests = requests;
    writeDB(db);
    res.json({
      message: "تم قبول الطلب وإنشاء حساب الطالب بنجاح",
      student: stripSecrets(newStudent),
      request: updatedReq,
    });
  });

  app.post("/api/registration-requests/:id/reject", requireAuth, requireRole("director"), (req: AuthedRequest, res) => {
    const db = readDB();
    const requests = db.registrationRequests || [];
    const idx = requests.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "طلب التسجيل غير موجود" });
      return;
    }
    const target = requests[idx];
    if (target.status !== "pending") {
      res.status(409).json({ error: "تمت معالجة هذا الطلب مسبقاً" });
      return;
    }

    const updatedReq: StudentRegistrationRequest = {
      ...target,
      status: "rejected",
      reviewedByUid: req.session?.sub || "director",
      reviewedByName: req.session?.name || "المدير العام",
      rejectionReason: clampStr(req.body?.rejectionReason, 300),
      updatedAt: new Date().toISOString(),
    };
    requests[idx] = updatedReq;
    db.registrationRequests = requests;
    writeDB(db);
    res.json({ message: "تم رفض طلب التسجيل", request: updatedReq });
  });

  app.delete("/api/registration-requests/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.registrationRequests = (db.registrationRequests || []).filter((r) => r.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف سجل الطلب بنجاح" });
  });

  app.post("/api/public/games/submit", (req, res) => {
    const playerName = clampStr(req.body?.playerName, 80);
    if (playerName.length < 2) {
      res.status(400).json({ error: "يرجى كتابة اسم من حرفين على الأقل لحفظ النتيجة" });
      return;
    }
    const gameId = clampStr(req.body?.gameId, 128, "game");
    const playerId = clampStr(req.body?.playerId, 128, `guest-${Date.now()}`);
    const playerNote = clampStr(req.body?.playerNote, 60);
    const totalQuestions = clampNum(req.body?.totalQuestions, 1, 15, 5);
    const correctCount = clampNum(req.body?.correctCount, 0, totalQuestions, 0);
    const score = clampNum(req.body?.score, 0, 350, 0);

    const db = readDB();
    const record: GamePlayRecord = {
      id: `pub-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      gameId,
      studentId: playerId,
      studentName: playerName,
      studentAvatar: DEFAULT_STUDENT_AVATAR,
      playerType: "guest",
      playerNote: playerNote || undefined,
      score,
      correctCount,
      totalQuestions,
      date: new Date().toISOString().split("T")[0],
    };
    db.publicGameRecords = [record, ...(db.publicGameRecords || [])].slice(0, 1000);
    writeDB(db);
    res.json({ message: "تم حفظ نتيجتك في لوحة المتصدرين بنجاح", record });
  });

  app.delete("/api/public/games/records/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.publicGameRecords = (db.publicGameRecords || []).filter((r) => r.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف النتيجة بنجاح" });
  });

  // One-time first-run Director password claim (locked once claimed or when ADMIN_PASSCODE is set)
  app.post("/api/auth/claim-admin", (req, res) => {
    const db = readDB();
    if (!isAdminSetupNeeded(db)) {
      res.status(409).json({ error: "تم إعداد كلمة مرور المدير مسبقاً." });
      return;
    }

    const email = clampStr(req.body?.email, 200, "mor.j580@gmail.com").toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const name = clampStr(req.body?.name, 150, "المدير العام");

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل." });
      return;
    }

    const primaryDirector: StoredDirector = {
      id: "director-1",
      name,
      email,
      passwordHash: hashPassword(password),
      avatar: DEFAULT_DIRECTOR_AVATAR,
    };

    db.directors = [primaryDirector];
    writeDB(db);

    const session: Omit<SessionPayload, "exp"> = {
      sub: primaryDirector.id,
      role: "director",
      email: primaryDirector.email,
      name: primaryDirector.name,
    };
    const token = signSessionToken(session);
    res.json({
      token,
      role: "director",
      user: stripSecrets(primaryDirector),
      schoolData: buildRoleScopedSchoolData(db, { ...session, exp: Date.now() + SESSION_TTL_MS }),
    });
  });

  // Authenticated login with scrypt verification + server-side Bearer token
  app.post("/api/login", (req, res) => {
    const email = clampStr(req.body?.email, 200).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبة" });
      return;
    }

    const db = readDB();
    const envPasscode = (process.env.ADMIN_PASSCODE || "").trim();

    // 1. Check Directors (process.env.ADMIN_PASSCODE overrides any claimed hash when configured)
    const director = db.directors.find((d) => d.email.trim().toLowerCase() === email);
    if (director) {
      const validEnv = envPasscode.length > 0 && timingSafeStringEqual(password, envPasscode);
      const validHash = envPasscode.length === 0 && verifyPassword(password, director.passwordHash);
      if (validEnv || validHash) {
        const session: Omit<SessionPayload, "exp"> = {
          sub: director.id,
          role: "director",
          email: director.email,
          name: director.name,
        };
        const token = signSessionToken(session);
        res.json({
          token,
          role: "director",
          user: stripSecrets(director),
          schoolData: buildRoleScopedSchoolData(db, { ...session, exp: Date.now() + SESSION_TTL_MS }),
        });
        return;
      }
    }

    // 2. Check Teachers
    const teacher = db.teachers.find((t) => t.email.trim().toLowerCase() === email);
    if (teacher && verifyPassword(password, teacher.passwordHash)) {
      const session: Omit<SessionPayload, "exp"> = {
        sub: teacher.id,
        role: "teacher",
        email: teacher.email,
        name: teacher.name,
      };
      const token = signSessionToken(session);
      res.json({
        token,
        role: "teacher",
        user: stripSecrets(teacher),
        schoolData: buildRoleScopedSchoolData(db, { ...session, exp: Date.now() + SESSION_TTL_MS }),
      });
      return;
    }

    // 3. Check Students
    const student = db.students.find((s) => s.email.trim().toLowerCase() === email);
    if (student && verifyPassword(password, student.passwordHash)) {
      const session: Omit<SessionPayload, "exp"> = {
        sub: student.id,
        role: "student",
        email: student.email,
        name: student.name,
      };
      const token = signSessionToken(session);
      res.json({
        token,
        role: "student",
        user: stripSecrets(student),
        schoolData: buildRoleScopedSchoolData(db, { ...session, exp: Date.now() + SESSION_TTL_MS }),
      });
      return;
    }

    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
  });

  // Get role-scoped, secret-stripped school data (Requires Auth)
  app.get("/api/data", requireAuth, (req: AuthedRequest, res) => {
    const db = readDB();
    res.json(buildRoleScopedSchoolData(db, req.session!));
  });

  // Protected live search (Staff only, zero secrets/PII)
  app.get("/api/search", requireAuth, requireRole("director", "teacher"), (req: AuthedRequest, res) => {
    const q = clampStr(req.query.q, 100).toLowerCase();
    if (!q) {
      res.json([]);
      return;
    }
    const db = readDB();
    const matchedStudents = db.students
      .filter((s) => s.name.toLowerCase().includes(q) || (s.nickname && s.nickname.toLowerCase().includes(q)))
      .slice(0, 20)
      .map((s) => ({ id: s.id, name: s.name, nickname: s.nickname || "", role: "student", avatar: sanitizeUrl(s.avatar, DEFAULT_STUDENT_AVATAR) }));

    const matchedTeachers = db.teachers
      .filter((t) => t.name.toLowerCase().includes(q))
      .slice(0, 20)
      .map((t) => ({ id: t.id, name: t.name, nickname: "", role: "teacher", avatar: sanitizeUrl(t.avatar, DEFAULT_TEACHER_AVATAR) }));

    res.json([...matchedStudents, ...matchedTeachers]);
  });

  // Update school settings (Director only)
  app.post("/api/settings", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.settings = {
      school_name_ar: clampStr(req.body?.school_name_ar, 200, db.settings.school_name_ar),
      school_name_en: clampStr(req.body?.school_name_en, 200, db.settings.school_name_en),
      logo_path: sanitizeUrl(req.body?.logo_path, db.settings.logo_path),
      alert_percent_1: clampNum(req.body?.alert_percent_1, 1, 99, db.settings.alert_percent_1),
      alert_percent_2: clampNum(req.body?.alert_percent_2, 1, 99, db.settings.alert_percent_2),
      alert_percent_3: clampNum(req.body?.alert_percent_3, 1, 100, db.settings.alert_percent_3),
    };
    writeDB(db);
    res.json({ message: "تم تحديث الإعدادات بنجاح", settings: db.settings });
  });

  // Save grade (Staff only, deterministic upsert, range enforced)
  app.post("/api/grades", requireAuth, requireRole("director", "teacher"), (req, res) => {
    const studentId = clampStr(req.body?.studentId, 128);
    const subjectId = clampStr(req.body?.subjectId, 128);
    const examType = req.body?.examType;
    if (!studentId || !subjectId || !["daily", "monthly", "final", "course_work"].includes(examType) || typeof req.body?.score !== "number") {
      res.status(400).json({ error: "بيانات رصد الدرجات غير صالحة" });
      return;
    }

    const maxScore = examType === "daily" || examType === "monthly" ? 50 : 100;
    const score = clampNum(req.body.score, 0, maxScore, 0);
    const db = readDB();
    const idx = db.grades.findIndex((g) => g.studentId === studentId && g.subjectId === subjectId && g.examType === examType);

    if (idx !== -1) {
      db.grades[idx].score = score;
    } else {
      db.grades.push({
        id: `${studentId}_${subjectId}_${examType}`,
        studentId,
        subjectId,
        examType,
        score,
      });
    }

    writeDB(db);
    res.json({ message: "تم رصد الدرجة بنجاح", grades: db.grades });
  });

  // Delete grade (Staff only)
  app.delete("/api/grades/:id", requireAuth, requireRole("director", "teacher"), (req, res) => {
    const db = readDB();
    db.grades = db.grades.filter((g) => g.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف الدرجة بنجاح" });
  });

  // Save single or bulk attendance (Staff only, deterministic upsert)
  app.post("/api/attendance", requireAuth, requireRole("director", "teacher"), (req, res) => {
    const recordsInput = Array.isArray(req.body?.records) ? req.body.records : [req.body];
    const db = readDB();
    const touchedStudents = new Set<string>();

    for (const item of recordsInput) {
      const studentId = clampStr(item?.studentId, 128);
      const subjectId = clampStr(item?.subjectId, 128);
      const classId = clampStr(item?.classId, 128);
      const date = clampStr(item?.date, 20);
      const status = item?.status;
      const teacherName = clampStr(item?.teacherName, 150, "الأستاذ");

      if (!studentId || !subjectId || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || !["present", "late", "absent"].includes(status)) {
        continue;
      }

      const detId = `${date}_${subjectId}_${studentId}`;
      const idx = db.attendance.findIndex(
        (a) => a.id === detId || (a.studentId === studentId && a.subjectId === subjectId && a.date === date)
      );

      if (idx !== -1) {
        db.attendance[idx] = {
          ...db.attendance[idx],
          id: detId,
          classId: classId || db.attendance[idx].classId,
          status,
          teacherName,
          updatedAt: new Date().toISOString(),
        };
      } else {
        db.attendance.push({
          id: detId,
          studentId,
          classId: classId || undefined,
          subjectId,
          date,
          status,
          teacherName,
          updatedAt: new Date().toISOString(),
        });
      }
      touchedStudents.add(studentId);
    }

    touchedStudents.forEach((studentId) => {
      const studentIdx = db.students.findIndex((s) => s.id === studentId);
      if (studentIdx !== -1) {
        const studentAtts = db.attendance.filter((a) => a.studentId === studentId);
        const absentCount = studentAtts.filter((a) => a.status === "absent").length;
        const presentCount = studentAtts.filter((a) => a.status === "present" || a.status === "late").length;
        db.students[studentIdx].absentDaysCount = absentCount;
        db.students[studentIdx].attendancePercentage = Math.round((presentCount / (studentAtts.length || 1)) * 100);
      }
    });

    writeDB(db);
    res.json({ message: "تم رصد الحضور والغياب بنجاح", attendance: db.attendance });
  });

  // Students CRUD (Director only)
  app.post("/api/students", requireAuth, requireRole("director"), (req, res) => {
    const name = clampStr(req.body?.name, 150);
    const email = clampStr(req.body?.email, 200).toLowerCase();
    const rawPass = typeof req.body?.password === "string" && req.body.password.length >= 6 ? req.body.password : null;
    if (!name || !email || !rawPass) {
      res.status(400).json({ error: "الاسم والبريد الإلكتروني وكلمة مرور (6 أحرف على الأقل) مطلوبة" });
      return;
    }

    const db = readDB();
    const newStudent: StoredStudent = {
      id: "student-" + Date.now(),
      name,
      nickname: clampStr(req.body?.nickname, 100),
      email,
      passwordHash: hashPassword(rawPass),
      gradeLevel: clampStr(req.body?.gradeLevel, 128, "عام"),
      avatar: sanitizeUrl(req.body?.avatar, DEFAULT_STUDENT_AVATAR),
      gender: req.body?.gender === "female" ? "female" : "male",
      birthDate: clampStr(req.body?.birthDate, 30),
      phoneNumber: clampStr(req.body?.phoneNumber, 40),
      region: clampStr(req.body?.region, 100),
      alley: clampStr(req.body?.alley, 60),
      street: clampStr(req.body?.street, 60),
      houseNumber: clampStr(req.body?.houseNumber, 60),
      gamePoints: 0,
      gameLevel: 1,
      currentRank: db.students.length + 1,
      attendancePercentage: 100,
      absentDaysCount: 0,
    };

    db.students.push(newStudent);
    db.students = recalculateRanks(db.students);
    writeDB(db);
    res.json({ message: "تم تسجيل الحساب بنجاح", student: stripSecrets(newStudent) });
  });

  app.put("/api/students/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "الطالب غير موجود" });
      return;
    }

    const current = db.students[idx];
    const newPass = typeof req.body?.password === "string" && req.body.password.length >= 6 ? hashPassword(req.body.password) : current.passwordHash;

    db.students[idx] = {
      ...current,
      name: clampStr(req.body?.name, 150, current.name),
      nickname: req.body?.nickname !== undefined ? clampStr(req.body.nickname, 100) : current.nickname,
      email: clampStr(req.body?.email, 200, current.email).toLowerCase(),
      passwordHash: newPass,
      gender: req.body?.gender === "female" || req.body?.gender === "male" ? req.body.gender : current.gender,
      birthDate: req.body?.birthDate !== undefined ? clampStr(req.body.birthDate, 30) : current.birthDate,
      phoneNumber: req.body?.phoneNumber !== undefined ? clampStr(req.body.phoneNumber, 40) : current.phoneNumber,
      region: req.body?.region !== undefined ? clampStr(req.body.region, 100) : current.region,
      alley: req.body?.alley !== undefined ? clampStr(req.body.alley, 60) : current.alley,
      street: req.body?.street !== undefined ? clampStr(req.body.street, 60) : current.street,
      houseNumber: req.body?.houseNumber !== undefined ? clampStr(req.body.houseNumber, 60) : current.houseNumber,
      gradeLevel: clampStr(req.body?.gradeLevel, 128, current.gradeLevel),
      avatar: sanitizeUrl(req.body?.avatar, current.avatar),
    };

    writeDB(db);
    res.json({ message: "تم تحديث بيانات الطالب بنجاح", student: stripSecrets(db.students[idx]) });
  });

  app.delete("/api/students/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.students = recalculateRanks(db.students.filter((s) => s.id !== req.params.id));
    db.attendance = db.attendance.filter((a) => a.studentId !== req.params.id);
    db.grades = db.grades.filter((g) => g.studentId !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف حساب الطالب بنجاح" });
  });

  // Teachers CRUD (Director only; deleting teacher preserves all student attendance records)
  app.post("/api/teachers", requireAuth, requireRole("director"), (req, res) => {
    const name = clampStr(req.body?.name, 150);
    const email = clampStr(req.body?.email, 200).toLowerCase();
    const rawPass = typeof req.body?.password === "string" && req.body.password.length >= 6 ? req.body.password : null;
    if (!name || !email || !rawPass) {
      res.status(400).json({ error: "الاسم والبريد الإلكتروني وكلمة مرور (6 أحرف على الأقل) مطلوبة" });
      return;
    }

    const db = readDB();
    const subjectsList = Array.isArray(req.body?.subjectsList) ? req.body.subjectsList.slice(0, 30) : [];
    let finalSubjectString = clampStr(req.body?.subject, 300);
    if (subjectsList.length > 0) {
      finalSubjectString = subjectsList
        .map((sid: string) => {
          const found = db.subjectsList?.find((s) => s.id === sid);
          if (!found) return sid;
          const cls = db.classesList?.find((c) => c.id === found.classId);
          return cls ? `${found.name} (${cls.name})` : found.name;
        })
        .join("، ")
        .slice(0, 300);
    }

    const newTeacher: StoredTeacher = {
      id: "teacher-" + Date.now(),
      name,
      email,
      passwordHash: hashPassword(rawPass),
      subject: finalSubjectString,
      avatar: sanitizeUrl(req.body?.avatar, DEFAULT_TEACHER_AVATAR),
      assignedClasses: [],
      subjectsList,
    };

    db.teachers.push(newTeacher);
    writeDB(db);
    res.json({ message: "تمت إضافة الأستاذ بنجاح", teacher: stripSecrets(newTeacher) });
  });

  app.delete("/api/teachers/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.teachers = db.teachers.filter((t) => t.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف حساب الأستاذ بنجاح" });
  });

  // Directors CRUD (Director only; protects primary director & prevents self/last lockout)
  app.post("/api/directors", requireAuth, requireRole("director"), (req, res) => {
    const name = clampStr(req.body?.name, 150);
    const email = clampStr(req.body?.email, 200).toLowerCase();
    const rawPass = typeof req.body?.password === "string" && req.body.password.length >= 8 ? req.body.password : null;
    if (!name || !email || !email.includes("@")) {
      res.status(400).json({ error: "اسم المدير والبريد الإلكتروني الصالح مطلوبان" });
      return;
    }
    if (!rawPass) {
      res.status(400).json({ error: "يجب إدخال كلمة مرور لا تقل عن 8 أحرف لحساب المدير الجديد" });
      return;
    }
    const db = readDB();
    if (db.directors.some((d) => d.email.trim().toLowerCase() === email)) {
      res.status(409).json({ error: "يوجد مدير مسجل بهذا البريد الإلكتروني مسبقاً" });
      return;
    }
    const newDirector: StoredDirector = {
      id: "director-" + Date.now(),
      name,
      email,
      passwordHash: hashPassword(rawPass),
      avatar: sanitizeUrl(req.body?.avatar, DEFAULT_DIRECTOR_AVATAR),
      isPrimary: false,
    };
    db.directors.push(newDirector);
    writeDB(db);
    res.json({ message: "تمت إضافة المدير الجديد بنجاح", director: stripSecrets(newDirector) });
  });

  app.delete("/api/directors/:id", requireAuth, requireRole("director"), (req: AuthedRequest, res) => {
    const db = readDB();
    const target = db.directors.find((d) => d.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "حساب المدير غير موجود" });
      return;
    }
    if (target.id === "director-1" || target.id === "director-main" || target.isPrimary || target.email.toLowerCase() === "mor.j580@gmail.com") {
      res.status(403).json({ error: "لا يمكن حذف المدير الرئيسي للنظام" });
      return;
    }
    if (req.session && target.id === req.session.sub) {
      res.status(403).json({ error: "لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول" });
      return;
    }
    if (db.directors.length <= 1) {
      res.status(400).json({ error: "يجب بقاء مدير واحد على الأقل في النظام" });
      return;
    }
    db.directors = db.directors.filter((d) => d.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف صلاحية المدير بنجاح" });
  });

  // Classes & Subjects (Director only)
  app.post("/api/classes-list", requireAuth, requireRole("director"), (req, res) => {
    const name = clampStr(req.body?.name, 120);
    const gender = req.body?.gender === "girls" ? "girls" : req.body?.gender === "boys" ? "boys" : null;
    if (!name || !gender) {
      res.status(400).json({ error: "اسم الصف الدراسي والجنس مطلوبان" });
      return;
    }
    const db = readDB();
    const newClass: ClassEntity = { id: "class-entity-" + Date.now(), name, gender };
    db.classesList = [...(db.classesList || []), newClass];
    writeDB(db);
    res.json({ message: "تمت إضافة الصف الدراسي بنجاح", class: newClass });
  });

  app.delete("/api/classes-list/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.classesList = (db.classesList || []).filter((c) => c.id !== req.params.id);
    db.subjectsList = (db.subjectsList || []).filter((s) => s.classId !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف الصف الدراسي بنجاح" });
  });

  app.post("/api/subjects-list", requireAuth, requireRole("director"), (req, res) => {
    const name = clampStr(req.body?.name, 120);
    const classId = clampStr(req.body?.classId, 128);
    if (!name || !classId) {
      res.status(400).json({ error: "اسم المادة والصف الدراسي مطلوبان" });
      return;
    }
    const db = readDB();
    const newSubject: SubjectEntity = { id: "subject-entity-" + Date.now(), name, classId };
    db.subjectsList = [...(db.subjectsList || []), newSubject];
    writeDB(db);
    res.json({ message: "تمت إضافة المادة الدراسية بنجاح", subject: newSubject });
  });

  app.delete("/api/subjects-list/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.subjectsList = (db.subjectsList || []).filter((s) => s.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف المادة الدراسية بنجاح" });
  });

  // Student Game Completion (Atomic points + play record, strictly owner-scoped)
  app.post("/api/students/:id/game-points", requireAuth, requireRole("student"), (req: AuthedRequest, res) => {
    if (req.session!.sub !== req.params.id) {
      res.status(403).json({ error: "لا يمكنك تعديل نقاط طالب آخر" });
      return;
    }
    const rawPts = req.body?.points ?? req.body?.pointsEarned;
    const pointsEarned = clampNum(rawPts, 0, 350, 0);
    const totalQuestions = clampNum(req.body?.totalQuestions, 1, 15, 5);
    const correctCount = clampNum(req.body?.correctCount, 0, totalQuestions, 0);
    const isPublicChallenge = req.body?.isPublicChallenge !== false;
    const gameId = clampStr(req.body?.gameId, 128, "game");
    const db = readDB();

    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "الطالب غير موجود" });
      return;
    }

    const newPoints = db.students[idx].gamePoints + pointsEarned;
    db.students[idx].gamePoints = newPoints;
    db.students[idx].gameLevel = Math.max(1, Math.floor(newPoints / 120) + 1);
    db.students = recalculateRanks(db.students);

    const dateStr = new Date().toISOString().split("T")[0];
    const playRecord: GamePlayRecord = {
      id: `rec-${Date.now()}`,
      gameId,
      studentId: db.students[idx].id,
      studentName: db.students[idx].name,
      studentAvatar: sanitizeUrl(db.students[idx].avatar, DEFAULT_STUDENT_AVATAR),
      playerType: "school",
      playerNote: db.students[idx].gradeLevel,
      score: pointsEarned,
      correctCount,
      totalQuestions,
      date: dateStr,
    };
    db.gamePlayRecords.unshift(playRecord);

    let publicRecord: GamePlayRecord | undefined;
    if (isPublicChallenge) {
      publicRecord = { ...playRecord, id: `pub-${playRecord.id}` };
      db.publicGameRecords = [publicRecord, ...(db.publicGameRecords || [])].slice(0, 1000);
    }

    writeDB(db);

    res.json({
      message: "تم تسجيل النقاط بنجاح",
      student: stripSecrets(db.students[idx]),
      playRecord,
      publicRecord,
    });
  });

  // Assignments (Create: Staff; Toggle completion: Student owner per-student)
  app.post("/api/assignments", requireAuth, requireRole("director", "teacher"), (req, res) => {
    const title = clampStr(req.body?.title, 200);
    const subject = clampStr(req.body?.subject, 120);
    if (!title || !subject) {
      res.status(400).json({ error: "العنوان والمادة مطلوبان" });
      return;
    }
    const db = readDB();
    const newAssignment: Assignment = {
      id: "task-" + Date.now(),
      title,
      subject,
      subjectId: clampStr(req.body?.subjectId, 128, "math"),
      dueDate: clampStr(req.body?.dueDate, 60, "قريباً"),
      isCompleted: false,
      colorType: ["red", "yellow", "blue"].includes(req.body?.colorType) ? req.body.colorType : "blue",
    };
    db.assignments.unshift(newAssignment);
    writeDB(db);
    res.json({ message: "تم نشر الواجب بنجاح", assignment: newAssignment });
  });

  app.post("/api/assignments/:id/toggle", requireAuth, requireRole("student"), (req: AuthedRequest, res) => {
    const db = readDB();
    const exists = db.assignments.some((a) => a.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: "الواجب غير موجود" });
      return;
    }
    const studentId = req.session!.sub;
    const compId = `${req.params.id}_${studentId}`;
    const idx = db.assignmentCompletions.findIndex((c) => c.id === compId);
    let nextState = true;
    if (idx !== -1) {
      nextState = !db.assignmentCompletions[idx].isCompleted;
      db.assignmentCompletions[idx].isCompleted = nextState;
    } else {
      db.assignmentCompletions.push({
        id: compId,
        assignmentId: req.params.id,
        studentId,
        isCompleted: true,
      });
    }
    writeDB(db);
    res.json({ message: "تم تحديث حالة الواجب", isCompleted: nextState });
  });

  // Announcements (Staff only)
  app.post("/api/announcements", requireAuth, requireRole("director", "teacher"), (req, res) => {
    const title = clampStr(req.body?.title, 200);
    const content = clampStr(req.body?.content, 2000);
    if (!title || !content) {
      res.status(400).json({ error: "العنوان والمحتوى مطلوبان" });
      return;
    }
    const db = readDB();
    const newAnnouncement: Announcement = {
      id: "ann-" + Date.now(),
      title,
      content,
      date: new Date().toISOString().split("T")[0],
      sender: clampStr(req.body?.sender, 150, "الإدارة"),
      classId: req.body?.classId ? clampStr(req.body.classId, 128) : undefined,
      subjectId: req.body?.subjectId ? clampStr(req.body.subjectId, 128) : undefined,
    };
    db.announcements.unshift(newAnnouncement);
    writeDB(db);
    res.json({ message: "تم نشر الإعلان بنجاح", announcement: newAnnouncement });
  });

  // Custom Challenges & Monthly Champions (Director only)
  app.post("/api/challenges", requireAuth, requireRole("director"), (req, res) => {
    const title = clampStr(req.body?.title, 150);
    const questions = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 15) : [];
    if (!title || questions.length === 0) {
      res.status(400).json({ error: "عنوان التحدي والأسئلة مطلوبة" });
      return;
    }
    const db = readDB();
    const challenge: CustomChallenge = {
      id: clampStr(req.body?.id, 128, `challenge-${Date.now()}`),
      title,
      description: clampStr(req.body?.description, 500),
      pointsPerQuestion: clampNum(req.body?.pointsPerQuestion, 5, 20, 15),
      timePerQuestion: clampNum(req.body?.timePerQuestion, 5, 60, 12),
      questionsCount: clampNum(req.body?.questionsCount, 5, 15, questions.length),
      iconType: ["brain", "code", "science", "math", "trophy"].includes(req.body?.iconType) ? req.body.iconType : "brain",
      badgeText: clampStr(req.body?.badgeText, 120),
      allowMultipleAttempts: Boolean(req.body?.allowMultipleAttempts),
      visibility: req.body?.visibility === "public" ? "public" : "school_only",
      colorTheme: ["amber", "blue", "emerald", "purple", "rose"].includes(req.body?.colorTheme) ? req.body.colorTheme : "amber",
      questions,
      createdAt: new Date().toISOString().split("T")[0],
    };
    db.customChallenges.unshift(challenge);
    writeDB(db);
    res.json({ message: "تم نشر التحدي بنجاح", challenge });
  });

  app.delete("/api/challenges/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    db.customChallenges = db.customChallenges.filter((c) => c.id !== req.params.id);
    writeDB(db);
    res.json({ message: "تم حذف التحدي بنجاح" });
  });

  app.post("/api/monthly-reset", requireAuth, requireRole("director"), (req, res) => {
    const monthName = clampStr(req.body?.monthName, 80);
    if (!monthName) {
      res.status(400).json({ error: "اسم الشهر مطلوب" });
      return;
    }
    const db = readDB();
    const sorted = [...db.students].sort((a, b) => b.gamePoints - a.gamePoints);
    const top1 = sorted[0];
    const top2 = sorted[1];
    const top3 = sorted[2];

    const championRecord: MonthlyChampion = {
      id: "champ-" + Date.now(),
      monthName,
      year: new Date().getFullYear(),
      date: new Date().toISOString().split("T")[0],
      champion: {
        id: top1?.id || "unknown",
        name: top1?.name || "بطل مجهول",
        avatar: sanitizeUrl(top1?.avatar, DEFAULT_STUDENT_AVATAR),
        points: top1?.gamePoints || 0,
      },
      runnerUp: top2 && top2.gamePoints > 0 ? { id: top2.id, name: top2.name, avatar: sanitizeUrl(top2.avatar, DEFAULT_STUDENT_AVATAR), points: top2.gamePoints } : undefined,
      thirdPlace: top3 && top3.gamePoints > 0 ? { id: top3.id, name: top3.name, avatar: sanitizeUrl(top3.avatar, DEFAULT_STUDENT_AVATAR), points: top3.gamePoints } : undefined,
    };

    db.students = recalculateRanks(db.students.map((s) => ({ ...s, gamePoints: 0, gameLevel: 1 })));
    db.monthlyChampions.unshift(championRecord);
    db.gamePlayRecords = [];
    writeDB(db);
    res.json({ message: "تم تتويج بطل الشهر وتصفير النقاط بنجاح", champion: championRecord });
  });

  // Class Sessions (Director only)
  app.post("/api/classes", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    const id = clampStr(req.body?.id, 128);
    if (id) {
      const idx = db.classes.findIndex((c) => c.id === id);
      if (idx !== -1) {
        db.classes[idx] = {
          ...db.classes[idx],
          subject: clampStr(req.body?.subject, 120, db.classes[idx].subject),
          subjectId: clampStr(req.body?.subjectId, 128, db.classes[idx].subjectId),
          teacherName: clampStr(req.body?.teacherName, 150, db.classes[idx].teacherName),
          room: clampStr(req.body?.room, 80, db.classes[idx].room),
          startTime: clampStr(req.body?.startTime, 20, db.classes[idx].startTime),
          durationMinutes: clampNum(req.body?.durationMinutes, 5, 240, db.classes[idx].durationMinutes),
          isActive: typeof req.body?.isActive === "boolean" ? req.body.isActive : db.classes[idx].isActive,
        };
        writeDB(db);
        res.json({ message: "تم تحديث الحصة", class: db.classes[idx] });
        return;
      }
    }

    const newClass: ClassSession = {
      id: "class-" + Date.now(),
      subject: clampStr(req.body?.subject, 120, "مادة جديدة"),
      subjectId: clampStr(req.body?.subjectId, 128, "math"),
      teacherName: clampStr(req.body?.teacherName, 150, "معلم غير معين"),
      room: clampStr(req.body?.room, 80, "قاعة غير معينة"),
      startTime: clampStr(req.body?.startTime, 20, "08:00"),
      durationMinutes: clampNum(req.body?.durationMinutes, 5, 240, 45),
      day: clampStr(req.body?.day, 40, "الثلاثاء"),
      isActive: Boolean(req.body?.isActive),
    };

    db.classes.push(newClass);
    writeDB(db);
    res.json({ message: "تمت إضافة الحصة", class: newClass });
  });

  app.delete("/api/classes/:id", requireAuth, requireRole("director"), (req, res) => {
    const db = readDB();
    const prevLen = db.classes.length;
    db.classes = db.classes.filter((c) => c.id !== req.params.id);
    if (db.classes.length === prevLen) {
      res.status(404).json({ error: "الحصة غير موجودة" });
      return;
    }
    writeDB(db);
    res.json({ message: "تم حذف الحصة بنجاح" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
