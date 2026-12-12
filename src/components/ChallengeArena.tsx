import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Heart,
  Flame,
  Star,
  Lock,
  Check,
  Trophy,
  Sparkles,
  X,
  ArrowRight,
  RotateCcw,
  Zap,
  Crown,
  CheckCircle2,
  XCircle,
  Shuffle,
  Play,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ChallengeProgress, ChallengeStageRecord, UserStats } from '../types';
import {
  CHALLENGE_STAGES,
  CHALLENGE_UNITS,
  ChallengeQuestion,
  ChallengeStageConfig,
  DAILY_MIX_STAGE,
  MatchPairsQuestion,
  SingleChoiceQuestion,
  generateStageQuestions,
} from '../utils/challengeGenerator';
import {
  awardChallengeXp,
  loadChallengeProgress,
  saveChallengeProgress,
} from '../utils/storage';
import { getTodayString } from '../utils/date';
import { sound } from '../utils/sound';

interface ChallengeArenaProps {
  onStatsUpdated: (stats: UserStats) => void;
}

const MAX_HEARTS = 5;

const SUBJECT_STYLES: Record<
  'herbs' | 'formulas' | 'acupoints' | 'mixed',
  { label: string; pill: string; border: string }
> = {
  herbs: {
    label: '🌿 中药',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    border: 'border-emerald-200',
  },
  formulas: {
    label: '🍵 方剂',
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    border: 'border-amber-200',
  },
  acupoints: {
    label: '📍 针灸',
    pill: 'bg-teal-50 text-teal-800 border-teal-200',
    border: 'border-teal-200',
  },
  mixed: {
    label: '✨ 三科合参',
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    border: 'border-indigo-200',
  },
};

// Horizontal S-curve offsets for Duolingo-style winding path
const PATH_OFFSETS = [0, 56, 72, 16, -56, -72, -16, 56, 72, 16, -56, 0];

