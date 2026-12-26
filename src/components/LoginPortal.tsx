/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  ArrowLeft,
  Info,
  Landmark,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
} from "lucide-react";
import { SchoolSettings } from "../types";
import { DEFAULT_SCHOOL_LOGO, sanitizeImageUrl } from "../utils/validation";

interface LoginPortalProps {
  settings: SchoolSettings;
  needsAdminSetup: boolean;
  serverAuthAvailable: boolean;
  publicChallengesCount?: number;
  onGoogleLogin: () => Promise<void>;
  onPasswordLogin: (email: string, password: string) => Promise<void>;
  onClaimAdmin: (name: string, email: string, password: string) => Promise<void>;
  onOpenPublicGames: () => void;
  onOpenStudentRegistration: () => void;
}

export default function LoginPortal({
  settings,
  needsAdminSetup,
  serverAuthAvailable,
  publicChallengesCount = 0,
  onGoogleLogin,
  onPasswordLogin,
  onClaimAdmin,
  onOpenPublicGames,
  onOpenStudentRegistration,
}: LoginPortalProps) {
  const [authTab, setAuthTab] = useState<"google" | "credentials">("google");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminName, setAdminName] = useState("المدير العام");
  const [adminEmail, setAdminEmail] = useState("mor.j580@gmail.com");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const safeLogo = sanitizeImageUrl(
    settings.logoPath || settings.logo_path,
    DEFAULT_SCHOOL_LOGO
  );
  const schoolNameAr =
    settings.school_name_ar ||
    "مدرسة الإمامين الجوادين (عليهما السلام) الدينية للبراعم والأولاد";
  const schoolNameEn = settings.school_name_en || "Al-Imamain Al-Jawadain School";

  const handleGoogleClick = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGoogleLogin();
    } catch (err: any) {
      setError(err?.message || "تعذر تسجيل الدخول عبر حساب Google.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("الرجاء إدخال البريد الإلكتروني وكلمة المرور.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onPasswordLogin(email.trim(), password);
    } catch (err: any) {
      setError(err?.message || "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPassword.length < 8) {
      setError("يجب أن تتكون كلمة مرور المدير من 8 أحرف على الأقل.");
      return;
    }
    if (adminPassword !== adminPasswordConfirm) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onClaimAdmin(
        adminName.trim() || "المدير العام",
        adminEmail.trim(),
        adminPassword
      );
    } catch (err: any) {
      setError(err?.message || "تعذر إعداد حساب المدير.");
    } finally {
      setLoading(false);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setAuthTab((prev) => (prev === "google" ? "credentials" : "google"));
      setError(null);
    }
  };

  return (
    <main
      id="login-portal-root"
      className="min-h-screen w-full bg-[#FAF8F3] text-[#1E2A27] flex flex-col lg:grid lg:grid-cols-[55fr_45fr] selection:bg-[#C8963E]/30 selection:text-[#0E3B33]"
    >
      {/* RIGHT PANEL (55% on Desktop) / TOP BRAND HEADER (on Mobile): Deep Academy Emerald */}
      <section
        aria-label="الهوية المؤسسية وبوابة المسابقات"
        className="relative bg-[#0E3B33] text-[#FAF8F3] flex flex-col justify-between px-4 py-5 sm:px-8 sm:py-6 lg:px-12 lg:py-8 border-b lg:border-b-0 lg:border-l border-[#C8963E]/25 overflow-hidden"
      >
        {/* Subtle Repeating Islamic Geometric Star Lattice Pattern */}
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="emerald-islamic-lattice"
              width="76"
              height="76"
              patternUnits="userSpaceOnUse"
            >
              <g fill="none" stroke="#C8963E" strokeWidth="0.65">
                <rect x="22" y="22" width="32" height="32" />
                <rect
                  x="22"
                  y="22"
                  width="32"
                  height="32"
                  transform="rotate(45 38 38)"
                />
                <circle cx="38" cy="38" r="7" strokeOpacity="0.6" />
                <path d="M0 38H15M61 38H76M38 0V15M38 61V76" strokeOpacity="0.55" />
                <path
                  d="M0 0L12 12M76 0L64 12M0 76L12 64M76 76L64 64"
                  strokeOpacity="0.45"
                />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#emerald-islamic-lattice)" />
        </svg>

        {/* Minimalist Islamic Pointed Arch & Octagonal Star Watermark */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 800"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none select-none absolute -left-16 -bottom-16 lg:-left-24 lg:-bottom-24 w-[280px] h-[360px] lg:w-[520px] lg:h-[680px] opacity-[0.065] text-[#C8963E]"
        >
          <path
            d="M300 40C430 130 510 260 510 430V760H90V430C90 260 170 130 300 40Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M300 95C405 170 465 280 465 430V760H135V430C135 280 195 170 300 95Z"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M300 155C375 215 415 305 415 430V760H185V430C185 305 225 215 300 155Z"
            stroke="currentColor"
            strokeWidth="1"
          />
          <circle cx="300" cy="360" r="110" stroke="currentColor" strokeWidth="1" />
          <rect
            x="222"
            y="282"
            width="156"
            height="156"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <rect
            x="222"
            y="282"
            width="156"
            height="156"
            transform="rotate(45 300 360)"
            stroke="currentColor"
            strokeWidth="0.9"
          />
        </svg>

        {/* Slim Top Utility Bar */}
        <header className="relative z-10 flex items-center justify-between gap-4 pb-3 lg:pb-4 border-b border-[#195348]">
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full bg-[#C8963E] shrink-0"
              aria-hidden="true"
            />
            <span
              className="text-[12px] leading-[18px] font-medium text-[#BFECE0] tracking-wide"
              dir="ltr"
            >
              {schoolNameEn}
            </span>
          </div>
        </header>

        {/* School Identity & Brief Intro */}
        <div className="relative z-10 flex flex-col gap-5 lg:gap-6 my-auto py-5 lg:py-6">
          <div className="flex items-center gap-4 lg:gap-6">
            {/* Circular School Crest */}
            <div className="w-[72px] h-[72px] lg:w-24 lg:h-24 rounded-full overflow-hidden border-2 border-[#C8963E]/65 bg-[#195348] shadow-md shrink-0">
              <img
                src={safeLogo}
                alt="شعار مدرسة الإمامين الجوادين (عليهما السلام)"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="flex flex-col gap-1 min-w-0">
              <h1 className="text-[20px] leading-[30px] sm:text-[24px] sm:leading-[34px] lg:text-[28px] lg:leading-[40px] font-semibold text-[#FAF8F3] text-balance">
                {schoolNameAr}
              </h1>
              <p
                className="hidden sm:block text-[12px] leading-[18px] font-medium text-[#FFEEDA]/90 pt-1"
                dir="ltr"
              >
                {schoolNameEn}
              </p>
            </div>
          </div>

          <div className="border-r-2 border-[#C8963E]/70 pr-3 lg:pr-4 flex flex-col gap-1 max-w-prose">
            <h2 className="text-[16px] leading-[24px] lg:text-[18px] lg:leading-[28px] font-medium text-[#FAF8F3]">
              البوابة الرقمية للمدرسة
            </h2>
            <p className="text-[14px] leading-[22px] lg:text-[16px] lg:leading-[26px] font-normal text-[#BFECE0]/95">
              بوابة الإدارة والأساتذة والطلاب، بالإضافة إلى ساحة المسابقات العامة
              المفتوحة للجميع.
            </p>
          </div>
        </div>

        {/* Desktop Public Competitions & Games Card (Inside Emerald Panel) */}
        <section
          id="competitions-portal-desktop"
          aria-labelledby="competitions-heading-desktop"
          className="hidden lg:block relative z-10"
        >
          <article className="p-6 rounded-[12px] bg-[#195348] text-white border border-[#C8963E]/40 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0E3B33] border border-[#C8963E]/45 text-[#FFEEDA]">
                <Trophy
                  className="w-4 h-4 text-[#C8963E] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[18px] font-medium tabular-nums">
                  {publicChallengesCount === 1
                    ? "تتوفر حالياً مسابقة عامة واحدة مفتوحة للمشاركة"
                    : publicChallengesCount === 2
                    ? "تتوفر حالياً مسابقتان عامتان مفتوحتان للمشاركة"
                    : publicChallengesCount > 2 && publicChallengesCount <= 10
                    ? `تتوفر حالياً ${publicChallengesCount} مسابقات عامة مفتوحة للمشاركة`
                    : publicChallengesCount > 10
                    ? `تتوفر حالياً ${publicChallengesCount} مسابقة عامة مفتوحة للمشاركة`
                    : "مسابقات وتحديات ثقافية مفتوحة للجميع"}
                </span>
              </div>
            </div>

            <header className="flex flex-col gap-1">
              <h3
                id="competitions-heading-desktop"
                className="text-[20px] leading-[30px] font-semibold text-[#FAF8F3]"
              >
                بوابة المسابقات والألعاب
              </h3>
              <p className="text-[14px] leading-[22px] font-normal text-[#BFECE0] max-w-prose">
                شارك مباشرة في المسابقات العامة وسجّل اسمك في لوحة المتصدرين دون
                الحاجة لتسجيل الدخول.
              </p>
            </header>

            <footer className="pt-1 flex items-center">
              <button
                type="button"
                onClick={onOpenPublicGames}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-[8px] bg-[#C8963E] text-[#0E3B33] text-[14px] leading-[20px] font-medium hover:bg-[#FFEEDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BFECE0] transition-colors duration-150 shadow-sm cursor-pointer"
              >
                <span>الدخول إلى الألعاب والمسابقات</span>
                <ArrowLeft className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </footer>
          </article>
        </section>
      </section>

      {/* LEFT PANEL (45% on Desktop) / MIDDLE & BOTTOM (on Mobile): Warm Alabaster Ivory */}
      <section
        aria-label="منطقة تسجيل الدخول"
        className="relative bg-[#FAF8F3] text-[#1E2A27] flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-8 flex-1 overflow-hidden"
      >
        {/* Whisper-Subtle Geometric Lattice Ornament on Ivory Surface */}
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.032]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="ivory-islamic-lattice"
              width="92"
              height="92"
              patternUnits="userSpaceOnUse"
            >
              <g fill="none" stroke="#0E3B33" strokeWidth="0.6">
                <polygon points="46,10 82,46 46,82 10,46" />
                <rect x="28" y="28" width="36" height="36" />
                <circle cx="46" cy="46" r="6" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#ivory-islamic-lattice)" />
        </svg>

        {/* Desktop Top-Left Subtle Label */}
        <div className="hidden lg:flex relative z-10 items-center justify-end h-8">
          <span className="text-[12px] leading-[18px] font-medium text-[#5B6B66]">
            نظام الدخول الموحّد
          </span>
        </div>

        {/* Centered Login Module */}
        <div className="relative z-10 w-full max-w-[440px] mx-auto my-auto flex flex-col gap-6 py-2 lg:py-6">
          <header className="flex flex-col gap-1">
            <h2 className="text-[26px] leading-[36px] lg:text-[34px] lg:leading-[48px] font-semibold text-[#1E2A27]">
              تسجيل الدخول
            </h2>
            <p className="text-[14px] leading-[22px] lg:text-[16px] lg:leading-[26px] font-normal text-[#5B6B66]">
              للمدير والكادر التدريسي والطلاب المسجلين في المدرسة
            </p>
          </header>

          {/* Interactive 2-Tab Segmented Switcher */}
          <div className="w-full flex flex-col gap-5 lg:gap-6">
            <div
              role="tablist"
              aria-label="طريقة تسجيل الدخول"
              className="grid grid-cols-2 p-1 rounded-[10px] bg-[#F2F1EC] border border-[#E4E2DD] gap-1"
            >
              <button
                role="tab"
                id="tab-google"
                aria-selected={authTab === "google"}
                aria-controls="panel-google"
                tabIndex={authTab === "google" ? 0 : -1}
                type="button"
                onClick={() => {
                  setAuthTab("google");
                  setError(null);
                }}
                onKeyDown={handleTabKeyDown}
                className={`px-3 py-2 rounded-[6px] text-[14px] leading-[20px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B33] cursor-pointer whitespace-nowrap ${
                  authTab === "google"
                    ? "bg-[#FFFFFF] text-[#0E3B33] shadow-sm"
                    : "text-[#5B6B66] hover:text-[#1E2A27]"
                }`}
              >
                حساب Google
              </button>
              <button
                role="tab"
                id="tab-credentials"
                aria-selected={authTab === "credentials"}
                aria-controls="panel-credentials"
                tabIndex={authTab === "credentials" ? 0 : -1}
                type="button"
                onClick={() => {
                  setAuthTab("credentials");
                  setError(null);
                }}
                onKeyDown={handleTabKeyDown}
                className={`px-3 py-2 rounded-[6px] text-[14px] leading-[20px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B33] cursor-pointer whitespace-nowrap ${
                  authTab === "credentials"
                    ? "bg-[#FFFFFF] text-[#0E3B33] shadow-sm"
                    : "text-[#5B6B66] hover:text-[#1E2A27]"
                }`}
              >
                البريد وكلمة المرور
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#BA1A1A]/30 text-[#BA1A1A] text-[13px] leading-[20px] font-medium p-3.5 rounded-[8px] flex items-start gap-2.5 text-right"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Panel 1: Google Sign-In */}
            {authTab === "google" ? (
              <div
                role="tabpanel"
                id="panel-google"
                aria-labelledby="tab-google"
                className="flex flex-col gap-4"
              >
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-3 w-full px-6 py-3.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] shadow-sm hover:bg-[#F2F1EC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B33] transition-colors duration-150 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw
                        className="w-5 h-5 animate-spin text-[#0E3B33]"
                        aria-hidden="true"
                      />
                      <span className="text-[14px] leading-[20px] font-medium text-[#1E2A27]">
                        جاري التحقق من الحساب...
                      </span>
                    </>
                  ) : (
                    <>
                      {/* Official Multi-Color Google 'G' Logo SVG */}
                      <svg
                        className="w-5 h-5 shrink-0"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          fill="#EA4335"
                        />
                      </svg>
                      <span className="text-[14px] leading-[20px] font-medium text-[#1E2A27]">
                        تسجيل الدخول بحساب Google
                      </span>
                    </>
                  )}
                </button>

                <div className="flex items-start gap-2.5 p-4 rounded-[8px] bg-[#F2F1EC]/75 border border-[#E4E2DD]">
                  <Info
                    className="w-[18px] h-[18px] text-[#0E3B33] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-[14px] leading-[22px] font-normal text-[#5B6B66]">
                    للدخول كأستاذ أو طالب، يجب أن يكون بريدك الإلكتروني مضافاً
                    مسبقاً من قبل إدارة المدرسة.
                  </p>
                </div>
              </div>
            ) : needsAdminSetup && serverAuthAvailable ? (
              /* Panel 2A: First-Run Director Setup (Server Mode) */
              <form
                role="tabpanel"
                id="panel-credentials"
                aria-labelledby="tab-credentials"
                onSubmit={handleClaimAdminSubmit}
                className="flex flex-col gap-4"
              >
                <div className="p-4 rounded-[8px] bg-[#FFEEDA]/65 border border-[#C8963E]/40 text-right space-y-1">
                  <h3 className="text-[14px] leading-[20px] font-semibold text-[#0E3B33]">
                    الإعداد الأولي لحساب المدير
                  </h3>
                  <p className="text-[13px] leading-[20px] text-[#5B6B66]">
                    قم بتعيين كلمة مرور قوية لحساب المدير للبدء (8 أحرف على
                    الأقل).
                  </p>
                </div>

                <label className="flex flex-col gap-1 w-full">
                  <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                    اسم المدير
                  </span>
                  <input
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] text-[14px] leading-[22px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                    required
                  />
                </label>

                <label className="flex flex-col gap-1 w-full">
                  <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                    البريد الإلكتروني
                  </span>
                  <input
                    type="email"
                    dir="ltr"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] text-[14px] leading-[22px] text-right focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                    required
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 w-full">
                    <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                      كلمة المرور
                    </span>
                    <input
                      type="password"
                      dir="ltr"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/70 text-[14px] leading-[22px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                      required
                      minLength={8}
                    />
                  </label>

                  <label className="flex flex-col gap-1 w-full">
                    <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                      تأكيد كلمة المرور
                    </span>
                    <input
                      type="password"
                      dir="ltr"
                      value={adminPasswordConfirm}
                      onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/70 text-[14px] leading-[22px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                      required
                      minLength={8}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 w-full px-6 py-3.5 rounded-[8px] bg-[#0E3B33] text-[#FAF8F3] text-[14px] leading-[20px] font-medium hover:bg-[#195348] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8963E] transition-colors duration-150 shadow-sm cursor-pointer"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>اعتماد كلمة المرور والدخول</span>
                </button>
              </form>
            ) : (
              /* Panel 2B: Email & Password Sign-In */
              <form
                role="tabpanel"
                id="panel-credentials"
                aria-labelledby="tab-credentials"
                onSubmit={handlePasswordSubmit}
                className="flex flex-col gap-4"
              >
                {!serverAuthAvailable && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-[8px] bg-[#F2F1EC]/75 border border-[#E4E2DD]">
                    <Info
                      className="w-[18px] h-[18px] text-[#0E3B33] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-[13px] leading-[20px] text-[#5B6B66]">
                      على الاستضافة السحابية يُرجى الدخول عبر حساب Google أعلاه.
                    </p>
                  </div>
                )}

                <label className="flex flex-col gap-1 w-full">
                  <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                    البريد الإلكتروني
                  </span>
                  <div className="relative flex items-center">
                    <Mail
                      className="w-[18px] h-[18px] text-[#5B6B66] absolute right-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="email"
                      dir="ltr"
                      placeholder="name@school.edu.iq"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      className="w-full pr-10 pl-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/70 text-[14px] leading-[22px] text-right focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                      required
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1 w-full">
                  <span className="text-[12px] leading-[18px] font-medium text-[#1E2A27]">
                    كلمة المرور
                  </span>
                  <div className="relative flex items-center">
                    <Lock
                      className="w-[18px] h-[18px] text-[#5B6B66] absolute right-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="password"
                      dir="ltr"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      className="w-full pr-10 pl-4 py-2.5 rounded-[8px] bg-[#FFFFFF] text-[#1E2A27] border border-[#C8C6C2] placeholder:text-[#5B6B66]/70 text-[14px] leading-[22px] focus:border-[#0E3B33] focus:ring-1 focus:ring-[#0E3B33] focus:outline-none transition-colors duration-150"
                      required
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 w-full px-6 py-3.5 rounded-[8px] bg-[#0E3B33] text-[#FAF8F3] text-[14px] leading-[20px] font-medium hover:bg-[#195348] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8963E] transition-colors duration-150 shadow-sm cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>جاري التحقق...</span>
                    </>
                  ) : (
                    <span>تسجيل الدخول</span>
                  )}
                </button>
              </form>
            )}

            {/* New Student Self-Registration Entry */}
            <div className="pt-5 border-t border-[#E4E2DD] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] leading-[20px] font-medium text-[#1E2A27]">
                  هل أنت طالب جديد وتود الانضمام للمدرسة؟
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenStudentRegistration}
                className="inline-flex items-center justify-center gap-2.5 w-full px-5 py-3 rounded-[8px] bg-[#FAF8F3] text-[#0E3B33] border border-[#0E3B33]/35 text-[14px] leading-[20px] font-medium hover:bg-[#0E3B33] hover:text-[#FAF8F3] hover:border-[#0E3B33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8963E] transition-colors duration-150 cursor-pointer"
              >
                <UserPlus className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span>تسجيل طالب جديد</span>
              </button>
              <p className="text-[12px] leading-[18px] text-[#5B6B66]">
                تُرسل استمارة التسجيل مباشرة لإدارة المدرسة للمراجعة والموافقة.
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Standalone Public Competitions & Games Card */}
        <section
          id="competitions-portal-mobile"
          aria-labelledby="competitions-heading-mobile"
          className="block lg:hidden relative z-10 w-full max-w-[440px] mx-auto mt-6"
        >
          <article className="relative overflow-hidden p-5 rounded-[12px] bg-[#0E3B33] text-[#FAF8F3] border border-[#C8963E]/40 flex flex-col gap-4">
            <svg
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.06]"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern
                  id="mobile-card-lattice"
                  width="64"
                  height="64"
                  patternUnits="userSpaceOnUse"
                >
                  <g fill="none" stroke="#C8963E" strokeWidth="0.6">
                    <rect x="18" y="18" width="28" height="28" />
                    <rect
                      x="18"
                      y="18"
                      width="28"
                      height="28"
                      transform="rotate(45 32 32)"
                    />
                  </g>
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#mobile-card-lattice)" />
            </svg>

            <div className="relative z-10 inline-flex items-center self-start gap-1.5 px-3 py-1 rounded-full bg-[#195348] border border-[#C8963E]/45 text-[#FFEEDA]">
              <Trophy
                className="w-3.5 h-3.5 text-[#C8963E] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[12px] leading-[18px] font-medium tabular-nums">
                {publicChallengesCount === 1
                  ? "تتوفر حالياً مسابقة عامة واحدة مفتوحة للمشاركة"
                  : publicChallengesCount === 2
                  ? "تتوفر حالياً مسابقتان عامتان مفتوحتان للمشاركة"
                  : publicChallengesCount > 2 && publicChallengesCount <= 10
                  ? `تتوفر حالياً ${publicChallengesCount} مسابقات عامة مفتوحة للمشاركة`
                  : publicChallengesCount > 10
                  ? `تتوفر حالياً ${publicChallengesCount} مسابقة عامة مفتوحة للمشاركة`
                  : "مسابقات وتحديات ثقافية مفتوحة للجميع"}
              </span>
            </div>

            <header className="relative z-10 flex flex-col gap-1">
              <h3
                id="competitions-heading-mobile"
                className="text-[20px] leading-[30px] font-semibold text-[#FAF8F3]"
              >
                بوابة المسابقات والألعاب
              </h3>
              <p className="text-[14px] leading-[22px] font-normal text-[#BFECE0]">
                شارك مباشرة في المسابقات العامة وسجّل اسمك في لوحة المتصدرين دون
                الحاجة لتسجيل الدخول.
              </p>
            </header>

            <footer className="relative z-10 pt-1">
              <button
                type="button"
                onClick={onOpenPublicGames}
                className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-[8px] bg-[#C8963E] text-[#0E3B33] text-[14px] leading-[20px] font-medium hover:bg-[#FFEEDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BFECE0] transition-colors duration-150 shadow-sm cursor-pointer"
              >
                <span>الدخول إلى الألعاب والمسابقات</span>
                <ArrowLeft className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </footer>
          </article>
        </section>

        {/* Subtle Bottom Metadata Footer */}
        <footer className="relative z-10 w-full max-w-[440px] mx-auto pt-4 mt-6 lg:mt-0 border-t border-[#E4E2DD] flex flex-wrap items-center justify-start gap-4">
          <div className="inline-flex items-center gap-1.5 text-[#5B6B66]">
            <Landmark
              className="w-4 h-4 text-[#0E3B33] shrink-0"
              aria-hidden="true"
            />
            <span className="text-[12px] leading-[18px] font-medium" dir="ltr">
              {schoolNameEn}
            </span>
          </div>
        </footer>
      </section>
    </main>
  );
}
