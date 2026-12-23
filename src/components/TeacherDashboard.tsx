/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  Users,
  Star,
  PlusCircle,
  Check,
  Trash2,
  LogOut,
  ClipboardList,
  CheckCircle2,
  Menu,
  X,
  Info,
} from "lucide-react";
import {
  Teacher,
  Student,
  ClassSession,
  Assignment,
  Announcement,
  AttendanceRecord,
  GradeRecord,
  SchoolSettings,
  ClassEntity,
  SubjectEntity,
} from "../types";
import ConfirmModal, { ConfirmModalState } from "./ConfirmModal";
import { DEFAULT_STUDENT_AVATAR, DEFAULT_TEACHER_AVATAR, sanitizeImageUrl } from "../utils/validation";

interface TeacherDashboardProps {
  teacher: Teacher;
  students: Student[];
  classes: ClassSession[];
  assignments: Assignment[];
  announcements: Announcement[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  settings: SchoolSettings;
  classesList: ClassEntity[];
  subjectsList: SubjectEntity[];
  onAddAssignment: (assignment: any) => void;
  onAddAnnouncement: (announcement: any) => void;
  onSaveGrade: (grade: {
    studentId: string;
    subjectId: string;
    examType: "daily" | "monthly" | "final" | "course_work";
    score: number;
  }) => void;
  onDeleteGrade: (id: string) => void;
  onSaveAttendance: (att: {
    studentId: string;
    classId?: string;
    subjectId: string;
    date: string;
    status: "present" | "late" | "absent";
    teacherName: string;
  }) => void;
  onSaveBulkAttendance?: (
    records: {
      studentId: string;
      classId?: string;
      subjectId: string;
      date: string;
      status: "present" | "late" | "absent";
      teacherName: string;
    }[]
  ) => void;
  onLogout?: () => void;
}

export default function TeacherDashboard({
  teacher,
  students,
  assignments,
  announcements,
  attendance,
  grades,
  settings,
  classesList,
  subjectsList,
  onAddAssignment,
  onAddAnnouncement,
  onSaveGrade,
  onDeleteGrade,
  onSaveAttendance,
  onSaveBulkAttendance,
  onLogout,
}: TeacherDashboardProps) {
  const [activeTab, setActiveTab] = useState<"attendance" | "grades" | "assignments" | "announcements">("attendance");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Confirm modal state (replaces window.confirm)
  const [modalState, setModalState] = useState<ConfirmModalState>({
    open: false,
    title: "",
    message: "",
  });

  // State for attendance submission
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split("T")[0]);
  const [attendanceStatus, setAttendanceStatus] = useState<Record<string, "present" | "late" | "absent">>({});
  const [hasExistingForDate, setHasExistingForDate] = useState(false);
  const [attendanceSuccess, setAttendanceSuccess] = useState<string | null>(null);

  // State for grade scoring
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [examType, setExamType] = useState<"daily" | "monthly" | "final" | "course_work">("daily");
  const [gradeScore, setGradeScore] = useState<number | "">("");
  const [gradeSuccess, setGradeSuccess] = useState<string | null>(null);

  // State for assignment creation
  const [assignTitle, setAssignTitle] = useState("");
  const [assignDueDate, setAssignDueDate] = useState("");
  const [assignColor, setAssignColor] = useState<"red" | "yellow" | "blue">("blue");

  // State for announcement creation
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");

  // Filter subjects assigned to this teacher
  const finalTeacherSubjects = useMemo(() => {
    const matched = subjectsList.filter((sub) => {
      if (teacher.subjectsList && teacher.subjectsList.length > 0) {
        return teacher.subjectsList.includes(sub.id);
      }
      return (
        sub.name.toLowerCase().includes(teacher.subject.toLowerCase()) ||
        teacher.subject.toLowerCase().includes(sub.name.toLowerCase())
      );
    });
    return matched.length > 0 ? matched : subjectsList;
  }, [subjectsList, teacher.subjectsList, teacher.subject]);

