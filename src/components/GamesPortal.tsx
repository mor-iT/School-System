/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  Gamepad2,
  Brain,
  Flame,
  Trophy,
  Play,
  CheckCircle,
  AlertTriangle,
  ArrowLeft,
  RotateCcw,
  Award,
  Crown,
  Sparkles,
  Lock,
  CheckCircle2,
  Atom,
  Calculator,
  Globe,
  School,
  User,
  Edit3,
  LogIn,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  Student,
  CustomChallenge,
  GamePlayRecord,
  MonthlyChampion,
  GameQuestion,
  SchoolSettings,
} from "../types";
import ConfirmModal, { ConfirmModalState } from "./ConfirmModal";
import {
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_STUDENT_AVATAR,
  sanitizeImageUrl,
} from "../utils/validation";

export interface ChallengeCompletionMeta {
  isPublicChallenge: boolean;
  correctCount: number;
  totalQuestions: number;
}

export interface GuestChallengeSubmission {
  gameId: string;
  playerId: string;
  playerName: string;
  playerNote?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
}

interface GuestProfile {
  id: string;
  name: string;
  note: string;
}

interface GamesPortalProps {
  currentStudent: Student | null;
  isGuestMode?: boolean;
  settings?: SchoolSettings;
  students?: Student[];
  customChallenges?: CustomChallenge[];
  gamePlayRecords?: GamePlayRecord[];
  publicGameRecords?: GamePlayRecord[];
  monthlyChampions?: MonthlyChampion[];
  onCompleteChallenge?: (
    points: number,
    gameId: string,
    meta: ChallengeCompletionMeta
  ) => void;
  onCompleteGuestChallenge?: (
    submission: GuestChallengeSubmission
  ) => Promise<void>;
  onPointsEarned?: (points: number, gameId?: string, timeSpentSeconds?: number) => void;
  onRecordGamePlay?: (record: GamePlayRecord) => void;
  onBackToDashboard?: () => void;
}

const GUEST_STORAGE_KEY = "school_public_guest_profile_v1";

function loadSavedGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === "string" && parsed.id.startsWith("guest-")) {
        return {
          id: parsed.id,
          name: typeof parsed.name === "string" ? parsed.name : "",
          note: typeof parsed.note === "string" ? parsed.note : "",
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const freshId = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { id: freshId, name: "", note: "" };
}

function saveGuestProfile(profile: GuestProfile) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage write errors
  }
}

const DEFAULT_MATH_QUESTIONS: GameQuestion[] = [
  {
    question: "احسب الناتج: 14 + 27",
    options: ["31", "41", "39", "43"],
    correctIndex: 1,
    explanation: "جمع آحاد مع آحاد وعشرات مع عشرات يعطي 41.",
  },
  {
    question: "ما قيمة x في المعادلة: 3x - 5 = 10 ؟",
    options: ["3", "5", "15", "4"],
    correctIndex: 1,
    explanation: "3x = 15 إذن x = 5.",
  },
  {
    question: "احسب: 8 × 7",
    options: ["54", "56", "64", "48"],
    correctIndex: 1,
    explanation: "حاصل ضرب 8 في 7 هو 56.",
  },
  {
    question: "احسب الناتج: 120 ÷ 4",
    options: ["25", "30", "40", "20"],
    correctIndex: 1,
    explanation: "120 مقسومة على 4 تساوي 30.",
  },
  {
    question: "ما هو الجذر التربيعي للعدد 81؟",
    options: ["8", "9", "7", "11"],
    correctIndex: 1,
    explanation: "9 × 9 = 81، إذن الجذر هو 9.",
  },
];

const DEFAULT_CODE_QUESTIONS: GameQuestion[] = [
  {
    question: "ما هي مخرجات الكود التالي في بايثون: print(10 // 3)؟",
    options: ["3.33", "3", "1", "4"],
    correctIndex: 1,
    explanation: "العلامة // تمثل القسمة الصحيحة (بدون باقي)، والناتج هو 3.",
  },
  {
    question: "أي مما يلي يُستخدم لتعريف دالة (Function) في لغة بايثون؟",
    options: ["function", "def", "func", "define"],
    correctIndex: 1,
    explanation: "نستخدم الكلمة المفتاحية def لتعريف الدوال في بايثون.",
  },
  {
    question: "ما هي الطريقة الصحيحة لإضافة عنصر للقائمة (List) في بايثون؟",
    options: [
      "list.add(item)",
      "list.append(item)",
      "list.insert(item)",
      "list.push(item)",
    ],
    correctIndex: 1,
    explanation: "تُستخدم الدالة append لإضافة عنصر لنهاية القائمة.",
  },
  {
    question: "ماذا تعني الحلقة التكرارية for i in range(5)؟",
    options: [
      "تتكرر من 1 إلى 5",
      "تتكرر 5 مرات بدءاً من 0 إلى 4",
      "تتكرر من 0 إلى 5",
      "تتكرر لمالانهاية",
    ],
    correctIndex: 1,
    explanation: "range(5) تولد تسلسلاً من 0 إلى 4 وتكرر الحلقة 5 مرات.",
  },
  {
    question: "ما نوع البيانات للمتغير x = 5.5؟",
    options: ["int", "float", "str", "boolean"],
    correctIndex: 1,
    explanation: "الأرقام العشرية في البرمجة تسمى float.",
  },
];

