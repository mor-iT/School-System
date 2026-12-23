/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from "react";
import {
  ClipboardCheck,
  Search,
  Printer,
  Download,
  RotateCcw,
  Calendar,
  BookOpen,
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  LayoutList,
  Table2,
} from "lucide-react";
import {
  AttendanceRecord,
  ClassEntity,
  SchoolSettings,
  Student,
  SubjectEntity,
} from "../types";
import {
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_STUDENT_AVATAR,
  exportToArabicCsv,
  sanitizeImageUrl,
} from "../utils/validation";

interface DirectorAttendanceRegisterProps {
  students: Student[];
  attendance: AttendanceRecord[];
  classesList: ClassEntity[];
  subjectsList: SubjectEntity[];
  settings: SchoolSettings;
  isLiveSynced?: boolean;
}

type StatusFilter = "all" | "present" | "late" | "absent";
type ViewMode = "grouped" | "matrix";

export default function DirectorAttendanceRegister({
  students,
  attendance,
  classesList,
  subjectsList,
  settings,
  isLiveSynced = false,
}: DirectorAttendanceRegisterProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("grouped");

  // Subjects available for the chosen class filter
  const availableSubjects = useMemo(() => {
    if (selectedClassId === "all") return subjectsList;
    return subjectsList.filter((s) => s.classId === selectedClassId);
  }, [subjectsList, selectedClassId]);

  // Unique uploaded dates sorted descending
  const uploadedDates = useMemo(() => {
    const dates = new Set<string>();
    attendance.forEach((a) => {
      if (a.date) dates.add(a.date);
    });
    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }, [attendance]);

  const classMap = useMemo(() => new Map(classesList.map((c) => [c.id, c])), [classesList]);
  const subjectMap = useMemo(() => new Map(subjectsList.map((s) => [s.id, s])), [subjectsList]);
  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const resolveClassIdForRecord = (rec: AttendanceRecord): string => {
    if (rec.classId && classMap.has(rec.classId)) return rec.classId;
    const sub = subjectMap.get(rec.subjectId);
    if (sub?.classId) return sub.classId;
    const stu = studentMap.get(rec.studentId);
    if (stu?.gradeLevel) return stu.gradeLevel;
    return "unassigned";
  };

  // Normalized filtered attendance records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendance.filter((rec) => {
      const recClassId = resolveClassIdForRecord(rec);
      if (selectedClassId !== "all" && recClassId !== selectedClassId) return false;
      if (selectedSubjectId !== "all" && rec.subjectId !== selectedSubjectId) return false;
      if (selectedDate && rec.date !== selectedDate) return false;
      if (statusFilter !== "all" && rec.status !== statusFilter) return false;

      if (q) {
        const stu = studentMap.get(rec.studentId);
        const sub = subjectMap.get(rec.subjectId);
        const cls = classMap.get(recClassId);
        const matches =
          (stu?.name || "").toLowerCase().includes(q) ||
          (stu?.nickname || "").toLowerCase().includes(q) ||
          (rec.teacherName || "").toLowerCase().includes(q) ||
          (sub?.name || "").toLowerCase().includes(q) ||
          (cls?.name || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    attendance,
    selectedClassId,
    selectedSubjectId,
    selectedDate,
    statusFilter,
    searchQuery,
    studentMap,
    subjectMap,
    classMap,
  ]);

  // Dynamic KPIs derived directly from filtered records
  const kpis = useMemo(() => {
    const total = filteredRecords.length;
    const present = filteredRecords.filter((r) => r.status === "present").length;
    const late = filteredRecords.filter((r) => r.status === "late").length;
    const absent = filteredRecords.filter((r) => r.status === "absent").length;
    const complianceRate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { total, present, late, absent, complianceRate };
  }, [filteredRecords]);

  // Cumulative Bologna helper per (studentId, subjectId) across ALL saved attendance
  const getStudentSubjectStats = (studentId: string, subjectId: string) => {
    const allForSub = attendance.filter(
      (a) => a.studentId === studentId && a.subjectId === subjectId
    );
    const presentCount = allForSub.filter((a) => a.status === "present").length;
    const lateCount = allForSub.filter((a) => a.status === "late").length;
    const absentCount = allForSub.filter((a) => a.status === "absent").length;
    const total = allForSub.length;
    const absentPercent = total > 0 ? Math.round((absentCount / total) * 100) : 0;

    let level: "ok" | "warn1" | "warn2" | "excluded" = "ok";
    let label = "سليم";
    if (absentPercent >= settings.alert_percent_3) {
      level = "excluded";
      label = "حرمان";
    } else if (absentPercent >= settings.alert_percent_2) {
      level = "warn2";
      label = "إنذار ثان";
    } else if (absentPercent >= settings.alert_percent_1) {
      level = "warn1";
      label = "إنذار أول";
    }
    return { presentCount, lateCount, absentCount, total, absentPercent, level, label };
  };

  // Recent teacher submission batches (distinct class + subject + date)
  const recentSubmissions = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        classId: string;
        className: string;
        subjectId: string;
        subjectName: string;
        date: string;
        teacherName: string;
        present: number;
        late: number;
        absent: number;
        total: number;
      }
    >();

    attendance.forEach((rec) => {
      const cId = resolveClassIdForRecord(rec);
      const key = `${rec.date}__${cId}__${rec.subjectId}`;
      const existing = map.get(key);
      if (existing) {
        existing.total += 1;
        if (rec.status === "present") existing.present += 1;
        else if (rec.status === "late") existing.late += 1;
        else existing.absent += 1;
      } else {
        map.set(key, {
          key,
          classId: cId,
          className: classMap.get(cId)?.name || "صف غير محدد",
          subjectId: rec.subjectId,
          subjectName: subjectMap.get(rec.subjectId)?.name || rec.subjectId,
          date: rec.date,
          teacherName: rec.teacherName || "الأستاذ",
          present: rec.status === "present" ? 1 : 0,
          late: rec.status === "late" ? 1 : 0,
          absent: rec.status === "absent" ? 1 : 0,
          total: 1,
        });
      }
    });

    return Array.from(map.values())
      .sort((a, b) => b.date.localeCompare(a.date) || a.className.localeCompare(b.className, "ar"))
      .slice(0, 6);
  }, [attendance, classMap, subjectMap]);

  // Grouped View Data: Class -> (Subject + Date Sheet) -> ALL students in that class sorted alphabetically
  const groupedByClass = useMemo(() => {
    const classOrder =
      selectedClassId === "all"
        ? classesList
        : classesList.filter((c) => c.id === selectedClassId);

    const q = searchQuery.trim().toLowerCase();

    return classOrder
      .map((cls) => {
        const classStudents = students
          .filter((s) => s.gradeLevel === cls.id)
          .sort((a, b) => a.name.localeCompare(b.name, "ar"));

        const classRecords = filteredRecords.filter(
          (rec) => resolveClassIdForRecord(rec) === cls.id
        );

        // Group classRecords into ordered sheets by (date desc, subjectName asc)
        const sheetMap = new Map<
          string,
          {
            key: string;
            date: string;
            subjectId: string;
            subjectName: string;
            teacherName: string;
            recordByStudent: Map<string, AttendanceRecord>;
          }
        >();

        classRecords.forEach((rec) => {
          const key = `${rec.date}__${rec.subjectId}`;
          if (!sheetMap.has(key)) {
            sheetMap.set(key, {
              key,
              date: rec.date,
              subjectId: rec.subjectId,
              subjectName: subjectMap.get(rec.subjectId)?.name || rec.subjectId,
              teacherName: rec.teacherName || "الأستاذ",
              recordByStudent: new Map(),
            });
          }
          sheetMap.get(key)!.recordByStudent.set(rec.studentId, rec);
        });

        const sheets = Array.from(sheetMap.values())
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              a.subjectName.localeCompare(b.subjectName, "ar")
          )
          .map((sheet) => {
            // Build complete student rows for the class (filtering by status/search if active)
            const rows = classStudents
              .map((student) => {
                const record = sheet.recordByStudent.get(student.id);
                const stats = getStudentSubjectStats(student.id, sheet.subjectId);
                return { student, record, stats };
              })
              .filter(({ student, record }) => {
                if (statusFilter !== "all" && record?.status !== statusFilter) return false;
                if (q) {
                  const matchesStudent =
                    student.name.toLowerCase().includes(q) ||
                    (student.nickname || "").toLowerCase().includes(q);
                  const matchesMeta =
                    sheet.teacherName.toLowerCase().includes(q) ||
                    sheet.subjectName.toLowerCase().includes(q) ||
                    cls.name.toLowerCase().includes(q);
                  if (!matchesStudent && !matchesMeta) return false;
                }
                return true;
              });

            const presentCount = rows.filter((r) => r.record?.status === "present").length;
            const lateCount = rows.filter((r) => r.record?.status === "late").length;
            const absentCount = rows.filter((r) => r.record?.status === "absent").length;
            const unmarkedCount = rows.filter((r) => !r.record).length;

            return {
              ...sheet,
              rows,
              presentCount,
              lateCount,
              absentCount,
              unmarkedCount,
            };
          })
          .filter((s) => s.rows.length > 0);

        return {
          cls,
          totalStudents: classStudents.length,
          sheets,
        };
      })
      .filter((group) => group.sheets.length > 0);
  }, [
    classesList,
    students,
    filteredRecords,
    selectedClassId,
    statusFilter,
    searchQuery,
    subjectMap,
    attendance,
    settings,
  ]);

  // Matrix View Data: Class -> Rows = all students sorted alphabetically, Columns = all subjects of that class
  const matrixByClass = useMemo(() => {
    const targetClasses =
      selectedClassId === "all"
        ? classesList
        : classesList.filter((c) => c.id === selectedClassId);
    const q = searchQuery.trim().toLowerCase();

    return targetClasses
      .map((cls) => {
        const clsSubjects = subjectsList
          .filter(
            (s) =>
              s.classId === cls.id &&
              (selectedSubjectId === "all" || s.id === selectedSubjectId)
          )
          .sort((a, b) => a.name.localeCompare(b.name, "ar"));

        const clsStudents = students
          .filter((s) => s.gradeLevel === cls.id)
          .filter((s) => {
            if (!q) return true;
            return (
              s.name.toLowerCase().includes(q) ||
              (s.nickname || "").toLowerCase().includes(q) ||
              cls.name.toLowerCase().includes(q)
            );
          })
          .sort((a, b) => a.name.localeCompare(b.name, "ar"));

        const rows = clsStudents.map((student) => {
          const perSubject = clsSubjects.map((sub) => {
            const relevant = attendance.filter(
              (a) =>
                a.studentId === student.id &&
                a.subjectId === sub.id &&
                (!selectedDate || a.date === selectedDate)
            );
            const present = relevant.filter((a) => a.status === "present").length;
            const late = relevant.filter((a) => a.status === "late").length;
            const absent = relevant.filter((a) => a.status === "absent").length;
            const total = relevant.length;
            const absentPercent = total > 0 ? Math.round((absent / total) * 100) : 0;
            return { subjectId: sub.id, present, late, absent, total, absentPercent };
          });

          const totalPresent = perSubject.reduce((sum, x) => sum + x.present, 0);
          const totalLate = perSubject.reduce((sum, x) => sum + x.late, 0);
          const totalAbsent = perSubject.reduce((sum, x) => sum + x.absent, 0);
          const totalAll = totalPresent + totalLate + totalAbsent;
          const overallAbsentPct = totalAll > 0 ? Math.round((totalAbsent / totalAll) * 100) : 0;

          return {
            student,
            perSubject,
            totalPresent,
            totalLate,
            totalAbsent,
            totalAll,
            overallAbsentPct,
          };
        });

        return {
          cls,
          subjects: clsSubjects,
          rows,
        };
      })
      .filter((item) => item.rows.length > 0 && item.subjects.length > 0);
  }, [classesList, subjectsList, students, attendance, selectedClassId, selectedSubjectId, selectedDate, searchQuery]);

  const hasActiveFilters =
    selectedClassId !== "all" ||
    selectedSubjectId !== "all" ||
    selectedDate !== "" ||
    statusFilter !== "all" ||
    searchQuery.trim() !== "";

  const resetFilters = () => {
    setSelectedClassId("all");
    setSelectedSubjectId("all");
    setSelectedDate("");
    setStatusFilter("all");
    setSearchQuery("");
  };

  const handleExportCsv = () => {
    const headers = [
      "التاريخ",
      "الصف الدراسي",
      "المادة الدراسية",
      "اسم الطالب",
      "اللقب",
      "حالة الحضور",
      "الأستاذ الراصد",
      "إجمالي غيابات المادة",
      "نسبة الغياب (%)",
      "موقف بولونيا",
    ];

    const statusLabel = (s: string) =>
      s === "present" ? "حاضر" : s === "late" ? "متأخر" : "غائب";

    const rows = filteredRecords
      .slice()
      .sort((a, b) => {
        const clsA = classMap.get(resolveClassIdForRecord(a))?.name || "";
        const clsB = classMap.get(resolveClassIdForRecord(b))?.name || "";
        const stuA = studentMap.get(a.studentId)?.name || "";
        const stuB = studentMap.get(b.studentId)?.name || "";
        return (
          b.date.localeCompare(a.date) ||
          clsA.localeCompare(clsB, "ar") ||
          stuA.localeCompare(stuB, "ar")
        );
      })
      .map((rec) => {
        const clsId = resolveClassIdForRecord(rec);
        const stu = studentMap.get(rec.studentId);
        const sub = subjectMap.get(rec.subjectId);
        const cls = classMap.get(clsId);
        const stats = getStudentSubjectStats(rec.studentId, rec.subjectId);
        return [
          rec.date,
          cls?.name || clsId,
          sub?.name || rec.subjectId,
          stu?.name || rec.studentId,
          stu?.nickname || "-",
          statusLabel(rec.status),
          rec.teacherName || "-",
          stats.absentCount,
          `${stats.absentPercent}%`,
          stats.label,
        ];
      });

    const stamp = selectedDate || new Date().toISOString().split("T")[0];
    exportToArabicCsv(`سجل_الحضور_والغياب_${stamp}.csv`, headers, rows);
  };

  const renderStatusBadge = (status?: "present" | "late" | "absent") => {
    if (status === "present") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>حاضر</span>
        </span>
      );
    }
    if (status === "late") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
          <Clock className="w-3.5 h-3.5" />
          <span>متأخر</span>
        </span>
      );
    }
    if (status === "absent") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold">
          <XCircle className="w-3.5 h-3.5" />
          <span>غائب</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-bold">
        <span>لم يُرصد</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 text-right" id="director-attendance-register">
      {/* Official Print-Only Header (A4) */}
      <div className="hidden print:flex justify-between items-center border-b-2 border-slate-900 pb-4 mb-6">
        <div>
          <h1 className="text-xl font-black text-slate-900">{settings.school_name_ar}</h1>
          <p className="text-xs text-slate-600 mt-1">
            السجل الرسمي الموحد للحضور والغياب والتأخير — تاريخ الطباعة:{" "}
            <span className="font-mono">{new Date().toISOString().split("T")[0]}</span>
          </p>
        </div>
        <img
          src={sanitizeImageUrl(settings.logo_path, DEFAULT_SCHOOL_LOGO)}
          alt="Logo"
          className="h-14 w-14 object-contain"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Main Page Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-6 h-6 text-blue-700" />
            <h2 className="text-lg font-black text-slate-900">
              سجل الحضور والغياب والتأخير الشامل
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            يصل هنا تلقائياً كل كشف حضور يرفعه أي أستاذ مرتباً حسب الصف الدراسي وجميع المواد وأسماء الطلبة بالكامل
            {isLiveSynced ? " · مزامنة لحظية فعالة" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRecords.length === 0}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold flex items-center gap-2 transition"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-2 transition"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف الرسمي</span>
          </button>
        </div>
      </div>

      {/* 4-KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">إجمالي السجلات المرصودة</p>
          <p className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1.5">
            {kpis.total}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            نسبة الالتزام: <span className="font-mono font-bold text-slate-700">{kpis.complianceRate}%</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-emerald-700">الحاضرون</p>
          <p className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1.5">
            {kpis.present}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            {kpis.total > 0 ? Math.round((kpis.present / kpis.total) * 100) : 0}% من إجمالي الرصد
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-amber-700">المتأخرون</p>
          <p className="text-2xl font-black text-amber-600 font-mono tabular-nums mt-1.5">
            {kpis.late}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            {kpis.total > 0 ? Math.round((kpis.late / kpis.total) * 100) : 0}% من إجمالي الرصد
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-red-700">الغائبون</p>
          <p className="text-2xl font-black text-red-600 font-mono tabular-nums mt-1.5">
            {kpis.absent}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            {kpis.total > 0 ? Math.round((kpis.absent / kpis.total) * 100) : 0}% من إجمالي الرصد
          </p>
        </div>
      </div>

      {/* Latest Teacher Uploads Quick-Jump Bar */}
      {recentSubmissions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 print:hidden">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-black text-slate-800">
              أحدث كشوف الحضور المرفوعة من الأساتذة
            </h3>
            <span className="text-[11px] text-slate-400">اضغط على أي كشف للتصفية المباشرة</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {recentSubmissions.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSelectedClassId(item.classId);
                  setSelectedSubjectId(item.subjectId);
                  setSelectedDate(item.date);
                  setViewMode("grouped");
                }}
                className="text-right p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-slate-50 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 truncate">
                    {item.subjectName}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {item.date}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 truncate">
                  {item.className} · {item.teacherName}
                </p>
                <div className="flex items-center gap-3 mt-2 text-[11px] font-mono tabular-nums">
                  <span className="text-emerald-700 font-bold">حاضر: {item.present}</span>
                  <span className="text-amber-600 font-bold">متأخر: {item.late}</span>
                  <span className="text-red-600 font-bold">غائب: {item.absent}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Filters & View Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
          {/* View Mode Segmented Control */}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("grouped")}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                viewMode === "grouped"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>حسب الصف والمادة والتاريخ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                viewMode === "matrix"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>مصفوفة الطالب × جميع المواد</span>
            </button>
          </div>

          {/* Status Segmented Control */}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl shrink-0">
            {(
              [
                { id: "all", label: "الكل" },
                { id: "present", label: "حاضر" },
                { id: "late", label: "متأخر" },
                { id: "absent", label: "غائب" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === opt.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dropdowns & Search */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">الصف الدراسي:</label>
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedSubjectId("all");
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
            >
              <option value="all">جميع الصفوف الدراسية ({classesList.length})</option>
              {classesList.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.gender === "boys" ? "بنين" : "بنات"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">المادة الدراسية:</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
            >
              <option value="all">جميع المواد الدراسية ({availableSubjects.length})</option>
              {availableSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                  {selectedClassId === "all" && classMap.get(sub.classId)
                    ? ` — ${classMap.get(sub.classId)!.name}`
                    : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">التاريخ:</label>
            <div className="flex gap-1.5">
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-mono tabular-nums font-bold text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="">جميع التواريخ ({uploadedDates.length})</option>
                {uploadedDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSelectedDate(new Date().toISOString().split("T")[0])}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 shrink-0"
                title="تصفية بتاريخ اليوم"
              >
                اليوم
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              بحث باسم الطالب أو الأستاذ:
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="اكتب اسم الطالب أو الأستاذ..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-3 pr-9 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 right-3 -translate-y-1/2" />
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة ضبط جميع الفلاتر</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Data Surface */}
      {attendance.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-black text-slate-800">لم يتم رفع أي كشف حضور أو غياب بعد</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            فور قيام أي أستاذ برصد وحفظ الحضور من لوحة المعلم، ستصل الكشوف هنا تلقائياً ومرتبة لكل صف ولكل مادة ولكل طالب.
          </p>
        </div>
      ) : viewMode === "grouped" ? (
        groupedByClass.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
            <AlertTriangle className="w-9 h-9 text-slate-300 mx-auto" />
            <h3 className="text-sm font-black text-slate-800">لا توجد سجلات مطابقة لمعايير التصفية الحالية</h3>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إظهار كافة السجلات</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByClass.map((group) => (
              <section
                key={group.cls.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
              >
                {/* Class Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap justify-between items-center gap-2">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-blue-300" />
                    <h3 className="text-sm font-black">{group.cls.name}</h3>
                    <span className="text-[11px] text-slate-400">
                      · {group.cls.gender === "boys" ? "بنين" : "بنات"} ·{" "}
                      <span className="font-mono tabular-nums">{group.totalStudents}</span> طالب
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                    {group.sheets.length} كشف مرفوع
                  </span>
                </div>

                {/* Sheets per Subject & Date */}
                <div className="divide-y divide-slate-200">
                  {group.sheets.map((sheet) => (
                    <div key={sheet.key} className="p-5 space-y-3">
                      <div className="flex flex-wrap justify-between items-center gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <BookOpen className="w-4 h-4 text-blue-700" />
                          <span className="font-black text-slate-900">{sheet.subjectName}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600 font-semibold">
                            الأستاذ: {sheet.teacherName}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums text-slate-600 font-bold">
                            {sheet.date}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums font-bold">
                          <span className="text-emerald-700">حاضر: {sheet.presentCount}</span>
                          <span className="text-amber-600">متأخر: {sheet.lateCount}</span>
                          <span className="text-red-600">غائب: {sheet.absentCount}</span>
                          {sheet.unmarkedCount > 0 && (
                            <span className="text-slate-400">لم يُرصد: {sheet.unmarkedCount}</span>
                          )}
                        </div>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-center border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                              <th className="p-2.5 w-10">#</th>
                              <th className="p-2.5 text-right">اسم الطالب</th>
                              <th className="p-2.5">اللقب</th>
                              <th className="p-2.5">حالة الدرس</th>
                              <th className="p-2.5">إجمالي غياباته بالمادة</th>
                              <th className="p-2.5">موقف بولونيا</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sheet.rows.map(({ student, record, stats }, idx) => (
                              <tr key={student.id} className="hover:bg-slate-50/70">
                                <td className="p-2.5 text-slate-400 font-mono tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="p-2.5 text-right">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-full overflow-hidden border border-slate-200 shrink-0 print:hidden">
                                      <img
                                        src={sanitizeImageUrl(student.avatar, DEFAULT_STUDENT_AVATAR)}
                                        alt=""
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    </div>
                                    <span className="font-bold text-slate-900">{student.name}</span>
                                  </div>
                                </td>
                                <td className="p-2.5 text-slate-500">{student.nickname || "-"}</td>
                                <td className="p-2.5">{renderStatusBadge(record?.status)}</td>
                                <td className="p-2.5 font-mono tabular-nums text-slate-700 font-bold">
                                  {stats.absentCount} / {stats.total} ({stats.absentPercent}%)
                                </td>
                                <td className="p-2.5">
                                  <span
                                    className={`text-[11px] font-bold ${
                                      stats.level === "excluded"
                                        ? "text-red-700"
                                        : stats.level === "warn2"
                                        ? "text-orange-600"
                                        : stats.level === "warn1"
                                        ? "text-amber-600"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {stats.label}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : matrixByClass.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <AlertTriangle className="w-9 h-9 text-slate-300 mx-auto" />
          <h3 className="text-sm font-black text-slate-800">
            لا توجد بيانات صفوف ومواد مطابقة لعرض المصفوفة الشاملة
          </h3>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط الفلاتر</span>
          </button>
        </div>
      ) : (
        /* Matrix View: Every Student x Every Subject in Each Class */
        <div className="space-y-6">
          {matrixByClass.map(({ cls, subjects, rows }) => (
            <section
              key={cls.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
            >
              <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <h3 className="text-sm font-black">
                    مصفوفة الحضور الشاملة — {cls.name}
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    كل خلية تعرض (حاضر · متأخر · غائب) للطالب في المادة
                    {selectedDate ? ` بتاريخ ${selectedDate}` : " لجميع الأيام المسجلة"}
                  </p>
                </div>
                <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                  {rows.length} طالب · {subjects.length} مادة
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="p-3 w-10">#</th>
                      <th className="p-3 text-right min-w-[160px] sticky right-0 bg-slate-50 z-10 border-l border-slate-200">
                        اسم الطالب
                      </th>
                      {subjects.map((sub) => (
                        <th key={sub.id} className="p-3 min-w-[115px] border-l border-slate-100">
                          {sub.name}
                        </th>
                      ))}
                      <th className="p-3 min-w-[130px] bg-slate-100/70">المجموع (ح / ت / غ)</th>
                      <th className="p-3 min-w-[95px] bg-slate-100/70">نسبة الغياب</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, idx) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/70">
                        <td className="p-3 text-slate-400 font-mono tabular-nums">{idx + 1}</td>
                        <td className="p-3 text-right font-bold text-slate-900 sticky right-0 bg-white border-l border-slate-200">
                          {row.student.name}
                        </td>
                        {row.perSubject.map((cell) => (
                          <td
                            key={cell.subjectId}
                            className={`p-2.5 font-mono tabular-nums border-l border-slate-100 ${
                              cell.absentPercent >= settings.alert_percent_3 && cell.total > 0
                                ? "bg-red-50/60"
                                : cell.absentPercent >= settings.alert_percent_1 && cell.total > 0
                                ? "bg-amber-50/50"
                                : ""
                            }`}
                          >
                            {cell.total === 0 ? (
                              <span className="text-slate-300">-</span>
                            ) : (
                              <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
                                <span className="text-emerald-700" title="حاضر">
                                  {cell.present}ح
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className="text-amber-600" title="متأخر">
                                  {cell.late}ت
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className="text-red-600" title="غائب">
                                  {cell.absent}غ
                                </span>
                              </div>
                            )}
                          </td>
                        ))}
                        <td className="p-3 font-mono tabular-nums font-bold bg-slate-50/60">
                          <span className="text-emerald-700">{row.totalPresent}</span>
                          <span className="text-slate-300 mx-1">/</span>
                          <span className="text-amber-600">{row.totalLate}</span>
                          <span className="text-slate-300 mx-1">/</span>
                          <span className="text-red-600">{row.totalAbsent}</span>
                        </td>
                        <td className="p-3 font-mono tabular-nums font-black bg-slate-50/60">
                          <span
                            className={
                              row.overallAbsentPct >= settings.alert_percent_3
                                ? "text-red-700"
                                : row.overallAbsentPct >= settings.alert_percent_1
                                ? "text-amber-600"
                                : "text-emerald-700"
                            }
                          >
                            {row.overallAbsentPct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
