/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  Building2, Users, Shield, Sliders, PlusCircle, Trash2, LogOut, CheckCircle2, 
  Search, X, Printer, Calendar, Star, MapPin, Mail, Key, Phone, BookOpen, Clock, Edit, Menu,
  Gamepad2, Trophy, Crown, Brain, Code, Atom, Calculator, Sparkles, Award, Lock, RotateCcw, AlertCircle,
  ClipboardCheck, Globe, School, Copy, Check, Download, ShieldCheck, RefreshCw, UserPlus, UserCheck, XCircle, FileText
} from "lucide-react";
import { 
  Director, Student, Teacher, ClassSession, Announcement, AttendanceRecord, 
  GradeRecord, SchoolSettings, ClassEntity, SubjectEntity, CustomChallenge, GameQuestion, MonthlyChampion, GamePlayRecord,
  StudentRegistrationRequest
} from "../types";
import type { InviteSyncReport } from "../lib/firebase";
import DirectorAttendanceRegister from "./DirectorAttendanceRegister";
import ConfirmModal, { ConfirmModalState } from "./ConfirmModal";
import {
  DEFAULT_DIRECTOR_AVATAR,
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_STUDENT_AVATAR,
  DEFAULT_TEACHER_AVATAR,
  sanitizeImageUrl,
  exportToArabicCsv,
} from "../utils/validation";

function isNonGooglePlaceholderEmail(email?: string): boolean {
  const em = (email || "").trim().toLowerCase();
  return (
    !em ||
    !em.includes("@") ||
    em.endsWith("@school.local") ||
    em.endsWith("@school.com") ||
    em.endsWith("@jawadain.com") ||
    em.endsWith("@example.com")
  );
}

interface DirectorDashboardProps {
  director: Director;
  directors?: Director[];
  students: Student[];
  teachers: Teacher[];
  classes: ClassSession[];
  announcements: Announcement[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  settings: SchoolSettings;
  classesList: ClassEntity[];
  subjectsList: SubjectEntity[];
  customChallenges?: CustomChallenge[];
  gamePlayRecords?: GamePlayRecord[];
  publicGameRecords?: GamePlayRecord[];
  monthlyChampions?: MonthlyChampion[];
  registrationRequests?: StudentRegistrationRequest[];
  onAddStudent: (student: any) => void;
  onDeleteStudent: (id: string) => void;
  onEditStudent: (id: string, student: any) => void;
  onAddTeacher: (teacher: any) => void;
  onDeleteTeacher: (id: string) => void;
  onAddDirector?: (dir: { name: string; email: string; password?: string }) => Promise<void> | void;
  onDeleteDirector?: (id: string) => Promise<void> | void;
  onSyncLegacyInvites?: () => Promise<InviteSyncReport | null> | void;
  onAddClass: (classObj: any) => void;
  onDeleteClass: (id: string) => void;
  onAddSubject: (subjectObj: any) => void;
  onDeleteSubject: (id: string) => void;
  onAddAnnouncement: (announcement: any) => void;
  onSaveSettings: (settings: SchoolSettings) => void;
  onResetMonthlyPoints?: (monthName: string) => void;
  onAddCustomChallenge?: (challenge: CustomChallenge) => void;
  onDeleteCustomChallenge?: (id: string) => void;
  onDeletePublicGameRecord?: (id: string) => void;
  onApproveRegistrationRequest?: (req: StudentRegistrationRequest, gradeLevelOverride?: string) => Promise<void> | void;
  onRejectRegistrationRequest?: (req: StudentRegistrationRequest, reason?: string) => Promise<void> | void;
  onDeleteRegistrationRequest?: (id: string) => Promise<void> | void;
  isLiveSynced?: boolean;
  onLogout?: () => void;
}

export default function DirectorDashboard({
  director,
  directors = [],
  students,
  teachers,
  classes,
  announcements,
  attendance,
  grades,
  settings,
  classesList,
  subjectsList,
  customChallenges = [],
  gamePlayRecords = [],
  publicGameRecords = [],
  monthlyChampions = [],
  registrationRequests = [],
  onAddStudent,
  onDeleteStudent,
  onEditStudent,
  onAddTeacher,
  onDeleteTeacher,
  onAddDirector,
  onDeleteDirector,
  onSyncLegacyInvites,
  onAddClass,
  onDeleteClass,
  onAddSubject,
  onDeleteSubject,
  onAddAnnouncement,
  onSaveSettings,
  onResetMonthlyPoints,
  onAddCustomChallenge,
  onDeleteCustomChallenge,
  onDeletePublicGameRecord,
  onApproveRegistrationRequest,
  onRejectRegistrationRequest,
  onDeleteRegistrationRequest,
  isLiveSynced = false,
  onLogout
}: DirectorDashboardProps) {
  const [activeTab, setActiveTab] = useState<"attendance_register" | "registration_requests" | "settings" | "students" | "teachers" | "directors" | "classes_subjects" | "announcements" | "challenges">("attendance_register");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Student Registration Requests Queue State
  const [regStatusFilter, setRegStatusFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [regSearch, setRegSearch] = useState("");
  const [regGradeOverrides, setRegGradeOverrides] = useState<Record<string, string>>({});
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState("");
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [copiedRegLink, setCopiedRegLink] = useState(false);

  const pendingRegistrationCount = registrationRequests.filter((r) => r.status === "pending").length;

  // Instant client-side search over loaded students & teachers
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);

  // Unified non-blocking confirmation & alert modal
  const [modalState, setModalState] = useState<ConfirmModalState>({
    open: false,
    title: "",
    message: "",
  });

  const showInfoModal = (title: string, message: string) => {
    setModalState({
      open: true,
      title,
      message,
      variant: "info",
    });
  };

  const showConfirmModal = (
    title: string,
    message: string,
    onConfirm: () => void,
    confirmLabel = "تأكيد الحذف"
  ) => {
    setModalState({
      open: true,
      title,
      message,
      variant: "danger",
      confirmLabel,
      cancelLabel: "إلغاء",
      onConfirm,
    });
  };

  // Challenge Builder State
  const [challengeTitle, setChallengeTitle] = useState("");
  const [challengeDesc, setChallengeDesc] = useState("");
  const [challengePoints, setChallengePoints] = useState(15);
  const [challengeTime, setChallengeTime] = useState(12);
  const [challengeQuestionCount, setChallengeQuestionCount] = useState(5);
  const [challengeIcon, setChallengeIcon] = useState<"brain" | "code" | "science" | "math" | "trophy">("brain");
  const [challengeBadge, setChallengeBadge] = useState("🧠 5 أسئلة متدرجة الصعوبة");
  const [challengeAllowMultiple, setChallengeAllowMultiple] = useState(true);
  const [challengeVisibility, setChallengeVisibility] = useState<"public" | "school_only">("public");
  const [challengeTheme, setChallengeTheme] = useState<"amber" | "blue" | "emerald" | "purple" | "rose">("amber");
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [resultsChallengeFilter, setResultsChallengeFilter] = useState<string>("all");
  const [resultsTypeFilter, setResultsTypeFilter] = useState<"all" | "school" | "guest">("all");
  
  const createEmptyQuestions = (count: number): GameQuestion[] => {
    return Array.from({ length: count }, (_, i) => ({
      question: `السؤال رقم ${i + 1}: `,
      options: ["الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"],
      correctIndex: 0,
      explanation: "الشرح العلمي والتوضيحي للإجابة الصحيحة."
    }));
  };

  const [challengeQuestions, setChallengeQuestions] = useState<GameQuestion[]>(() => createEmptyQuestions(5));

  // Monthly Champion Reset Modal State
  const [showResetChampionModal, setShowResetChampionModal] = useState(false);
  const [targetMonthName, setTargetMonthName] = useState(() => {
    const date = new Date();
    const months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    return `${months[date.getMonth()]} ${date.getFullYear()}`;
  });

  // Dynamic school settings state
  const [schoolAr, setSchoolAr] = useState(settings.school_name_ar);
  const [schoolEn, setSchoolEn] = useState(settings.school_name_en);
  const [logoPath, setLogoPath] = useState(settings.logo_path);
  const [warn1, setWarn1] = useState<number>(settings.alert_percent_1);
  const [warn2, setWarn2] = useState<number>(settings.alert_percent_2);
  const [warn3, setWarn3] = useState<number>(settings.alert_percent_3);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);

  // Sync state with settings prop if it changes
  useEffect(() => {
    setSchoolAr(settings.school_name_ar);
    setSchoolEn(settings.school_name_en);
    setLogoPath(settings.logo_path);
    setWarn1(settings.alert_percent_1);
    setWarn2(settings.alert_percent_2);
    setWarn3(settings.alert_percent_3);
  }, [settings]);

  // State for editing and creating student
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [studName, setStudName] = useState("");
  const [studNickname, setStudNickname] = useState("");
  const [studEmail, setStudEmail] = useState("");
  const [studPass, setStudPass] = useState("");
  const [studGender, setStudGender] = useState<"male" | "female">("male");
  const [studBirth, setStudBirth] = useState("");
  const [studPhone, setStudPhone] = useState("");
  const [studRegion, setStudRegion] = useState("");
  const [studAlley, setStudAlley] = useState("");
  const [studStreet, setStudStreet] = useState("");
  const [studHouse, setStudHouse] = useState("");
  const [studGrade, setStudGrade] = useState("");
  const [studAvatar, setStudAvatar] = useState("");
  const [studSuccess, setStudSuccess] = useState<string | null>(null);

  // Auto-initialize selected student grade field to the first class ID
  useEffect(() => {
    if (classesList.length > 0 && !studGrade) {
      setStudGrade(classesList[0].id);
    }
  }, [classesList, studGrade]);

  // State for creating new class
  const [classNameInput, setClassNameInput] = useState("");
  const [classGenderInput, setClassGenderInput] = useState<"boys" | "girls">("boys");
  const [classSuccess, setClassSuccess] = useState<string | null>(null);

  // State for creating new subject
  const [subjectNameInput, setSubjectNameInput] = useState("");
  const [subjectClassInput, setSubjectClassInput] = useState("");
  const [subjectSuccess, setSubjectSuccess] = useState<string | null>(null);

  // State for creating new teacher
  const [teachName, setTeachName] = useState("");
  const [teachEmail, setTeachEmail] = useState("");
  const [teachPass, setTeachPass] = useState("");
  const [teachSubjectsSelected, setTeachSubjectsSelected] = useState<string[]>([]);
  const [subjectSearchQuery, setSubjectSearchQuery] = useState("");
  const [teachAvatar, setTeachAvatar] = useState("");
  const [teachSuccess, setTeachSuccess] = useState<string | null>(null);

