/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Info,
  Landmark,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  User,
  UserCheck,
} from "lucide-react";
import {
  ClassEntity,
  SchoolSettings,
  StudentRegistrationRequest,
} from "../types";
import { DEFAULT_SCHOOL_LOGO, sanitizeImageUrl } from "../utils/validation";

export interface StudentRegistrationPayload {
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
}

interface StudentRegistrationViewProps {
  settings: SchoolSettings;
  classesList: ClassEntity[];
  onSubmit: (payload: StudentRegistrationPayload) => Promise<StudentRegistrationRequest>;
  onBackToLogin: () => void;
}

export default function StudentRegistrationView({
  settings,
  classesList,
  onSubmit,
  onBackToLogin,
}: StudentRegistrationViewProps) {
  const safeLogo = sanitizeImageUrl(
    settings.logoPath || settings.logo_path,
    DEFAULT_SCHOOL_LOGO
  );
  const schoolNameAr =
    settings.school_name_ar ||
    "مدرسة الإمامين الجوادين (عليهما السلام) الدينية للبراعم والأولاد";
  const schoolNameEn = settings.school_name_en || "Al-Imamain Al-Jawadain School";

  const [gender, setGender] = useState<"male" | "female">("male");
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [customGradeText, setCustomGradeText] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [region, setRegion] = useState("");
  const [alley, setAlley] = useState("");
  const [street, setStreet] = useState("");
  const [houseNumber, setHouseNumber] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] =
    useState<StudentRegistrationRequest | null>(null);

  const matchingClasses = useMemo(() => {
    const targetGender = gender === "female" ? "girls" : "boys";
    const filtered = classesList.filter((c) => c.gender === targetGender);
    return filtered.length > 0 ? filtered : classesList;
  }, [classesList, gender]);

  const effectiveClassId = useMemo(() => {
    if (selectedClassId && matchingClasses.some((c) => c.id === selectedClassId)) {
      return selectedClassId;
    }
    return matchingClasses[0]?.id || "";
  }, [selectedClassId, matchingClasses]);

  const emailLower = email.trim().toLowerCase();
  const isLikelyPlaceholderEmail =
    emailLower.endsWith("@school.com") ||
    emailLower.endsWith("@school.local") ||
    emailLower.endsWith("@example.com");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phoneNumber.trim();

    if (trimmedName.length < 3) {
      setError("يرجى إدخال اسم الطالب الثلاثي أو الكامل بشكل صحيح.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(
        "يرجى إدخال بريد إلكتروني صحيح (يُفضّل حساب Gmail حقيقي لتتمكن من الدخول بعد القبول)."
      );
      return;
    }
    if (trimmedPhone.length < 7) {
      setError("يرجى إدخال رقم هاتف صحيح للتواصل مع الطالب أو ولي الأمر.");
      return;
    }

    let resolvedGradeLevel = "";
    let resolvedGradeLevelName = "";

    if (matchingClasses.length > 0) {
      const chosen = matchingClasses.find((c) => c.id === effectiveClassId);
      if (!chosen) {
        setError("يرجى اختيار الصف الدراسي المطلوب من القائمة.");
        return;
      }
      resolvedGradeLevel = chosen.id;
      resolvedGradeLevelName = chosen.name;
    } else {
      const manualGrade = customGradeText.trim();
      if (!manualGrade) {
        setError("يرجى كتابة الصف أو المرحلة الدراسية المطلوبة.");
        return;
      }
      resolvedGradeLevel = manualGrade;
      resolvedGradeLevelName = manualGrade;
    }

    setSubmitting(true);
    try {
      const created = await onSubmit({
        name: trimmedName,
        nickname: nickname.trim(),
        email: trimmedEmail,
        gradeLevel: resolvedGradeLevel,
        gradeLevelName: resolvedGradeLevelName,
        gender,
        birthDate: birthDate.trim(),
        phoneNumber: trimmedPhone,
        guardianName: guardianName.trim(),
        region: region.trim(),
        alley: alley.trim(),
        street: street.trim(),
        houseNumber: houseNumber.trim(),
        notes: notes.trim(),
      });
      setSubmittedRequest(created);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(
        err?.message ||
          "تعذر إرسال طلب التسجيل حالياً. يرجى التأكد من الاتصال بالإنترنت والمحاولة مجدداً."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnotherStudent = () => {
    setSubmittedRequest(null);
    setName("");
    setNickname("");
    setBirthDate("");
    setEmail("");
    setPhoneNumber("");
    setGuardianName("");
    setRegion("");
    setAlley("");
    setStreet("");
    setHouseNumber("");
    setNotes("");
    setError(null);
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen w-full bg-[#FAF8F3] text-[#1E2A27] flex flex-col selection:bg-[#C8963E]/30 selection:text-[#0E3B33]"
    >
      {/* Top Deep Academy Emerald Institutional Banner */}
      <header className="relative bg-[#0E3B33] text-[#FAF8F3] border-b border-[#C8963E]/35 overflow-hidden">
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="reg-header-lattice"
              width="72"
              height="72"
              patternUnits="userSpaceOnUse"
            >
              <g fill="none" stroke="#C8963E" strokeWidth="0.65">
                <rect x="20" y="20" width="32" height="32" />
                <rect
                  x="20"
                  y="20"
                  width="32"
                  height="32"
                  transform="rotate(45 36 36)"
                />
                <circle cx="36" cy="36" r="6" strokeOpacity="0.6" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#reg-header-lattice)" />
        </svg>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden border-2 border-[#C8963E]/70 bg-[#195348] shrink-0">
                <img
                  src={safeLogo}
                  alt="شعار المدرسة"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-[17px] sm:text-[21px] leading-snug font-semibold text-[#FAF8F3] truncate">
                  {schoolNameAr}
                </h1>
                <p className="text-[12px] text-[#BFECE0]/90 mt-0.5">
                  استمارة التقديم والقبول الإلكتروني للطلاب الجدد
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#195348] text-[#FAF8F3] border border-[#C8963E]/40 text-[13px] font-medium hover:bg-[#244E45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8963E] transition-colors cursor-pointer shrink-0"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>العودة لتسجيل الدخول</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
        {submittedRequest ? (
          /* Confirmation Receipt View */
          <section
            aria-labelledby="reg-success-heading"
            className="bg-[#FFFFFF] border border-[#E4E2DD] rounded-[12px] p-6 sm:p-10 shadow-xs"
          >
            <div className="flex flex-col items-center text-center max-w-xl mx-auto">
              <div className="w-16 h-16 rounded-full bg-[#0E3B33]/10 border border-[#0E3B33]/20 flex items-center justify-center mb-4">
                <CheckCircle2
                  className="w-9 h-9 text-[#0E3B33]"
                  aria-hidden="true"
                />
              </div>

              <h2
                id="reg-success-heading"
                className="text-[22px] sm:text-[26px] font-semibold text-[#1E2A27]"
              >
                تم إرسال طلب التسجيل بنجاح
              </h2>
              <p className="text-[14px] leading-[24px] text-[#5B6B66] mt-2">
                وصلت استمارتك إلى إدارة المدرسة وهي الآن قيد المراجعة والاعتماد.
                فور موافقة المدير على طلبك، سيتم تفعيل حسابك تلقائياً ويمكنك الدخول
                عبر حساب Google الخاص بك.
              </p>

              {/* Receipt Summary */}
              <div className="w-full mt-7 border-t border-b border-[#E4E2DD] py-5 text-right grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-[12px] text-[#5B6B66]">
                    رقم متابعة الطلب
                  </span>
                  <span
                    dir="ltr"
                    className="inline-block mt-0.5 text-[14px] font-semibold font-mono text-[#0E3B33] tabular-nums"
                  >
                    {submittedRequest.id}
                  </span>
                </div>
                <div>
                  <span className="block text-[12px] text-[#5B6B66]">
                    حالة الطلب الحالية
                  </span>
                  <span className="inline-block mt-0.5 text-[14px] font-semibold text-[#C8963E]">
                    بانتظار موافقة إدارة المدرسة
                  </span>
                </div>
                <div>
                  <span className="block text-[12px] text-[#5B6B66]">
                    اسم الطالب
                  </span>
                  <span className="block mt-0.5 text-[14px] font-medium text-[#1E2A27]">
                    {submittedRequest.name}
                    {submittedRequest.nickname ? ` (${submittedRequest.nickname})` : ""}
                  </span>
                </div>
                <div>
                  <span className="block text-[12px] text-[#5B6B66]">
                    الصف الدراسي المطلوب
                  </span>
                  <span className="block mt-0.5 text-[14px] font-medium text-[#1E2A27]">
                    {submittedRequest.gradeLevelName || submittedRequest.gradeLevel}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="block text-[12px] text-[#5B6B66]">
                    البريد الإلكتروني المسجّل للدخول
                  </span>
                  <span
                    dir="ltr"
                    className="inline-block mt-0.5 text-[14px] font-medium text-[#1E2A27]"
                  >
                    {submittedRequest.email}
                  </span>
                </div>
              </div>

              <div className="w-full mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[8px] bg-[#0E3B33] text-[#FAF8F3] text-[14px] font-medium hover:bg-[#195348] transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span>العودة إلى الصفحة الرئيسية</span>
                </button>
                <button
                  type="button"
                  onClick={resetForAnotherStudent}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[8px] bg-[#FAF8F3] text-[#1E2A27] border border-[#C8C6C2] text-[14px] font-medium hover:bg-[#F2F1EC] transition-colors cursor-pointer"
                >
                  <span>تقديم استمارة لطالب آخر</span>
                </button>
              </div>
            </div>
          </section>
        ) : (
          /* Registration Form */
          <form
            onSubmit={handleSubmit}
            className="bg-[#FFFFFF] border border-[#E4E2DD] rounded-[12px] shadow-xs overflow-hidden"
            noValidate
          >
            {/* Form Title Strip */}
            <div className="px-6 sm:px-8 py-6 border-b border-[#E4E2DD] bg-[#FAF8F3]/60">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#0E3B33] text-[#C8963E] flex items-center justify-center shrink-0 mt-0.5">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-[20px] sm:text-[24px] font-semibold text-[#1E2A27]">
                    تسجيل طالب جديد في المدرسة
                  </h2>
                  <p className="text-[13px] sm:text-[14px] text-[#5B6B66] mt-1 leading-relaxed">
                    يرجى ملء البيانات بدقة. بعد إرسال الاستمارة ستصل مباشرة إلى لوحة
                    المدير للمراجعة والموافقة. الحقول المعلّمة بـ (
                    <span className="text-[#BA1A1A] font-semibold">*</span>) إلزامية.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-8">
              {error && (
                <div
                  role="alert"
                  className="bg-[#FEF2F2] border border-[#BA1A1A]/30 text-[#BA1A1A] text-[13px] leading-[22px] font-medium p-4 rounded-[8px] flex items-start gap-2.5"
                >
                  <ShieldAlert
                    className="w-4 h-4 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              )}

              {/* Section 1: Personal & Academic Info */}
              <fieldset className="space-y-5">
                <legend className="w-full pb-2.5 border-b border-[#E4E2DD] flex items-center gap-2 text-[15px] font-semibold text-[#0E3B33]">
                  <User className="w-4 h-4 text-[#C8963E]" aria-hidden="true" />
                  <span>1. البيانات الشخصية والدراسية</span>
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      اسم الطالب الكامل (الثلاثي){" "}
                      <span className="text-[#BA1A1A]">*</span>
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="مثال: علي محمد حسين"
                      maxLength={150}
                      required
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      اللقب (العشيرة / العائلة)
                    </span>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="مثال: الموسوي"
                      maxLength={100}
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#5B6B66]" aria-hidden="true" />
                      <span>تاريخ الميلاد</span>
                    </span>
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      الجنس <span className="text-[#BA1A1A]">*</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-[8px] bg-[#F2F1EC] border border-[#E4E2DD]">
                      <button
                        type="button"
                        onClick={() => setGender("male")}
                        className={`py-2 px-3 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
                          gender === "male"
                            ? "bg-[#FFFFFF] text-[#0E3B33] shadow-xs"
                            : "text-[#5B6B66] hover:text-[#1E2A27]"
                        }`}
                      >
                        ذكر (بنين)
                      </button>
                      <button
                        type="button"
                        onClick={() => setGender("female")}
                        className={`py-2 px-3 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
                          gender === "female"
                            ? "bg-[#FFFFFF] text-[#0E3B33] shadow-xs"
                            : "text-[#5B6B66] hover:text-[#1E2A27]"
                        }`}
                      >
                        أنثى (بنات)
                      </button>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      الصف الدراسي المطلوب <span className="text-[#BA1A1A]">*</span>
                    </span>
                    {matchingClasses.length > 0 ? (
                      <select
                        value={effectiveClassId}
                        onChange={(e) => setSelectedClassId(e.target.value)}
                        required
                        className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                      >
                        {matchingClasses.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} ({cls.gender === "girls" ? "بنات" : "بنين"})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={customGradeText}
                        onChange={(e) => setCustomGradeText(e.target.value)}
                        placeholder="مثال: المرحلة الأولى / الصف الرابع"
                        maxLength={100}
                        required
                        className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                      />
                    )}
                  </label>
                </div>
              </fieldset>

              {/* Section 2: Account & Contact */}
              <fieldset className="space-y-5">
                <legend className="w-full pb-2.5 border-b border-[#E4E2DD] flex items-center gap-2 text-[15px] font-semibold text-[#0E3B33]">
                  <Mail className="w-4 h-4 text-[#C8963E]" aria-hidden="true" />
                  <span>2. بيانات الحساب والتواصل</span>
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      البريد الإلكتروني (حساب Google / Gmail الحقيقي){" "}
                      <span className="text-[#BA1A1A]">*</span>
                    </span>
                    <input
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student.name@gmail.com"
                      maxLength={200}
                      required
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] text-right focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                    <span className="text-[12px] text-[#5B6B66] flex items-start gap-1.5 mt-0.5">
                      <Info className="w-3.5 h-3.5 text-[#0E3B33] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        سيُستخدم هذا البريد لتسجيل دخول الطالب عبر Google مباشرة بعد
                        موافقة إدارة المدرسة.
                      </span>
                    </span>
                    {isLikelyPlaceholderEmail && (
                      <span className="text-[12px] font-medium text-[#9A6700] bg-[#FFEEDA]/70 border border-[#C8963E]/40 rounded-[6px] px-3 py-2 mt-1">
                        تنبيه: يُنصح باستخدام بريد Gmail حقيقي فعّال بدلاً من بريد
                        افتراضي حتى يتمكن الطالب من تسجيل الدخول بحساب Google.
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27] flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#5B6B66]" aria-hidden="true" />
                      <span>
                        رقم الهاتف <span className="text-[#BA1A1A]">*</span>
                      </span>
                    </span>
                    <input
                      type="tel"
                      dir="ltr"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0770 000 0000"
                      maxLength={40}
                      required
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] text-right focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#5B6B66]" aria-hidden="true" />
                      <span>اسم ولي الأمر</span>
                    </span>
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      placeholder="اسم الأب أو ولي الأمر"
                      maxLength={150}
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>
                </div>
              </fieldset>

              {/* Section 3: Address & Notes */}
              <fieldset className="space-y-5">
                <legend className="w-full pb-2.5 border-b border-[#E4E2DD] flex items-center gap-2 text-[15px] font-semibold text-[#0E3B33]">
                  <MapPin className="w-4 h-4 text-[#C8963E]" aria-hidden="true" />
                  <span>3. عنوان السكن وملاحظات إضافية</span>
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <label className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      المنطقة / المحلة
                    </span>
                    <input
                      type="text"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="مثال: الكاظمية"
                      maxLength={100}
                      className="w-full px-3.5 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      الزقاق
                    </span>
                    <input
                      type="text"
                      value={alley}
                      onChange={(e) => setAlley(e.target.value)}
                      placeholder="رقم الزقاق"
                      maxLength={60}
                      className="w-full px-3.5 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      الشارع
                    </span>
                    <input
                      type="text"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="اسم أو رقم الشارع"
                      maxLength={60}
                      className="w-full px-3.5 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-[#1E2A27]">
                      رقم الدار
                    </span>
                    <input
                      type="text"
                      value={houseNumber}
                      onChange={(e) => setHouseNumber(e.target.value)}
                      placeholder="رقم الدار"
                      maxLength={60}
                      className="w-full px-3.5 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#1E2A27]">
                    ملاحظات إضافية لإدارة المدرسة (اختياري)
                  </span>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="أي معلومات صحية أو دراسية سابقة تود إعلام الإدارة بها..."
                    maxLength={500}
                    className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/65 text-[14px] leading-relaxed focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors resize-y"
                  />
                </label>
              </fieldset>
            </div>

            {/* Form Footer Actions */}
            <div className="px-6 sm:px-8 py-5 bg-[#FAF8F3] border-t border-[#E4E2DD] flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBackToLogin}
                disabled={submitting}
                className="w-full sm:w-auto px-5 py-2.5 rounded-[8px] text-[14px] font-medium text-[#5B6B66] hover:text-[#1E2A27] hover:bg-[#F2F1EC] transition-colors cursor-pointer"
              >
                إلغاء والعودة
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-[8px] bg-[#0E3B33] text-[#FAF8F3] text-[14px] font-medium hover:bg-[#195348] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8963E] transition-colors shadow-xs cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>جاري إرسال الاستمارة...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>إرسال طلب التسجيل للإدارة</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Subtle Institutional Footer */}
      <footer className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-[#E4E2DD] flex items-center justify-between text-[#5B6B66]">
        <div className="inline-flex items-center gap-1.5">
          <Landmark className="w-4 h-4 text-[#0E3B33]" aria-hidden="true" />
          <span className="text-[12px] font-medium" dir="ltr">
            {schoolNameEn}
          </span>
        </div>
        <span className="text-[12px]">بوابة التسجيل الإلكتروني</span>
      </footer>
    </div>
  );
}
