/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  GraduationCap,
  Key,
  Mail,
  ShieldAlert,
  RefreshCw,
  Landmark,
  ShieldCheck,
  UserCheck,
  Gamepad2,
  ArrowLeft,
  Trophy,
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

  const safeLogo = sanitizeImageUrl(settings.logoPath || settings.logo_path, DEFAULT_SCHOOL_LOGO);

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
      await onClaimAdmin(adminName.trim() || "المدير العام", adminEmail.trim(), adminPassword);
    } catch (err: any) {
      setError(err?.message || "تعذر إعداد حساب المدير.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 md:p-8"
      id="login-portal-root"
    >
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Right Identity & Direct Public Competitions Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-8 flex flex-col justify-between gap-8 border border-slate-800">
          <div className="space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white flex items-center justify-center border border-slate-700 shrink-0">
                <img
                  src={safeLogo}
                  alt="شعار المدرسة"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="text-right min-w-0">
                <h1 className="text-base font-black leading-snug text-white">
                  {settings.school_name_ar || "مدرسة الإمامين الجوادين"}
                </h1>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate" dir="ltr">
                  {settings.school_name_en || "Al-Imamain Al-Jawadain School"}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-2 text-right">
              <h2 className="text-xl font-black text-white">البوابة الرقمية للمدرسة</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                بوابة الإدارة والأساتذة والطلاب، بالإضافة إلى ساحة المسابقات العامة المفتوحة للجميع.
              </p>
            </div>
          </div>

          {/* Direct Public Games Entry */}
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-2xl p-5 space-y-4 text-right">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>بوابة المسابقات والألعاب</span>
                </h3>
                <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                  شارك مباشرة في المسابقات العامة وسجّل اسمك في لوحة المتصدرين دون الحاجة لتسجيل الدخول.
                </p>
              </div>
            </div>

            {publicChallengesCount > 0 && (
              <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300">
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span>تتوفر حالياً {publicChallengesCount} مسابقات عامة مفتوحة للمشاركة</span>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPublicGames}
              className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 text-xs cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4" />
              <span>الدخول إلى الألعاب والمسابقات</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Left Clean Login Panel */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-8 md:p-10 border border-slate-200 flex flex-col justify-center">
          <div className="mb-6 text-right">
            <h2 className="text-2xl font-black text-slate-900">تسجيل الدخول</h2>
            <p className="text-xs text-slate-500 mt-1">
              للمدير والكادر التدريسي والطلاب المسجلين في المدرسة
            </p>
          </div>

          {/* Auth Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthTab("google");
                setError(null);
              }}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition ${
                authTab === "google"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              حساب Google
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab("credentials");
                setError(null);
              }}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition ${
                authTab === "credentials"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              البريد وكلمة المرور
            </button>
          </div>

          {error && (
            <div className="mb-5 bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2.5 text-right">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {authTab === "google" ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={loading}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-black py-3.5 px-5 rounded-2xl transition flex items-center justify-center gap-2.5 text-sm cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق من الحساب...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>تسجيل الدخول بحساب Google</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-right leading-relaxed">
                للدخول كأستاذ أو طالب، يجب أن يكون بريدك الإلكتروني مضافاً مسبقاً من قبل إدارة المدرسة.
              </p>
            </div>
          ) : needsAdminSetup && serverAuthAvailable ? (
            <form onSubmit={handleClaimAdminSubmit} className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-right space-y-1">
                <h3 className="text-xs font-black text-amber-900">
                  الإعداد الأولي لحساب المدير
                </h3>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  قم بتعيين كلمة مرور قوية لحساب المدير للبدء (8 أحرف على الأقل).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">اسم المدير:</label>
                <input
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">البريد الإلكتروني:</label>
                <input
                  type="email"
                  dir="ltr"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">كلمة المرور:</label>
                  <input
                    type="password"
                    dir="ltr"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                    required
                    minLength={8}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">تأكيد كلمة المرور:</label>
                  <input
                    type="password"
                    dir="ltr"
                    value={adminPasswordConfirm}
                    onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                    required
                    minLength={8}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-black py-3 rounded-2xl transition flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>اعتماد كلمة المرور والدخول</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {!serverAuthAvailable && (
                <div className="bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-medium p-3 rounded-xl text-right">
                  على الاستضافة السحابية يُرجى الدخول عبر حساب Google أعلاه.
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">البريد الإلكتروني:</label>
                <div className="relative">
                  <input
                    type="email"
                    dir="ltr"
                    placeholder="name@school.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-4 pr-11 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition"
                    required
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute top-1/2 right-4 transform -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">كلمة المرور:</label>
                <div className="relative">
                  <input
                    type="password"
                    dir="ltr"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-4 pr-11 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition"
                    required
                  />
                  <Key className="w-4 h-4 text-slate-400 absolute top-1/2 right-4 transform -translate-y-1/2" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-black py-3.5 rounded-2xl transition flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق...</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    <span>دخول</span>
                  </>
                )}
              </button>
            </form>
          )}

          <div className="mt-8 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5" />
              <span>{settings.school_name_en || "Al-Imamain Al-Jawadain School"}</span>
            </span>
            <button
              type="button"
              onClick={onOpenPublicGames}
              className="text-slate-600 hover:text-blue-700 font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>تصفح المسابقات كزائر</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