export const ChallengeArena: React.FC<ChallengeArenaProps> = ({
  onStatsUpdated,
}) => {
  const [challengeProgress, setChallengeProgress] = useState<ChallengeProgress>(
    () => loadChallengeProgress()
  );

  // Preview popover stage on the map
  const [selectedStageId, setSelectedStageId] = useState<number | null>(null);

  // Active Gameplay State
  const [activeStage, setActiveStage] = useState<ChallengeStageConfig | null>(
    null
  );
  const [questions, setQuestions] = useState<ChallengeQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [initialQuestionCount, setInitialQuestionCount] = useState(0);
  const [retriedIds, setRetriedIds] = useState<Set<string>>(new Set());
  const [subjectStats, setSubjectStats] = useState({
    herbs: { correct: 0, total: 0 },
    formulas: { correct: 0, total: 0 },
    acupoints: { correct: 0, total: 0 },
  });

  // Single choice state
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  // Match pairs state
  const [shuffledRightIds, setShuffledRightIds] = useState<string[]>([]);
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [activeRightId, setActiveRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongPairFlash, setWrongPairFlash] = useState<{
    leftId: string;
    rightId: string;
  } | null>(null);

  // Check / Feedback Drawer State
  const [checkState, setCheckState] = useState<'idle' | 'correct' | 'wrong'>(
    'idle'
  );
  const [gameStatus, setGameStatus] = useState<
    'map' | 'playing' | 'failed' | 'victory'
  >('map');
  const [victorySummary, setVictorySummary] = useState<{
    stars: number;
    accuracy: number;
    xpEarned: number;
    unlockedNext: boolean;
  } | null>(null);

  const currentQuestion = questions[qIndex] || null;

  // Prepare shuffled right column whenever a match_pairs question becomes active
  useEffect(() => {
    if (currentQuestion && currentQuestion.kind === 'match_pairs') {
      const ids = currentQuestion.pairs.map((p) => p.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      setShuffledRightIds(ids);
      setActiveLeftId(null);
      setActiveRightId(null);
      setMatchedIds(new Set());
      setWrongPairFlash(null);
    }
  }, [currentQuestion]);

  const startStage = useCallback((stage: ChallengeStageConfig) => {
    const generated = generateStageQuestions(stage);
    setActiveStage(stage);
    setQuestions(generated);
    setInitialQuestionCount(generated.length);
    setQIndex(0);
    setHearts(MAX_HEARTS);
    setCombo(0);
    setMaxCombo(0);
    setFirstTryCorrect(0);
    setRetriedIds(new Set());
    setSubjectStats({
      herbs: { correct: 0, total: 0 },
      formulas: { correct: 0, total: 0 },
      acupoints: { correct: 0, total: 0 },
    });
    setSelectedOption(null);
    setCheckState('idle');
    setVictorySummary(null);
    setSelectedStageId(null);
    setGameStatus('playing');
    sound.playCardFlip();
  }, []);

  const handleFinishVictory = useCallback(
    (finalHearts: number, finalFirstTryCorrect: number) => {
      if (!activeStage) return;
      sound.playCheckInFanfare();

      const accuracy = Math.min(
        100,
        Math.round(
          (finalFirstTryCorrect / Math.max(1, initialQuestionCount)) * 100
        )
      );
      const stars = finalHearts >= 5 ? 3 : finalHearts >= 3 ? 2 : 1;
      const xpEarned = activeStage.xpReward + stars * 10;

      const updatedStats = awardChallengeXp(xpEarned);
      onStatsUpdated(updatedStats);

      const prev = loadChallengeProgress();
      const today = getTodayString();
      let unlockedNext = false;

      if (activeStage.id === 0) {
        const nextProgress: ChallengeProgress = {
          ...prev,
          totalChallengesCleared: prev.totalChallengesCleared + 1,
          dailyMixClearedCount: prev.dailyMixClearedCount + 1,
        };
        saveChallengeProgress(nextProgress);
        setChallengeProgress(nextProgress);
      } else {
        const existingRecord = prev.stages[activeStage.id];
        const nextUnlocked = Math.min(
          CHALLENGE_STAGES.length,
          Math.max(prev.unlockedStageId, activeStage.id + 1)
        );
        if (nextUnlocked > prev.unlockedStageId) {
          unlockedNext = true;
        }
        const nextProgress: ChallengeProgress = {
          ...prev,
          unlockedStageId: nextUnlocked,
          totalChallengesCleared: prev.totalChallengesCleared + 1,
          stages: {
            ...prev.stages,
            [activeStage.id]: {
              stageId: activeStage.id,
              stars: Math.max(existingRecord?.stars || 0, stars),
              bestAccuracy: Math.max(
                existingRecord?.bestAccuracy || 0,
                accuracy
              ),
              completedCount: (existingRecord?.completedCount || 0) + 1,
              lastPlayedAt: today,
            },
          },
        };
        saveChallengeProgress(nextProgress);
        setChallengeProgress(nextProgress);
      }

      setVictorySummary({ stars, accuracy, xpEarned, unlockedNext });
      setGameStatus('victory');
    },
    [activeStage, initialQuestionCount, onStatsUpdated]
  );

  // Evaluate single choice submission
  const handleCheckSingleChoice = useCallback(() => {
    if (
      !currentQuestion ||
      currentQuestion.kind !== 'single_choice' ||
      selectedOption === null ||
      checkState !== 'idle'
    ) {
      return;
    }

    const isCorrect = selectedOption === currentQuestion.correctIndex;
    const isRetry = retriedIds.has(currentQuestion.id);

    if (!isRetry) {
      setSubjectStats((prev) => ({
        ...prev,
        [currentQuestion.subject]: {
          correct: prev[currentQuestion.subject].correct + (isCorrect ? 1 : 0),
          total: prev[currentQuestion.subject].total + 1,
        },
      }));
    }

    if (isCorrect) {
      sound.playFeedbackSound('easy');
      setCheckState('correct');
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((prev) => Math.max(prev, nextCombo));
      if (!isRetry) {
        setFirstTryCorrect((prev) => prev + 1);
      }
    } else {
      sound.playFeedbackSound('again');
      setCheckState('wrong');
      setCombo(0);
      const nextHearts = Math.max(0, hearts - 1);
      setHearts(nextHearts);

      // Add missed question to the end of the queue for review (Duolingo mechanic)
      if (!isRetry && nextHearts > 0) {
        setRetriedIds((prev) => new Set(prev).add(currentQuestion.id));
        setQuestions((prev) => [
          ...prev,
          { ...currentQuestion, id: `${currentQuestion.id}-retry` },
        ]);
      }

      if (nextHearts === 0) {
        setTimeout(() => {
          setGameStatus('failed');
        }, 700);
      }
    }
  }, [currentQuestion, selectedOption, checkState, retriedIds, combo, hearts]);

  // Match Pairs interaction
  const attemptMatch = useCallback(
    (leftId: string, rightId: string, question: MatchPairsQuestion) => {
      if (leftId === rightId) {
        sound.playFeedbackSound('good');
        const nextMatched = new Set(matchedIds);
        nextMatched.add(leftId);
        setMatchedIds(nextMatched);
        setActiveLeftId(null);
        setActiveRightId(null);

        if (nextMatched.size === question.pairs.length) {
          sound.playFeedbackSound('easy');
          const nextCombo = combo + 1;
          setCombo(nextCombo);
          setMaxCombo((prev) => Math.max(prev, nextCombo));
          if (!retriedIds.has(question.id)) {
            setFirstTryCorrect((prev) => prev + 1);
          }
          // Credit each matched subject in stats
          setSubjectStats((prev) => {
            const copy = {
              herbs: { ...prev.herbs },
              formulas: { ...prev.formulas },
              acupoints: { ...prev.acupoints },
            };
            question.pairs.forEach((p) => {
              copy[p.subject].correct += 1;
              copy[p.subject].total += 1;
            });
            return copy;
          });
          setCheckState('correct');
        }
      } else {
        sound.playFeedbackSound('again');
        setWrongPairFlash({ leftId, rightId });
        setCombo(0);
        const nextHearts = Math.max(0, hearts - 1);
        setHearts(nextHearts);
        setTimeout(() => {
          setWrongPairFlash(null);
          setActiveLeftId(null);
          setActiveRightId(null);
          if (nextHearts === 0) {
            setGameStatus('failed');
          }
        }, 420);
      }
    },
    [matchedIds, combo, retriedIds, hearts]
  );

  const handleSelectMatchLeft = (id: string) => {
    if (
      !currentQuestion ||
      currentQuestion.kind !== 'match_pairs' ||
      matchedIds.has(id) ||
      checkState !== 'idle' ||
      wrongPairFlash
    ) {
      return;
    }
    if (activeRightId) {
      attemptMatch(id, activeRightId, currentQuestion);
    } else {
      setActiveLeftId((prev) => (prev === id ? null : id));
    }
  };

  const handleSelectMatchRight = (id: string) => {
    if (
      !currentQuestion ||
      currentQuestion.kind !== 'match_pairs' ||
      matchedIds.has(id) ||
      checkState !== 'idle' ||
      wrongPairFlash
    ) {
      return;
    }
    if (activeLeftId) {
      attemptMatch(activeLeftId, id, currentQuestion);
    } else {
      setActiveRightId((prev) => (prev === id ? null : id));
    }
  };

  // Advance to next question
  const handleContinue = useCallback(() => {
    if (hearts <= 0) {
      setGameStatus('failed');
      return;
    }
    if (qIndex + 1 >= questions.length) {
      handleFinishVictory(hearts, firstTryCorrect);
      return;
    }
    setQIndex((prev) => prev + 1);
    setSelectedOption(null);
    setCheckState('idle');
  }, [hearts, qIndex, questions.length, handleFinishVictory, firstTryCorrect]);

  // Keyboard shortcuts during single-choice gameplay
  useEffect(() => {
    if (gameStatus !== 'playing' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (currentQuestion.kind === 'single_choice' && checkState === 'idle') {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx !== -1 && idx < currentQuestion.options.length) {
          e.preventDefault();
          setSelectedOption(idx);
          return;
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (checkState === 'idle') {
          if (
            currentQuestion.kind === 'single_choice' &&
            selectedOption !== null
          ) {
            handleCheckSingleChoice();
          }
        } else {
          handleContinue();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameStatus,
    currentQuestion,
    checkState,
    selectedOption,
    handleCheckSingleChoice,
    handleContinue,
  ]);

  // Aggregate map statistics
  const totalStarsEarned = useMemo(
    () =>
      (Object.values(challengeProgress.stages) as ChallengeStageRecord[]).reduce(
        (sum, r) => sum + (r.stars || 0),
        0
      ),
    [challengeProgress.stages]
  );
  const clearedStageCount = useMemo(
    () => Object.keys(challengeProgress.stages).length,
    [challengeProgress.stages]
  );

  // ================= 1. VICTORY SCREEN =================
  if (gameStatus === 'victory' && victorySummary && activeStage) {
    const nextStage =
      activeStage.id > 0
        ? CHALLENGE_STAGES.find((s) => s.id === activeStage.id + 1)
        : null;

    return (
      <div className="max-w-xl mx-auto px-4 py-8 sm:py-12 text-stone-900 animate-fade-in">
        <div className="bg-white border-2 border-emerald-200 rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-6">
          {/* Animated Stars */}
          <div className="flex items-center justify-center gap-3 pt-2">
            {[1, 2, 3].map((starNum) => {
              const earned = starNum <= victorySummary.stars;
              return (
                <motion.div
                  key={starNum}
                  initial={{ scale: 0, rotate: -25 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    delay: starNum * 0.14,
                    type: 'spring',
                    stiffness: 300,
                    damping: 18,
                  }}
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center border-2 ${
                    earned
                      ? 'bg-amber-50 border-amber-300 text-amber-500 shadow-md'
                      : 'bg-stone-100 border-stone-200 text-stone-300'
                  } ${starNum === 2 ? '-translate-y-2' : ''}`}
                >
                  <Star
                    size={32}
                    className={earned ? 'fill-amber-400 text-amber-500' : ''}
                  />
                </motion.div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Trophy size={13} />
              <span>
                {activeStage.id === 0
                  ? '每日三科试炼通关'
                  : `第 ${activeStage.id} 关通关成功`}
              </span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-serif font-extrabold text-stone-900">
              {activeStage.title}
            </h2>
            {victorySummary.unlockedNext && nextStage && (
              <p className="text-sm font-bold text-amber-700">
                🎉 已解锁新关卡：第 {nextStage.id} 关 · {nextStage.title}
              </p>
            )}
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
              <span className="text-xs text-stone-600 block mb-0.5">
                获得经验
              </span>
              <span className="text-xl font-extrabold font-mono text-amber-700">
                +{victorySummary.xpEarned}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-xs text-stone-600 block mb-0.5">
                首次正确率
              </span>
              <span className="text-xl font-extrabold font-mono text-emerald-700">
                {victorySummary.accuracy}%
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200">
              <span className="text-xs text-stone-600 block mb-0.5">
                最高连击
              </span>
              <span className="text-xl font-extrabold font-mono text-rose-700">
                {maxCombo} 连
              </span>
            </div>
          </div>

          {/* 3-Subject Breakdown */}
          <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 space-y-2.5 text-left">
            <div className="text-xs font-bold text-stone-600">
              本关三科回顾战绩
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-white border border-emerald-200 rounded-xl p-2.5 text-center">
                <div className="font-bold text-emerald-800">🌿 中药</div>
                <div className="font-mono font-extrabold text-stone-900 mt-0.5">
                  {subjectStats.herbs.correct}/{subjectStats.herbs.total}
                </div>
              </div>
              <div className="bg-white border border-amber-200 rounded-xl p-2.5 text-center">
                <div className="font-bold text-amber-800">🍵 方剂</div>
                <div className="font-mono font-extrabold text-stone-900 mt-0.5">
                  {subjectStats.formulas.correct}/{subjectStats.formulas.total}
                </div>
              </div>
              <div className="bg-white border border-teal-200 rounded-xl p-2.5 text-center">
                <div className="font-bold text-teal-800">📍 针灸</div>
                <div className="font-mono font-extrabold text-stone-900 mt-0.5">
                  {subjectStats.acupoints.correct}/
                  {subjectStats.acupoints.total}
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => setGameStatus('map')}
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 transition-colors cursor-pointer"
            >
              返回闯关地图
            </button>
            {nextStage ? (
              <button
                type="button"
                onClick={() => startStage(nextStage)}
                className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
              >
                <span>挑战下一关</span>
                <ArrowRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startStage(activeStage)}
                className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
              >
                <Shuffle size={17} />
                <span>再来一轮新题</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ================= 2. OUT OF HEARTS SCREEN =================
  if (gameStatus === 'failed' && activeStage) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 text-stone-900 animate-fade-in">
        <div className="bg-white border-2 border-rose-200 rounded-3xl p-7 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 text-rose-500 mx-auto flex items-center justify-center">
            <Heart size={32} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-serif font-extrabold text-stone-900">
              红心耗尽，差一点就通关啦！
            </h2>
            <p className="text-sm text-stone-600">
              刚才遇到的错题已经帮你加深印象，重整旗鼓再战「{activeStage.title}」吧！
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => setGameStatus('map')}
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 transition-colors cursor-pointer"
            >
              返回路线图
            </button>
            <button
              type="button"
              onClick={() => startStage(activeStage)}
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RotateCcw size={17} />
              <span>满血重新挑战</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= 3. ACTIVE GAMEPLAY ARENA =================
  if (gameStatus === 'playing' && activeStage && currentQuestion) {
    const progressPct = Math.round(
      ((qIndex + (checkState !== 'idle' ? 1 : 0)) /
        Math.max(1, questions.length)) *
        100
    );
    const subjectStyle = SUBJECT_STYLES[currentQuestion.subject];

    return (
      <div className="max-w-2xl mx-auto px-4 py-4 sm:py-6 flex flex-col justify-between min-h-[calc(100vh-5.5rem)] text-stone-900">
        {/* Top Gameplay HUD */}
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={() => setGameStatus('map')}
            className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors shrink-0 cursor-pointer"
            title="退出本关"
            aria-label="退出闯关"
          >
            <X size={18} />
          </button>

          {/* Progress Bar */}
          <div className="flex-1">
            <div className="w-full h-3.5 bg-stone-200 rounded-full overflow-hidden p-0.5">
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                initial={false}
                animate={{ width: `${Math.max(6, progressPct)}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
            </div>
          </div>

          {/* Combo Pill */}
          {combo >= 2 && (
            <motion.div
              key={combo}
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-extrabold shrink-0"
            >
              <Flame size={14} className="text-amber-500 fill-amber-500" />
              <span>{combo}</span>
            </motion.div>
          )}

          {/* Hearts */}
          <div
            className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-stone-200 shrink-0"
            title={`剩余红心：${hearts}/${MAX_HEARTS}`}
          >
            <Heart
              size={16}
              className={
                hearts > 0
                  ? 'text-rose-500 fill-rose-500'
                  : 'text-stone-300'
              }
            />
            <span className="font-mono text-xs font-extrabold text-stone-800">
              {hearts}
            </span>
          </div>
        </div>

        {/* Question Card Area */}
        <div className="flex-1 flex flex-col justify-center py-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.22 }}
              className="space-y-5"
            >
              {/* Subject & Progress Tag */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${subjectStyle.pill}`}
                >
                  {currentQuestion.badge}
                </span>
                <span className="text-xs font-mono text-stone-500">
                  {qIndex + 1} / {questions.length}
                  {currentQuestion.id.endsWith('-retry') && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-sans font-bold">
                      错题巩固
                    </span>
                  )}
                </span>
              </div>

              {/* Prompt Title */}
              <h2 className="text-xl sm:text-2xl font-serif font-extrabold text-stone-900 leading-snug">
                {currentQuestion.prompt}
              </h2>

              {/* SINGLE CHOICE UI */}
              {currentQuestion.kind === 'single_choice' && (
                <SingleChoiceBody
                  question={currentQuestion}
                  selectedOption={selectedOption}
                  checkState={checkState}
                  onSelect={(idx) => {
                    if (checkState === 'idle') {
                      setSelectedOption(idx);
                    }
                  }}
                />
              )}

              {/* MATCH PAIRS UI */}
              {currentQuestion.kind === 'match_pairs' && (
                <MatchPairsBody
                  question={currentQuestion}
                  shuffledRightIds={shuffledRightIds}
                  activeLeftId={activeLeftId}
                  activeRightId={activeRightId}
                  matchedIds={matchedIds}
                  wrongPairFlash={wrongPairFlash}
                  onSelectLeft={handleSelectMatchLeft}
                  onSelectRight={handleSelectMatchRight}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Check / Duolingo Feedback Drawer */}
        <div className="mt-6 pt-3">
          {checkState === 'idle' ? (
            currentQuestion.kind === 'single_choice' ? (
              <button
                type="button"
                disabled={selectedOption === null}
                onClick={handleCheckSingleChoice}
                className={`w-full py-4 px-6 rounded-2xl font-serif font-extrabold text-base sm:text-lg transition-all border-b-4 ${
                  selectedOption !== null
                    ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white shadow-md active:translate-y-0.5 cursor-pointer'
                    : 'bg-stone-200 border-stone-300 text-stone-400 cursor-not-allowed'
                }`}
              >
                确认答案
              </button>
            ) : (
              <div className="text-center text-xs text-stone-500 py-2">
                已配对 {matchedIds.size} / {currentQuestion.pairs.length} 组 · 依次点击左、右卡片完成三科连线
              </div>
            )
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-2xl p-4 sm:p-5 border-2 shadow-lg space-y-3 ${
                checkState === 'correct'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {checkState === 'correct' ? (
                    <CheckCircle2
                      size={22}
                      className="text-emerald-600 shrink-0 mt-0.5"
                    />
                  ) : (
                    <XCircle
                      size={22}
                      className="text-rose-600 shrink-0 mt-0.5"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="font-serif font-extrabold text-base">
                      {checkState === 'correct'
                        ? `回答正确！${currentQuestion.explanationTitle}`
                        : `再记一下 · 答案：${currentQuestion.explanationTitle}`}
                    </div>
                    <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-serif">
                      {currentQuestion.explanationBody}
                    </p>
                    {checkState === 'wrong' && hearts > 0 && (
                      <p className="text-[11px] font-bold text-rose-700">
                        已自动加入本关末尾错题巩固队列
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleContinue}
                className={`w-full py-3.5 px-6 rounded-xl font-bold text-white border-b-4 transition-all active:translate-y-0.5 cursor-pointer flex items-center justify-center gap-2 ${
                  checkState === 'correct'
                    ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800'
                    : 'bg-rose-600 hover:bg-rose-500 border-rose-800'
                }`}
              >
                <span>
                  {qIndex + 1 >= questions.length ? '查看通关成绩' : '继续下一题'}
                </span>
                <ArrowRight size={17} />
              </button>
            </motion.div>
          )}
        </div>
      </div>
    );
  }

  // ================= 4. DUOLINGO-STYLE WINDING MAP VIEW =================
  const selectedStage =
    selectedStageId !== null
      ? CHALLENGE_STAGES.find((s) => s.id === selectedStageId) || null
      : null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 text-stone-900 animate-fade-in">
      {/* Header Summary Card */}
      <div className="bg-white border border-stone-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Trophy size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-serif font-extrabold text-stone-900">
                中医三科过关挑战
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                  🌿 中药
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                  🍵 方剂
                </span>
                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-bold">
                  📍 针灸穴位
                </span>
                <span className="text-stone-500 ml-1">同关混合闯关回顾</span>
              </div>
            </div>
          </div>

          {/* Progress Stats Pills */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-center">
              <div className="text-[11px] text-amber-800 font-bold flex items-center justify-center gap-1">
                <Star size={12} className="fill-amber-400 text-amber-500" />
                <span>星级</span>
              </div>
              <div className="font-mono text-base font-extrabold text-stone-900">
                {totalStarsEarned}/{CHALLENGE_STAGES.length * 3}
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-[11px] text-emerald-800 font-bold flex items-center justify-center gap-1">
                <CheckCircle2 size={12} />
                <span>已通关</span>
              </div>
              <div className="font-mono text-base font-extrabold text-stone-900">
                {clearedStageCount}/{CHALLENGE_STAGES.length}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Three-Subject Mix Quick Challenge Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-amber-50/70 to-teal-50 border border-emerald-200/90 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-amber-200 text-amber-600 flex items-center justify-center shadow-xs shrink-0">
              <Zap size={20} className="fill-amber-400 text-amber-600" />
            </div>
            <div>
              <div className="font-serif font-extrabold text-stone-900 text-sm sm:text-base flex items-center gap-2">
                <span>每日三科综合试炼</span>
                {challengeProgress.dailyMixClearedCount > 0 && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800">
                    已完成 {challengeProgress.dailyMixClearedCount} 次
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 mt-0.5">
                全库随机抽取中药、方剂与针灸穴位混合出题（含三科连线配对），每次不重样
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => startStage(DAILY_MIX_STAGE)}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 border-b-4 border-amber-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm transition-all active:translate-y-0.5 shrink-0 cursor-pointer"
          >
            <Play size={15} className="fill-white" />
            <span>立即试炼</span>
          </button>
        </div>
      </div>

      {/* Duolingo-Style Winding Level Path by Unit */}
      <div className="space-y-8">
        {CHALLENGE_UNITS.map((unit) => {
          const unitStages = CHALLENGE_STAGES.filter(
            (s) => s.unitId === unit.id
          );
          const headerStyle =
            unit.theme === 'emerald'
              ? 'from-emerald-600 to-teal-600 border-emerald-700'
              : unit.theme === 'amber'
              ? 'from-amber-600 to-orange-600 border-amber-700'
              : 'from-teal-600 to-cyan-700 border-teal-800';

          return (
            <section key={unit.id} className="space-y-6">
              {/* Chapter Header */}
              <div
                className={`rounded-2xl bg-gradient-to-r ${headerStyle} border-b-4 text-white px-5 py-4 shadow-sm flex items-center justify-between gap-4`}
              >
                <div>
                  <h2 className="font-serif font-extrabold text-lg sm:text-xl tracking-wide">
                    {unit.title}
                  </h2>
                  <p className="text-xs text-white/90 mt-0.5 font-serif">
                    {unit.subtitle}
                  </p>
                </div>
                <span className="text-xs font-mono font-bold px-3 py-1 rounded-xl bg-white/20 backdrop-blur-xs shrink-0">
                  {
                    unitStages.filter((s) => !!challengeProgress.stages[s.id])
                      .length
                  }
                  /{unitStages.length} 关
                </span>
              </div>

              {/* Winding Node Path */}
              <div className="relative py-4 flex flex-col items-center gap-7">
                {unitStages.map((stage) => {
                  const record = challengeProgress.stages[stage.id];
                  const isUnlocked =
                    stage.id <= challengeProgress.unlockedStageId;
                  const isCurrent =
                    stage.id === challengeProgress.unlockedStageId && !record;
                  const isCleared = !!record;
                  const offsetX =
                    PATH_OFFSETS[(stage.id - 1) % PATH_OFFSETS.length];
                  const isSelected = selectedStageId === stage.id;

                  const nodeColorClass = !isUnlocked
                    ? 'bg-stone-200 border-stone-300 text-stone-400'
                    : isCleared
                    ? 'bg-amber-400 hover:bg-amber-300 border-amber-600 text-amber-950'
                    : stage.isBoss
                    ? 'bg-teal-600 hover:bg-teal-500 border-teal-800 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white';

                  return (
                    <div
                      key={stage.id}
                      className="relative flex flex-col items-center"
                      style={{ transform: `translateX(${offsetX}px)` }}
                    >
                      {/* Floating "Start" indicator above current frontier stage */}
                      {isCurrent && (
                        <motion.div
                          animate={{ y: [0, -5, 0] }}
                          transition={{
                            repeat: Infinity,
                            duration: 1.8,
                            ease: 'easeInOut',
                          }}
                          className="mb-2 px-3 py-1 rounded-xl bg-white border-2 border-emerald-500 text-emerald-700 text-xs font-extrabold shadow-sm"
                        >
                          当前关卡 · 点击开始
                        </motion.div>
                      )}

                      {/* Circular 3D Node Button */}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStageId((prev) =>
                            prev === stage.id ? null : stage.id
                          )
                        }
                        className={`relative w-20 h-20 rounded-full border-b-[6px] flex flex-col items-center justify-center transition-all shadow-md active:translate-y-1 cursor-pointer ${nodeColorClass} ${
                          isSelected
                            ? 'ring-4 ring-emerald-300/80 scale-105'
                            : isCurrent
                            ? 'ring-4 ring-emerald-200'
                            : ''
                        }`}
                        aria-label={`第${stage.id}关：${stage.title}`}
                      >
                        {!isUnlocked ? (
                          <Lock size={24} />
                        ) : stage.isBoss ? (
                          <Crown size={26} />
                        ) : isCleared ? (
                          <Check size={28} strokeWidth={3} />
                        ) : (
                          <span className="font-mono text-2xl font-extrabold">
                            {stage.id}
                          </span>
                        )}
                      </button>

                      {/* Stars Row & Label */}
                      <div className="mt-2 text-center">
                        <div className="flex items-center justify-center gap-0.5 mb-0.5">
                          {[1, 2, 3].map((st) => (
                            <Star
                              key={st}
                              size={13}
                              className={
                                record && st <= record.stars
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-stone-300'
                              }
                            />
                          ))}
                        </div>
                        <div
                          className={`text-xs sm:text-sm font-serif font-bold whitespace-nowrap ${
                            isUnlocked ? 'text-stone-900' : 'text-stone-400'
                          }`}
                        >
                          第{stage.id}关 · {stage.title}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Stage Detail Action Sheet Modal when a node is tapped */}
      <AnimatePresence>
        {selectedStage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedStageId(null)}
            className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white border border-stone-200 rounded-3xl p-6 shadow-2xl space-y-4 text-stone-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      第 {selectedStage.id} 关
                    </span>
                    {selectedStage.isBoss && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        综合 Boss 关
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-serif font-extrabold text-stone-900">
                    {selectedStage.title}
                  </h3>
                  <p className="text-xs text-stone-600 mt-1">
                    {selectedStage.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStageId(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-stone-50 border border-stone-200 rounded-2xl p-3 text-center">
                <div>
                  <span className="text-stone-500 block">本关题量</span>
                  <span className="font-mono font-bold text-stone-900 text-sm">
                    {selectedStage.questionCount} 题
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 block">通关奖励</span>
                  <span className="font-mono font-bold text-amber-700 text-sm">
                    +{selectedStage.xpReward} EXP
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 block">最佳记录</span>
                  <span className="font-mono font-bold text-emerald-700 text-sm">
                    {challengeProgress.stages[selectedStage.id]
                      ? `${challengeProgress.stages[selectedStage.id].bestAccuracy}%`
                      : '未通关'}
                  </span>
                </div>
              </div>

              {selectedStage.id <= challengeProgress.unlockedStageId ? (
                <button
                  type="button"
                  onClick={() => startStage(selectedStage)}
                  className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border-b-4 border-emerald-800 text-white font-serif font-extrabold text-base flex items-center justify-center gap-2 shadow-md transition-all active:translate-y-0.5 cursor-pointer"
                >
                  <Sparkles size={18} />
                  <span>
                    {challengeProgress.stages[selectedStage.id]
                      ? '重新挑战本关'
                      : '开始闯关挑战'}
                  </span>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-stone-100 border border-stone-200 text-center text-xs text-stone-600 flex items-center justify-center gap-2">
                  <Lock size={15} className="text-stone-500" />
                  <span>请先通关第 {selectedStage.id - 1} 关以解锁本关</span>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ================= SUBCOMPONENT: SINGLE CHOICE =================
interface SingleChoiceBodyProps {
  question: SingleChoiceQuestion;
  selectedOption: number | null;
  checkState: 'idle' | 'correct' | 'wrong';
  onSelect: (idx: number) => void;
}

const SingleChoiceBody: React.FC<SingleChoiceBodyProps> = ({
  question,
  selectedOption,
  checkState,
  onSelect,
}) => {
  return (
    <div className="space-y-4">
      {question.contextBox && (
        <div className="bg-white border-2 border-stone-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <p className="text-base sm:text-lg font-serif font-bold text-stone-900 leading-relaxed">
            {question.contextBox}
          </p>
          {question.subHint && (
            <p className="text-xs text-stone-500 font-serif">
              {question.subHint}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question.options.map((opt, idx) => {
          const isSelected = selectedOption === idx;
          const isCorrectOption = idx === question.correctIndex;

          let cardClass =
            'bg-white border-stone-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-stone-800';
          if (checkState !== 'idle') {
            if (isCorrectOption) {
              cardClass =
                'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
            } else if (isSelected && !isCorrectOption) {
              cardClass =
                'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-200';
            } else {
              cardClass = 'bg-stone-50 border-stone-200 text-stone-400';
            }
          } else if (isSelected) {
            cardClass =
              'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={checkState !== 'idle'}
              onClick={() => onSelect(idx)}
              className={`p-4 rounded-2xl border-2 border-b-4 text-left transition-all flex items-center gap-3 active:translate-y-0.5 ${cardClass} ${
                checkState === 'idle' ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg border text-xs font-mono font-extrabold flex items-center justify-center shrink-0 ${
                  isSelected
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-stone-100 border-stone-200 text-stone-600'
                }`}
              >
                {idx + 1}
              </span>
              <span className="font-serif font-bold text-sm sm:text-base leading-snug">
                {opt}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT: MIXED MATCH PAIRS =================
interface MatchPairsBodyProps {
  question: MatchPairsQuestion;
  shuffledRightIds: string[];
  activeLeftId: string | null;
  activeRightId: string | null;
  matchedIds: Set<string>;
  wrongPairFlash: { leftId: string; rightId: string } | null;
  onSelectLeft: (id: string) => void;
  onSelectRight: (id: string) => void;
}

const MatchPairsBody: React.FC<MatchPairsBodyProps> = ({
  question,
  shuffledRightIds,
  activeLeftId,
  activeRightId,
  matchedIds,
  wrongPairFlash,
  onSelectLeft,
  onSelectRight,
}) => {
  const pairById = useMemo(() => {
    const map: Record<string, (typeof question.pairs)[number]> = {};
    question.pairs.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [question.pairs]);

  const rightList = shuffledRightIds
    .map((id) => pairById[id])
    .filter(Boolean);

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      {/* Left Column: TCM Names */}
      <div className="space-y-2.5">
        {question.pairs.map((item) => {
          const isMatched = matchedIds.has(item.id);
          const isSelected = activeLeftId === item.id;
          const isWrong = wrongPairFlash?.leftId === item.id;
          const subTag = SUBJECT_STYLES[item.subject];

          return (
            <button
              key={item.id}
              type="button"
              disabled={isMatched}
              onClick={() => onSelectLeft(item.id)}
              className={`w-full p-3.5 rounded-2xl border-2 border-b-4 text-left transition-all flex flex-col gap-1 ${
                isMatched
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 opacity-55 cursor-default'
                  : isWrong
                  ? 'bg-rose-50 border-rose-500 text-rose-900'
                  : isSelected
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200 cursor-pointer'
                  : 'bg-white border-stone-200 hover:border-emerald-400 text-stone-900 cursor-pointer'
              }`}
            >
              <span className="text-[10px] font-bold text-stone-500">
                {subTag.label}
              </span>
              <span className="font-serif font-extrabold text-sm sm:text-base">
                {item.left}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Column: Shuffled Characteristics */}
      <div className="space-y-2.5">
        {rightList.map((item) => {
          const isMatched = matchedIds.has(item.id);
          const isSelected = activeRightId === item.id;
          const isWrong = wrongPairFlash?.rightId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              disabled={isMatched}
              onClick={() => onSelectRight(item.id)}
              className={`w-full p-3.5 min-h-[70px] rounded-2xl border-2 border-b-4 text-left transition-all flex items-center ${
                isMatched
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 opacity-55 cursor-default'
                  : isWrong
                  ? 'bg-rose-50 border-rose-500 text-rose-900'
                  : isSelected
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200 cursor-pointer'
                  : 'bg-white border-stone-200 hover:border-emerald-400 text-stone-800 cursor-pointer'
              }`}
            >
              <span className="font-serif font-semibold text-xs sm:text-sm leading-snug">
                {item.right}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