const DEFAULT_SCIENCE_QUESTIONS: GameQuestion[] = [
  {
    question: "ما هو الغاز الأساسي المساعد على الاشتعال والتنفس؟",
    options: ["النيتروجين", "الأكسجين", "ثاني أكسيد الكربون", "الهيدروجين"],
    correctIndex: 1,
    explanation: "الأكسجين غاز يساعد على الاشتعال وهو أساسي للتنفس.",
  },
  {
    question: "ما هي الوحدة الأساسية لقياس القوة في الفيزياء؟",
    options: ["الوات", "النيوتن", "الجول", "الكيلوجرام"],
    correctIndex: 1,
    explanation: "تُقاس القوة بوحدة النيوتن تقديراً للعالم إسحاق نيوتن.",
  },
  {
    question: "ما هي الصيغة الكيميائية للماء؟",
    options: ["CO2", "H2O", "NaCl", "O2"],
    correctIndex: 1,
    explanation: "يتكون الماء من ذرتي هيدروجين وذرة أكسجين H2O.",
  },
  {
    question: "أين تقع الغدة الدرقية في جسم الإنسان؟",
    options: ["في الصدر", "في الرقبة", "في البطن", "في الرأس"],
    correctIndex: 1,
    explanation: "تقع الغدة الدرقية في الجزء الأمامي من الرقبة أسفل حنجرة الصوت.",
  },
  {
    question: "أي الكواكب هو الأقرب إلى الشمس؟",
    options: ["الزهرة", "عطارد", "المريخ", "المشتري"],
    correctIndex: 1,
    explanation: "عطارد هو الكوكب الأقرب للشمس في المجموعة الشمسية.",
  },
];