  // State for creating new announcement
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annSuccess, setAnnSuccess] = useState<string | null>(null);

  // State for managing additional Directors
  const [dirName, setDirName] = useState("");
  const [dirEmail, setDirEmail] = useState("");
  const [dirPass, setDirPass] = useState("");
  const [dirSubmitting, setDirSubmitting] = useState(false);
  const [dirSuccess, setDirSuccess] = useState<string | null>(null);
  const [dirError, setDirError] = useState<string | null>(null);

  // State for syncing/repairing legacy student & teacher login invites
  const [syncingInvites, setSyncingInvites] = useState(false);
  const [syncReport, setSyncReport] = useState<InviteSyncReport | null>(null);

  // Selected student transcript pop-up
  const [selectedTranscriptStudent, setSelectedTranscriptStudent] = useState<Student | null>(null);

  // Execute instant client-side live search across loaded students & teachers
  const handleLiveSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setSearchQuery(q);

    const normalized = q.trim().toLowerCase();
    if (!normalized) {
      setSearchResults([]);
      return;
    }

    const matchedStudents = students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(normalized) ||
          (s.nickname || "").toLowerCase().includes(normalized) ||
          (s.email || "").toLowerCase().includes(normalized)
      )
      .slice(0, 12)
      .map((s) => ({
        id: s.id,
        name: s.name,
        nickname: s.nickname,
        avatar: sanitizeImageUrl(s.avatar, DEFAULT_STUDENT_AVATAR),
        role: "student" as const,
      }));

    const matchedTeachers = teachers
      .filter(
        (t) =>
          t.name.toLowerCase().includes(normalized) ||
          (t.subject || "").toLowerCase().includes(normalized) ||
          (t.email || "").toLowerCase().includes(normalized)
      )
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        name: t.name,
        subject: t.subject,
        avatar: sanitizeImageUrl(t.avatar, DEFAULT_TEACHER_AVATAR),
        role: "teacher" as const,
      }));

    setSearchResults([...matchedStudents, ...matchedTeachers]);
  };

  // Save Settings
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      school_name_ar: schoolAr,
      school_name_en: schoolEn,
      logo_path: logoPath,
      alert_percent_1: Number(warn1),
      alert_percent_2: Number(warn2),
      alert_percent_3: Number(warn3),
    });
    setSettingsSuccess("تم تحديث وحفظ بيانات وإعدادات المدرسة والمشغل بنجاح!");
    setTimeout(() => setSettingsSuccess(null), 4000);
  };

  // Add Student Submit
  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studName || !studEmail) return;

    onAddStudent({
      name: studName,
      nickname: studNickname,
      email: studEmail,
      password: studPass || "123",
      gender: studGender,
      birthDate: studBirth,
      phoneNumber: studPhone,
      region: studRegion,
      alley: studAlley,
      street: studStreet,
      houseNumber: studHouse,
      gradeLevel: studGrade,
      avatar: studAvatar || undefined
    });

    setStudSuccess(`تم تسجيل وإضافة الطالب (${studName}) بنجاح إلى قاعدة البيانات!`);
    
    // Reset fields
    setStudName("");
    setStudNickname("");
    setStudEmail("");
    setStudPass("");
    setStudBirth("");
    setStudPhone("");
    setStudRegion("");
    setStudAlley("");
    setStudStreet("");
    setStudHouse("");
    setStudAvatar("");

    setTimeout(() => setStudSuccess(null), 4000);
  };

  // Add Teacher Submit
  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teachName || !teachEmail || teachSubjectsSelected.length === 0) {
      showInfoModal("بيانات غير مكتملة", "يرجى إدخال اسم المعلم وبريده الإلكتروني واختيار مادة واحدة على الأقل.");
      return;
    }

    onAddTeacher({
      name: teachName,
      email: teachEmail,
      password: teachPass || "123",
      subjectsList: teachSubjectsSelected,
      avatar: teachAvatar || undefined
    });

    setTeachSuccess(`تم تسجيل وإضافة الأستاذ (${teachName}) بنجاح إلى قاعدة البيانات!`);
    setTeachName("");
    setTeachEmail("");
    setTeachPass("");
    setTeachSubjectsSelected([]);
    setTeachAvatar("");
    setTimeout(() => setTeachSuccess(null), 4000);
  };

  // Add Additional Director Submit
  const handleDirectorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirError(null);
    setDirSuccess(null);
    const trimmedName = dirName.trim();
    const trimmedEmail = dirEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail || !trimmedEmail.includes("@") || !trimmedEmail.includes(".")) {
      setDirError("يرجى إدخال اسم المدير وبريد إلكتروني حقيقي وصالح (مثل حساب Gmail).");
      return;
    }
    if (!onAddDirector) return;

    setDirSubmitting(true);
    try {
      await onAddDirector({
        name: trimmedName,
        email: trimmedEmail,
        password: dirPass.trim() || undefined,
      });
      setDirSuccess(`تمت إضافة المدير (${trimmedName}) بنجاح. يمكنه الآن تسجيل الدخول بحساب Google باستخدام البريد ${trimmedEmail}.`);
      setDirName("");
      setDirEmail("");
      setDirPass("");
      setTimeout(() => setDirSuccess(null), 6000);
    } catch (err: any) {
      setDirError(err?.message || "تعذر إضافة حساب المدير.");
    } finally {
      setDirSubmitting(false);
    }
  };

  const handleRunLegacySync = async () => {
    if (!onSyncLegacyInvites || syncingInvites) return;
    setSyncingInvites(true);
    try {
      const report = await onSyncLegacyInvites();
      if (report) {
        setSyncReport(report);
      }
    } finally {
      setSyncingInvites(false);
    }
  };

  // Add Class Submit
  const handleAddClassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classNameInput.trim()) return;
    onAddClass({
      name: classNameInput.trim(),
      gender: classGenderInput
    });
    setClassNameInput("");
    setClassSuccess("تمت إضافة الصف الدراسي بنجاح!");
    setTimeout(() => setClassSuccess(null), 3000);
  };

  // Add Subject Submit
  const handleAddSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectNameInput.trim() || !subjectClassInput) return;
    onAddSubject({
      name: subjectNameInput.trim(),
      classId: subjectClassInput
    });
    setSubjectNameInput("");
    setSubjectSuccess("تمت إضافة المادة الدراسية بنجاح المقترنة بالصف!");
    setTimeout(() => setSubjectSuccess(null), 3000);
  };

  // Add Announcement Submit
  const handleAnnouncementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle || !annContent) return;

    onAddAnnouncement({
      title: annTitle,
      content: annContent,
      sender: director.name
    });

    setAnnSuccess("تم نشر الإعلان الإداري العام بنجاح لكافة الطلاب والمعلمين!");
    setAnnTitle("");
    setAnnContent("");
    setTimeout(() => setAnnSuccess(null), 4000);
  };

  // Calculate Bologna Warnings per subject for transcript viewer
  const getStudentTranscript = (student: Student) => {
    const studentAtt = attendance.filter(a => a.studentId === student.id);
    const uniqueSubjects = subjectsList && subjectsList.length > 0
      ? subjectsList.filter(s => s.classId === student.gradeLevel).map(s => ({ id: s.id, name: s.name }))
      : classes.map(c => ({ id: c.subjectId, name: c.subject }));

    return uniqueSubjects.map(sub => {
      const records = studentAtt.filter(a => a.subjectId === sub.id);
      const totalRecords = records.length;
      const absentRecords = records.filter(a => a.status === "absent").length;
      const absentPercentage = totalRecords > 0 ? Math.round((absentRecords / totalRecords) * 100) : 0;

      const directCourseWork = grades.find(g => g.studentId === student.id && g.subjectId === sub.id && g.examType === "course_work");
      const dailyRecords = grades.filter(g => g.studentId === student.id && g.subjectId === sub.id && g.examType === "daily");
      const monthlyRecords = grades.filter(g => g.studentId === student.id && g.subjectId === sub.id && g.examType === "monthly");
      
      let strive = 0;
      let hasStrive = false;
      let dailyVal: string | number = "-";
      let monthlyVal: string | number = "-";

      if (directCourseWork !== undefined) {
        strive = directCourseWork.score;
        hasStrive = true;
        dailyVal = "سعي مباشر";
        monthlyVal = "سعي مباشر";
      } else if (dailyRecords.length > 0 || monthlyRecords.length > 0) {
        const dailySum = dailyRecords.reduce((acc, curr) => acc + curr.score, 0);
        const monthlySum = monthlyRecords.reduce((acc, curr) => acc + curr.score, 0);
        strive = dailySum + monthlySum;
        hasStrive = true;
        dailyVal = dailySum;
        monthlyVal = monthlySum;
      }

      const finalRecord = grades.find(g => g.studentId === student.id && g.subjectId === sub.id && g.examType === "final");
      const finalScore = finalRecord ? finalRecord.score : undefined;
      const hasFinal = finalScore !== undefined;

      // Cumulative average
      let average: number | undefined = undefined;
      if (hasFinal) {
        if (hasStrive) {
          average = Math.round((strive * 0.5) + (finalScore! * 0.5));
        } else {
          average = finalScore;
        }
      }

      let resultStatus = "قيد التقييم";
      if (hasFinal) {
        resultStatus = average! >= 50 ? "ناجح 🎉" : "راسب ❌";
      }

      return {
        subjectId: sub.id,
        subjectName: sub.name,
        totalRecords,
        absentRecords,
        absentPercentage,
        daily: dailyVal,
        monthly: monthlyVal,
        strive: hasStrive ? strive : "-",
        finalScore,
        average,
        hasFinal,
        resultStatus
      };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row text-right" id="director-portal-root">
      
      {/* Mobile Top Header (RTL-oriented) */}
      <div className="md:hidden bg-white border-b border-slate-100 p-4 flex justify-between items-center z-30 w-full shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-800">{director.name}</h2>
            <p className="text-[10px] text-slate-400">المدير العام للمؤسسة</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-slate-600 hover:text-slate-900 rounded-lg"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>
      
      {/* Dynamic Transcript Print Pop-Up overlay */}
      {selectedTranscriptStudent && (
        <div 
          onClick={() => setSelectedTranscriptStudent(null)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-8 max-w-4xl w-full border border-slate-200 shadow-2xl relative print:border-0 print:shadow-none"
          >
            {/* Close Button */}
            <button 
              onClick={() => setSelectedTranscriptStudent(null)}
              className="absolute top-4 left-4 py-2 px-3.5 bg-red-50 hover:bg-red-100 text-red-600 hover:text-red-700 font-black text-xs rounded-xl transition print:hidden flex items-center gap-1.5 shadow-sm"
            >
              <X className="w-4 h-4" />
              <span>إغلاق (X)</span>
            </button>

            {/* Print trigger button */}
            <button
              onClick={() => window.print()}
              className="absolute top-4 left-16 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-2 print:hidden"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الشهادة الرسمية</span>
            </button>

            {/* Print Certificate Header */}
            <div className="border-[3px] border-slate-900 p-8 rounded-2xl outline outline-1 outline-slate-900 outline-offset-4 text-slate-950 text-right print:p-2 print:border-2">
              <div className="flex justify-between items-center border-b border-slate-300 pb-5 mb-6">
                <div>
                  <h2 className="text-xl font-black text-slate-900">{schoolAr}</h2>
                  <p className="text-xs text-slate-500 font-mono" dir="ltr">{schoolEn}</p>
                </div>
                <img src={sanitizeImageUrl(logoPath, DEFAULT_SCHOOL_LOGO)} className="h-16 w-16 object-contain" alt="Logo" referrerPolicy="no-referrer" />
              </div>

              <h1 className="text-2xl font-black text-center mb-8 tracking-tight text-slate-900">
                📜 الشهادة الأكاديمية وكشف الدرجات الموحد
              </h1>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6 text-sm">
                <div>
                  <span className="text-slate-500 block mb-1">اسم الطالب المعتمد:</span>
                  <strong className="text-slate-800 text-base">{selectedTranscriptStudent.name} ({selectedTranscriptStudent.nickname || "-"})</strong>
                </div>
                <div className="text-left">
                  <span className="text-slate-500 block mb-1">الصف الدراسي المقيد به:</span>
                  <strong className="text-blue-700 text-base">{selectedTranscriptStudent.gradeLevel}</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <th className="p-3 text-right">المقرر الدراسي</th>
                      <th className="p-3">أعمال اليومي (50)</th>
                      <th className="p-3">التقييم الشهري (50)</th>
                      <th className="p-3">مجموع السعي (100)</th>
                      <th className="p-3">الامتحان النهائي (100)</th>
                      <th className="p-3">المعدل التراكمي (%)</th>
                      <th className="p-3">النتيجة النهائية</th>
                    </tr>
                  </thead>
                  <tbody className="font-bold text-slate-900">
                    {getStudentTranscript(selectedTranscriptStudent).map((sub, idx) => (
                      <tr key={idx} className="border-b border-slate-300">
                        <td className="p-3 text-right text-slate-800">{sub.subjectName}</td>
                        <td className="p-3">{sub.daily}</td>
                        <td className="p-3">{sub.monthly}</td>
                        <td className="p-3 bg-slate-50 text-blue-700">{sub.strive}</td>
                        <td className="p-3">{sub.hasFinal ? sub.finalScore : "-"}</td>
                        <td className="p-3 bg-slate-50 text-indigo-700 font-black text-sm">{sub.hasFinal ? `${sub.average}%` : "-"}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] ${
                            !sub.hasFinal ? "bg-slate-100 text-slate-500" :
                            sub.average! >= 50 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                          }`}>
                            {sub.resultStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center mt-12 pt-8 border-t border-slate-200 text-slate-400 text-xs font-bold">
                <div>توقيع الكنترول العام: ...........................</div>
                <div>ختم وتوقيع إدارة المدرسة والمدير: {director.name}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar navigation */}
      <aside className={`
        fixed inset-y-0 right-0 w-64 bg-white border-l border-slate-100 flex flex-col justify-between p-6 z-40 transition-transform duration-300 md:relative md:translate-x-0 shrink-0
        ${isMobileMenuOpen ? "translate-x-0" : "translate-x-full md:translate-x-0"}
      `}>
        <div>
          <div className="mb-8">
            <h1 className="text-xl font-black text-blue-800">{schoolAr.split(" ")[0]}</h1>
            <p className="text-[10px] text-slate-400 mt-0.5">البوابة الموحدة للمدير</p>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-blue-700 flex items-center justify-center text-white shadow-xs">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-slate-800">{director.name}</h2>
              <p className="text-[9px] text-blue-600 font-bold mt-0.5">المدير العام للمؤسسة</p>
            </div>
          </div>

          {/* Dynamic Search Bar (From PHP Search Component) */}
          <div className="mb-6 relative">
            <label className="block text-[10px] font-black text-slate-500 mb-1">🔍 بحث فوري عن مستخدم:</label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={handleLiveSearch}
                placeholder="ابحث باسم الطالب أو اللقب..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-3 pr-8 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-100"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 right-2.5 transform -translate-y-1/2" />
            </div>

            {/* Dropdown Live Results Box */}
            {searchQuery.trim() && (
              <div className="absolute top-full right-0 left-0 bg-white border border-slate-200 rounded-2xl shadow-xl p-2.5 mt-2 z-50 max-h-60 overflow-y-auto space-y-1">
                <div className="flex justify-between items-center border-b border-slate-100 pb-1.5 mb-1.5 text-[10px] text-slate-400">
                  <span>نتائج البحث المباشرة:</span>
                  <button onClick={() => setSearchQuery("")} className="text-slate-500 hover:text-slate-700">إغلاق</button>
                </div>
                {searchResults.length > 0 ? (
                  searchResults.map((user, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        if (user.role === "student") {
                          const original = students.find(s => s.id === user.id);
                          if (original) setSelectedTranscriptStudent(original);
                        } else {
                          showInfoModal(
                            "بطاقة الأستاذ",
                            `الأستاذ: ${user.name}${user.subject ? ` — المواد المسندة: ${user.subject}` : ""}`
                          );
                        }
                        setSearchQuery("");
                      }}
                      className="w-full flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-50 transition text-right"
                    >
                      <div className="w-6 h-6 rounded-full overflow-hidden border border-slate-150 shrink-0">
                        <img
                          src={sanitizeImageUrl(
                            user.avatar,
                            user.role === "student" ? DEFAULT_STUDENT_AVATAR : DEFAULT_TEACHER_AVATAR
                          )}
                          alt=""
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="overflow-hidden">
                        <span className="text-[10px] font-bold text-slate-800 block truncate">{user.name}</span>
                        <span className="text-[8px] text-slate-400 block truncate">
                          {user.role === "student" ? `طالب - ${user.nickname || "بلا لقب"}` : "أستاذ"}
                        </span>
                      </div>
                    </button>
                  ))
                ) : (
                  <p className="text-[10px] text-slate-400 text-center py-2">لا توجد نتائج مطابقة.</p>
                )}
              </div>
            )}
          </div>

          <nav className="space-y-1.5">
            <button
              onClick={() => { setActiveTab("attendance_register"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "attendance_register" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <ClipboardCheck className="w-4 h-4" />
                <span>سجل الحضور والغياب</span>
              </span>
              {attendance.length > 0 && (
                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-800">
                  {attendance.length}
                </span>
              )}
            </button>

            <button
              onClick={() => { setActiveTab("registration_requests"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "registration_requests"
                  ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <UserPlus className="w-4 h-4 text-emerald-700" />
                <span>طلبات تسجيل الطلاب الجدد</span>
              </span>
              {pendingRegistrationCount > 0 && (
                <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-amber-500 text-white font-black">
                  {pendingRegistrationCount}
                </span>
              )}
            </button>

            <button
              onClick={() => { setActiveTab("settings"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "settings" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>إعدادات مدرسة بولونيا</span>
            </button>

            <button
              onClick={() => { setActiveTab("students"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "students" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>إدارة حسابات الطلاب والشهادات</span>
            </button>

            <button
              onClick={() => { setActiveTab("teachers"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "teachers" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>إدارة حسابات الكادر والأساتذة</span>
            </button>

            <button
              onClick={() => { setActiveTab("directors"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "directors" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4" />
                <span>إدارة المدراء والصلاحيات</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                {Math.max(directors.length, 1)}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab("classes_subjects"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "classes_subjects" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>إدارة الصفوف والمواد</span>
            </button>

            <button
              onClick={() => { setActiveTab("announcements"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "announcements" ? "bg-blue-50 text-blue-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>نشر الأخبار والإعلانات المدرسية</span>
            </button>

            <button
              onClick={() => { setActiveTab("challenges"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "challenges" ? "bg-amber-50 text-amber-900 border border-amber-200" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Gamepad2 className="w-4 h-4 text-amber-600" />
              <span>🎮 الألعاب وتتويج بطل الشهر</span>
            </button>
          </nav>
        </div>

        {onLogout && (
          <button
            onClick={onLogout}
            className="w-full mt-8 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج الموحد</span>
          </button>
        )}
      </aside>

      {/* Main Panel Content */}
      <main className="flex-grow p-4 md:p-8 overflow-y-auto max-w-5xl mx-auto w-full">
        
        {/* Banner */}
        <div className="bg-gradient-to-l from-slate-900 to-slate-800 rounded-3xl p-6 text-white mb-6 relative overflow-hidden shadow-sm">
          <div className="z-10 relative">
            <span className="bg-blue-600 text-white text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider mb-2.5 inline-block">
              منصة الرصد والتتبع والتحكم الشامل للمدير العام
            </span>
            <h2 className="text-xl md:text-2xl font-black mb-1">لوحة تحكم وإدارة المدرسة النموذجية</h2>
            <p className="text-[11px] text-slate-300">
              أهلاً بك حضرة المدير {director.name}. من هنا يمكنك إدارة حسابات الطلاب والأساتذة بالكامل، ونشر الإعلانات وتغيير ثوابت بولونيا للغياب.
            </p>
          </div>
          <div className="absolute left-0 bottom-0 w-32 h-32 bg-slate-800 rounded-full blur-2xl transform -translate-x-10"></div>
        </div>

        {/* Tab 0: Unified Director Attendance & Absence Register */}
        {activeTab === "attendance_register" && (
          <DirectorAttendanceRegister
            students={students}
            attendance={attendance}
            classesList={classesList}
            subjectsList={subjectsList}
            settings={settings}
            isLiveSynced={isLiveSynced}
          />
        )}

        {/* Tab 0B: Incoming New Student Registration Requests Queue */}
        {activeTab === "registration_requests" && (() => {
          const pendingList = registrationRequests.filter((r) => r.status === "pending");
          const approvedList = registrationRequests.filter((r) => r.status === "approved");
          const rejectedList = registrationRequests.filter((r) => r.status === "rejected");

          const searchLower = regSearch.trim().toLowerCase();
          const filteredRequests = registrationRequests.filter((r) => {
            if (regStatusFilter !== "all" && r.status !== regStatusFilter) return false;
            if (!searchLower) return true;
            return (
              r.name.toLowerCase().includes(searchLower) ||
              (r.nickname || "").toLowerCase().includes(searchLower) ||
              r.email.toLowerCase().includes(searchLower) ||
              (r.phoneNumber || "").toLowerCase().includes(searchLower) ||
              (r.guardianName || "").toLowerCase().includes(searchLower)
            );
          });

          const copyRegistrationLink = () => {
            try {
              const url = `${window.location.origin}${window.location.pathname}?mode=register`;
              navigator.clipboard?.writeText(url);
              setCopiedRegLink(true);
              setTimeout(() => setCopiedRegLink(false), 2500);
            } catch {
              // Ignore clipboard errors
            }
          };

          const existingStudentEmails = new Set(
            students.map((s) => (s.email || "").trim().toLowerCase())
          );

          return (
            <div className="space-y-6">
              {/* Top Queue Header & Controls */}
              <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                      <UserPlus className="w-5 h-5 text-emerald-700" />
                      <span>طلبات تسجيل الطلاب الجدد (بانتظار موافقة الإدارة)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      راجع استمارات التسجيل الواردة من الصفحة الرئيسية. عند الموافقة يتم إنشاء حساب الطالب تلقائياً وتفعيل دخوله بحساب Google.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={copyRegistrationLink}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white hover:bg-emerald-800 text-xs font-bold transition cursor-pointer shrink-0"
                  >
                    {copiedRegLink ? (
                      <>
                        <Check className="w-4 h-4 text-amber-300" />
                        <span>تم نسخ رابط استمارة التسجيل</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ رابط تسجيل طالب جديد</span>
                      </>
                    )}
                  </button>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70">
                    <span className="block text-[11px] font-bold text-amber-800">قيد المراجعة</span>
                    <span className="block text-2xl font-black text-amber-900 font-mono tabular-nums mt-0.5">
                      {pendingList.length}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
                    <span className="block text-[11px] font-bold text-emerald-800">تم قبولهم</span>
                    <span className="block text-2xl font-black text-emerald-900 font-mono tabular-nums mt-0.5">
                      {approvedList.length}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-red-50/60 border border-red-200/70">
                    <span className="block text-[11px] font-bold text-red-700">طلبات مرفوضة</span>
                    <span className="block text-2xl font-black text-red-900 font-mono tabular-nums mt-0.5">
                      {rejectedList.length}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <span className="block text-[11px] font-bold text-slate-600">إجمالي الطلبات</span>
                    <span className="block text-2xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                      {registrationRequests.length}
                    </span>
                  </div>
                </div>

                {/* Filter Tabs + Search */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="inline-flex bg-slate-100 rounded-xl p-1 gap-1 self-start">
                    {(
                      [
                        { id: "pending", label: `قيد المراجعة (${pendingList.length})` },
                        { id: "approved", label: `تم القبول (${approvedList.length})` },
                        { id: "rejected", label: `مرفوض (${rejectedList.length})` },
                        { id: "all", label: "الكل" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRegStatusFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          regStatusFilter === tab.id
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-72">
                    <input
                      type="text"
                      value={regSearch}
                      onChange={(e) => setRegSearch(e.target.value)}
                      placeholder="ابحث بالاسم أو البريد أو الهاتف..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-3 pr-9 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-100"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute top-1/2 right-3 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              {/* Requests List */}
              {filteredRequests.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-2">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-black text-slate-700">
                    {regStatusFilter === "pending"
                      ? "لا توجد طلبات تسجيل جديدة بانتظار المراجعة حالياً."
                      : "لا توجد طلبات مطابقة لخيار البحث أو التصفية الحالي."}
                  </p>
                  <p className="text-xs text-slate-500">
                    أي استمارة يقدمها طالب جديد من الصفحة الرئيسية ستظهر هنا تلقائياً وفوراً.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredRequests.map((req) => {
                    const isPending = req.status === "pending";
                    const isApproved = req.status === "approved";
                    const isRejected = req.status === "rejected";
                    const isBusy = processingRequestId === req.id;

                    const classMatch = classesList.find((c) => c.id === req.gradeLevel);
                    const defaultClassId =
                      regGradeOverrides[req.id] ||
                      (classMatch ? classMatch.id : classesList[0]?.id || req.gradeLevel);

                    const emailAlreadyExists =
                      isPending && existingStudentEmails.has(req.email.trim().toLowerCase());
                    const placeholderEmail = isNonGooglePlaceholderEmail(req.email);
                    const formattedDate = req.createdAt
                      ? new Date(req.createdAt).toLocaleString("ar-IQ", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—";
                    const addressParts = [
                      req.region && `المنطقة: ${req.region}`,
                      req.alley && `زقاق: ${req.alley}`,
                      req.street && `شارع: ${req.street}`,
                      req.houseNumber && `دار: ${req.houseNumber}`,
                    ].filter(Boolean);

                    return (
                      <article
                        key={req.id}
                        className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4"
                      >
                        {/* Header Row */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-black text-slate-900">
                                {req.name}
                                {req.nickname ? ` (${req.nickname})` : ""}
                              </h4>
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                                  isPending
                                    ? "bg-amber-100 text-amber-900"
                                    : isApproved
                                    ? "bg-emerald-100 text-emerald-900"
                                    : "bg-red-100 text-red-800"
                                }`}
                              >
                                {isPending
                                  ? "قيد المراجعة"
                                  : isApproved
                                  ? "تم القبول والتفعيل"
                                  : "تم الرفض"}
                              </span>
                              <span className="text-[11px] font-bold text-slate-500">
                                {req.gender === "female" ? "أنثى (بنات)" : "ذكر (بنين)"}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>تاريخ التقديم: {formattedDate}</span>
                              <span dir="ltr" className="font-mono text-slate-400">
                                #{req.id}
                              </span>
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              showConfirmModal(
                                "حذف طلب التسجيل",
                                `هل أنت متأكد من حذف استمارة الطالب (${req.name}) من سجل الطلبات؟`,
                                async () => {
                                  if (onDeleteRegistrationRequest) {
                                    setProcessingRequestId(req.id);
                                    try {
                                      await onDeleteRegistrationRequest(req.id);
                                    } finally {
                                      setProcessingRequestId(null);
                                    }
                                  }
                                }
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 transition cursor-pointer self-start"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>

                        {/* Details Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                            <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                              البريد الإلكتروني (حساب Google)
                            </span>
                            <span dir="ltr" className="font-mono font-bold text-slate-800 block truncate">
                              {req.email}
                            </span>
                            {emailAlreadyExists && (
                              <span className="block text-[10px] font-bold text-red-600 mt-1">
                                تنبيه: هذا البريد مسجّل مسبقاً لطالب حالي في المدرسة!
                              </span>
                            )}
                            {!emailAlreadyExists && placeholderEmail && (
                              <span className="block text-[10px] font-bold text-amber-700 mt-1">
                                تنبيه: يبدو أنه ليس بريد Gmail حقيقي.
                              </span>
                            )}
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                            <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                              رقم الهاتف وولي الأمر
                            </span>
                            <span dir="ltr" className="font-mono font-bold text-slate-800 inline-block">
                              {req.phoneNumber || "—"}
                            </span>
                            {req.guardianName && (
                              <span className="block text-[11px] font-bold text-slate-600 mt-0.5">
                                ولي الأمر: {req.guardianName}
                              </span>
                            )}
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                            <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                              الصف المطلوب وتاريخ الميلاد
                            </span>
                            <span className="font-bold text-slate-800 block">
                              {classMatch?.name || req.gradeLevelName || req.gradeLevel}
                            </span>
                            {req.birthDate && (
                              <span className="block text-[11px] text-slate-500 mt-0.5">
                                الميلاد: {req.birthDate}
                              </span>
                            )}
                          </div>

                          {addressParts.length > 0 && (
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 sm:col-span-2 lg:col-span-3">
                              <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                عنوان السكن
                              </span>
                              <span className="font-bold text-slate-700">
                                {addressParts.join(" — ")}
                              </span>
                            </div>
                          )}

                          {req.notes && (
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 sm:col-span-2 lg:col-span-3">
                              <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                ملاحظات الطالب / ولي الأمر
                              </span>
                              <p className="font-medium text-slate-700 leading-relaxed">
                                {req.notes}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Review Decision Area */}
                        {isPending ? (
                          <div className="pt-3 border-t border-slate-100 space-y-3">
                            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                              {classesList.length > 0 && (
                                <label className="flex flex-col gap-1 md:w-72">
                                  <span className="text-[11px] font-bold text-slate-600">
                                    تأكيد أو تعديل الصف الدراسي عند القبول:
                                  </span>
                                  <select
                                    value={defaultClassId}
                                    onChange={(e) =>
                                      setRegGradeOverrides((prev) => ({
                                        ...prev,
                                        [req.id]: e.target.value,
                                      }))
                                    }
                                    className="bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                                  >
                                    {classesList.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name} ({c.gender === "girls" ? "بنات" : "بنين"})
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy || emailAlreadyExists}
                                  onClick={async () => {
                                    if (!onApproveRegistrationRequest) return;
                                    setProcessingRequestId(req.id);
                                    try {
                                      await onApproveRegistrationRequest(req, defaultClassId);
                                    } finally {
                                      setProcessingRequestId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black transition cursor-pointer shadow-xs"
                                >
                                  {isBusy ? (
                                    <RefreshCw className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <UserCheck className="w-4 h-4" />
                                  )}
                                  <span>موافقة وقبول الطالب</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    if (rejectingRequestId === req.id) {
                                      setRejectingRequestId(null);
                                      setRejectionReasonInput("");
                                    } else {
                                      setRejectingRequestId(req.id);
                                      setRejectionReasonInput("");
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition cursor-pointer"
                                >
                                  <XCircle className="w-4 h-4" />
                                  <span>رفض الطلب</span>
                                </button>
                              </div>
                            </div>

                            {/* Optional Inline Rejection Reason Box */}
                            {rejectingRequestId === req.id && (
                              <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-3">
                                <label className="block text-xs font-bold text-red-900">
                                  سبب الرفض (اختياري — يُحفظ في سجل الإدارة):
                                </label>
                                <input
                                  type="text"
                                  value={rejectionReasonInput}
                                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                                  placeholder="مثال: اكتمل العدد في الصف أو البيانات غير مكتملة..."
                                  maxLength={300}
                                  className="w-full bg-white border border-red-200 rounded-xl py-2 px-3 text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-red-200"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingRequestId(null);
                                      setRejectionReasonInput("");
                                    }}
                                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-white cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      if (!onRejectRegistrationRequest) return;
                                      setProcessingRequestId(req.id);
                                      try {
                                        await onRejectRegistrationRequest(
                                          req,
                                          rejectionReasonInput.trim()
                                        );
                                        setRejectingRequestId(null);
                                        setRejectionReasonInput("");
                                      } finally {
                                        setProcessingRequestId(null);
                                      }
                                    }}
                                    className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black cursor-pointer"
                                  >
                                    تأكيد رفض الطلب
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              تمت المراجعة بواسطة:{" "}
                              <strong className="text-slate-700">
                                {req.reviewedByName || "إدارة المدرسة"}
                              </strong>
                            </span>
                            {isRejected && req.rejectionReason && (
                              <span className="text-red-700 font-bold">
                                سبب الرفض: {req.rejectionReason}
                              </span>
                            )}
                            {isApproved && (
                              <span className="text-emerald-700 font-bold">
                                تم إنشاء حساب الطالب وإضافته إلى قائمة الطلاب وتفعيل دخوله بـ Google.
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Tab 1: Settings Form */}
        {activeTab === "settings" && (
          <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-base font-bold text-slate-800">إعدادات مشغل مدرسة بولونيا الذكية</h3>
              <p className="text-xs text-slate-400 mt-0.5">تحكم في هوية المدرسة المكتوبة والحدود التحذيرية لغيابات بولونيا بالكامل</p>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
                <div>
                  <label className="block text-slate-500 mb-1.5">اسم المدرسة باللغة العربية:</label>
                  <input
                    type="text"
                    value={schoolAr}
                    onChange={(e) => setSchoolAr(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1.5">اسم المدرسة باللغة الإنجليزية:</label>
                  <input
                    type="text"
                    value={schoolEn}
                    onChange={(e) => setSchoolEn(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    required
                  />
                </div>

                <div className="col-span-1 md:col-span-2 space-y-2">
                  <label className="block text-slate-500 mb-1.5">شعار المدرسة الرسمي:</label>
                  <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="w-20 h-20 bg-white rounded-xl border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                      {logoPath ? (
                        <img src={sanitizeImageUrl(logoPath, DEFAULT_SCHOOL_LOGO)} alt="School Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      ) : (
                        <Building2 className="w-8 h-8 text-slate-300" />
                      )}
                    </div>
                    <div className="flex-grow w-full space-y-1 text-right">
                      <input
                        type="file"
                        accept="image/*"
                        id="logo-file-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              if (event.target?.result) {
                                const img = new Image();
                                img.src = event.target.result as string;
                                img.onload = () => {
                                  const canvas = document.createElement("canvas");
                                  const MAX_WIDTH = 180;
                                  const MAX_HEIGHT = 180;
                                  let width = img.width;
                                  let height = img.height;

                                  if (width > height) {
                                    if (width > MAX_WIDTH) {
                                      height *= MAX_WIDTH / width;
                                      width = MAX_WIDTH;
                                    }
                                  } else {
                                    if (height > MAX_HEIGHT) {
                                      width *= MAX_HEIGHT / height;
                                      height = MAX_HEIGHT;
                                    }
                                  }

                                  canvas.width = width;
                                  canvas.height = height;
                                  const ctx = canvas.getContext("2d");
                                  if (ctx) {
                                    ctx.drawImage(img, 0, 0, width, height);
                                    const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.7); // 70% quality JPEG is extremely light and looks crisp as a logo
                                    setLogoPath(compressedDataUrl);
                                  } else {
                                    setLogoPath(event.target?.result as string);
                                  }
                                };
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      <label
                        htmlFor="logo-file-upload"
                        className="inline-block bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-2 px-4 rounded-xl cursor-pointer transition shadow-sm"
                      >
                        رفع شعار المدرسة (صورة)
                      </label>
                      <p className="text-[10px] text-slate-400 mt-1">يدعم ملفات الصور بجميع الصيغ. سيتم تحديث وحفظ الشعار مباشرة بعد الحفظ.</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-150 space-y-4">
                <h4 className="text-xs font-black text-slate-700">📊 حدود إنذار الحرمان وغلق الغيابات (نظام مسار بولونيا) %</h4>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">نسبة الإنذار الأول (%):</label>
                    <input
                      type="number"
                      value={warn1}
                      onChange={(e) => setWarn1(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">نسبة الإنذار الثاني (%):</label>
                    <input
                      type="number"
                      value={warn2}
                      onChange={(e) => setWarn2(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">نسبة الحرمان النهائي (%):</label>
                    <input
                      type="number"
                      value={warn3}
                      onChange={(e) => setWarn3(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>
                </div>
              </div>

              {settingsSuccess && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{settingsSuccess}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-500 text-white font-black py-3 px-6 rounded-xl text-xs transition shadow-md"
                >
                  حفظ وتطبيق التغييرات فوراً
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 2: Manage Students */}
        {activeTab === "students" && (
          <div className="space-y-6">
            {/* Legacy Student Login Repair & Sync Card */}
            {onSyncLegacyInvites && (
              <div className="bg-emerald-50/70 rounded-3xl border border-emerald-200 p-5 shadow-sm space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>تفعيل ومزامنة دخول حسابات الطلاب القدامى (Google)</span>
                    </h4>
                    <p className="text-[11px] font-bold text-emerald-800/90 leading-relaxed">
                      إذا كان لديك طلاب مضافون سابقاً ولا يستطيعون الدخول بحساب Google، اضغط هنا لإعادة ربط وتفعيل جميع صلاحيات الدخول تلقائياً وفحص الإيميلات غير الصالحة.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingInvites}
                    onClick={handleRunLegacySync}
                    className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black text-xs px-5 py-3 rounded-xl transition shadow-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingInvites ? "animate-spin" : ""}`} />
                    <span>{syncingInvites ? "جاري المزامنة والتفعيل..." : "تفعيل ومزامنة دخول الطلاب القدامى"}</span>
                  </button>
                </div>

                {syncReport && (
                  <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 font-black text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>تمت مزامنة وتفعيل ({syncReport.syncedCount}) حساباً بنجاح.</span>
                      {syncReport.importedLegacyStudents > 0 && (
                        <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-0.5 rounded-lg text-[11px]">
                          تم استيراد {syncReport.importedLegacyStudents} طالب من السجل القديم
                        </span>
                      )}
                    </div>

                    {syncReport.nonGoogleAccounts.length > 0 ? (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                        <p className="text-[11px] font-black text-amber-900 flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            تنبيه: توجد ({syncReport.nonGoogleAccounts.length}) حسابات مسجلة ببريد غير حقيقي (مثل @school.com) ولا يمكنها الدخول عبر Google إلا بعد تعديل بريدها إلى Gmail حقيقي من زر التعديل ✏️ في الجدول أدناه:
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {syncReport.nonGoogleAccounts.map((acc, idx) => (
                            <span
                              key={`${acc.email}-${idx}`}
                              className="bg-white border border-amber-200 text-amber-950 text-[10px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5"
                            >
                              <span>{acc.name}</span>
                              <span className="font-mono text-amber-700" dir="ltr">{acc.email}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] font-bold text-slate-600">
                        جميع الحسابات الحالية تستخدم عناوين بريد حقيقية وجاهزة لتسجيل الدخول بحساب Google مباشرة.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Create Student form */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">تسجيل وإضافة حساب طالب جديد</h3>
                <p className="text-xs text-slate-400 mt-0.5">سجل بيانات وموقع سكن الطالب بالكامل لإنشاء ملفه الشخصي والأكاديمي</p>
              </div>

              <form onSubmit={handleStudentSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">اسم الطالب الكامل:</label>
                    <input
                      type="text"
                      value={studName}
                      onChange={(e) => setStudName(e.target.value)}
                      placeholder="مثال: يوسف رائد سعيد"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">اللقب / الشهرة:</label>
                    <input
                      type="text"
                      value={studNickname}
                      onChange={(e) => setStudNickname(e.target.value)}
                      placeholder="مثال: البطل"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">الصف الأكاديمي:</label>
                    <select
                      value={studGrade}
                      onChange={(e) => setStudGrade(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700 font-bold"
                      required
                    >
                      <option value="">-- اختر الصف الدراسي --</option>
                      {classesList.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.gender === "boys" ? "بنين" : "بنات"})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">البريد الإلكتروني المعتمد (حساب Gmail):</label>
                    <input
                      type="email"
                      value={studEmail}
                      onChange={(e) => setStudEmail(e.target.value)}
                      placeholder="student@gmail.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      dir="ltr"
                      required
                    />
                    <p className="text-[10px] text-slate-400 font-medium mt-1">أدخل بريد Gmail الحقيقي للطالب ليتمكن من الدخول بحساب Google.</p>
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">رمز المرور التجريبي (Password):</label>
                    <input
                      type="text"
                      value={studPass}
                      onChange={(e) => setStudPass(e.target.value)}
                      placeholder="123"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">الجنس:</label>
                    <select
                      value={studGender}
                      onChange={(e) => setStudGender(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700 font-bold"
                    >
                      <option value="male">ذكر</option>
                      <option value="female">أنثى</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">تاريخ الميلاد:</label>
                    <input
                      type="date"
                      value={studBirth}
                      onChange={(e) => setStudBirth(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">رقم الهاتف للاتصال:</label>
                    <input
                      type="text"
                      value={studPhone}
                      onChange={(e) => setStudPhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">صورة الطالب الشخصية:</label>
                    <div className="flex items-center gap-2">
                      {studAvatar ? (
                        <img src={studAvatar} alt="" className="w-9 h-9 rounded-full object-cover border border-slate-200" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-[10px] text-slate-400 font-bold border border-slate-300">بلا</div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              if (event.target?.result) {
                                const img = new Image();
                                img.src = event.target.result as string;
                                img.onload = () => {
                                  const canvas = document.createElement("canvas");
                                  const MAX_WIDTH = 120;
                                  const MAX_HEIGHT = 120;
                                  let width = img.width;
                                  let height = img.height;

                                  if (width > height) {
                                    if (width > MAX_WIDTH) {
                                      height *= MAX_WIDTH / width;
                                      width = MAX_WIDTH;
                                    }
                                  } else {
                                    if (height > MAX_HEIGHT) {
                                      width *= MAX_HEIGHT / height;
                                      height = MAX_HEIGHT;
                                    }
                                  }

                                  canvas.width = width;
                                  canvas.height = height;
                                  const ctx = canvas.getContext("2d");
                                  if (ctx) {
                                    ctx.drawImage(img, 0, 0, width, height);
                                    const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.6);
                                    setStudAvatar(compressedDataUrl);
                                  } else {
                                    setStudAvatar(event.target?.result as string);
                                  }
                                };
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-2 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700 font-mono text-[10px]"
                      />
                    </div>
                  </div>
                </div>

                {/* Sub-form Address details matching the original database inputs requested */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-150 space-y-3">
                  <h4 className="text-[11px] font-black text-slate-600">📍 تفاصيل وبطاقة السكن والعنوان:</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-bold">
                    <div>
                      <label className="block text-slate-500 mb-1">المحافظة / المحلة:</label>
                      <input type="text" value={studRegion} onChange={(e) => setStudRegion(e.target.value)} placeholder="مثال: الكرادة" className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none" />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">الزقاق:</label>
                      <input type="text" value={studAlley} onChange={(e) => setStudAlley(e.target.value)} placeholder="10" className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none" />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">الشارع:</label>
                      <input type="text" value={studStreet} onChange={(e) => setStudStreet(e.target.value)} placeholder="5" className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none" />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">الدار:</label>
                      <input type="text" value={studHouse} onChange={(e) => setStudHouse(e.target.value)} placeholder="12" className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none" />
                    </div>
                  </div>
                </div>

                {studSuccess && (
                  <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{studSuccess}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-500 text-white font-black py-3 px-6 rounded-xl text-xs transition shadow-md"
                  >
                    تسجيل الطالب في المنصة
                  </button>
                </div>
              </form>
            </div>

            {/* Students List */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">قائمة حسابات الطلاب المسجلين</h3>
                <p className="text-xs text-slate-400 mt-0.5">تتبع الطلاب واستعرض درجات الشهادات الموثقة واطبعها بضغطة زر</p>
              </div>

              <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-xs">
                      <th className="p-3 text-right">اسم الطالب</th>
                      <th className="p-3">الصف الدراسي</th>
                      <th className="p-3">البريد الإلكتروني</th>
                      <th className="p-3">رقم الهاتف</th>
                      <th className="p-3">نقاط الألعاب</th>
                      <th className="p-3">طباعة الشهادة</th>
                      <th className="p-3">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="font-bold text-slate-800">
                    {students.map((student) => (
                      <tr key={student.id} className="border-b border-slate-150 hover:bg-slate-50/50">
                        <td className="p-3 text-right">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200">
                              <img src={sanitizeImageUrl(student.avatar, DEFAULT_STUDENT_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            </div>
                            <div>
                              <span className="font-bold text-slate-800 block">{student.name}</span>
                              {student.nickname && <span className="text-[10px] text-slate-400 block">{student.nickname}</span>}
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-slate-500">
                          {classesList.find(c => c.id === student.gradeLevel)?.name || student.gradeLevel}
                        </td>
                        <td className="p-3 text-slate-500 font-mono">
                          <div className="flex flex-col items-center gap-1">
                            <span dir="ltr">{student.email}</span>
                            {isNonGooglePlaceholderEmail(student.email) && (
                              <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-sans font-black px-2 py-0.5 rounded-md">
                                يحتاج بريد Gmail للدخول عبر Google
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-slate-500">{student.phoneNumber || "غير مدرج"}</td>
                        <td className="p-3 text-orange-600 font-black">{student.gamePoints}</td>
                        <td className="p-3">
                          <button
                            onClick={() => setSelectedTranscriptStudent(student)}
                            className="text-xs font-black text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl transition inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>كشف الدرجات</span>
                          </button>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => setEditingStudent(student)}
                              className="p-1.5 text-amber-500 hover:bg-amber-50 hover:text-amber-700 rounded-lg transition"
                              title="تعديل بيانات الطالب"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                showConfirmModal(
                                  "تأكيد حذف حساب الطالب",
                                  `هل أنت متأكد من حذف حساب الطالب (${student.name}) وسجلاته نهائياً؟`,
                                  () => onDeleteStudent(student.id)
                                );
                              }}
                              className="p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition"
                              title="حذف حساب الطالب"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* Tab 3: Manage Teachers */}
        {activeTab === "teachers" && (
          <div className="space-y-6">
            
            {/* Create Teacher */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">إضافة وتعيين أستاذ جديد</h3>
                <p className="text-xs text-slate-400 mt-0.5">سجل حسابات الأساتذة وعين المادة التدريسية المقررة لهم</p>
              </div>

              <form onSubmit={handleTeacherSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">اسم الأستاذ الكامل:</label>
                    <input
                      type="text"
                      value={teachName}
                      onChange={(e) => setTeachName(e.target.value)}
                      placeholder="مثال: أ.د. مروان سامي"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">البريد الإلكتروني الأكاديمي (Gmail):</label>
                    <input
                      type="email"
                      value={teachEmail}
                      onChange={(e) => setTeachEmail(e.target.value)}
                      placeholder="teacher@gmail.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      dir="ltr"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">رمز المرور (Password):</label>
                    <input
                      type="text"
                      value={teachPass}
                      onChange={(e) => setTeachPass(e.target.value)}
                      placeholder="123"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">صورة الأستاذ الشخصية:</label>
                    <div className="flex items-center gap-2">
                      {teachAvatar ? (
                        <img src={teachAvatar} alt="" className="w-9 h-9 rounded-full object-cover border border-slate-200" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-[10px] text-slate-400 font-bold border border-slate-300">بلا</div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              if (event.target?.result) {
                                const img = new Image();
                                img.src = event.target.result as string;
                                img.onload = () => {
                                  const canvas = document.createElement("canvas");
                                  const MAX_WIDTH = 120;
                                  const MAX_HEIGHT = 120;
                                  let width = img.width;
                                  let height = img.height;

                                  if (width > height) {
                                    if (width > MAX_WIDTH) {
                                      height *= MAX_WIDTH / width;
                                      width = MAX_WIDTH;
                                    }
                                  } else {
                                    if (height > MAX_HEIGHT) {
                                      width *= MAX_HEIGHT / height;
                                      height = MAX_HEIGHT;
                                    }
                                  }

                                  canvas.width = width;
                                  canvas.height = height;
                                  const ctx = canvas.getContext("2d");
                                  if (ctx) {
                                    ctx.drawImage(img, 0, 0, width, height);
                                    const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.6);
                                    setTeachAvatar(compressedDataUrl);
                                  } else {
                                    setTeachAvatar(event.target?.result as string);
                                  }
                                };
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-2 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700 font-mono text-[10px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-150 space-y-3">
                  <h4 className="text-xs font-black text-slate-700">📚 المواد والصفوف الموكلة للأستاذ:</h4>
                  
                  {/* Selected subjects badges */}
                  {teachSubjectsSelected.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] text-slate-400 block font-bold">المواد المحددة حالياً ({teachSubjectsSelected.length}):</span>
                      <div className="flex flex-wrap gap-1.5">
                        {teachSubjectsSelected.map(subId => {
                          const sub = subjectsList.find(s => s.id === subId);
                          const cls = sub ? classesList.find(c => c.id === sub.classId) : null;
                          const clsName = cls ? ` (${cls.name})` : "";
                          return (
                            <span key={subId} className="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-lg border border-blue-200">
                              <span>{sub ? `${sub.name}${clsName}` : subId}</span>
                              <button
                                type="button"
                                onClick={() => setTeachSubjectsSelected(prev => prev.filter(id => id !== subId))}
                                className="hover:bg-blue-200 rounded-full p-0.5 transition text-blue-900"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Search Input Field */}
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="🔍 اكتب اسم المادة أو الصف للبحث والفلترة السريعة..."
                      value={subjectSearchQuery}
                      onChange={(e) => setSubjectSearchQuery(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700 text-xs font-bold text-right"
                    />
                  </div>

                  {/* Scrollable Filtered Checkbox List */}
                  <div className="max-h-48 overflow-y-auto pr-1 space-y-1.5 custom-scrollbar border-t border-slate-100 pt-2">
                    {(() => {
                      const displayedSubjects = subjectsList.filter(sub => {
                        const cls = classesList.find(c => c.id === sub.classId);
                        const clsName = cls ? cls.name : "";
                        const matchStr = `${sub.name} ${clsName}`.toLowerCase();
                        return matchStr.includes(subjectSearchQuery.toLowerCase());
                      });

                      if (subjectsList.length === 0) {
                        return (
                          <p className="text-slate-400 text-xs text-center py-2">لا توجد مواد دراسية مضافة حالياً. يرجى إضافة الصفوف والمواد أولاً.</p>
                        );
                      }

                      if (displayedSubjects.length === 0) {
                        return (
                          <p className="text-slate-400 text-[11px] text-center py-2">لا توجد مادة تطابق بحثك الحالي.</p>
                        );
                      }

                      return displayedSubjects.map(sub => {
                        const cls = classesList.find(c => c.id === sub.classId);
                        const clsName = cls ? ` [${cls.name}]` : "";
                        const isChecked = teachSubjectsSelected.includes(sub.id);
                        return (
                          <label 
                            key={sub.id} 
                            className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition text-[11px] font-bold ${
                              isChecked 
                                ? "bg-blue-50 border-blue-200 text-blue-800" 
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setTeachSubjectsSelected(prev => prev.filter(id => id !== sub.id));
                                } else {
                                  setTeachSubjectsSelected(prev => [...prev, sub.id]);
                                }
                              }}
                              className="rounded text-blue-600 focus:ring-blue-100"
                            />
                            <span>{sub.name}{clsName}</span>
                          </label>
                        );
                      });
                    })()}
                  </div>
                </div>

                {teachSuccess && (
                  <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{teachSuccess}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-500 text-white font-black py-3 px-6 rounded-xl text-xs transition shadow-md"
                  >
                    تسجيل الأستاذ في الكادر
                  </button>
                </div>
              </form>
            </div>

            {/* Teachers List */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">قائمة حسابات الكادر والأساتذة</h3>
                <p className="text-xs text-slate-400 mt-0.5">تتبع الكادر التدريسي والمواد المسندة والمقيدة لهم</p>
              </div>

              <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-xs">
                      <th className="p-3 text-right">اسم المعلم</th>
                      <th className="p-3">المادة الدراسية المسندة</th>
                      <th className="p-3">البريد الإلكتروني</th>
                      <th className="p-3">الرمز التعريفي</th>
                      <th className="p-3">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="font-bold text-slate-800">
                    {teachers.map((teacher) => (
                      <tr key={teacher.id} className="border-b border-slate-150 hover:bg-slate-50/50">
                        <td className="p-3 text-right">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200">
                              <img src={sanitizeImageUrl(teacher.avatar, DEFAULT_TEACHER_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            </div>
                            <span className="font-bold text-slate-800">{teacher.name}</span>
                          </div>
                        </td>
                        <td className="p-3 text-blue-700">
                          {teacher.subjectsList && teacher.subjectsList.length > 0 ? (
                            <div className="flex flex-wrap gap-1 justify-center">
                              {teacher.subjectsList.map(subId => {
                                const subObj = subjectsList.find(s => s.id === subId);
                                const clsObj = subObj ? classesList.find(c => c.id === subObj.classId) : null;
                                return (
                                  <span key={subId} className="bg-blue-50 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-100">
                                    {subObj ? `${subObj.name} (${clsObj ? clsObj.name : ""})` : subId}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            teacher.subject
                          )}
                        </td>
                        <td className="p-3 text-slate-500 font-mono">{teacher.email}</td>
                        <td className="p-3 text-slate-400 font-mono text-[10px]">{teacher.id}</td>
                        <td className="p-3">
                          <button
                            onClick={() => {
                              showConfirmModal(
                                "تأكيد حذف حساب الأستاذ",
                                `هل أنت متأكد من حذف حساب الأستاذ (${teacher.name})؟ سيتم الاحتفاظ بسجلات حضور ودرجات الطلاب التاريخية دون حذفها.`,
                                () => onDeleteTeacher(teacher.id)
                              );
                            }}
                            className="p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* Tab 3.5: Manage Directors & Admin Permissions */}
        {activeTab === "directors" && (
          <div className="space-y-6">
            {/* Add Additional Director Card */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  <span>إضافة مدير جديد للمدرسة</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  يمكنك إضافة أكثر من مدير (مثل معاون المدير أو المشرف العام) ومنحهم صلاحيات الإدارة الكاملة. يدخل المدير الجديد مباشرة باستخدام حساب Google المسجل أدناه.
                </p>
              </div>

              <form onSubmit={handleDirectorSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">اسم المدير الكامل:</label>
                    <input
                      type="text"
                      value={dirName}
                      onChange={(e) => setDirName(e.target.value)}
                      placeholder="مثال: أ. علي حيدر"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 outline-none focus:ring-2 focus:ring-emerald-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">البريد الإلكتروني المعتمد (Gmail):</label>
                    <input
                      type="email"
                      value={dirEmail}
                      onChange={(e) => setDirEmail(e.target.value)}
                      placeholder="director@gmail.com"
                      dir="ltr"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 outline-none focus:ring-2 focus:ring-emerald-100 text-slate-700 font-mono"
                      required
                    />
                    <p className="text-[10px] text-slate-400 font-medium mt-1">
                      يجب أن يطابق بريد Google الذي سيستخدمه المدير الجديد للدخول.
                    </p>
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">كلمة المرور للخادم المحلي (اختياري):</label>
                    <input
                      type="password"
                      value={dirPass}
                      onChange={(e) => setDirPass(e.target.value)}
                      placeholder="اختياري (الدخول السحابي عبر Google)"
                      dir="ltr"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 outline-none focus:ring-2 focus:ring-emerald-100 text-slate-700"
                    />
                  </div>
                </div>

                {dirError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{dirError}</span>
                  </div>
                )}

                {dirSuccess && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{dirSuccess}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={dirSubmitting}
                    className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black py-3 px-6 rounded-xl text-xs transition shadow-md inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{dirSubmitting ? "جاري الإضافة..." : "إضافة المدير ومنح الصلاحيات"}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Directors List */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-800">قائمة مدراء النظام المعتمدين</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    المدير الرئيسي محمي ولا يمكن حذفه، ويمكنك سحب صلاحيات أي مدير إضافي في أي وقت.
                  </p>
                </div>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-black px-3 py-1.5 rounded-xl w-fit">
                  إجمالي المدراء: {Math.max(directors.length, 1)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-xs">
                      <th className="p-3 text-right">اسم المدير</th>
                      <th className="p-3">البريد الإلكتروني</th>
                      <th className="p-3">الصفة الإدارية</th>
                      <th className="p-3">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="font-bold text-slate-800">
                    {(directors.length > 0 ? directors : [director]).map((d) => {
                      const dEmailLower = (d.email || "").trim().toLowerCase();
                      const isPrimary =
                        Boolean(d.isPrimary) ||
                        d.id === "director-main" ||
                        d.id === "director-1" ||
                        dEmailLower === "mor.j580@gmail.com";
                      const isSelf =
                        d.id === director.id ||
                        (Boolean(dEmailLower) && dEmailLower === (director.email || "").trim().toLowerCase());

                      return (
                        <tr key={d.id} className="border-b border-slate-150 hover:bg-slate-50/50">
                          <td className="p-3 text-right">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 shrink-0">
                                <img
                                  src={sanitizeImageUrl(d.avatar, DEFAULT_DIRECTOR_AVATAR)}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div>
                                <span className="font-black text-slate-900 block">{d.name}</span>
                                {isSelf && (
                                  <span className="text-[10px] text-emerald-700 font-bold">حسابك الحالي</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-slate-600 font-mono" dir="ltr">
                            {d.email}
                          </td>
                          <td className="p-3">
                            {isPrimary ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black px-2.5 py-1 rounded-lg">
                                <Crown className="w-3 h-3 text-emerald-700" />
                                <span>المدير الرئيسي</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-black px-2.5 py-1 rounded-lg">
                                <ShieldCheck className="w-3 h-3 text-blue-700" />
                                <span>مدير شريك / معاون</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {isPrimary || isSelf ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-bold">
                                <Lock className="w-3.5 h-3.5" />
                                <span>محمي</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  showConfirmModal(
                                    "تأكيد سحب صلاحيات المدير",
                                    `هل أنت متأكد من حذف حساب المدير (${d.name})؟ سيتم سحب صلاحياته فوراً ولن يتمكن من الدخول إلى لوحة الإدارة.`,
                                    () => onDeleteDirector?.(d.id),
                                    "تأكيد الحذف وسحب الصلاحية"
                                  );
                                }}
                                className="p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                                title="حذف المدير وسحب صلاحياته"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span className="text-[11px]">حذف</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: School Announcements */}
        {activeTab === "announcements" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Create Announcement */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-100 p-6 shadow-sm h-fit">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">نشر إعلان عام للمدرسة</h3>
                <p className="text-xs text-slate-400 mt-0.5">انشر التنبيهات والأخبار الإدارية لجميع المنسبين</p>
              </div>

              <form onSubmit={handleAnnouncementSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">عنوان الخبر / التنبيه:</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="مثال: تعطيل الدوام الرسمي بمناسبة الأعياد"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100 font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">تفاصيل ومحتوى الإعلان:</label>
                  <textarea
                    rows={4}
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    placeholder="اكتب تفاصيل الإعلان هنا..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100 font-bold"
                    required
                  ></textarea>
                </div>

                {annSuccess && (
                  <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2 mb-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{annSuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-3 rounded-xl text-xs transition shadow-md"
                >
                  نشر وإعلان الخبر فوراً
                </button>
              </form>
            </div>

            {/* List Current Announcements */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">سجل الإعلانات المعتمدة بالمنصة</h3>
                <p className="text-xs text-slate-400 mt-0.5">تتبع الإعلانات المدرسية الصادرة حالياً</p>
              </div>

              <div className="space-y-3">
                {announcements.map(ann => (
                  <div key={ann.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/40 text-right space-y-1.5">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-bold text-slate-800">{ann.title}</h4>
                      <span className="text-[10px] text-slate-400">{ann.date}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{ann.content}</p>
                    <span className="text-[9px] font-bold text-blue-600 block">الكاتب: {ann.sender}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* Tab 5: Manage Classes and Subjects */}
        {activeTab === "classes_subjects" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Hand: Setup and list classes */}
            <div className="lg:col-span-6 space-y-6">
              {/* Add Class Form */}
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <div className="border-b border-slate-100 pb-4 mb-5">
                  <h3 className="text-sm font-black text-slate-800">➕ إضافة صف دراسي جديد</h3>
                  <p className="text-xs text-slate-400 mt-0.5">انشئ شعبة أو صف دراسي جديد لتقييد الطلاب والمقررات</p>
                </div>

                <form onSubmit={handleAddClassSubmit} className="space-y-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">اسم الصف الدراسي / الشعبة:</label>
                    <input 
                      type="text" 
                      value={classNameInput}
                      onChange={(e) => setClassNameInput(e.target.value)}
                      placeholder="مثال: الصف العاشر - شعبة أ"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">جنس الطلاب المقيدين في هذا الصف:</label>
                    <select
                      value={classGenderInput}
                      onChange={(e) => setClassGenderInput(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                    >
                      <option value="boys">بنين (ذكور)</option>
                      <option value="girls">بنات (إناث)</option>
                    </select>
                  </div>

                  {classSuccess && (
                    <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 p-3 rounded-xl">
                      {classSuccess}
                    </div>
                  )}

                  <button 
                    type="submit" 
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-xl transition shadow-sm font-black"
                  >
                    إنشاء الصف الدراسي
                  </button>
                </form>
              </div>

              {/* Classes list */}
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-800 mb-3">📋 الصفوف الدراسية النشطة</h3>
                <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                  <table className="w-full text-center border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="p-2.5 text-right">الصف الدراسي</th>
                        <th className="p-2.5">الجنس</th>
                        <th className="p-2.5">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="font-bold text-slate-800">
                      {classesList.map(cls => (
                        <tr key={cls.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className="p-2.5 text-right">{cls.name}</td>
                          <td className="p-2.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] ${cls.gender === "boys" ? "bg-blue-50 text-blue-700" : "bg-pink-50 text-pink-700"}`}>
                              {cls.gender === "boys" ? "بنين" : "بنات"}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <button
                              onClick={() => {
                                showConfirmModal(
                                  "تأكيد حذف الصف الدراسي",
                                  `هل أنت متأكد من حذف الصف (${cls.name}) والمواد المقترنة به؟`,
                                  () => onDeleteClass(cls.id)
                                );
                              }}
                              className="p-1 text-red-500 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {classesList.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-4 text-slate-400 text-center">لا توجد صفوف دراسية مضافة حالياً.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right Hand: Setup and list subjects */}
            <div className="lg:col-span-6 space-y-6">
              {/* Add Subject Form */}
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <div className="border-b border-slate-100 pb-4 mb-5">
                  <h3 className="text-sm font-black text-slate-800">📚 إضافة مادة دراسية جديدة</h3>
                  <p className="text-xs text-slate-400 mt-0.5">انشئ مقرر دراسي واقرنه بصف معين لتتبع غياباته ودرجاته</p>
                </div>

                <form onSubmit={handleAddSubjectSubmit} className="space-y-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-500 mb-1">اسم المادة الدراسية:</label>
                    <input 
                      type="text" 
                      value={subjectNameInput}
                      onChange={(e) => setSubjectNameInput(e.target.value)}
                      placeholder="مثال: الرياضيات المتقدمة"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 mb-1">الصف الدراسي المقترن بها:</label>
                    <select
                      value={subjectClassInput}
                      onChange={(e) => setSubjectClassInput(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 text-slate-700"
                      required
                    >
                      <option value="">-- اختر الصف الدراسي --</option>
                      {classesList.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.gender === "boys" ? "بنين" : "بنات"})</option>
                      ))}
                    </select>
                  </div>

                  {subjectSuccess && (
                    <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 p-3 rounded-xl">
                      {subjectSuccess}
                    </div>
                  )}

                  <button 
                    type="submit" 
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-xl transition shadow-sm font-black"
                  >
                    إنشاء وإدراج المادة
                  </button>
                </form>
              </div>

              {/* Subjects list */}
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-800 mb-3">📋 المقررات والمواد النشطة</h3>
                <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                  <table className="w-full text-center border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="p-2.5 text-right">اسم المادة</th>
                        <th className="p-2.5">الصف الدراسي</th>
                        <th className="p-2.5">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="font-bold text-slate-800">
                      {subjectsList.map(sub => {
                        const boundClass = classesList.find(c => c.id === sub.classId);
                        return (
                          <tr key={sub.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                            <td className="p-2.5 text-right text-indigo-700">{sub.name}</td>
                            <td className="p-2.5 text-slate-500">{boundClass ? boundClass.name : "غير مقترن"}</td>
                            <td className="p-2.5">
                              <button
                                onClick={() => {
                                  showConfirmModal(
                                    "تأكيد حذف المادة الدراسية",
                                    `هل أنت متأكد من حذف مادة (${sub.name})؟`,
                                    () => onDeleteSubject(sub.id)
                                  );
                                }}
                                className="p-1 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {subjectsList.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-4 text-slate-400 text-center">لا توجد مواد دراسية مضافة حالياً.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* Tab 6: Games, Custom Challenges & Monthly Champions */}
        {activeTab === "challenges" && (
          <div className="space-y-6">
            
            {/* Header & Monthly Champion Reset Action Card */}
            <div className="bg-gradient-to-l from-amber-900 to-slate-900 text-white rounded-3xl p-6 md:p-8 shadow-sm border border-amber-800/30 relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                  <div>
                    <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider mb-2 inline-block">
                      🏆 نظام التلعيب والتحفيز المدرسي الذكي
                    </span>
                    <h3 className="text-xl md:text-2xl font-black">إدارة الألعاب وتتويج بطل الشهر</h3>
                    <p className="text-xs text-amber-200 mt-1 max-w-2xl leading-relaxed">
                      يمكنك هنا تصفير نقاط الطلاب في نهاية كل دورة شهرية وتتويج المتصدر في لوحة الشرف الدائمة، أو إنشاء ونشر تحديات أسئلة مخصصة لطلاب المدرسة.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowResetChampionModal(true)}
                    className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black px-5 py-3 rounded-2xl text-xs flex items-center gap-2 shadow-lg transition transform hover:scale-[1.02] shrink-0"
                  >
                    <Crown className="w-4 h-4 text-slate-950" />
                    <span>تصفير النقاط وتتويج بطل الشهر 👑</span>
                  </button>
                </div>

                {/* Current Month Leaders Preview */}
                <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10">
                  <h4 className="text-xs font-bold text-amber-300 mb-3 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>المتصدرون الحاليون لهذا الشهر (جاهزون للتتويج):</span>
                  </h4>
                  {(() => {
                    const sortedStudents = [...students].sort((a, b) => b.gamePoints - a.gamePoints);
                    const top1 = sortedStudents[0];
                    const top2 = sortedStudents[1];
                    const top3 = sortedStudents[2];

                    if (!top1 || top1.gamePoints === 0) {
                      return (
                        <p className="text-xs text-slate-300 py-2">لا توجد نقاط مسجلة للطلاب في هذه الدورة بعد.</p>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        {top1 && (
                          <div className="bg-amber-500/20 border border-amber-400/40 p-3 rounded-xl flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <span className="text-xl">🥇</span>
                              <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-300">
                                <img src={sanitizeImageUrl(top1.avatar, DEFAULT_STUDENT_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              </div>
                              <div>
                                <span className="font-black text-white block">{top1.name}</span>
                                <span className="text-[10px] text-amber-200">المركز الأول (بطل الشهر)</span>
                              </div>
                            </div>
                            <span className="font-black text-amber-300 text-sm">{top1.gamePoints} نقطة</span>
                          </div>
                        )}

                        {top2 && top2.gamePoints > 0 && (
                          <div className="bg-white/10 border border-white/15 p-3 rounded-xl flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <span className="text-lg">🥈</span>
                              <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-300">
                                <img src={sanitizeImageUrl(top2.avatar, DEFAULT_STUDENT_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              </div>
                              <div>
                                <span className="font-bold text-white block">{top2.name}</span>
                                <span className="text-[10px] text-slate-300">المركز الثاني</span>
                              </div>
                            </div>
                            <span className="font-bold text-white text-xs">{top2.gamePoints} نقطة</span>
                          </div>
                        )}

                        {top3 && top3.gamePoints > 0 && (
                          <div className="bg-white/10 border border-white/15 p-3 rounded-xl flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <span className="text-lg">🥉</span>
                              <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-700">
                                <img src={sanitizeImageUrl(top3.avatar, DEFAULT_STUDENT_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              </div>
                              <div>
                                <span className="font-bold text-white block">{top3.name}</span>
                                <span className="text-[10px] text-slate-300">المركز الثالث</span>
                              </div>
                            </div>
                            <span className="font-bold text-white text-xs">{top3.gamePoints} نقطة</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Hall of Fame (Archived Past Winners) */}
            {monthlyChampions.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-4 border-b border-slate-100 pb-3">
                  <Crown className="w-5 h-5 text-amber-500" />
                  <div>
                    <h3 className="text-sm font-black text-slate-800">سجل الشرف التاريخي (أبطال الأشهر السابقة)</h3>
                    <p className="text-[10px] text-slate-400">الأبطال الذين تم تكريمهم وتتويجهم في نهاية كل دورة شهرية</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {monthlyChampions.map((champ) => (
                    <div key={champ.id} className="p-3.5 bg-amber-50/50 border border-amber-200/80 rounded-2xl">
                      <div className="flex justify-between items-center mb-2">
                        <span className="bg-amber-200 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-md">
                          🏆 {champ.monthName}
                        </span>
                        <span className="text-[9px] text-slate-400">{champ.date}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-300 shrink-0">
                          <img src={sanitizeImageUrl(champ.champion.avatar, DEFAULT_STUDENT_AVATAR)} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <div>
                          <span className="text-xs font-black text-slate-800 block">{champ.champion.name}</span>
                          <span className="text-[10px] text-amber-700 font-bold">بطل الشهر الأول (+{champ.champion.points} نقطة)</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Challenge Creator Form */}
            <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-blue-600" />
                    <h3 className="text-base font-black text-slate-800">إنشاء ونشر مسابقة أو تحدي أسئلة جديد</h3>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    حدد إن كانت المسابقة عامة للجميع (طلاب المدرسة والزوار) أو خاصة بطلاب المدرسة فقط.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${window.location.origin}?mode=games`;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(shareUrl).then(() => {
                        setCopiedPublicLink(true);
                        setTimeout(() => setCopiedPublicLink(false), 2500);
                      }).catch(() => {
                        showInfoModal("رابط المسابقات العامة", `انسخ هذا الرابط لمشاركته مع الجميع:\n${shareUrl}`);
                      });
                    } else {
                      showInfoModal("رابط المسابقات العامة", `انسخ هذا الرابط لمشاركته مع الجميع:\n${shareUrl}`);
                    }
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-2 shrink-0 transition cursor-pointer"
                >
                  {copiedPublicLink ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-700">تم نسخ رابط المسابقات العامة</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-600" />
                      <span>نسخ رابط المسابقات العامة</span>
                    </>
                  )}
                </button>
              </div>

              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!challengeTitle.trim()) {
                    showInfoModal("حقل مطلوب", "يرجى كتابة اسم التحدي أولاً.");
                    return;
                  }
                  
                  // Validate questions
                  const isValid = challengeQuestions.every(q => q.question.trim() && q.options.every(o => o.trim()));
                  if (!isValid) {
                    showInfoModal("أسئلة غير مكتملة", "يرجى ملء جميع نصوص الأسئلة والخيارات الأربعة لكل سؤال.");
                    return;
                  }

                  const newChallenge: CustomChallenge = {
                    id: `custom-${Date.now()}`,
                    title: challengeTitle.trim(),
                    description: challengeDesc.trim() || "تحدي علمي مخصص من إدارة المدرسة لاختبار المهارات والسرعة.",
                    pointsPerQuestion: challengePoints,
                    timePerQuestion: challengeTime,
                    questionsCount: challengeQuestionCount,
                    iconType: challengeIcon,
                    badgeText: challengeBadge.trim() || `${challengeQuestionCount} أسئلة متدرجة الصعوبة`,
                    allowMultipleAttempts: challengeAllowMultiple,
                    visibility: challengeVisibility,
                    colorTheme: challengeTheme,
                    questions: challengeQuestions.slice(0, challengeQuestionCount),
                    createdAt: new Date().toISOString().split("T")[0]
                  };

                  if (onAddCustomChallenge) {
                    onAddCustomChallenge(newChallenge);
                  }

                  // Reset form
                  setChallengeTitle("");
                  setChallengeDesc("");
                  showInfoModal(
                    "تم نشر المسابقة",
                    challengeVisibility === "public"
                      ? "تم نشر المسابقة العامة بنجاح وستظهر لطلاب المدرسة والزوار من خارج المدرسة."
                      : "تم نشر المسابقة بنجاح لطلاب المدرسة المسجلين فقط."
                  );
                }}
                className="space-y-6"
              >
                {/* Basic Meta Settings */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-slate-600 mb-1.5">اسم التحدي (عنوان اللعبة):</label>
                    <input
                      type="text"
                      value={challengeTitle}
                      onChange={(e) => setChallengeTitle(e.target.value)}
                      placeholder="مثال: تحدي عباقرة الرياضيات والذكاء"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1.5">وصف التحدي المكتوب:</label>
                    <input
                      type="text"
                      value={challengeDesc}
                      onChange={(e) => setChallengeDesc(e.target.value)}
                      placeholder="مثال: اختبر معلوماتك الرياضية وحل المعادلات السريعة تحت ضغط الوقت."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                {/* Constraints Grid (Points 5-20, Questions 5-15, Time 12s, Icon, Play rules) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-bold bg-slate-50 p-4 rounded-2xl border border-slate-150">
                  {/* Points per question: 5 to 20 */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">
                      النقاط لكل سؤال: <span className="text-blue-600 font-black">+{challengePoints} نقطة</span>
                    </label>
                    <input
                      type="range"
                      min="5"
                      max="20"
                      step="1"
                      value={challengePoints}
                      onChange={(e) => setChallengePoints(Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                      <span>5 نقاط</span>
                      <span>20 نقطة</span>
                    </div>
                  </div>

                  {/* Question Count: 5 to 15 */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">
                      عدد الأسئلة: <span className="text-blue-600 font-black">{challengeQuestionCount} أسئلة</span>
                    </label>
                    <input
                      type="range"
                      min="5"
                      max="15"
                      step="1"
                      value={challengeQuestionCount}
                      onChange={(e) => {
                        const newCount = Number(e.target.value);
                        setChallengeQuestionCount(newCount);
                        setChallengeQuestions(prev => {
                          if (newCount > prev.length) {
                            return [...prev, ...createEmptyQuestions(newCount - prev.length)];
                          }
                          return prev;
                        });
                      }}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                      <span>5 أسئلة</span>
                      <span>15 سؤالاً</span>
                    </div>
                  </div>

                  {/* Time: Fixed 12s default */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">الوقت لكل سؤال:</label>
                    <div className="bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs text-slate-700 flex items-center justify-between">
                      <span>⏱️ 12 ثانية لكل سؤال</span>
                      <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded text-slate-500">موصى به</span>
                    </div>
                  </div>

                  {/* Single vs Multiple Plays */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">صلاحية تكرار اللعب:</label>
                    <select
                      value={challengeAllowMultiple ? "multiple" : "once"}
                      onChange={(e) => setChallengeAllowMultiple(e.target.value === "multiple")}
                      className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100 font-bold"
                    >
                      <option value="multiple">متاح للعب عدة مرات</option>
                      <option value="once">لمرة واحدة فقط لكل مشارك</option>
                    </select>
                  </div>
                </div>

                {/* Challenge Visibility Selector: Public vs School-Only */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2.5 text-xs font-bold">
                  <label className="block text-slate-700 font-black">جمهور المسابقة (الخصوصية):</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setChallengeVisibility("public")}
                      className={`p-3.5 rounded-xl border text-right transition flex items-start gap-3 cursor-pointer ${
                        challengeVisibility === "public"
                          ? "bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-100"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Globe className={`w-5 h-5 mt-0.5 shrink-0 ${challengeVisibility === "public" ? "text-emerald-600" : "text-slate-400"}`} />
                      <div>
                        <p className="font-black text-xs">عامة للجميع (المدرسة والزوار)</p>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                          يمكن لأي شخص الدخول مباشرة من الصفحة الرئيسية وتسجيل اسمه والمنافسة مع طلاب المدرسة.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setChallengeVisibility("school_only")}
                      className={`p-3.5 rounded-xl border text-right transition flex items-start gap-3 cursor-pointer ${
                        challengeVisibility === "school_only"
                          ? "bg-indigo-50 border-indigo-500 text-indigo-950 ring-2 ring-indigo-100"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <School className={`w-5 h-5 mt-0.5 shrink-0 ${challengeVisibility === "school_only" ? "text-indigo-600" : "text-slate-400"}`} />
                      <div>
                        <p className="font-black text-xs">خاصة بطلاب المدرسة فقط</p>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                          مخفية عن الزوار وتظهر فقط للطلاب المسجلين بعد تسجيل الدخول بحسابهم المدرسي.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Icon Selection & Theme & Badge Phrasing */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-bold">
                  {/* Icon Selector */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">أيقونة التحدي:</label>
                    <div className="grid grid-cols-5 gap-2">
                      {[
                        { id: "brain", label: "عقل", icon: Brain },
                        { id: "code", label: "برمجة", icon: Code },
                        { id: "science", label: "علوم", icon: Atom },
                        { id: "math", label: "رياضيات", icon: Calculator },
                        { id: "trophy", label: "كأس", icon: Trophy }
                      ].map((item) => {
                        const Icon = item.icon;
                        const isSelected = challengeIcon === item.id;
                        return (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => setChallengeIcon(item.id as any)}
                            className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${
                              isSelected 
                                ? "bg-blue-50 border-blue-500 text-blue-700 ring-2 ring-blue-100" 
                                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                            <span className="text-[9px]">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Color Theme */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">لون البطاقة والتحدي:</label>
                    <div className="grid grid-cols-5 gap-2">
                      {[
                        { id: "amber", label: "ذهبي", bg: "bg-amber-500" },
                        { id: "blue", label: "أزرق", bg: "bg-blue-600" },
                        { id: "emerald", label: "أخضر", bg: "bg-emerald-600" },
                        { id: "purple", label: "بنفسجي", bg: "bg-purple-600" },
                        { id: "rose", label: "وردي", bg: "bg-rose-600" }
                      ].map((theme) => (
                        <button
                          type="button"
                          key={theme.id}
                          onClick={() => setChallengeTheme(theme.id as any)}
                          className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition ${
                            challengeTheme === theme.id 
                              ? "bg-slate-100 border-slate-800 ring-2 ring-slate-200" 
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className={`w-4 h-4 rounded-full ${theme.bg}`}></div>
                          <span className="text-[9px] text-slate-700">{theme.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Badge Text */}
                  <div>
                    <label className="block text-slate-600 mb-1.5">جملة الواجهة والشارة:</label>
                    <input
                      type="text"
                      value={challengeBadge}
                      onChange={(e) => setChallengeBadge(e.target.value)}
                      placeholder="مثال: 🧠 5 أسئلة متدرجة الصعوبة"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-blue-100 mb-1.5"
                    />
                    {/* Quick Presets */}
                    <div className="flex flex-wrap gap-1">
                      {[
                        "🧠 5 أسئلة متدرجة الصعوبة",
                        "💻 للمبتدئين والمحترفين",
                        "🧪 حقائق وتجارب تفاعلية",
                        "🔥 تحدي السرعة والذكاء"
                      ].map((preset, idx) => (
                        <button
                          type="button"
                          key={idx}
                          onClick={() => setChallengeBadge(preset)}
                          className="text-[9px] bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-0.5 rounded-md"
                        >
                          {preset.split(" ")[0]} {preset.split(" ")[1]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Questions Builder Section */}
                <div className="border-t border-slate-150 pt-5">
                  <h4 className="text-xs font-black text-slate-800 mb-3 flex items-center gap-1.5">
                    <span>📝 كتابة أسئلة التحدي والخيارات (عدد: {challengeQuestionCount} أسئلة):</span>
                  </h4>

                  <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                    {challengeQuestions.slice(0, challengeQuestionCount).map((q, qIdx) => (
                      <div key={qIdx} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-black text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                            السؤال رقم {qIdx + 1}
                          </span>
                          <span className="text-[10px] text-slate-400">حدد الإجابة الصحيحة بالضغط على الدائرة</span>
                        </div>

                        <div>
                          <input
                            type="text"
                            value={q.question}
                            onChange={(e) => {
                              const updated = [...challengeQuestions];
                              updated[qIdx].question = e.target.value;
                              setChallengeQuestions(updated);
                            }}
                            placeholder={`اكتب نص السؤال رقم ${qIdx + 1}...`}
                            className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-100"
                            required
                          />
                        </div>

                        {/* 4 Choices Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-2 bg-white p-1.5 px-2.5 rounded-xl border border-slate-200">
                              <input
                                type="radio"
                                name={`correct-${qIdx}`}
                                checked={q.correctIndex === optIdx}
                                onChange={() => {
                                  const updated = [...challengeQuestions];
                                  updated[qIdx].correctIndex = optIdx;
                                  setChallengeQuestions(updated);
                                }}
                                className="accent-emerald-600 cursor-pointer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const updated = [...challengeQuestions];
                                  updated[qIdx].options[optIdx] = e.target.value;
                                  setChallengeQuestions(updated);
                                }}
                                placeholder={`الخيار ${optIdx + 1}`}
                                className="w-full bg-transparent text-xs font-bold outline-none"
                                required
                              />
                            </div>
                          ))}
                        </div>

                        {/* Explanation */}
                        <div>
                          <input
                            type="text"
                            value={q.explanation}
                            onChange={(e) => {
                              const updated = [...challengeQuestions];
                              updated[qIdx].explanation = e.target.value;
                              setChallengeQuestions(updated);
                            }}
                            placeholder="الشرح والتوضيح العلمي الذي يظهر للطالب بعد الإجابة..."
                            className="w-full bg-white border border-slate-200 rounded-xl py-1.5 px-3 text-[11px] outline-none text-slate-600"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-3.5 rounded-2xl transition shadow-md flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>
                    {challengeVisibility === "public"
                      ? "نشر المسابقة للجميع (المدرسة والزوار)"
                      : "نشر المسابقة لطلاب المدرسة فقط"}
                  </span>
                </button>
              </form>
            </div>

            {/* List of Published Custom Challenges */}
            {customChallenges.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-800 mb-3">التحديات والمسابقات المخصصة المنشورة حالياً</h3>
                <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                  <table className="w-full text-center border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="p-2.5 text-right">اسم المسابقة</th>
                        <th className="p-2.5">الخصوصية</th>
                        <th className="p-2.5">النقاط / سؤال</th>
                        <th className="p-2.5">الأسئلة</th>
                        <th className="p-2.5">نوع اللعب</th>
                        <th className="p-2.5">تاريخ النشر</th>
                        <th className="p-2.5">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="font-bold text-slate-800">
                      {customChallenges.map((ch) => {
                        const isPub = ch.visibility === "public";
                        return (
                          <tr key={ch.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                            <td className="p-2.5 text-right text-slate-900">{ch.title}</td>
                            <td className="p-2.5">
                              {isPub ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700">
                                  <Globe className="w-3.5 h-3.5" />
                                  <span>عامة للجميع</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-700">
                                  <School className="w-3.5 h-3.5" />
                                  <span>خاصة بالمدرسة</span>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-amber-600 font-mono tabular-nums">+{ch.pointsPerQuestion}</td>
                            <td className="p-2.5 text-slate-600 font-mono tabular-nums">{ch.questionsCount || ch.questions.length}</td>
                            <td className="p-2.5">
                              {ch.allowMultipleAttempts ? (
                                <span className="text-[10px] text-blue-700">متعدد</span>
                              ) : (
                                <span className="text-[10px] text-amber-800">مرة واحدة</span>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-400 text-[10px] font-mono tabular-nums">{ch.createdAt}</td>
                            <td className="p-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  showConfirmModal(
                                    "تأكيد حذف المسابقة",
                                    `هل أنت متأكد من حذف (${ch.title}) نهائياً؟`,
                                    () => {
                                      if (onDeleteCustomChallenge) onDeleteCustomChallenge(ch.id);
                                    }
                                  );
                                }}
                                className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Unified Competition Results Table (School Students + External Guests) */}
            {(() => {
              const titleMap = new Map<string, string>();
              customChallenges.forEach((c) => titleMap.set(c.id, c.title));

              const dedupMap = new Map<string, GamePlayRecord & { _isPublicDoc?: boolean }>();
              publicGameRecords.forEach((r) => {
                const key = r.id.startsWith("pub-") ? r.id.slice(4) : r.id;
                dedupMap.set(key, { ...r, _isPublicDoc: true });
              });
              gamePlayRecords.forEach((r) => {
                if (!dedupMap.has(r.id)) {
                  dedupMap.set(r.id, { ...r, playerType: r.playerType || "school", _isPublicDoc: false });
                }
              });

              const allResults = Array.from(dedupMap.values())
                .filter((r) => {
                  if (resultsChallengeFilter !== "all" && r.gameId !== resultsChallengeFilter) {
                    return false;
                  }
                  const pType = r.playerType === "guest" ? "guest" : "school";
                  if (resultsTypeFilter !== "all" && pType !== resultsTypeFilter) {
                    return false;
                  }
                  return true;
                })
                .sort((a, b) => b.score - a.score || (b.date || "").localeCompare(a.date || ""));

              const schoolCount = allResults.filter((r) => r.playerType !== "guest").length;
              const guestCount = allResults.filter((r) => r.playerType === "guest").length;

              return (
                <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-500" />
                        <span>نتائج المشاركين في المسابقات (طلاب المدرسة والزوار)</span>
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        الإجمالي: <span className="font-black text-slate-800">{allResults.length}</span> مشاركة
                        {" · "}طلاب المدرسة: <span className="font-black text-blue-700">{schoolCount}</span>
                        {" · "}الزوار: <span className="font-black text-amber-700">{guestCount}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={resultsChallengeFilter}
                        onChange={(e) => setResultsChallengeFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 outline-none"
                      >
                        <option value="all">جميع المسابقات</option>
                        {customChallenges.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>

                      <div className="inline-flex bg-slate-100 rounded-xl p-0.5">
                        {(
                          [
                            { id: "all", label: "الكل" },
                            { id: "school", label: "المدرسة" },
                            { id: "guest", label: "الزوار" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setResultsTypeFilter(opt.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              resultsTypeFilter === opt.id
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {allResults.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            exportToArabicCsv(
                              `competition-results-${new Date().toISOString().split("T")[0]}.csv`,
                              ["الترتيب", "اسم المشارك", "الصفة", "ملاحظة / الصف", "المسابقة", "النقاط", "الإجابات الصحيحة", "التاريخ"],
                              allResults.map((r, i) => [
                                i + 1,
                                r.studentName,
                                r.playerType === "guest" ? "زائر عام (من خارج المدرسة)" : "طالب بالمدرسة",
                                r.playerNote || "-",
                                titleMap.get(r.gameId) || r.gameId,
                                r.score,
                                r.totalQuestions ? `${r.correctCount ?? 0}/${r.totalQuestions}` : "-",
                                r.date,
                              ])
                            );
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تصدير CSV</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {allResults.length === 0 ? (
                    <div className="py-10 text-center text-slate-400 text-xs">
                      لا توجد نتائج مسجلة تطابق الفلتر الحالي بعد.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-150 rounded-2xl">
                      <table className="w-full text-center border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                            <th className="p-2.5">#</th>
                            <th className="p-2.5 text-right">اسم المشارك</th>
                            <th className="p-2.5">الانتماء</th>
                            <th className="p-2.5 text-right">المسابقة</th>
                            <th className="p-2.5">الدرجة</th>
                            <th className="p-2.5">الدقة</th>
                            <th className="p-2.5">التاريخ</th>
                            <th className="p-2.5">إدارة</th>
                          </tr>
                        </thead>
                        <tbody className="font-bold text-slate-800">
                          {allResults.slice(0, 100).map((rec, idx) => {
                            const isSchool = rec.playerType !== "guest";
                            return (
                              <tr key={rec.id} className="border-b border-slate-100 hover:bg-slate-50/60">
                                <td className="p-2.5 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                                <td className="p-2.5 text-right">
                                  <span className="text-slate-900 block">{rec.studentName}</span>
                                  {rec.playerNote && (
                                    <span className="text-[10px] text-slate-400 font-medium">{rec.playerNote}</span>
                                  )}
                                </td>
                                <td className="p-2.5">
                                  {isSchool ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-blue-700">
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      <span>طالب بالمدرسة</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-700">
                                      <Globe className="w-3.5 h-3.5" />
                                      <span>زائر عام</span>
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5 text-right text-slate-700">
                                  {titleMap.get(rec.gameId) || rec.gameId}
                                </td>
                                <td className="p-2.5 font-black text-blue-700 font-mono tabular-nums">
                                  +{rec.score}
                                </td>
                                <td className="p-2.5 text-slate-600 font-mono tabular-nums">
                                  {rec.totalQuestions ? `${rec.correctCount ?? 0}/${rec.totalQuestions}` : "-"}
                                </td>
                                <td className="p-2.5 text-slate-400 text-[10px] font-mono tabular-nums">
                                  {rec.date}
                                </td>
                                <td className="p-2.5">
                                  {rec._isPublicDoc && onDeletePublicGameRecord ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        showConfirmModal(
                                          "حذف نتيجة مشارك",
                                          `هل تريد حذف نتيجة (${rec.studentName}) من لوحة المسابقات العامة؟`,
                                          () => onDeletePublicGameRecord(rec.id)
                                        )
                                      }
                                      className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                                      title="حذف النتيجة"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}

          </div>
        )}

      </main>

      {/* Monthly Reset & Crown Champion Modal */}
      {showResetChampionModal && (
        <div 
          onClick={() => setShowResetChampionModal(false)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 md:p-8 max-w-lg w-full border border-slate-200 shadow-2xl text-right animate-scale-up"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-5">
              <div className="flex items-center gap-2">
                <Crown className="w-6 h-6 text-amber-500" />
                <h3 className="text-base font-black text-slate-800">تتويج بطل الشهر وتصفير النقاط</h3>
              </div>
              <button 
                onClick={() => setShowResetChampionModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕ إغلاق
              </button>
            </div>

            <div className="space-y-4 text-xs font-bold text-slate-700">
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 space-y-2">
                <p className="font-black text-sm">⚠️ إجراء نهاية الدورة الشهرية:</p>
                <p className="text-[11px] leading-relaxed">
                  سيتم تتويج الطالب صاحب أعلى رصيد نقاط في لوحة الشرف التاريخية للمدرسة كـ <strong>"بطل الشهر"</strong>، ثم تصفير نقاط جميع الطلاب لبدء سباق شهري جديد متكافئ.
                </p>
              </div>

              <div>
                <label className="block text-slate-600 mb-1.5">اسم الشهر أو الدورة للتتويج والأرشفة:</label>
                <input
                  type="text"
                  value={targetMonthName}
                  onChange={(e) => setTargetMonthName(e.target.value)}
                  placeholder="مثال: أغسطس 2026"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs outline-none focus:ring-2 focus:ring-amber-200 font-bold"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowResetChampionModal(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-600 py-2.5 px-4 rounded-xl transition"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!targetMonthName.trim()) {
                      showInfoModal("حقل مطلوب", "يرجى كتابة اسم الشهر أو الدورة للتتويج.");
                      return;
                    }
                    if (onResetMonthlyPoints) {
                      onResetMonthlyPoints(targetMonthName.trim());
                    }
                    setShowResetChampionModal(false);
                  }}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 px-5 rounded-xl transition shadow-md flex items-center gap-1.5"
                >
                  <Crown className="w-4 h-4 text-slate-950" />
                  <span>تأكيد التتويج وتصفير النقاط 👑</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Edit Student Modal Popup Overlay */}
      {editingStudent && (
        <EditStudentModal
          student={editingStudent}
          classesList={classesList}
          onSave={(id, updated) => {
            onEditStudent(id, updated);
            setEditingStudent(null);
          }}
          onClose={() => setEditingStudent(null)}
        />
      )}

      <ConfirmModal
        state={modalState}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

interface EditStudentModalProps {
  student: Student;
  classesList: ClassEntity[];
  onSave: (id: string, updated: any) => void;
  onClose: () => void;
}

function EditStudentModal({
  student,
  classesList,
  onSave,
  onClose
}: EditStudentModalProps) {
  const [name, setName] = useState(student.name);
  const [nickname, setNickname] = useState(student.nickname || "");
  const [email, setEmail] = useState(student.email);
  const [password, setPassword] = useState(student.password || "123");
  const [gender, setGender] = useState<"male" | "female">(student.gender || "male");
  const [birthDate, setBirthDate] = useState(student.birthDate || "");
  const [phoneNumber, setPhoneNumber] = useState(student.phoneNumber || "");
  const [region, setRegion] = useState(student.region || "");
  const [alley, setAlley] = useState(student.alley || "");
  const [street, setStreet] = useState(student.street || "");
  const [houseNumber, setHouseNumber] = useState(student.houseNumber || "");
  const [gradeLevel, setGradeLevel] = useState(student.gradeLevel);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(student.id, {
      name,
      nickname,
      email,
      password,
      gender,
      birthDate,
      phoneNumber,
      region,
      alley,
      street,
      houseNumber,
      gradeLevel
    });
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto text-right"
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl relative"
      >
        <button 
          onClick={onClose}
          className="absolute top-4 left-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>

        <h3 className="text-lg font-black text-slate-900 mb-2">✏️ تعديل بيانات وملف الطالب الأكاديمي</h3>
        <p className="text-xs text-slate-400 mb-5">قم بتحديث وتصحيح حقول السكن والصف الدراسي والبيانات المعتمدة للطالب</p>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-bold text-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-500 mb-1">اسم الطالب المعتمد:</label>
              <input 
                type="text" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
                required 
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">اللقب / الشهرة:</label>
              <input 
                type="text" 
                value={nickname} 
                onChange={(e) => setNickname(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">الصف الأكاديمي المقيد به:</label>
              <select 
                value={gradeLevel} 
                onChange={(e) => setGradeLevel(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
                required
              >
                {classesList.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.gender === "boys" ? "بنين" : "بنات"})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">البريد الإلكتروني المعتمد (حساب Gmail للدخول بـ Google):</label>
              <input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="student@gmail.com"
                dir="ltr"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100 font-mono" 
                required 
              />
              {isNonGooglePlaceholderEmail(email) && (
                <p className="text-[10px] text-amber-700 font-bold mt-1">
                  ملاحظة: استبدل هذا البريد بحساب Gmail الحقيقي للطالب ليتمكن من تسجيل الدخول عبر Google.
                </p>
              )}
            </div>
            <div>
              <label className="block text-slate-500 mb-1">رمز المرور (Password):</label>
              <input 
                type="text" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">الجنس:</label>
              <select 
                value={gender} 
                onChange={(e) => setGender(e.target.value as any)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">تاريخ الميلاد:</label>
              <input 
                type="date" 
                value={birthDate} 
                onChange={(e) => setBirthDate(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">رقم الهاتف للاتصال:</label>
              <input 
                type="text" 
                value={phoneNumber} 
                onChange={(e) => setPhoneNumber(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-100" 
              />
            </div>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-150 space-y-3 text-right">
            <h4 className="text-[11px] font-black text-slate-600">📍 تفاصيل وبطاقة السكن والعنوان:</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-bold">
              <div>
                <label className="block text-slate-500 mb-1">المحافظة / المحلة:</label>
                <input type="text" value={region} onChange={(e) => setRegion(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-100" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">الزقاق:</label>
                <input type="text" value={alley} onChange={(e) => setAlley(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-100" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">الشارع:</label>
                <input type="text" value={street} onChange={(e) => setStreet(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-100" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">الدار:</label>
                <input type="text" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-100" />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button 
              type="button" 
              onClick={onClose} 
              className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2.5 px-5 rounded-xl transition"
            >
              إلغاء التعديل
            </button>
            <button 
              type="submit" 
              className="bg-blue-600 hover:bg-blue-500 text-white font-black py-2.5 px-6 rounded-xl transition shadow-md"
            >
              تحديث وحفظ التغييرات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