  // Selected Subject ID State
  const [selectedSubjectId, setSelectedSubjectIdState] = useState<string>(() => {
    return finalTeacherSubjects[0]?.id || "math";
  });

  // Keep selectedSubjectId valid when subjectsList loads asynchronously
  useEffect(() => {
    if (
      finalTeacherSubjects.length > 0 &&
      !finalTeacherSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectIdState(finalTeacherSubjects[0].id);
    }
  }, [finalTeacherSubjects, selectedSubjectId]);

  const activeSubject = subjectsList.find((s) => s.id === selectedSubjectId);
  const activeClass = activeSubject ? classesList.find((c) => c.id === activeSubject.classId) : null;

  // Filter students based on current active class (sorted alphabetically for clean roster order)
  const filteredStudents = useMemo(() => {
    return students
      .filter((student) => student.gradeLevel === activeClass?.id)
      .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [students, activeClass?.id]);

  const currentSubjectId = selectedSubjectId;

  // Structural Bug Fix: Preload existing saved attendance whenever date or subject changes
  useEffect(() => {
    const existingForSelection = attendance.filter(
      (a) => a.subjectId === currentSubjectId && a.date === attendanceDate
    );
    const nextMap: Record<string, "present" | "late" | "absent"> = {};
    filteredStudents.forEach((student) => {
      const saved = existingForSelection.find((a) => a.studentId === student.id);
      nextMap[student.id] = saved ? saved.status : "present";
    });
    setAttendanceStatus(nextMap);
    setHasExistingForDate(existingForSelection.length > 0);
  }, [attendanceDate, currentSubjectId, attendance, filteredStudents]);

  const handleAttendanceChange = (studentId: string, status: "present" | "late" | "absent") => {
    setAttendanceStatus((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const handleSaveAllAttendance = () => {
    if (filteredStudents.length === 0) return;

    const recordsToSave = filteredStudents.map((student) => ({
      studentId: student.id,
      classId: activeClass?.id || student.gradeLevel,
      subjectId: currentSubjectId,
      date: attendanceDate,
      status: attendanceStatus[student.id] || "present",
      teacherName: teacher.name,
    }));

    if (onSaveBulkAttendance) {
      onSaveBulkAttendance(recordsToSave);
    } else {
      recordsToSave.forEach((rec) => onSaveAttendance(rec));
    }

    setAttendanceSuccess(
      `تم حفظ ورفع كشف الحضور لعدد (${recordsToSave.length}) طالب بنجاح — ووصل فوراً إلى سجل المدير والطلاب!`
    );
    setTimeout(() => setAttendanceSuccess(null), 4500);
  };

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || gradeScore === "") return;

    const maxScore = examType === "final" || examType === "course_work" ? 100 : 50;
    const boundedScore = Math.max(0, Math.min(maxScore, Number(gradeScore)));

    onSaveGrade({
      studentId: selectedStudentId,
      subjectId: currentSubjectId,
      examType,
      score: boundedScore,
    });

    setGradeSuccess(
      `تم تسجيل وتحديث درجة الامتحان (${
        examType === "daily"
          ? "يومي"
          : examType === "monthly"
          ? "شهري"
          : examType === "course_work"
          ? "مجموع السعي"
          : "نهائي"
      }) بنجاح!`
    );
    setGradeScore("");
    setTimeout(() => setGradeSuccess(null), 4000);
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTitle.trim()) return;

    onAddAssignment({
      title: assignTitle.trim(),
      subject: activeSubject?.name || teacher.subject,
      subjectId: currentSubjectId,
      dueDate: assignDueDate.trim() || "قريباً",
      colorType: assignColor,
    });

    setAssignTitle("");
    setAssignDueDate("");
  };

  const handleAnnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    onAddAnnouncement({
      title: annTitle.trim(),
      content: annContent.trim(),
      sender: teacher.name,
      classId: activeClass?.id,
      subjectId: currentSubjectId,
    });

    setAnnTitle("");
    setAnnContent("");
  };