export default function GamesPortal({
  currentStudent,
  isGuestMode = false,
  settings,
  customChallenges = [],
  gamePlayRecords = [],
  publicGameRecords = [],
  monthlyChampions = [],
  onCompleteChallenge,
  onCompleteGuestChallenge,
  onPointsEarned,
  onRecordGamePlay,
  onBackToDashboard,
}: GamesPortalProps) {
  const effectiveGuest = isGuestMode || !currentStudent;

  // Built-in standard challenges (open to everyone)
  const defaultChallenges: CustomChallenge[] = useMemo(
    () => [
      {
        id: "math-default",
        title: "تحدي الرياضيات السريع",
        description:
          "اختبر سرعتك الحسابية وقدراتك العقلية في حل المعادلات الأساسية والجبر تحت ضغط الوقت.",
        pointsPerQuestion: 15,
        timePerQuestion: 12,
        questionsCount: 5,
        iconType: "brain",
        badgeText: "5 أسئلة متدرجة الصعوبة",
        allowMultipleAttempts: true,
        visibility: "public",
        colorTheme: "amber",
        questions: DEFAULT_MATH_QUESTIONS,
        createdAt: "2026-01-01",
      },
      {
        id: "code-default",
        title: "منطق البرمجة (Python)",
        description:
          "طوّر مهاراتك في التفكير المنطقي ولغة بايثون. تعلم كيفية قراءة الكود وتوقع المخرجات والحلول البرمجية.",
        pointsPerQuestion: 20,
        timePerQuestion: 12,
        questionsCount: 5,
        iconType: "code",
        badgeText: "للمبتدئين والمحترفين",
        allowMultipleAttempts: true,
        visibility: "public",
        colorTheme: "blue",
        questions: DEFAULT_CODE_QUESTIONS,
        createdAt: "2026-01-01",
      },
      {
        id: "science-default",
        title: "مختبر العلوم والفيزياء",
        description:
          "اكتشف أسرار الطبيعة والفيزياء والكيمياء عبر أسئلة علمية شيقة تغذي العقل وتعطيك نقاطاً سريعة.",
        pointsPerQuestion: 15,
        timePerQuestion: 12,
        questionsCount: 5,
        iconType: "science",
        badgeText: "حقائق وتجارب تفاعلية",
        allowMultipleAttempts: true,
        visibility: "public",
        colorTheme: "emerald",
        questions: DEFAULT_SCIENCE_QUESTIONS,
        createdAt: "2026-01-01",
      },
    ],
    []
  );

  // Guests only see built-in public challenges + director challenges with visibility === 'public'
  const visibleCustomChallenges = useMemo(() => {
    if (effectiveGuest) {
      return customChallenges.filter((c) => c.visibility === "public");
    }
    return customChallenges;
  }, [customChallenges, effectiveGuest]);

  const allChallenges = useMemo(
    () => [...visibleCustomChallenges, ...defaultChallenges],
    [visibleCustomChallenges, defaultChallenges]
  );

  // Deduplicated combined leaderboard records (school + public)
  const mergedRecords = useMemo(() => {
    const map = new Map<string, GamePlayRecord>();
    publicGameRecords.forEach((r) => {
      const key = r.id.startsWith("pub-") ? r.id.slice(4) : r.id;
      map.set(key, r);
    });
    gamePlayRecords.forEach((r) => {
      if (!map.has(r.id)) {
        map.set(r.id, { ...r, playerType: r.playerType || "school" });
      }
    });
    return Array.from(map.values());
  }, [gamePlayRecords, publicGameRecords]);

  // Guest identity state
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => loadSavedGuestProfile());
  const [showGuestNameModal, setShowGuestNameModal] = useState(false);
  const [pendingChallenge, setPendingChallenge] = useState<CustomChallenge | null>(null);
  const [guestNameDraft, setGuestNameDraft] = useState(guestProfile.name);
  const [guestNoteDraft, setGuestNoteDraft] = useState(guestProfile.note);
  const [guestFormError, setGuestFormError] = useState<string | null>(null);

  // Active game session states
  const [activeChallenge, setActiveChallenge] = useState<CustomChallenge | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [timeLeft, setTimeLeft] = useState(12);
  const [gameOver, setGameOver] = useState(false);
  const [totalSessionPoints, setTotalSessionPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [guestSaveStatus, setGuestSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [guestSaveError, setGuestSaveError] = useState<string | null>(null);

  // Filters & modals
  const [challengeFilter, setChallengeFilter] = useState<"all" | "public" | "school_only">("all");
  const [selectedLeaderboardChallenge, setSelectedLeaderboardChallenge] =
    useState<CustomChallenge | null>(null);
  const [leaderboardFilter, setLeaderboardFilter] = useState<"all" | "school" | "guest">("all");
  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [modalState, setModalState] = useState<ConfirmModalState>({
    open: false,
    title: "",
    message: "",
  });

  const activePlayerId = effectiveGuest ? guestProfile.id : currentStudent!.id;
  const currentQuestions = activeChallenge?.questions || [];
  const currentQuestion = currentQuestions[currentQuestionIdx];

  const displayedChallenges = useMemo(() => {
    if (effectiveGuest || challengeFilter === "all") return allChallenges;
    return allChallenges.filter((c) => {
      const vis = c.visibility === "public" ? "public" : "school_only";
      return vis === challengeFilter;
    });
  }, [allChallenges, challengeFilter, effectiveGuest]);

  // Timer effect
  useEffect(() => {
    if (!activeChallenge || gameOver || isAnswered) return;

    if (timeLeft === 0) {
      handleAnswerSelect(-1);
      return;
    }

    const timer = setTimeout(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [timeLeft, activeChallenge, gameOver, isAnswered]);

  const launchChallengeDirectly = (challenge: CustomChallenge) => {
    if (!challenge.allowMultipleAttempts) {
      const alreadyPlayed = mergedRecords.some(
        (r) => r.gameId === challenge.id && r.studentId === activePlayerId
      );
      if (alreadyPlayed) {
        setModalState({
          open: true,
          title: "مسابقة مخصصة لمرة واحدة",
          message: "عذراً، هذه المسابقة مخصصة للمشاركة مرة واحدة فقط، وقد قمت بإكمالها مسبقاً.",
          confirmLabel: "حسناً",
          variant: "info",
        });
        return;
      }
    }

    setActiveChallenge(challenge);
    setCurrentQuestionIdx(0);
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setTimeLeft(challenge.timePerQuestion || 12);
    setGameOver(false);
    setGuestSaveStatus("idle");
    setGuestSaveError(null);
  };

  const startNewChallenge = (challenge: CustomChallenge) => {
    if (effectiveGuest && guestProfile.name.trim().length < 2) {
      setPendingChallenge(challenge);
      setGuestNameDraft(guestProfile.name);
      setGuestNoteDraft(guestProfile.note);
      setGuestFormError(null);
      setShowGuestNameModal(true);
      return;
    }
    launchChallengeDirectly(challenge);
  };

  const handleSaveGuestIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = guestNameDraft.trim();
    if (trimmedName.length < 2) {
      setGuestFormError("يرجى كتابة اسمك (حرفين على الأقل) لكي تُحفظ نتيجتك في لوحة المتصدرين.");
      return;
    }
    const nextProfile: GuestProfile = {
      id: guestProfile.id,
      name: trimmedName.slice(0, 60),
      note: guestNoteDraft.trim().slice(0, 50),
    };
    setGuestProfile(nextProfile);
    saveGuestProfile(nextProfile);
    setShowGuestNameModal(false);
    setGuestFormError(null);

    if (pendingChallenge) {
      const target = pendingChallenge;
      setPendingChallenge(null);
      launchChallengeDirectly(target);
    }
  };

  const handleAnswerSelect = (index: number) => {
    if (isAnswered || !activeChallenge || !currentQuestion) return;
    setSelectedAnswer(index);
    setIsAnswered(true);

    const isCorrect = index === currentQuestion.correctIndex;
    if (isCorrect) {
      const addedPoints = activeChallenge.pointsPerQuestion || 15;
      const streakBonus = streak >= 2 ? 5 : 0;
      const finalAward = addedPoints + streakBonus;

      setScore((prev) => prev + finalAward);
      setCorrectCount((prev) => prev + 1);
      setTotalSessionPoints((prev) => prev + finalAward);
      setStreak((prev) => prev + 1);
    } else {
      setStreak(0);
    }
  };

  const submitGuestScoreNow = async (
    challenge: CustomChallenge,
    finalScore: number,
    finalCorrect: number,
    totalQ: number
  ) => {
    if (!onCompleteGuestChallenge) return;
    setGuestSaveStatus("saving");
    setGuestSaveError(null);
    try {
      await onCompleteGuestChallenge({
        gameId: challenge.id,
        playerId: guestProfile.id,
        playerName: guestProfile.name.trim(),
        playerNote: guestProfile.note.trim() || undefined,
        score: finalScore,
        correctCount: finalCorrect,
        totalQuestions: totalQ,
      });
      setGuestSaveStatus("saved");
    } catch (err: any) {
      setGuestSaveStatus("error");
      setGuestSaveError(err?.message || "تعذر حفظ النتيجة الآن، يمكنك المحاولة مجدداً.");
    }
  };

  const nextQuestion = () => {
    if (!activeChallenge) return;
    if (currentQuestionIdx + 1 < currentQuestions.length) {
      setCurrentQuestionIdx((prev) => prev + 1);
      setSelectedAnswer(null);
      setIsAnswered(false);
      setTimeLeft(activeChallenge.timePerQuestion || 12);
    } else {
      setGameOver(true);
      const totalQ = Math.max(1, currentQuestions.length);
      const isPublic = activeChallenge.visibility === "public";

      if (effectiveGuest) {
        submitGuestScoreNow(activeChallenge, score, correctCount, totalQ);
      } else if (onCompleteChallenge) {
        onCompleteChallenge(score, activeChallenge.id, {
          isPublicChallenge: isPublic,
          correctCount,
          totalQuestions: totalQ,
        });
      } else {
        if (onPointsEarned) onPointsEarned(score, activeChallenge.id);
        if (onRecordGamePlay && currentStudent) {
          onRecordGamePlay({
            id: `rec-${Date.now()}`,
            gameId: activeChallenge.id,
            studentId: currentStudent.id,
            studentName: currentStudent.name,
            studentAvatar: sanitizeImageUrl(currentStudent.avatar, DEFAULT_STUDENT_AVATAR),
            playerType: "school",
            score,
            correctCount,
            totalQuestions: totalQ,
            date: new Date().toISOString().split("T")[0],
          });
        }
      }
    }
  };

  const handleCloseGame = () => {
    setActiveChallenge(null);
  };

  const renderChallengeIcon = (iconType: string, className = "w-7 h-7") => {
    switch (iconType) {
      case "brain":
        return <Brain className={className} />;
      case "code":
        return <Gamepad2 className={className} />;
      case "science":
        return <Atom className={className} />;
      case "math":
        return <Calculator className={className} />;
      case "trophy":
        return <Trophy className={className} />;
      default:
        return <Sparkles className={className} />;
    }
  };

  const getThemeClasses = (theme: string) => {
    switch (theme) {
      case "amber":
        return {
          pillBg: "bg-amber-50 text-amber-800 border border-amber-100",
          iconBg: "text-amber-600 bg-amber-50",
          iconBorder: "border-amber-200",
          buttonBg: "bg-[#d97706] hover:bg-[#b45309] text-white",
          accentColor: "text-amber-600",
        };
      case "blue":
        return {
          pillBg: "bg-blue-50 text-blue-800 border border-blue-100",
          iconBg: "text-blue-600 bg-blue-50",
          iconBorder: "border-blue-200",
          buttonBg: "bg-[#2563eb] hover:bg-[#1d4ed8] text-white",
          accentColor: "text-blue-600",
        };
      case "emerald":
        return {
          pillBg: "bg-emerald-50 text-emerald-800 border border-emerald-100",
          iconBg: "text-emerald-600 bg-emerald-50",
          iconBorder: "border-emerald-200",
          buttonBg: "bg-[#059669] hover:bg-[#047857] text-white",
          accentColor: "text-emerald-600",
        };
      case "purple":
        return {
          pillBg: "bg-purple-50 text-purple-800 border border-purple-100",
          iconBg: "text-purple-600 bg-purple-50",
          iconBorder: "border-purple-200",
          buttonBg: "bg-[#7c3aed] hover:bg-[#6d28d9] text-white",
          accentColor: "text-purple-600",
        };
      case "rose":
        return {
          pillBg: "bg-rose-50 text-rose-800 border border-rose-100",
          iconBg: "text-rose-600 bg-rose-50",
          iconBorder: "border-rose-200",
          buttonBg: "bg-[#e11d48] hover:bg-[#be123c] text-white",
          accentColor: "text-rose-600",
        };
      default:
        return {
          pillBg: "bg-blue-50 text-blue-800 border border-blue-100",
          iconBg: "text-blue-600 bg-blue-50",
          iconBorder: "border-blue-200",
          buttonBg: "bg-[#2563eb] hover:bg-[#1d4ed8] text-white",
          accentColor: "text-blue-600",
        };
    }
  };

  const getChallengeLeaderboard = (
    challengeId: string,
    filter: "all" | "school" | "guest" = "all"
  ) => {
    return mergedRecords
      .filter((r) => {
        if (r.gameId !== challengeId) return false;
        const pType = r.playerType === "guest" ? "guest" : "school";
        if (filter !== "all" && pType !== filter) return false;
        return true;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 25);
  };

  const safeLogo = sanitizeImageUrl(
    settings?.logoPath || settings?.logo_path,
    DEFAULT_SCHOOL_LOGO
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="p-4 md:p-8 max-w-6xl mx-auto text-right" id="games-portal-root">
        <ConfirmModal
          state={modalState}
          onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        />

        {/* Top Header Card */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 bg-white p-5 md:p-6 rounded-3xl shadow-xs border border-slate-200">
          <div className="flex items-center gap-3.5">
            {effectiveGuest ? (
              <div className="w-12 h-12 rounded-2xl overflow-hidden border border-slate-200 shrink-0 bg-white">
                <img
                  src={safeLogo}
                  alt="شعار المدرسة"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-6 h-6 text-blue-600" />
              </div>
            )}
            <div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900" id="portal-title">
                بوابة المسابقات والألعاب التعليمية
              </h1>
              <p className="text-slate-500 text-xs mt-0.5">
                {effectiveGuest
                  ? settings?.school_name_ar || "المسابقات العامة المفتوحة للجميع"
                  : "أجب في الوقت المحدد، واجمع النقاط لرفع مستواك والمنافسة على الصدارة."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            {effectiveGuest ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPendingChallenge(null);
                    setGuestNameDraft(guestProfile.name);
                    setGuestNoteDraft(guestProfile.note);
                    setGuestFormError(null);
                    setShowGuestNameModal(true);
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-slate-600" />
                  <span>
                    {guestProfile.name ? `المتسابق: ${guestProfile.name}` : "أدخل اسمك للمشاركة"}
                  </span>
                  <Edit3 className="w-3 h-3 text-slate-500" />
                </button>

                {onBackToDashboard && (
                  <button
                    type="button"
                    onClick={onBackToDashboard}
                    className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    id="back-btn"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>تسجيل دخول المدرسة</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="bg-blue-50 px-4 py-2 rounded-2xl border border-blue-100 flex items-center gap-3">
                  <div>
                    <p className="text-[10px] text-blue-600 font-bold">نقاطك الحالية</p>
                    <p className="text-sm font-black text-blue-900 font-mono tabular-nums" id="user-points">
                      {currentStudent!.gamePoints + totalSessionPoints} نقطة
                    </p>
                  </div>
                  <div className="h-6 w-[1px] bg-blue-200" />
                  <div>
                    <p className="text-[10px] text-blue-600 font-bold">الترتيب المدرسي</p>
                    <p className="text-sm font-black text-blue-900 font-mono tabular-nums" id="user-rank">
                      #{currentStudent!.currentRank}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHallOfFame(true)}
                  className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs px-3.5 py-2.5 rounded-2xl flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Crown className="w-4 h-4 text-amber-600" />
                  <span>أبطال الشهر</span>
                </button>

                {onBackToDashboard && (
                  <button
                    type="button"
                    onClick={onBackToDashboard}
                    className="bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    id="back-btn"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>العودة</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Guest quick welcome banner when name is not set yet */}
        {effectiveGuest && !activeChallenge && !guestProfile.name && (
          <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-right">
              <h2 className="text-xs font-black text-amber-950">
                أهلاً بك ضيفنا الكريم في مسابقات المدرسة العامة
              </h2>
              <p className="text-[11px] text-amber-900/80 mt-0.5">
                أدخل اسمك لمرة واحدة لكي تُحفظ درجاتك وتظهر في لوحة المتصدرين بصفة (زائر عام).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingChallenge(null);
                setGuestFormError(null);
                setShowGuestNameModal(true);
              }}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shrink-0 transition cursor-pointer"
            >
              تسجيل اسم المتسابق
            </button>
          </div>
        )}

        {/* Audience Filter Bar for signed-in school students */}
        {!effectiveGuest && !activeChallenge && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="inline-flex bg-white border border-slate-200 rounded-2xl p-1 gap-1">
              {(
                [
                  { id: "all", label: `جميع التحديات (${allChallenges.length})` },
                  {
                    id: "public",
                    label: `عامة للجميع (${allChallenges.filter((c) => c.visibility === "public").length})`,
                  },
                  {
                    id: "school_only",
                    label: `خاصة بالمدرسة (${allChallenges.filter((c) => c.visibility !== "public").length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChallengeFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    challengeFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Content: List of Challenge Cards OR Active Game Arena */}
        {!activeChallenge ? (
          <div>
            {displayedChallenges.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
                <Gamepad2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="font-bold text-slate-700">لا توجد مسابقات متاحة في هذا التصنيف حالياً.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                {displayedChallenges.map((challenge) => {
                  const theme = getThemeClasses(challenge.colorTheme);
                  const isPublic = challenge.visibility === "public";
                  const alreadyCompleted =
                    !challenge.allowMultipleAttempts &&
                    mergedRecords.some(
                      (r) => r.gameId === challenge.id && r.studentId === activePlayerId
                    );
                  const myBestRecord = mergedRecords
                    .filter((r) => r.gameId === challenge.id && r.studentId === activePlayerId)
                    .sort((a, b) => b.score - a.score)[0];
                  const participantsCount = mergedRecords.filter(
                    (r) => r.gameId === challenge.id
                  ).length;

                  return (
                    <div
                      key={challenge.id}
                      className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between group"
                    >
                      {/* Top Bar */}
                      <div className="p-5 pb-3 flex justify-between items-center gap-2">
                        <div className="flex flex-col items-start gap-1.5">
                          <span className={`text-xs font-black px-3 py-1 rounded-full ${theme.pillBg}`}>
                            +{challenge.pointsPerQuestion} نقطة / سؤال
                          </span>
                          <span
                            className={`text-[11px] font-bold flex items-center gap-1 ${
                              isPublic ? "text-emerald-700" : "text-indigo-700"
                            }`}
                          >
                            {isPublic ? (
                              <>
                                <Globe className="w-3.5 h-3.5" />
                                <span>مسابقة عامة للجميع</span>
                              </>
                            ) : (
                              <>
                                <School className="w-3.5 h-3.5" />
                                <span>خاصة بطلاب المدرسة فقط</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center border ${theme.iconBg} ${theme.iconBorder} shrink-0`}
                        >
                          {renderChallengeIcon(challenge.iconType, `w-6 h-6 ${theme.accentColor}`)}
                        </div>
                      </div>

                      {/* Body Content */}
                      <div className="px-5 py-3 flex-grow">
                        <h3 className="text-lg font-black text-slate-900 mb-2">
                          {challenge.title}
                        </h3>
                        <p className="text-slate-500 text-xs mb-4 leading-relaxed">
                          {challenge.description}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-bold bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <span>{challenge.timePerQuestion || 12} ثانية للسؤال</span>
                          <span>
                            {challenge.badgeText ||
                              `${challenge.questionsCount || challenge.questions.length} أسئلة`}
                          </span>
                        </div>

                        {alreadyCompleted ? (
                          <div className="mt-3 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold py-1.5 px-3 rounded-xl flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>
                              أكملت المسابقة مسبقاً (نتيجتك: {myBestRecord?.score || 0} نقطة)
                            </span>
                          </div>
                        ) : (
                          !challenge.allowMultipleAttempts && (
                            <div className="mt-3 bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold py-1.5 px-3 rounded-xl flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>تحدي رسمي يُلعب لمرة واحدة فقط</span>
                            </div>
                          )
                        )}
                      </div>

                      {/* Footer Action Buttons */}
                      <div className="p-5 pt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => startNewChallenge(challenge)}
                          disabled={alreadyCompleted}
                          className={`w-full font-black py-3 px-4 rounded-2xl flex items-center justify-center gap-2 transition cursor-pointer ${
                            alreadyCompleted
                              ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                              : `${theme.buttonBg}`
                          }`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>{alreadyCompleted ? "تم اجتياز المسابقة" : "دخول المسابقة"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardFilter("all");
                            setSelectedLeaderboardChallenge(challenge);
                          }}
                          className="w-full text-slate-600 hover:text-slate-900 text-[11px] font-bold py-1.5 flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Trophy className="w-3.5 h-3.5 text-amber-500" />
                          <span>
                            لوحة المتصدرين
                            {participantsCount > 0 ? ` (${participantsCount} مشاركة)` : ""}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Session Summary Notification */}
            {totalSessionPoints > 0 && (
              <div className="bg-slate-900 text-white p-6 rounded-3xl text-center mb-6">
                <Trophy className="w-10 h-10 mx-auto mb-2 text-amber-400" />
                <h4 className="text-lg font-black mb-1">أداء مميز في هذه الجلسة!</h4>
                <p className="text-slate-300 text-xs">
                  {effectiveGuest
                    ? `جمعت +${totalSessionPoints} نقطة باسم "${guestProfile.name}" وتم حفظ نتائجك في لوحة المتصدرين.`
                    : `جمعت +${totalSessionPoints} نقطة جديدة تمت إضافتها لرصيدك السحابي فوراً.`}
                </p>
              </div>
            )}
          </div>
        ) : (
          /* Active Game Arena */
          <div
            className="bg-white border border-slate-200 rounded-3xl shadow-xs p-6 md:p-8"
            id="game-arena"
          >
            {!gameOver ? (
              <div>
                {/* Question Header Status */}
                <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-100 pb-4 mb-6">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400">
                      السؤال {currentQuestionIdx + 1} من {currentQuestions.length}
                    </span>
                    <h2 className="text-lg font-black text-slate-900 mt-0.5">
                      {activeChallenge.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {streak >= 2 && (
                      <div className="flex items-center gap-1 bg-orange-100 text-orange-700 px-3 py-1.5 rounded-xl text-xs font-bold">
                        <Flame className="w-3.5 h-3.5" />
                        <span>سلسلة {streak}</span>
                      </div>
                    )}

                    <div
                      className={`px-3.5 py-1.5 rounded-xl font-black text-xs font-mono tabular-nums ${
                        timeLeft <= 4
                          ? "bg-red-50 text-red-600 border border-red-200"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {timeLeft} ثانية
                    </div>

                    <div className="bg-blue-50 text-blue-700 border border-blue-100 px-3.5 py-1.5 rounded-xl font-black text-xs font-mono tabular-nums">
                      {score} نقطة
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-100 h-2 rounded-full mb-8 overflow-hidden">
                  <div
                    className="bg-blue-600 h-full transition-all duration-300"
                    style={{
                      width: `${(currentQuestionIdx / Math.max(1, currentQuestions.length)) * 100}%`,
                    }}
                  />
                </div>

                {/* Question Text */}
                <div className="bg-slate-50 rounded-3xl p-6 md:p-8 mb-6 text-center border border-slate-200/80">
                  <p
                    className="text-lg md:text-xl font-black text-slate-900 leading-relaxed"
                    id="question-text"
                  >
                    {currentQuestion?.question}
                  </p>
                </div>

                {/* Options Grid */}
                <div
                  className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-6"
                  id="options-container"
                >
                  {currentQuestion?.options.map((option, idx) => {
                    let btnStyle =
                      "bg-white border-slate-200 text-slate-800 hover:bg-slate-50 cursor-pointer";
                    let isCorrectStyle = false;

                    if (isAnswered) {
                      if (idx === currentQuestion.correctIndex) {
                        btnStyle =
                          "bg-emerald-50 border-emerald-500 text-emerald-900 font-bold ring-2 ring-emerald-200";
                        isCorrectStyle = true;
                      } else if (idx === selectedAnswer) {
                        btnStyle =
                          "bg-red-50 border-red-500 text-red-900 font-bold ring-2 ring-red-200";
                      } else {
                        btnStyle = "bg-white border-slate-100 text-slate-400 opacity-60";
                      }
                    }

                    return (
                      <button
                        type="button"
                        key={idx}
                        disabled={isAnswered}
                        onClick={() => handleAnswerSelect(idx)}
                        className={`text-right p-4 rounded-2xl border text-sm transition-all duration-200 ${btnStyle} flex items-center justify-between font-bold`}
                      >
                        <span>{option}</span>
                        {isAnswered && isCorrectStyle && (
                          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                        )}
                        {isAnswered &&
                          idx === selectedAnswer &&
                          idx !== currentQuestion.correctIndex && (
                            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                          )}
                      </button>
                    );
                  })}
                </div>

                {/* Timeout Alert */}
                {isAnswered && selectedAnswer === -1 && (
                  <div className="mb-6 p-3.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-2xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      انتهى الوقت المحدد ({activeChallenge.timePerQuestion || 12} ثانية) دون اختيار إجابة.
                    </span>
                  </div>
                )}

                {/* Educational Explanation */}
                {isAnswered && currentQuestion?.explanation && (
                  <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 mb-6">
                    <p className="text-xs font-black text-blue-900 mb-1">الشرح والتوضيح:</p>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      {currentQuestion.explanation}
                    </p>
                  </div>
                )}

                {/* Next Question / Finish */}
                {isAnswered && (
                  <button
                    type="button"
                    onClick={nextQuestion}
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-3.5 rounded-2xl transition flex items-center justify-center gap-2 text-xs cursor-pointer"
                    id="next-question-btn"
                  >
                    <span>
                      {currentQuestionIdx + 1 === currentQuestions.length
                        ? "عرض النتيجة النهائية وحفظ الدرجة"
                        : "السؤال التالي"}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              /* Game Over Scorecard */
              <div className="text-center py-8">
                <Trophy className="w-14 h-14 mx-auto text-amber-500 mb-3" />
                <h3 className="text-2xl font-black text-slate-900 mb-1">اكتملت المسابقة بنجاح!</h3>
                <p className="text-slate-500 text-xs mb-6 max-w-md mx-auto">
                  {effectiveGuest
                    ? `شكراً لمشاركتك يا ${guestProfile.name}.`
                    : "أحسنت! تم تسجيل نقاطك وتحديث رصيدك في المدرسة."}
                </p>

                <div className="bg-slate-50 border border-slate-200 p-6 rounded-3xl max-w-sm mx-auto mb-6 text-xs font-bold">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500">المشارك:</span>
                    <span className="text-slate-900 font-black">
                      {effectiveGuest ? guestProfile.name : currentStudent!.name}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500">صفة المشارك:</span>
                    <span
                      className={`font-black ${
                        effectiveGuest ? "text-amber-700" : "text-blue-700"
                      }`}
                    >
                      {effectiveGuest ? "زائر عام (من خارج المدرسة)" : "طالب بالمدرسة (موثّق)"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500">الإجابات الصحيحة:</span>
                    <span className="text-emerald-600 font-black font-mono tabular-nums">
                      {correctCount} / {currentQuestions.length}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500">الدرجة المحققة:</span>
                    <span className="text-blue-600 font-black font-mono tabular-nums">
                      +{score} نقطة
                    </span>
                  </div>
                  {!effectiveGuest && (
                    <>
                      <div className="h-[1px] bg-slate-200 my-3" />
                      <div className="flex justify-between items-center">
                        <span className="text-slate-800 font-black">إجمالي الرصيد:</span>
                        <span className="text-base font-black text-indigo-700 font-mono tabular-nums">
                          {currentStudent!.gamePoints + totalSessionPoints} نقطة
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {effectiveGuest && (
                  <div className="max-w-sm mx-auto mb-6">
                    {guestSaveStatus === "saving" && (
                      <div className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold p-3 rounded-2xl flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>جاري حفظ درجتك في لوحة المتصدرين...</span>
                      </div>
                    )}
                    {guestSaveStatus === "saved" && (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-3 rounded-2xl flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تم حفظ نتيجتك بنجاح في لوحة المتصدرين</span>
                      </div>
                    )}
                    {guestSaveStatus === "error" && (
                      <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-2xl space-y-2">
                        <p>{guestSaveError}</p>
                        <button
                          type="button"
                          onClick={() =>
                            submitGuestScoreNow(
                              activeChallenge,
                              score,
                              correctCount,
                              Math.max(1, currentQuestions.length)
                            )
                          }
                          className="bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 rounded-xl text-[11px] font-black cursor-pointer"
                        >
                          إعادة محاولة الحفظ
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row justify-center gap-3 max-w-md mx-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setLeaderboardFilter("all");
                      setSelectedLeaderboardChallenge(activeChallenge);
                    }}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-xs transition cursor-pointer"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>عرض لوحة المتصدرين</span>
                  </button>
                  {activeChallenge.allowMultipleAttempts && (
                    <button
                      type="button"
                      onClick={() => launchChallengeDirectly(activeChallenge)}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-xs transition cursor-pointer"
                      id="retry-game-btn"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>إعادة اللعب</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseGame}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-xs transition cursor-pointer"
                    id="back-lobby-btn"
                  >
                    <Gamepad2 className="w-4 h-4" />
                    <span>قائمة المسابقات</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Guest Name Registration Modal */}
        {showGuestNameModal && (
          <div
            onClick={() => {
              setShowGuestNameModal(false);
              setPendingChallenge(null);
            }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 md:p-7 max-w-md w-full border border-slate-200 shadow-2xl text-right"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <User className="w-5 h-5 text-amber-600" />
                  <h3 className="text-base font-black text-slate-900">
                    تسجيل اسم المتسابق
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowGuestNameModal(false);
                    setPendingChallenge(null);
                  }}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>

              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                أدخل اسمك ليظهر في نتائج المسابقة ولوحة المتصدرين (سيُميَّز حسابك تلقائياً بصفة{" "}
                <span className="font-bold text-slate-700">زائر عام</span>).
              </p>

              {guestFormError && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-xl">
                  {guestFormError}
                </div>
              )}

              <form onSubmit={handleSaveGuestIdentity} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    الاسم الكامل أو اللقب: <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={guestNameDraft}
                    onChange={(e) => setGuestNameDraft(e.target.value)}
                    placeholder="مثال: علي حسين"
                    maxLength={60}
                    required
                    autoFocus
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    المدينة أو الصفة (اختياري):
                  </label>
                  <input
                    type="text"
                    value={guestNoteDraft}
                    onChange={(e) => setGuestNoteDraft(e.target.value)}
                    placeholder="مثال: بغداد / ولي أمر / ضيف"
                    maxLength={50}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-2xl text-xs transition cursor-pointer"
                >
                  {pendingChallenge ? "حفظ الاسم وبدء المسابقة" : "حفظ بيانات المتسابق"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Challenge Specific Leaderboard Modal (School Students + External Guests) */}
        {selectedLeaderboardChallenge && (
          <div
            onClick={() => setSelectedLeaderboardChallenge(null)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 max-w-lg w-full border border-slate-200 shadow-2xl text-right"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 truncate">
                      المتصدرون: {selectedLeaderboardChallenge.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      يظهر بجانب كل مشارك هل هو طالب بالمدرسة أم زائر عام
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLeaderboardChallenge(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>

              {/* Affiliation Filter */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-4">
                {(
                  [
                    { id: "all", label: "الكل" },
                    { id: "school", label: "طلاب المدرسة" },
                    { id: "guest", label: "الزوار" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLeaderboardFilter(f.id)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      leaderboardFilter === f.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(() => {
                const leaders = getChallengeLeaderboard(
                  selectedLeaderboardChallenge.id,
                  leaderboardFilter
                );
                if (leaders.length === 0) {
                  return (
                    <div className="py-10 text-center text-slate-400 text-xs">
                      <Sparkles className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p>لا توجد نتائج مسجلة في هذا التصنيف بعد. كن أول المشاركين!</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {leaders.map((record, idx) => {
                      const isSchoolStudent = record.playerType !== "guest";
                      return (
                        <div
                          key={record.id || idx}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border text-xs ${
                            idx === 0
                              ? "bg-amber-50/60 border-amber-200"
                              : "bg-white border-slate-100"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 text-center font-black text-slate-700 font-mono tabular-nums shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 shrink-0">
                              <img
                                src={sanitizeImageUrl(
                                  record.studentAvatar,
                                  DEFAULT_STUDENT_AVATAR
                                )}
                                alt=""
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-black text-slate-900 truncate">
                                {record.studentName}
                              </p>
                              <div className="flex items-center gap-1.5 text-[10px] font-bold mt-0.5">
                                {isSchoolStudent ? (
                                  <span className="text-blue-700 flex items-center gap-0.5">
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>طالب بالمدرسة</span>
                                  </span>
                                ) : (
                                  <span className="text-amber-700 flex items-center gap-0.5">
                                    <Globe className="w-3 h-3" />
                                    <span>زائر عام</span>
                                  </span>
                                )}
                                {record.playerNote && (
                                  <span className="text-slate-400 truncate">
                                    • {record.playerNote}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-left shrink-0">
                            <p className="font-black text-blue-700 font-mono tabular-nums">
                              +{record.score} نقطة
                            </p>
                            {record.totalQuestions ? (
                              <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                {record.correctCount ?? 0}/{record.totalQuestions} صح
                              </p>
                            ) : (
                              <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                                {record.date}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Monthly Champions Hall of Fame Modal (School Students) */}
        {!effectiveGuest && showHallOfFame && (
          <div
            onClick={() => setShowHallOfFame(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 md:p-8 max-w-xl w-full border border-slate-200 shadow-2xl text-right max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-5">
                <div className="flex items-center gap-2">
                  <Crown className="w-6 h-6 text-amber-500" />
                  <div>
                    <h3 className="text-base font-black text-slate-800">
                      لوحة شرف أبطال الأشهر السابقة
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      السجل التاريخي للطلاب المتوجين بالمركز الأول شهرياً
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHallOfFame(false)}
                  className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>

              {monthlyChampions.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <Award className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <h4 className="font-bold text-slate-600 mb-1">الموسم الحالي لا يزال مستمراً!</h4>
                  <p>سيقوم مدير المدرسة بتتويج بطل هذا الشهر وأرشفة الإنجازات بنهاية الدورة الشهرية.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {monthlyChampions.map((champ) => (
                    <div
                      key={champ.id}
                      className="p-4 bg-amber-50/70 border border-amber-200 rounded-3xl"
                    >
                      <div className="flex justify-between items-center mb-3 border-b border-amber-200/60 pb-2">
                        <span className="bg-amber-500 text-white text-[10px] font-black px-3 py-0.5 rounded-full">
                          بطل شهر: {champ.monthName}
                        </span>
                        <span className="text-[10px] text-amber-800 font-bold font-mono tabular-nums">
                          {champ.date}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-2.5 bg-white rounded-2xl border border-amber-300 mb-2">
                        <div className="flex items-center gap-3">
                          <span className="font-black text-amber-600">#1</span>
                          <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-amber-400">
                            <img
                              src={sanitizeImageUrl(
                                champ.champion.avatar,
                                DEFAULT_STUDENT_AVATAR
                              )}
                              alt=""
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div>
                            <span className="text-xs font-black text-slate-800 block">
                              {champ.champion.name}
                            </span>
                            <span className="text-[9px] text-amber-700 font-bold">
                              بطل المدرسة الأول
                            </span>
                          </div>
                        </div>
                        <span className="text-xs font-black text-amber-600 font-mono tabular-nums">
                          {champ.champion.points} نقطة
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        {champ.runnerUp && (
                          <div className="p-2 bg-white/80 rounded-xl flex items-center justify-between">
                            <span className="font-bold text-slate-700">
                              #2 {champ.runnerUp.name}
                            </span>
                            <span className="text-slate-500 font-black font-mono tabular-nums">
                              {champ.runnerUp.points} ن
                            </span>
                          </div>
                        )}
                        {champ.thirdPlace && (
                          <div className="p-2 bg-white/80 rounded-xl flex items-center justify-between">
                            <span className="font-bold text-slate-700">
                              #3 {champ.thirdPlace.name}
                            </span>
                            <span className="text-slate-500 font-black font-mono tabular-nums">
                              {champ.thirdPlace.points} ن
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