  const askDeleteGrade = (gradeId: string, label: string) => {
    setModalState({
      open: true,
      title: "تأكيد حذف الدرجة",
      message: `هل أنت متأكد من حذف درجة (${label}) نهائياً؟`,
      confirmLabel: "نعم، حذف",
      variant: "danger",
      onConfirm: () => onDeleteGrade(gradeId),
    });
  };

  const getAbsenceCount = (studentId: string) => {
    return attendance.filter(
      (a) => a.studentId === studentId && a.subjectId === currentSubjectId && a.status === "absent"
    ).length;
  };

  const getAbsencePercent = (studentId: string) => {
    const studentAtts = attendance.filter(
      (a) => a.studentId === studentId && a.subjectId === currentSubjectId
    );
    if (studentAtts.length === 0) return 0;
    return Math.round(
      (studentAtts.filter((a) => a.status === "absent").length / studentAtts.length) * 100
    );
  };

  const safeTeacherAvatar = sanitizeImageUrl(teacher.avatar, DEFAULT_TEACHER_AVATAR);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row text-right" id="teacher-portal-root">
      <ConfirmModal state={modalState} onClose={() => setModalState((prev) => ({ ...prev, open: false }))} />

      {/* Mobile Top Header */}
      <div className="md:hidden bg-white border-b border-slate-200 p-4 flex justify-between items-center z-30 w-full shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full border border-slate-200 overflow-hidden">
            <img src={safeTeacherAvatar} alt={teacher.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-800">{teacher.name}</h2>
            <p className="text-[10px] text-slate-400">{teacher.subject}</p>
          </div>
        </div>
        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="p-2 text-slate-600 hover:text-slate-900 rounded-lg"
        >
          {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 right-0 w-64 bg-white border-l border-slate-200 p-6 flex flex-col justify-between z-40 transition-transform duration-300 md:relative md:translate-x-0 shrink-0 ${
          isMobileMenuOpen ? "translate-x-0" : "translate-x-full md:translate-x-0"
        }`}
      >
        <div>
          <div className="mb-8">
            <h1 className="text-xl font-black text-indigo-800">{settings.school_name_ar.split(" ")[0]}</h1>
            <p className="text-[10px] text-slate-400 mt-0.5">البوابة الموحدة للمعلم</p>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 shrink-0">
              <img src={safeTeacherAvatar} alt={teacher.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <div className="overflow-hidden">
              <h2 className="text-xs font-extrabold text-slate-800 truncate">{teacher.name}</h2>
              <p className="text-[9px] text-blue-600 font-bold mt-0.5 truncate">{teacher.subject}</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            <button
              onClick={() => { setActiveTab("attendance"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "attendance" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>أخذ الحضور والغيابات (بولونيا)</span>
            </button>

            <button
              onClick={() => { setActiveTab("grades"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "grades" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Star className="w-4 h-4" />
              <span>رصد الدرجات وكشوف الطلاب</span>
            </button>

            <button
              onClick={() => { setActiveTab("assignments"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "assignments" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>نشر الواجبات والمهام</span>
            </button>

            <button
              onClick={() => { setActiveTab("announcements"); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition ${
                activeTab === "announcements" ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>إرسال إعلانات الصف</span>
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

      {/* Main Content */}
      <main className="flex-grow p-4 md:p-8 overflow-y-auto max-w-5xl mx-auto w-full">
        <div className="bg-slate-900 rounded-3xl p-6 text-white mb-6 border border-slate-800">
          <p className="text-[10px] text-indigo-300 font-bold mb-1">مسار التدريس واللجان الامتحانية</p>
          <h2 className="text-xl md:text-2xl font-black mb-1">لوحة التقييم ورصد الحضور للمعلم</h2>
          <p className="text-xs text-slate-300">
            أهلاً بك {teacher.name}. يتم إرسال كشوف الحضور والغياب فور حفظها بترتيب كامل إلى لوحة المدير والطلبة.
          </p>
        </div>

        {/* Active Subject Selector */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="text-right">
            <h3 className="text-xs font-black text-slate-800">المادة والصف الدراسي النشط حالياً:</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              اختر المادة والصف لتحديث قائمة الطلاب وسجلات الحضور المحفوظة تلقائياً
            </p>
          </div>
          <div className="w-full sm:w-72">
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectIdState(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold text-indigo-900"
            >
              {finalTeacherSubjects.map((sub) => {
                const boundClass = classesList.find((c) => c.id === sub.classId);
                return (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} - {boundClass ? `${boundClass.name} (${boundClass.gender === "boys" ? "بنين" : "بنات"})` : "عام"}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Tab 1: Attendance */}
        {activeTab === "attendance" && (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">أخذ الحضور والغياب اليومي للفصل</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeSubject?.name || "-"} · {activeClass?.name || "-"} · {filteredStudents.length} طالب
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">تاريخ الحضور:</span>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl py-1.5 px-3 text-xs font-mono tabular-nums outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                />
              </div>
            </div>

            {hasExistingForDate && (
              <div className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold p-3 rounded-2xl flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <span>تم تحميل الكشف المحفوظ مسبقاً لهذا التاريخ ({attendanceDate}). يمكنك تعديل أي حالة وإعادة الحفظ دون تكرار.</span>
              </div>
            )}

            {attendanceSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{attendanceSuccess}</span>
              </div>
            )}

            {filteredStudents.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                لا يوجد طلاب مسجلون في هذا الصف الدراسي حالياً.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="p-3 text-right">اسم الطالب</th>
                      <th className="p-3">الصف الدراسي</th>
                      <th className="p-3">غيابات المادة</th>
                      <th className="p-3">موقف بولونيا</th>
                      <th className="p-3">تحديد الحضور لهذا اليوم</th>
                    </tr>
                  </thead>
                  <tbody className="font-bold text-slate-800">
                    {filteredStudents.map((student) => {
                      const absCount = getAbsenceCount(student.id);
                      const absPercent = getAbsencePercent(student.id);
                      const status = attendanceStatus[student.id] || "present";

                      return (
                        <tr key={student.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                          <td className="p-3 text-right">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200 shrink-0">
                                <img
                                  src={sanitizeImageUrl(student.avatar, DEFAULT_STUDENT_AVATAR)}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div>
                                <span className="font-bold text-slate-800 block">{student.name}</span>
                                <span className="text-[10px] text-slate-400 block">{student.nickname || "-"}</span>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-slate-500">
                            {classesList.find((c) => c.id === student.gradeLevel)?.name || student.gradeLevel}
                          </td>
                          <td className="p-3 font-mono tabular-nums">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] ${
                                absPercent >= settings.alert_percent_3
                                  ? "bg-red-50 text-red-700"
                                  : absPercent >= settings.alert_percent_2
                                  ? "bg-orange-50 text-orange-700"
                                  : absPercent >= settings.alert_percent_1
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {absCount} ({absPercent}%)
                            </span>
                          </td>
                          <td className="p-3 text-[11px]">
                            {absPercent >= settings.alert_percent_3
                              ? "حرمان أكاديمي"
                              : absPercent >= settings.alert_percent_2
                              ? "إنذار ثان"
                              : absPercent >= settings.alert_percent_1
                              ? "إنذار أول"
                              : "سليم"}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAttendanceChange(student.id, "present")}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                                  status === "present"
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                حاضر
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAttendanceChange(student.id, "late")}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                                  status === "late"
                                    ? "bg-amber-500 text-white border-amber-500"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                متأخر
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAttendanceChange(student.id, "absent")}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                                  status === "absent"
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                غائب
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleSaveAllAttendance}
                disabled={filteredStudents.length === 0}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold py-3 px-6 rounded-2xl transition flex items-center gap-2 text-xs"
              >
                <Check className="w-4 h-4" />
                <span>حفظ ورفع كشف الحضور والغياب للمدير والطلاب</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Grades */}
        {activeTab === "grades" && (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-base font-bold text-slate-900">رصد وتسجيل درجات الامتحانات</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                رصد أو تحديث درجات اليومي والشهري (من 50) والسعي والنهائي (من 100) دون تكرار
              </p>
            </div>

            <form onSubmit={handleGradeSubmit} className="bg-slate-50 p-5 rounded-2xl border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">الطالب:</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold text-slate-700"
                  required
                >
                  <option value="">-- اختر طالب --</option>
                  {filteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.nickname || "-"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">نوع التقييم:</label>
                <select
                  value={examType}
                  onChange={(e) => setExamType(e.target.value as any)}
                  className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold text-slate-700"
                >
                  <option value="daily">امتحان يومي (أقصى 50)</option>
                  <option value="monthly">امتحان شهري (أقصى 50)</option>
                  <option value="course_work">مجموع السعي المباشر (أقصى 100)</option>
                  <option value="final">الامتحان النهائي (أقصى 100)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">الدرجة:</label>
                <input
                  type="number"
                  min="0"
                  max={examType === "final" || examType === "course_work" ? "100" : "50"}
                  value={gradeScore}
                  onChange={(e) => setGradeScore(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder={examType === "final" || examType === "course_work" ? "من 100" : "من 50"}
                  className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-mono tabular-nums outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                  required
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl text-xs transition"
                >
                  رصد وحفظ الدرجة
                </button>
              </div>
            </form>

            {gradeSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{gradeSuccess}</span>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-center border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <th className="p-3 text-right">اسم الطالب</th>
                    <th className="p-3">اليومي (50)</th>
                    <th className="p-3">الشهري (50)</th>
                    <th className="p-3">السعي المباشر (100)</th>
                    <th className="p-3">السعي الإجمالي</th>
                    <th className="p-3">النهائي (100)</th>
                    <th className="p-3">المعدل التراكمي</th>
                  </tr>
                </thead>
                <tbody className="font-bold text-slate-800">
                  {filteredStudents.map((student) => {
                    const dailyRecord = grades.find((g) => g.studentId === student.id && g.subjectId === currentSubjectId && g.examType === "daily");
                    const monthlyRecord = grades.find((g) => g.studentId === student.id && g.subjectId === currentSubjectId && g.examType === "monthly");
                    const directCourseWork = grades.find((g) => g.studentId === student.id && g.subjectId === currentSubjectId && g.examType === "course_work");
                    const finalRecord = grades.find((g) => g.studentId === student.id && g.subjectId === currentSubjectId && g.examType === "final");

                    let strive = 0;
                    let hasStrive = false;
                    if (directCourseWork !== undefined) {
                      strive = directCourseWork.score;
                      hasStrive = true;
                    } else if (dailyRecord !== undefined || monthlyRecord !== undefined) {
                      strive = (dailyRecord?.score || 0) + (monthlyRecord?.score || 0);
                      hasStrive = true;
                    }

                    const final = finalRecord?.score;
                    const hasFinal = final !== undefined;
                    const cumulative = hasFinal
                      ? hasStrive
                        ? Math.round(strive * 0.5 + final! * 0.5)
                        : final
                      : undefined;

                    return (
                      <tr key={student.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                        <td className="p-3 text-right text-slate-800">{student.name}</td>
                        <td className="p-3 font-mono tabular-nums">
                          {dailyRecord ? (
                            <div className="flex items-center justify-center gap-1">
                              <span>{dailyRecord.score}</span>
                              <button
                                type="button"
                                onClick={() => askDeleteGrade(dailyRecord.id, "اليومي")}
                                className="text-red-500 hover:text-red-700 p-0.5"
                                title="حذف الدرجة"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="p-3 font-mono tabular-nums">
                          {monthlyRecord ? (
                            <div className="flex items-center justify-center gap-1">
                              <span>{monthlyRecord.score}</span>
                              <button
                                type="button"
                                onClick={() => askDeleteGrade(monthlyRecord.id, "الشهري")}
                                className="text-red-500 hover:text-red-700 p-0.5"
                                title="حذف الدرجة"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="p-3 font-mono tabular-nums">
                          {directCourseWork ? (
                            <div className="flex items-center justify-center gap-1">
                              <span>{directCourseWork.score}</span>
                              <button
                                type="button"
                                onClick={() => askDeleteGrade(directCourseWork.id, "السعي المباشر")}
                                className="text-red-500 hover:text-red-700 p-0.5"
                                title="حذف الدرجة"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="p-3 bg-indigo-50/30 text-indigo-700 font-mono tabular-nums">
                          {hasStrive ? strive : "-"}
                        </td>
                        <td className="p-3 font-mono tabular-nums">
                          {finalRecord ? (
                            <div className="flex items-center justify-center gap-1">
                              <span>{finalRecord.score}</span>
                              <button
                                type="button"
                                onClick={() => askDeleteGrade(finalRecord.id, "النهائي")}
                                className="text-red-500 hover:text-red-700 p-0.5"
                                title="حذف الدرجة"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="p-3 bg-indigo-50/50 text-indigo-800 font-black font-mono tabular-nums">
                          {hasFinal ? `${cumulative}%` : "معلق"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Assignments */}
        {activeTab === "assignments" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 h-fit">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">نشر واجب دراسي جديد</h3>
                <p className="text-xs text-slate-400 mt-0.5">تُتابع حالة التسليم بشكل مستقل لكل طالب</p>
              </div>

              <form onSubmit={handleAssignSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">عنوان الواجب:</label>
                  <input
                    type="text"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    placeholder="مثال: حل صفحة 45 من كتاب النشاط"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">تاريخ الاستحقاق:</label>
                  <input
                    type="text"
                    value={assignDueDate}
                    onChange={(e) => setAssignDueDate(e.target.value)}
                    placeholder="مثال: غداً الساعة 10:00 م"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">الأولوية:</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["red", "yellow", "blue"] as const).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setAssignColor(col)}
                        className={`py-2 px-3 text-[11px] font-bold border rounded-xl transition ${
                          assignColor === col
                            ? col === "red"
                              ? "bg-red-600 text-white border-red-600"
                              : col === "yellow"
                              ? "bg-amber-500 text-white border-amber-500"
                              : "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {col === "red" ? "عاجل" : col === "yellow" ? "متوسط" : "عادي"}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl text-xs transition"
                >
                  نشر وإعلان الواجب
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">واجباتك المنشورة لهذه المادة</h3>
              </div>

              <div className="space-y-3">
                {assignments
                  .filter((a) => a.subjectId === currentSubjectId)
                  .map((task) => (
                    <div
                      key={task.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 flex justify-between items-center text-right"
                    >
                      <div>
                        <h4 className="text-xs font-bold text-slate-800">{task.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-1">الاستحقاق: {task.dueDate}</p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold text-white ${
                          task.colorType === "red"
                            ? "bg-red-600"
                            : task.colorType === "yellow"
                            ? "bg-amber-500"
                            : "bg-blue-600"
                        }`}
                      >
                        {task.colorType === "red" ? "عاجل" : task.colorType === "yellow" ? "متوسط" : "عادي"}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Announcements */}
        {activeTab === "announcements" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 h-fit">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">إرسال إعلان هام للصف</h3>
              </div>

              <form onSubmit={handleAnnSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">عنوان الإعلان:</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="مثال: تبكير موعد الاختبار الشفهي"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">التفاصيل:</label>
                  <textarea
                    rows={4}
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    placeholder="اكتب التوجيهات للطلاب..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-100 font-bold"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl text-xs transition"
                >
                  إرسال الإعلان فوراً
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6">
              <div className="border-b border-slate-100 pb-4 mb-5">
                <h3 className="text-base font-bold text-slate-800">سجل الإعلانات المنشورة</h3>
              </div>
              <div className="space-y-3">
                {announcements
                  .filter((ann) => ann.subjectId === currentSubjectId)
                  .map((ann) => (
                    <div key={ann.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 text-right space-y-1.5">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-bold text-slate-800">{ann.title}</h4>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">{ann.date}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{ann.content}</p>
                      <span className="text-[10px] font-bold text-indigo-600 block">الكاتب: {ann.sender}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
