import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Heart,
  Flame,
  Star,
  Trophy,
  X,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Play,
  Square,
  CheckSquare,
  Sparkles,
  Award,
  BookOpen,
  Search,
  Volume2,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AcupointItem,
  CardProgress,
  ChallengeProgress,
  FormulaItem,
  HerbItem,
} from '../types';
import { HERB_DATABASE } from '../data/herbs';
import { FORMULA_DATABASE } from '../data/formulas';
import { ACUPOINT_DATABASE } from '../data/acupoints';
import {
  ChallengeQuestion,
  ClozeChipsQuestion,
  DAILY_TRIAL_BASE_XP,
  DAILY_TRIAL_QUESTION_COUNT,
  MatchPairsQuestion,
  MultiSelectQuestion,
  OddOneOutQuestion,
  SingleChoiceQuestion,
  SourceItemRef,
  TOTAL_ACUPOINTS_COUNT,
  TOTAL_ALL_TCM_COUNT,
  TOTAL_FORMULAS_COUNT,
  TOTAL_HERBS_COUNT,
  TrueFalseQuestion,
  generateDailyTrialQuestions,
  generateMasteredReviewQuestions,
} from '../utils/challengeGenerator';
import {
  loadCardProgress,
  loadChallengeProgress,
  saveChallengeProgress,
} from '../utils/storage';
import { sound } from '../utils/sound';

type MasteredReviewEntry =
  | { subject: 'herbs'; item: HerbItem }
  | { subject: 'formulas'; item: FormulaItem }
  | { subject: 'acupoints'; item: AcupointItem };

interface ChallengeArenaProps {
  onCompleteChallengeCheckIn: (
    minutesSpent: number,
    questionsReviewed: number,
    xpEarned: number
  ) => void;
}

const MAX_HEARTS = 6;

const SUBJECT_STYLES: Record<
  'herbs' | 'formulas' | 'acupoints' | 'mixed',
  { label: string; pill: string }
> = {
  herbs: {
    label: '🌿 中药',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  formulas: {
    label: '🍵 方剂',
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  acupoints: {
    label: '📍 针灸',
    pill: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  mixed: {
    label: '✨ 药方穴合参',
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
};

const PROGRESS_MILESTONES = [
  { pct: 0, label: '起步' },
  { pct: 25, label: '初窥门径' },
  { pct: 50, label: '融会贯通' },
  { pct: 75, label: '杏林名家' },
  { pct: 100, label: '大医精诚' },
];

function computeCoveredSets(progress: ChallengeProgress) {
  const herbs = new Set<string>(progress.masteredIds?.herbs || []);
  const formulas = new Set<string>(progress.masteredIds?.formulas || []);
  const acupoints = new Set<string>(progress.masteredIds?.acupoints || []);

  // Also include items already studied/reviewed via flashcards so the 3-subject progress track reflects overall TCM mastery
  const addFromCards = (
    cardMap: Record<string, CardProgress>,
    targetSet: Set<string>
  ) => {
    Object.values(cardMap).forEach((cp) => {
      if (cp && cp.status && cp.status !== 'new') {
        targetSet.add(cp.herbId);
      }
    });
  };

  addFromCards(loadCardProgress('herbs'), herbs);
  addFromCards(loadCardProgress('formulas'), formulas);
  addFromCards(loadCardProgress('acupoints'), acupoints);

  return { herbs, formulas, acupoints };
}

export const ChallengeArena: React.FC<ChallengeArenaProps> = ({
  onCompleteChallengeCheckIn,
}) => {
  const [challengeProgress, setChallengeProgress] = useState<ChallengeProgress>(
    () => loadChallengeProgress()
  );

  // Active Trial Gameplay State
  const [questions, setQuestions] = useState<ChallengeQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [initialQuestionCount, setInitialQuestionCount] = useState(
    DAILY_TRIAL_QUESTION_COUNT
  );
  const [retriedIds, setRetriedIds] = useState<Set<string>>(new Set());
  const [subjectStats, setSubjectStats] = useState({
    herbs: { correct: 0, total: 0 },
    formulas: { correct: 0, total: 0 },
    acupoints: { correct: 0, total: 0 },
  });

  // Collect source items mastered during the active 15-question trial
  const sessionMasteredRef = useRef<SourceItemRef[]>([]);
  const trialStartTimeRef = useRef<number>(Date.now());

  // Per-question answer states
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [selectedMulti, setSelectedMulti] = useState<number[]>([]);
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [clozeSlots, setClozeSlots] = useState<Array<number | null>>([]);

  // Match pairs state
  const [shuffledRightIds, setShuffledRightIds] = useState<string[]>([]);
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [activeRightId, setActiveRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongPairFlash, setWrongPairFlash] = useState<{
    leftId: string;
    rightId: string;
  } | null>(null);

  // Feedback & flow states
  const [checkState, setCheckState] = useState<'idle' | 'correct' | 'wrong'>(
    'idle'
  );
  const [gameStatus, setGameStatus] = useState<
    'overview' | 'playing' | 'failed' | 'victory'
  >('overview');
  const [victorySummary, setVictorySummary] = useState<{
    stars: number;
    accuracy: number;
    xpEarned: number;
    newlyMasteredCount: number;
    totalClearedRuns: number;
  } | null>(null);
  const [trialMode, setTrialMode] = useState<'daily' | 'review'>('daily');

  // Mastered Knowledge Review Hub state
  const [reviewSubjectFilter, setReviewSubjectFilter] = useState<
    'all' | 'herbs' | 'formulas' | 'acupoints'
  >('all');
  const [reviewSearchQuery, setReviewSearchQuery] = useState('');
  const [inspectingIndex, setInspectingIndex] = useState<number | null>(null);
  const reviewHubRef = useRef<HTMLDivElement | null>(null);

  const currentQuestion = questions[qIndex] || null;

  // Compute global 3-subject progress across all herbs + formulas + acupoints
  const coveredSets = useMemo(
    () => computeCoveredSets(challengeProgress),
    [challengeProgress]
  );

  // Build full list of mastered items across all 3 subjects for the Review Hub
  const allMasteredEntries = useMemo<MasteredReviewEntry[]>(() => {
    const entries: MasteredReviewEntry[] = [];
    HERB_DATABASE.forEach((item) => {
      if (coveredSets.herbs.has(item.id)) {
        entries.push({ subject: 'herbs', item });
      }
    });
    FORMULA_DATABASE.forEach((item) => {
      if (coveredSets.formulas.has(item.id)) {
        entries.push({ subject: 'formulas', item });
      }
    });
    ACUPOINT_DATABASE.forEach((item) => {
      if (coveredSets.acupoints.has(item.id)) {
        entries.push({ subject: 'acupoints', item });
      }
    });
    return entries;
  }, [coveredSets]);

  const filteredMasteredEntries = useMemo(() => {
    const q = reviewSearchQuery.trim().toLowerCase();
    return allMasteredEntries.filter((entry) => {
      if (
        reviewSubjectFilter !== 'all' &&
        entry.subject !== reviewSubjectFilter
      ) {
        return false;
      }
      if (!q) return true;
      const item = entry.item;
      const haystackParts: string[] = [
        item.name,
        item.category,
        item.subCategory || '',
      ];
      if (entry.subject === 'herbs') {
        haystackParts.push(
          entry.item.pinyin,
          entry.item.efficacy,
          entry.item.natureFlavor,
          entry.item.channelTropism,
          entry.item.mnemonic
        );
      } else if (entry.subject === 'formulas') {
        haystackParts.push(
          entry.item.source || '',
          entry.item.efficacy,
          entry.item.mnemonic,
          ...(entry.item.composition || []),
          ...(entry.item.indications || [])
        );
      } else {
        haystackParts.push(
          entry.item.code || '',
          entry.item.pinyin || '',
          entry.item.locationText,
          entry.item.specialProperties || '',
          entry.item.mnemonic || ''
        );
      }
      return haystackParts.join(' ').toLowerCase().includes(q);
    });
  }, [allMasteredEntries, reviewSubjectFilter, reviewSearchQuery]);

  const inspectingEntry =
    inspectingIndex !== null &&
    inspectingIndex >= 0 &&
    inspectingIndex < filteredMasteredEntries.length
      ? filteredMasteredEntries[inspectingIndex]
      : null;

  const herbsCovered = Math.min(TOTAL_HERBS_COUNT, coveredSets.herbs.size);
  const formulasCovered = Math.min(
    TOTAL_FORMULAS_COUNT,
    coveredSets.formulas.size
  );
  const acupointsCovered = Math.min(
    TOTAL_ACUPOINTS_COUNT,
    coveredSets.acupoints.size
  );
  const totalCovered = herbsCovered + formulasCovered + acupointsCovered;

  const overallPercent =
    TOTAL_ALL_TCM_COUNT > 0
      ? Number(((totalCovered / TOTAL_ALL_TCM_COUNT) * 100).toFixed(1))
      : 0;
  const herbsPercent =
    TOTAL_HERBS_COUNT > 0
      ? Math.round((herbsCovered / TOTAL_HERBS_COUNT) * 100)
      : 0;
  const formulasPercent =
    TOTAL_FORMULAS_COUNT > 0
      ? Math.round((formulasCovered / TOTAL_FORMULAS_COUNT) * 100)
      : 0;
  const acupointsPercent =
    TOTAL_ACUPOINTS_COUNT > 0
      ? Math.round((acupointsCovered / TOTAL_ACUPOINTS_COUNT) * 100)
      : 0;

  // Reset per-question interactive state whenever currentQuestion changes
  useEffect(() => {
    setSelectedOption(null);
    setSelectedMulti([]);
    setSelectedBool(null);

    if (currentQuestion?.kind === 'cloze_chips') {
      setClozeSlots(currentQuestion.answers.map(() => null));
    } else {
      setClozeSlots([]);
    }

    if (currentQuestion?.kind === 'match_pairs') {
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

  const launchTrialQuestions = useCallback(
    (generated: ChallengeQuestion[], mode: 'daily' | 'review') => {
      if (generated.length === 0) return;
      trialStartTimeRef.current = Date.now();
      sessionMasteredRef.current = [];
      setTrialMode(mode);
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
      setCheckState('idle');
      setVictorySummary(null);
      setInspectingIndex(null);
      setGameStatus('playing');
      sound.playCardFlip();
    },
    []
  );

  const startDailyTrial = useCallback(() => {
    const latestProgress = loadChallengeProgress();
    const sets = computeCoveredSets(latestProgress);
    const generated = generateDailyTrialQuestions(
      sets,
      DAILY_TRIAL_QUESTION_COUNT
    );
    launchTrialQuestions(generated, 'daily');
  }, [launchTrialQuestions]);

  const startMasteredReviewTrial = useCallback(
    (subjectFilter: 'all' | 'herbs' | 'formulas' | 'acupoints' = 'all') => {
      const latestProgress = loadChallengeProgress();
      const sets = computeCoveredSets(latestProgress);
      const generated = generateMasteredReviewQuestions(
        sets,
        DAILY_TRIAL_QUESTION_COUNT,
        subjectFilter
      );
      launchTrialQuestions(generated, 'review');
    },
    [launchTrialQuestions]
  );

  const handleFinishVictory = useCallback(
    (finalHearts: number, finalFirstTryCorrect: number) => {
      sound.playCheckInFanfare();

      const elapsedMinutes = Math.max(
        1,
        Math.round((Date.now() - trialStartTimeRef.current) / 60000)
      );
      const accuracy = Math.min(
        100,
        Math.round(
          (finalFirstTryCorrect / Math.max(1, initialQuestionCount)) * 100
        )
      );
      const stars = finalHearts >= 5 ? 3 : finalHearts >= 3 ? 2 : 1;
      const xpEarned = DAILY_TRIAL_BASE_XP + stars * 15;

      // Persist newly mastered item IDs across all 3 subjects & increment total completed count
      const prev = loadChallengeProgress();
      const prevHerbs = new Set(prev.masteredIds?.herbs || []);
      const prevFormulas = new Set(prev.masteredIds?.formulas || []);
      const prevAcupoints = new Set(prev.masteredIds?.acupoints || []);

      const beforeSets = computeCoveredSets(prev);
      const beforeTotal =
        beforeSets.herbs.size +
        beforeSets.formulas.size +
        beforeSets.acupoints.size;

      sessionMasteredRef.current.forEach((ref) => {
        if (ref.subject === 'herbs') prevHerbs.add(ref.id);
        else if (ref.subject === 'formulas') prevFormulas.add(ref.id);
        else if (ref.subject === 'acupoints') prevAcupoints.add(ref.id);
      });

      const totalClearedRuns = prev.totalChallengesCleared + 1;
      const nextProgress: ChallengeProgress = {
        ...prev,
        totalChallengesCleared: totalClearedRuns,
        bestAccuracy: Math.max(prev.bestAccuracy || 0, accuracy),
        masteredIds: {
          herbs: Array.from(prevHerbs),
          formulas: Array.from(prevFormulas),
          acupoints: Array.from(prevAcupoints),
        },
      };

      saveChallengeProgress(nextProgress);
      setChallengeProgress(nextProgress);

      const afterSets = computeCoveredSets(nextProgress);
      const afterTotal =
        afterSets.herbs.size +
        afterSets.formulas.size +
        afterSets.acupoints.size;
      const newlyMasteredCount = Math.max(0, afterTotal - beforeTotal);

      // Mark daily check-in as completed & record challenge completion count + XP
      onCompleteChallengeCheckIn(elapsedMinutes, initialQuestionCount, xpEarned);

      setVictorySummary({
        stars,
        accuracy,
        xpEarned,
        newlyMasteredCount,
        totalClearedRuns,
      });
      setGameStatus('victory');
    },
    [initialQuestionCount, onCompleteChallengeCheckIn]
  );

  // Common grading helper for non-match questions
  const applyQuestionResult = useCallback(
    (question: ChallengeQuestion, isCorrect: boolean) => {
      const isRetry = retriedIds.has(question.id);

      if (!isRetry && question.subject !== 'mixed') {
        setSubjectStats((prev) => ({
          ...prev,
          [question.subject]: {
            correct: prev[question.subject].correct + (isCorrect ? 1 : 0),
            total: prev[question.subject].total + 1,
          },
        }));
      }

      if (isCorrect) {
        sound.playFeedbackSound('easy');
        setCheckState('correct');
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        sessionMasteredRef.current.push(...question.sourceItems);
        if (!isRetry) {
          setFirstTryCorrect((prev) => prev + 1);
        }
      } else {
        sound.playFeedbackSound('again');
        setCheckState('wrong');
        setCombo(0);
        const nextHearts = Math.max(0, hearts - 1);
        setHearts(nextHearts);

        if (!isRetry && nextHearts > 0) {
          setRetriedIds((prev) => new Set(prev).add(question.id));
          setQuestions((prev) => [
            ...prev,
            { ...question, id: `${question.id}-retry` },
          ]);
        }

        if (nextHearts === 0) {
          setTimeout(() => {
            setGameStatus('failed');
          }, 700);
        }
      }
    },
    [retriedIds, combo, hearts]
  );

  // Check if current answer is ready to submit
  const canSubmit = useMemo(() => {
    if (!currentQuestion || checkState !== 'idle') return false;
    switch (currentQuestion.kind) {
      case 'single_choice':
      case 'odd_one_out':
        return selectedOption !== null;
      case 'multi_select':
        return selectedMulti.length > 0;
      case 'true_false':
        return selectedBool !== null;
      case 'cloze_chips':
        return (
          clozeSlots.length === currentQuestion.answers.length &&
          clozeSlots.every((slot) => slot !== null)
        );
      case 'match_pairs':
        return false;
    }
  }, [
    currentQuestion,
    checkState,
    selectedOption,
    selectedMulti,
    selectedBool,
    clozeSlots,
  ]);

  const handleSubmitCurrent = useCallback(() => {
    if (!currentQuestion || !canSubmit) return;

    if (
      currentQuestion.kind === 'single_choice' ||
      currentQuestion.kind === 'odd_one_out'
    ) {
      applyQuestionResult(
        currentQuestion,
        selectedOption === currentQuestion.correctIndex
      );
      return;
    }

    if (currentQuestion.kind === 'multi_select') {
      const sortedSel = [...selectedMulti].sort((a, b) => a - b);
      const isCorrect =
        sortedSel.length === currentQuestion.correctIndices.length &&
        sortedSel.every((v, i) => v === currentQuestion.correctIndices[i]);
      applyQuestionResult(currentQuestion, isCorrect);
      return;
    }

    if (currentQuestion.kind === 'true_false') {
      applyQuestionResult(
        currentQuestion,
        selectedBool === currentQuestion.isTrue
      );
      return;
    }

    if (currentQuestion.kind === 'cloze_chips') {
      const isCorrect = currentQuestion.answers.every((ans, idx) => {
        const chipIdx = clozeSlots[idx];
        return chipIdx !== null && currentQuestion.chipBank[chipIdx] === ans;
      });
      applyQuestionResult(currentQuestion, isCorrect);
    }
  }, [
    currentQuestion,
    canSubmit,
    selectedOption,
    selectedMulti,
    selectedBool,
    clozeSlots,
    applyQuestionResult,
  ]);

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
          sessionMasteredRef.current.push(...question.sourceItems);
          if (!retriedIds.has(question.id)) {
            setFirstTryCorrect((prev) => prev + 1);
          }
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

  // Cloze chip click handlers
  const handlePickClozeChip = (chipIdx: number) => {
    if (checkState !== 'idle') return;
    if (clozeSlots.includes(chipIdx)) return;
    const emptySlot = clozeSlots.findIndex((s) => s === null);
    if (emptySlot === -1) return;
    setClozeSlots((prev) => {
      const next = [...prev];
      next[emptySlot] = chipIdx;
      return next;
    });
  };

  const handleClearClozeSlot = (slotIdx: number) => {
    if (checkState !== 'idle') return;
    setClozeSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
  };

  // Continue to next question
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
    setCheckState('idle');
  }, [hearts, qIndex, questions.length, handleFinishVictory, firstTryCorrect]);

  // Keyboard shortcuts during gameplay
  useEffect(() => {
    if (gameStatus !== 'playing' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (checkState === 'idle') {
        if (
          currentQuestion.kind === 'single_choice' ||
          currentQuestion.kind === 'odd_one_out'
        ) {
          const idx = ['1', '2', '3', '4'].indexOf(e.key);
          if (idx !== -1 && idx < currentQuestion.options.length) {
            e.preventDefault();
            setSelectedOption(idx);
            return;
          }
        } else if (currentQuestion.kind === 'multi_select') {
          const idx = ['1', '2', '3', '4'].indexOf(e.key);
          if (idx !== -1 && idx < currentQuestion.options.length) {
            e.preventDefault();
            setSelectedMulti((prev) =>
              prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
            );
            return;
          }
        } else if (currentQuestion.kind === 'true_false') {
          if (e.key === '1') {
            e.preventDefault();
            setSelectedBool(true);
            return;
          }
          if (e.key === '2') {
            e.preventDefault();
            setSelectedBool(false);
            return;
          }
        }
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (checkState === 'idle') {
          if (canSubmit) handleSubmitCurrent();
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
    canSubmit,
    handleSubmitCurrent,
    handleContinue,
  ]);

  // ================= 1. VICTORY SCREEN =================
  if (gameStatus === 'victory' && victorySummary) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8 sm:py-10 text-stone-900 animate-fade-in">
        <div className="bg-white border-2 border-emerald-200 rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-6">
          {/* Animated Stars */}
          <div className="flex items-center justify-center gap-3 pt-1">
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

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Trophy size={13} />
                <span>
                  {trialMode === 'review'
                    ? `已掌握知识回顾（${initialQuestionCount} 题）完成`
                    : `每日试炼（${initialQuestionCount} 题）完成`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <CheckCircle2 size={13} />
                <span>
                  今日打卡成功 · 累计 {victorySummary.totalClearedRuns} 次
                </span>
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif font-extrabold text-stone-900">
              {trialMode === 'review' ? '温故知新，功底更牢！' : '功力再进一步！'}
            </h2>
            {victorySummary.newlyMasteredCount > 0 && (
              <p className="text-sm font-bold text-emerald-700">
                本次试炼新攻克 +{victorySummary.newlyMasteredCount}{' '}
                个三科知识点，总进度已更新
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

          {/* Updated Global 3-Subject Progress Mini Bar */}
          <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 space-y-2.5 text-left">
            <div className="flex items-center justify-between text-xs font-bold text-stone-700">
              <span>全部三科总进度</span>
              <span className="font-mono text-emerald-700">
                {totalCovered} / {TOTAL_ALL_TCM_COUNT}（{overallPercent}%）
              </span>
            </div>
            <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(1, overallPercent))}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs pt-1">
              <div className="bg-white border border-emerald-200 rounded-xl p-2 text-center">
                <div className="font-bold text-emerald-800">🌿 本次中药</div>
                <div className="font-mono font-extrabold text-stone-900 mt-0.5">
                  {subjectStats.herbs.correct}/{subjectStats.herbs.total}
                </div>
              </div>
              <div className="bg-white border border-amber-200 rounded-xl p-2 text-center">
                <div className="font-bold text-amber-800">🍵 本次方剂</div>
                <div className="font-mono font-extrabold text-stone-900 mt-0.5">
                  {subjectStats.formulas.correct}/{subjectStats.formulas.total}
                </div>
              </div>
              <div className="bg-white border border-teal-200 rounded-xl p-2 text-center">
                <div className="font-bold text-teal-800">📍 本次针灸</div>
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
              onClick={() => setGameStatus('overview')}
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 transition-colors cursor-pointer"
            >
              查看三科进度线
            </button>
            <button
              type="button"
              onClick={() =>
                trialMode === 'review'
                  ? startMasteredReviewTrial(reviewSubjectFilter)
                  : startDailyTrial()
              }
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Sparkles size={17} />
              <span>
                {trialMode === 'review' ? '再复习一轮' : '再来一轮 15 题'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= 2. OUT OF HEARTS SCREEN =================
  if (gameStatus === 'failed') {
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
              {trialMode === 'review'
                ? '刚才回顾到的薄弱点已经帮你强化了一遍，满血再来复习一轮吧！'
                : '刚才遇到的易混点已经帮你强化了一遍，满血重新开启本轮 15 题每日试炼吧！'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => setGameStatus('overview')}
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 transition-colors cursor-pointer"
            >
              返回进度线
            </button>
            <button
              type="button"
              onClick={() =>
                trialMode === 'review'
                  ? startMasteredReviewTrial(reviewSubjectFilter)
                  : startDailyTrial()
              }
              className="flex-1 py-3.5 px-5 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RotateCcw size={17} />
              <span>{trialMode === 'review' ? '重新巩固回顾' : '满血重新试炼'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= 3. ACTIVE 15-QUESTION GAMEPLAY ARENA =================
  if (gameStatus === 'playing' && currentQuestion) {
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
            onClick={() => setGameStatus('overview')}
            className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors shrink-0 cursor-pointer"
            title="退出本轮试炼"
            aria-label="退出试炼"
          >
            <X size={18} />
          </button>

          {/* Progress Bar */}
          <div className="flex-1">
            <div className="w-full h-3.5 bg-stone-200 rounded-full overflow-hidden p-0.5">
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                initial={false}
                animate={{ width: `${Math.max(5, progressPct)}%` }}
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
                hearts > 0 ? 'text-rose-500 fill-rose-500' : 'text-stone-300'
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
                  第 {qIndex + 1} / {questions.length} 题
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

              {/* 1. SINGLE CHOICE */}
              {currentQuestion.kind === 'single_choice' && (
                <SingleChoiceBody
                  question={currentQuestion}
                  selectedOption={selectedOption}
                  checkState={checkState}
                  onSelect={(idx) => {
                    if (checkState === 'idle') setSelectedOption(idx);
                  }}
                />
              )}

              {/* 2. MULTI SELECT */}
              {currentQuestion.kind === 'multi_select' && (
                <MultiSelectBody
                  question={currentQuestion}
                  selectedIndices={selectedMulti}
                  checkState={checkState}
                  onToggle={(idx) => {
                    if (checkState !== 'idle') return;
                    setSelectedMulti((prev) =>
                      prev.includes(idx)
                        ? prev.filter((i) => i !== idx)
                        : [...prev, idx]
                    );
                  }}
                />
              )}

              {/* 3. CLOZE CHIPS */}
              {currentQuestion.kind === 'cloze_chips' && (
                <ClozeChipsBody
                  question={currentQuestion}
                  slots={clozeSlots}
                  checkState={checkState}
                  onPickChip={handlePickClozeChip}
                  onClearSlot={handleClearClozeSlot}
                />
              )}

              {/* 4. TRUE / FALSE */}
              {currentQuestion.kind === 'true_false' && (
                <TrueFalseBody
                  question={currentQuestion}
                  selectedBool={selectedBool}
                  checkState={checkState}
                  onSelect={(val) => {
                    if (checkState === 'idle') setSelectedBool(val);
                  }}
                />
              )}

              {/* 5. ODD ONE OUT */}
              {currentQuestion.kind === 'odd_one_out' && (
                <OddOneOutBody
                  question={currentQuestion}
                  selectedOption={selectedOption}
                  checkState={checkState}
                  onSelect={(idx) => {
                    if (checkState === 'idle') setSelectedOption(idx);
                  }}
                />
              )}

              {/* 6. MATCH PAIRS */}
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
            currentQuestion.kind === 'match_pairs' ? (
              <div className="text-center text-xs text-stone-500 py-2">
                已配对 {matchedIds.size} / {currentQuestion.pairs.length} 组 · 依次点击左右卡片完成配对
              </div>
            ) : (
              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmitCurrent}
                className={`w-full py-4 px-6 rounded-2xl font-serif font-extrabold text-base sm:text-lg transition-all border-b-4 ${
                  canSubmit
                    ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white shadow-md active:translate-y-0.5 cursor-pointer'
                    : 'bg-stone-200 border-stone-300 text-stone-400 cursor-not-allowed'
                }`}
              >
                确认答案
              </button>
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
                      : `再记一下 · ${currentQuestion.explanationTitle}`}
                  </div>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-serif">
                    {currentQuestion.explanationBody}
                  </p>
                  {checkState === 'wrong' && hearts > 0 && (
                    <p className="text-[11px] font-bold text-rose-700">
                      已自动加入本轮末尾错题巩固队列
                    </p>
                  )}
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
                  {qIndex + 1 >= questions.length ? '查看试炼成绩' : '继续下一题'}
                </span>
                <ArrowRight size={17} />
              </button>
            </motion.div>
          )}
        </div>
      </div>
    );
  }

  // ================= 4. DAILY TRIAL & GLOBAL 3-SUBJECT PROGRESS TRACK VIEW =================
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 text-stone-900 animate-fade-in">
      {/* 1. Primary Daily Trial Hero Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/70 border border-emerald-200/90 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4 text-left">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Trophy size={28} />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-serif font-extrabold text-stone-900">
                  过关挑战
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  每日试炼 · 15 题
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-600 font-serif">
                每轮 15 道三科混合高辨析题，完成即计入今日打卡并推进全部三科进度
              </p>

              {/* Stats Row */}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-700 font-bold">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  <span>
                    累计完成{' '}
                    <strong className="font-mono text-emerald-700">
                      {challengeProgress.totalChallengesCleared}
                    </strong>{' '}
                    次
                  </span>
                </span>
                {(challengeProgress.bestAccuracy || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-700 font-bold">
                    <Award size={13} className="text-amber-600" />
                    <span>
                      最高正确率{' '}
                      <strong className="font-mono text-amber-700">
                        {challengeProgress.bestAccuracy}%
                      </strong>
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={startDailyTrial}
            className="w-full md:w-auto py-4 px-8 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border-b-4 border-emerald-800 text-white font-serif font-extrabold text-lg flex items-center justify-center gap-2.5 shadow-lg transition-all cursor-pointer shrink-0"
          >
            <Play size={20} className="fill-white" />
            <span>开始每日试炼</span>
            <ArrowRight size={19} />
          </motion.button>
        </div>
      </div>

      {/* 2. Unified Global 3-Subject Progress Line (全部三科进度线) */}
      <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-serif font-extrabold text-stone-900">
              全部三科总进度线
            </h2>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-2xl sm:text-3xl font-mono font-extrabold text-emerald-700">
              {overallPercent}%
            </span>
            <span className="text-xs text-stone-500 font-mono block">
              已掌握 {totalCovered} / {TOTAL_ALL_TCM_COUNT} 个知识点
            </span>
          </div>
        </div>

        {/* Visual Milestone Track */}
        <div className="pt-2 pb-4">
          <div className="relative">
            {/* Base Track */}
            <div className="w-full h-4 bg-stone-100 border border-stone-200 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, overallPercent)}%` }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 rounded-full"
              />
            </div>

            {/* Milestone Nodes along the progress line */}
            <div className="flex items-start justify-between mt-3">
              {PROGRESS_MILESTONES.map((m) => {
                const reached = overallPercent >= m.pct && (m.pct === 0 || totalCovered > 0);
                return (
                  <div
                    key={m.pct}
                    className="flex flex-col items-center text-center"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full border-2 -mt-6 mb-2 transition-colors ${
                        reached
                          ? 'bg-emerald-600 border-white ring-2 ring-emerald-300'
                          : 'bg-white border-stone-300'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        reached ? 'text-emerald-800' : 'text-stone-400'
                      }`}
                    >
                      {m.pct}%
                    </span>
                    <span
                      className={`text-[11px] font-serif mt-0.5 ${
                        reached ? 'text-stone-800 font-bold' : 'text-stone-400'
                      }`}
                    >
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3 Individual Subject Progress Lines */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-stone-200">
          {/* Herbs Progress */}
          <button
            type="button"
            onClick={() => {
              setReviewSubjectFilter('herbs');
              reviewHubRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }}
            className="p-4 rounded-2xl bg-emerald-50/50 hover:bg-emerald-50 border border-emerald-200 space-y-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-serif font-extrabold text-emerald-900">
                🌿 中药进度
              </span>
              <span className="text-xs font-mono font-bold text-emerald-700">
                {herbsPercent}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-white border border-emerald-200/80 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, herbsPercent)}%` }}
                transition={{ duration: 0.55 }}
                className="h-full bg-emerald-600 rounded-full"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-stone-600 font-mono">
              <span>已掌握 {herbsCovered} 味</span>
              <span>共 {TOTAL_HERBS_COUNT} 味</span>
            </div>
          </button>

          {/* Formulas Progress */}
          <button
            type="button"
            onClick={() => {
              setReviewSubjectFilter('formulas');
              reviewHubRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }}
            className="p-4 rounded-2xl bg-amber-50/50 hover:bg-amber-50 border border-amber-200 space-y-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-serif font-extrabold text-amber-900">
                🍵 方剂进度
              </span>
              <span className="text-xs font-mono font-bold text-amber-700">
                {formulasPercent}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-white border border-amber-200/80 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, formulasPercent)}%` }}
                transition={{ duration: 0.55 }}
                className="h-full bg-amber-500 rounded-full"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-stone-600 font-mono">
              <span>已掌握 {formulasCovered} 首</span>
              <span>共 {TOTAL_FORMULAS_COUNT} 首</span>
            </div>
          </button>

          {/* Acupoints Progress */}
          <button
            type="button"
            onClick={() => {
              setReviewSubjectFilter('acupoints');
              reviewHubRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }}
            className="p-4 rounded-2xl bg-teal-50/50 hover:bg-teal-50 border border-teal-200 space-y-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-serif font-extrabold text-teal-900">
                📍 针灸穴位进度
              </span>
              <span className="text-xs font-mono font-bold text-teal-700">
                {acupointsPercent}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-white border border-teal-200/80 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, acupointsPercent)}%` }}
                transition={{ duration: 0.55 }}
                className="h-full bg-teal-600 rounded-full"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-stone-600 font-mono">
              <span>已掌握 {acupointsCovered} 穴</span>
              <span>共 {TOTAL_ACUPOINTS_COUNT} 穴</span>
            </div>
          </button>
        </div>
      </div>

      {/* 3. Mastered Knowledge Review Hub (已掌握知识回顾) */}
      <div
        ref={reviewHubRef}
        className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <BookOpen size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-serif font-extrabold text-stone-900">
                  已掌握知识回顾
                </h2>
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-stone-100 text-stone-700 border border-stone-200">
                  共 {totalCovered} 项
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                点选卡片查阅完整详情，或开启专项测验温故知新
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={
              (reviewSubjectFilter === 'all'
                ? totalCovered
                : reviewSubjectFilter === 'herbs'
                ? herbsCovered
                : reviewSubjectFilter === 'formulas'
                ? formulasCovered
                : acupointsCovered) === 0
            }
            onClick={() => startMasteredReviewTrial(reviewSubjectFilter)}
            className={`py-2.5 px-4 rounded-xl font-serif font-bold text-sm flex items-center justify-center gap-2 border-b-2 transition-all shrink-0 ${
              (reviewSubjectFilter === 'all'
                ? totalCovered
                : reviewSubjectFilter === 'herbs'
                ? herbsCovered
                : reviewSubjectFilter === 'formulas'
                ? formulasCovered
                : acupointsCovered) > 0
                ? 'bg-amber-600 hover:bg-amber-500 border-amber-800 text-white shadow-sm cursor-pointer active:translate-y-0.5'
                : 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
            }`}
          >
            <RotateCcw size={15} />
            <span>
              巩固回顾测验
              {(reviewSubjectFilter === 'all'
                ? totalCovered
                : reviewSubjectFilter === 'herbs'
                ? herbsCovered
                : reviewSubjectFilter === 'formulas'
                ? formulasCovered
                : acupointsCovered) > 0 &&
                `（${Math.min(
                  DAILY_TRIAL_QUESTION_COUNT,
                  reviewSubjectFilter === 'all'
                    ? totalCovered
                    : reviewSubjectFilter === 'herbs'
                    ? herbsCovered
                    : reviewSubjectFilter === 'formulas'
                    ? formulasCovered
                    : acupointsCovered
                )} 题）`}
            </span>
          </button>
        </div>

        {/* Filter Tabs + Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `全部 (${totalCovered})` },
                { key: 'herbs', label: `🌿 中药 (${herbsCovered})` },
                { key: 'formulas', label: `🍵 方剂 (${formulasCovered})` },
                { key: 'acupoints', label: `📍 针灸 (${acupointsCovered})` },
              ] as const
            ).map((tab) => {
              const active = reviewSubjectFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setReviewSubjectFilter(tab.key);
                    setInspectingIndex(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
            />
            <input
              type="text"
              value={reviewSearchQuery}
              onChange={(e) => {
                setReviewSearchQuery(e.target.value);
                setInspectingIndex(null);
              }}
              placeholder="搜索已掌握的药名、方名、穴位..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-emerald-500 transition-colors"
            />
            {reviewSearchQuery && (
              <button
                type="button"
                onClick={() => setReviewSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label="清除搜索"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Mastered Items List or Empty State */}
        {totalCovered === 0 ? (
          <div className="rounded-2xl bg-stone-50 border border-dashed border-stone-300 p-8 text-center space-y-3">
            <p className="text-sm font-serif font-bold text-stone-700">
              暂未收录已掌握的知识点
            </p>
            <p className="text-xs text-stone-500">
              完成每日试炼或任意模块卡片背诵后，已掌握的中药、方剂和针灸穴位都会自动汇总在此方便随时回顾。
            </p>
            <button
              type="button"
              onClick={startDailyTrial}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Play size={13} className="fill-white" />
              <span>先做一轮每日试炼</span>
            </button>
          </div>
        ) : filteredMasteredEntries.length === 0 ? (
          <div className="rounded-2xl bg-stone-50 border border-stone-200 p-6 text-center space-y-2">
            <p className="text-sm font-serif text-stone-600">
              当前筛选条件下暂无已掌握知识点
            </p>
            <button
              type="button"
              onClick={() => {
                setReviewSubjectFilter('all');
                setReviewSearchQuery('');
              }}
              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              查看全部已掌握内容
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {filteredMasteredEntries.map((entry, idx) => {
              const style = SUBJECT_STYLES[entry.subject];
              const subtitle =
                entry.subject === 'herbs'
                  ? entry.item.efficacy
                  : entry.subject === 'formulas'
                  ? entry.item.efficacy || entry.item.mnemonic
                  : entry.item.locationText;
              const metaTag =
                entry.subject === 'herbs'
                  ? entry.item.category
                  : entry.subject === 'formulas'
                  ? entry.item.category
                  : entry.item.code
                  ? `${entry.item.code} · ${entry.item.category}`
                  : entry.item.category;

              return (
                <button
                  key={`${entry.subject}-${entry.item.id}`}
                  type="button"
                  onClick={() => setInspectingIndex(idx)}
                  className="group p-3.5 rounded-2xl bg-[#fcfbf9] hover:bg-white border border-stone-200 hover:border-emerald-400 hover:shadow-sm text-left transition-all flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${style.pill}`}
                      >
                        {style.label}
                      </span>
                      <span className="text-[11px] text-stone-400 truncate">
                        {metaTag}
                      </span>
                    </div>
                    <div className="font-serif font-extrabold text-base text-stone-900 group-hover:text-emerald-800 transition-colors">
                      {entry.item.name}
                    </div>
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {subtitle}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-1 text-[11px] font-bold text-emerald-700/80 group-hover:text-emerald-700 pt-1">
                    <Eye size={12} />
                    <span>点击回顾</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Mastered Item Detail Inspection Modal */}
      <AnimatePresence>
        {inspectingEntry && inspectingIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => {
              sound.stopSpeech();
              setInspectingIndex(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-stone-200 rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 bg-[#fcfbf9] border-b border-stone-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold border shrink-0 ${
                      SUBJECT_STYLES[inspectingEntry.subject].pill
                    }`}
                  >
                    {SUBJECT_STYLES[inspectingEntry.subject].label}
                  </span>
                  <span className="text-xs text-stone-500 font-mono truncate">
                    {inspectingIndex + 1} / {filteredMasteredEntries.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (inspectingEntry.subject === 'formulas') {
                        sound.speakFormula(
                          inspectingEntry.item.name,
                          inspectingEntry.item.mnemonic
                        );
                      } else {
                        const textToRead =
                          inspectingEntry.subject === 'herbs'
                            ? `${inspectingEntry.item.name}。${inspectingEntry.item.natureFlavor}，归${inspectingEntry.item.channelTropism}。功效：${inspectingEntry.item.efficacy}`
                            : `${inspectingEntry.item.name}。${inspectingEntry.item.category}。定位：${inspectingEntry.item.locationText}`;
                        sound.speakHerbName(textToRead);
                      }
                    }}
                    className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-emerald-700 hover:border-emerald-300 transition-colors cursor-pointer"
                    title="朗读知识点"
                    aria-label="朗读知识点"
                  >
                    <Volume2 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.stopSpeech();
                      setInspectingIndex(null);
                    }}
                    className="p-2 rounded-xl bg-white border border-stone-200 text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
                    aria-label="关闭弹窗"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-4">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h3 className="text-2xl font-serif font-extrabold text-stone-900">
                      {inspectingEntry.item.name}
                    </h3>
                    {'pinyin' in inspectingEntry.item &&
                      inspectingEntry.item.pinyin && (
                        <span className="text-sm font-mono text-stone-500">
                          {inspectingEntry.item.pinyin}
                        </span>
                      )}
                    {'code' in inspectingEntry.item &&
                      inspectingEntry.item.code && (
                        <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          {inspectingEntry.item.code}
                        </span>
                      )}
                  </div>
                  <p className="text-xs text-stone-500 mt-1">
                    {inspectingEntry.item.category}
                    {inspectingEntry.item.subCategory
                      ? ` · ${inspectingEntry.item.subCategory}`
                      : ''}
                    {inspectingEntry.subject === 'formulas' &&
                    inspectingEntry.item.source
                      ? ` · ${inspectingEntry.item.source}`
                      : ''}
                  </p>
                </div>

                {inspectingEntry.subject === 'herbs' && (
                  <div className="space-y-3 text-sm">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
                        <div className="text-[11px] font-bold text-emerald-800 mb-0.5">
                          性味
                        </div>
                        <div className="font-serif font-bold text-stone-900">
                          {inspectingEntry.item.natureFlavor}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
                        <div className="text-[11px] font-bold text-emerald-800 mb-0.5">
                          归经
                        </div>
                        <div className="font-serif font-bold text-stone-900">
                          {inspectingEntry.item.channelTropism}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                      <div className="text-xs font-bold text-stone-500">功效</div>
                      <p className="font-serif font-bold text-stone-900 leading-relaxed">
                        {inspectingEntry.item.efficacy}
                      </p>
                    </div>

                    {inspectingEntry.item.indications?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <div className="text-xs font-bold text-stone-500">主治</div>
                        <p className="text-stone-800 leading-relaxed">
                          {inspectingEntry.item.indications.join('；')}
                        </p>
                      </div>
                    )}

                    {inspectingEntry.item.mnemonic && (
                      <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                        <div className="text-xs font-bold text-amber-800">
                          记忆口诀
                        </div>
                        <p className="font-serif font-bold text-stone-900 leading-relaxed">
                          {inspectingEntry.item.mnemonic}
                        </p>
                      </div>
                    )}

                    {inspectingEntry.item.keyDifferentiator && (
                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <div className="text-xs font-bold text-stone-500">
                          辨析要点
                        </div>
                        <p className="text-xs text-stone-700 leading-relaxed">
                          {inspectingEntry.item.keyDifferentiator}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {inspectingEntry.subject === 'formulas' && (
                  <div className="space-y-3 text-sm">
                    {inspectingEntry.item.mnemonic && (
                      <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                        <div className="text-xs font-bold text-amber-800">方歌</div>
                        <p className="font-serif font-bold text-base text-stone-900 leading-relaxed">
                          {inspectingEntry.item.mnemonic}
                        </p>
                      </div>
                    )}

                    {inspectingEntry.item.composition?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                        <div className="text-xs font-bold text-stone-500">组成</div>
                        <div className="flex flex-wrap gap-1.5">
                          {inspectingEntry.item.composition.map((herb, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-xs font-serif font-bold text-stone-800"
                            >
                              {herb}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {inspectingEntry.item.efficacy && (
                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <div className="text-xs font-bold text-stone-500">功用</div>
                        <p className="font-serif font-bold text-stone-900 leading-relaxed">
                          {inspectingEntry.item.efficacy}
                        </p>
                      </div>
                    )}

                    {inspectingEntry.item.indications?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <div className="text-xs font-bold text-stone-500">主治</div>
                        <p className="text-stone-800 leading-relaxed">
                          {inspectingEntry.item.indications.join('；')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {inspectingEntry.subject === 'acupoints' && (
                  <div className="space-y-3 text-sm">
                    {inspectingEntry.item.specialProperties && (
                      <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 space-y-0.5">
                        <div className="text-xs font-bold text-teal-800">
                          特定穴属性
                        </div>
                        <p className="font-serif font-bold text-stone-900">
                          {inspectingEntry.item.specialProperties}
                        </p>
                      </div>
                    )}

                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                      <div className="text-xs font-bold text-stone-500">
                        精准定位
                      </div>
                      <p className="font-serif font-bold text-stone-900 leading-relaxed">
                        {inspectingEntry.item.locationText}
                      </p>
                    </div>

                    {inspectingEntry.item.indications &&
                      inspectingEntry.item.indications.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                          <div className="text-xs font-bold text-stone-500">
                            主治要点
                          </div>
                          <p className="text-stone-800 leading-relaxed">
                            {inspectingEntry.item.indications.join('；')}
                          </p>
                        </div>
                      )}

                    {inspectingEntry.item.mnemonic && (
                      <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                        <div className="text-xs font-bold text-amber-800">
                          速记口诀
                        </div>
                        <p className="font-serif font-bold text-stone-900 leading-relaxed">
                          {inspectingEntry.item.mnemonic}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer Navigation */}
              <div className="px-6 py-3.5 bg-[#fcfbf9] border-t border-stone-200 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={inspectingIndex <= 0}
                  onClick={() => {
                    sound.stopSpeech();
                    setInspectingIndex((prev) =>
                      prev !== null && prev > 0 ? prev - 1 : prev
                    );
                  }}
                  className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    inspectingIndex > 0
                      ? 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100 cursor-pointer'
                      : 'bg-stone-100 border-stone-200 text-stone-300 cursor-not-allowed'
                  }`}
                >
                  <ChevronLeft size={15} />
                  <span>上一项</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.stopSpeech();
                    setInspectingIndex(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:text-stone-900 cursor-pointer"
                >
                  关闭
                </button>

                <button
                  type="button"
                  disabled={
                    inspectingIndex >= filteredMasteredEntries.length - 1
                  }
                  onClick={() => {
                    sound.stopSpeech();
                    setInspectingIndex((prev) =>
                      prev !== null && prev < filteredMasteredEntries.length - 1
                        ? prev + 1
                        : prev
                    );
                  }}
                  className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    inspectingIndex < filteredMasteredEntries.length - 1
                      ? 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100 cursor-pointer'
                      : 'bg-stone-100 border-stone-200 text-stone-300 cursor-not-allowed'
                  }`}
                >
                  <span>下一项</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Question Formats Preview Strip */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="text-xs font-bold text-stone-700 mb-3">
          每日试炼涵盖 6 大高阶记忆题型（优先推送未掌握知识点）
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">同类易混单选</div>
            <div className="text-[11px] text-stone-500 mt-0.5">同经同法干扰项精辨</div>
          </div>
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">治法经脉多选</div>
            <div className="text-[11px] text-stone-500 mt-0.5">多项全对强化分类</div>
          </div>
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">歌诀定位填词</div>
            <div className="text-[11px] text-stone-500 mt-0.5">挖空主动重构核心句</div>
          </div>
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">临床排雷辨误</div>
            <div className="text-[11px] text-stone-500 mt-0.5">识破移花接木易错点</div>
          </div>
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">慧眼辨异甄别</div>
            <div className="text-[11px] text-stone-500 mt-0.5">四项挑出不同类考点</div>
          </div>
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200">
            <div className="font-serif font-bold text-stone-900">药方穴连线</div>
            <div className="text-[11px] text-stone-500 mt-0.5">三科同屏交叉配对</div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT 1: SINGLE CHOICE =================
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
  const hasLongOption = question.options.some((opt) => opt.length > 16);

  return (
    <div className="space-y-4">
      {question.contextBox && (
        <div className="bg-white border-2 border-stone-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <p className="text-base sm:text-lg font-serif font-bold text-stone-900 leading-relaxed whitespace-normal break-words">
            {question.contextBox}
          </p>
          {question.subHint && (
            <p className="text-xs text-stone-500 font-serif whitespace-normal break-words">
              {question.subHint}
            </p>
          )}
        </div>
      )}

      <div
        className={`grid grid-cols-1 ${
          hasLongOption ? '' : 'sm:grid-cols-2'
        } gap-3`}
      >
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
              className={`p-4 rounded-2xl border-2 border-b-4 text-left transition-all flex items-start gap-3 active:translate-y-0.5 ${cardClass} ${
                checkState === 'idle' ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg border text-xs font-mono font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                  isSelected
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-stone-100 border-stone-200 text-stone-600'
                }`}
              >
                {idx + 1}
              </span>
              <span className="font-serif font-bold text-sm sm:text-base leading-relaxed whitespace-normal break-words flex-1">
                {opt}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT 2: MULTI SELECT =================
interface MultiSelectBodyProps {
  question: MultiSelectQuestion;
  selectedIndices: number[];
  checkState: 'idle' | 'correct' | 'wrong';
  onToggle: (idx: number) => void;
}

const MultiSelectBody: React.FC<MultiSelectBodyProps> = ({
  question,
  selectedIndices,
  checkState,
  onToggle,
}) => {
  const hasLongOption = question.options.some((opt) => opt.length > 16);

  return (
    <div className="space-y-3">
      {question.subHint && (
        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
          {question.subHint}（当前已选 {selectedIndices.length} 项）
        </p>
      )}

      <div
        className={`grid grid-cols-1 ${
          hasLongOption ? '' : 'sm:grid-cols-2'
        } gap-3`}
      >
        {question.options.map((opt, idx) => {
          const isSelected = selectedIndices.includes(idx);
          const isCorrectOption = question.correctIndices.includes(idx);

          let cardClass =
            'bg-white border-stone-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-stone-800';
          if (checkState !== 'idle') {
            if (isCorrectOption && isSelected) {
              cardClass =
                'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
            } else if (isCorrectOption && !isSelected) {
              cardClass =
                'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-200';
            } else if (!isCorrectOption && isSelected) {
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
              onClick={() => onToggle(idx)}
              className={`p-4 rounded-2xl border-2 border-b-4 text-left transition-all flex items-start justify-between gap-3 active:translate-y-0.5 ${cardClass} ${
                checkState === 'idle' ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className="font-serif font-extrabold text-sm sm:text-base leading-relaxed whitespace-normal break-words flex-1">
                {opt}
              </span>
              {isSelected ? (
                <CheckSquare
                  size={20}
                  className="text-emerald-600 shrink-0 mt-0.5"
                />
              ) : (
                <Square size={20} className="text-stone-400 shrink-0 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT 3: CLOZE CHIPS =================
interface ClozeChipsBodyProps {
  question: ClozeChipsQuestion;
  slots: Array<number | null>;
  checkState: 'idle' | 'correct' | 'wrong';
  onPickChip: (chipIdx: number) => void;
  onClearSlot: (slotIdx: number) => void;
}

const ClozeChipsBody: React.FC<ClozeChipsBodyProps> = ({
  question,
  slots,
  checkState,
  onPickChip,
  onClearSlot,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white border-2 border-stone-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 inline-block px-2.5 py-1 rounded-lg">
          {question.subjectTitle}
        </div>
        <div className="text-base sm:text-lg font-serif font-bold text-stone-900 leading-loose flex flex-wrap items-center gap-y-2">
          {question.segments.map((seg, i) => {
            const hasBlankAfter = i < question.answers.length;
            const filledChipIdx = hasBlankAfter ? slots[i] : null;
            const filledText =
              filledChipIdx !== null && filledChipIdx !== undefined
                ? question.chipBank[filledChipIdx]
                : null;
            const isSlotCorrect =
              checkState !== 'idle' && filledText === question.answers[i];

            return (
              <React.Fragment key={i}>
                {seg && <span>{seg}</span>}
                {hasBlankAfter && (
                  <button
                    type="button"
                    disabled={checkState !== 'idle' || filledText === null}
                    onClick={() => onClearSlot(i)}
                    className={`mx-1.5 px-3 py-1 rounded-xl border-2 text-sm sm:text-base font-serif font-extrabold transition-all ${
                      checkState !== 'idle'
                        ? isSlotCorrect
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-900'
                          : 'bg-rose-100 border-rose-500 text-rose-900'
                        : filledText
                        ? 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100 cursor-pointer'
                        : 'bg-stone-100 border-dashed border-stone-400 text-stone-400 min-w-[78px]'
                    }`}
                  >
                    {filledText || `空位 ${i + 1}`}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs text-stone-500 font-medium">
          点击词块填入空位（点击已填词块可撤回）：
        </div>
        <div className="flex flex-wrap gap-2.5">
          {question.chipBank.map((chip, idx) => {
            const isUsed = slots.includes(idx);
            return (
              <button
                key={`${idx}-${chip}`}
                type="button"
                disabled={isUsed || checkState !== 'idle'}
                onClick={() => onPickChip(idx)}
                className={`px-3.5 py-2.5 rounded-xl border-2 border-b-4 font-serif font-bold text-sm transition-all ${
                  isUsed
                    ? 'bg-stone-100 border-stone-200 text-stone-300 cursor-default'
                    : 'bg-white border-stone-300 hover:border-emerald-500 hover:bg-emerald-50/50 text-stone-900 active:translate-y-0.5 cursor-pointer shadow-2xs'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT 4: TRUE / FALSE =================
interface TrueFalseBodyProps {
  question: TrueFalseQuestion;
  selectedBool: boolean | null;
  checkState: 'idle' | 'correct' | 'wrong';
  onSelect: (val: boolean) => void;
}

const TrueFalseBody: React.FC<TrueFalseBodyProps> = ({
  question,
  selectedBool,
  checkState,
  onSelect,
}) => {
  const choices = [
    { val: true, label: '表述正确', sub: '无误', icon: CheckCircle2 },
    { val: false, label: '存在错误', sub: '有混淆/错误', icon: XCircle },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white border-2 border-stone-200 rounded-2xl p-5 shadow-xs">
        <p className="text-base sm:text-lg font-serif font-bold text-stone-900 leading-relaxed">
          “{question.statement}”
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3.5">
        {choices.map(({ val, label, sub, icon: Icon }) => {
          const isSelected = selectedBool === val;
          const isCorrectChoice = val === question.isTrue;

          let cardClass =
            'bg-white border-stone-200 hover:border-emerald-400 text-stone-800';
          if (checkState !== 'idle') {
            if (isCorrectChoice) {
              cardClass =
                'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
            } else if (isSelected && !isCorrectChoice) {
              cardClass =
                'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-200';
            } else {
              cardClass = 'bg-stone-50 border-stone-200 text-stone-400';
            }
          } else if (isSelected) {
            cardClass =
              val === true
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200'
                : 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-200';
          }

          return (
            <button
              key={String(val)}
              type="button"
              disabled={checkState !== 'idle'}
              onClick={() => onSelect(val)}
              className={`p-5 rounded-2xl border-2 border-b-4 flex flex-col items-center justify-center gap-1.5 transition-all active:translate-y-0.5 ${cardClass} ${
                checkState === 'idle' ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <Icon
                size={26}
                className={val ? 'text-emerald-600' : 'text-rose-500'}
              />
              <span className="font-serif font-extrabold text-base">
                {label}
              </span>
              <span className="text-xs text-stone-500">{sub}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ================= SUBCOMPONENT 5: ODD ONE OUT =================
interface OddOneOutBodyProps {
  question: OddOneOutQuestion;
  selectedOption: number | null;
  checkState: 'idle' | 'correct' | 'wrong';
  onSelect: (idx: number) => void;
}

const OddOneOutBody: React.FC<OddOneOutBodyProps> = ({
  question,
  selectedOption,
  checkState,
  onSelect,
}) => {
  return (
    <div className="grid grid-cols-2 gap-3">
      {question.options.map((opt, idx) => {
        const isSelected = selectedOption === idx;
        const isCorrectOption = idx === question.correctIndex;

        let cardClass =
          'bg-white border-stone-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-stone-900';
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
            className={`p-5 rounded-2xl border-2 border-b-4 text-center transition-all flex flex-col items-center justify-center gap-1 active:translate-y-0.5 ${cardClass} ${
              checkState === 'idle' ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <span className="font-serif font-extrabold text-lg">
              {opt.label}
            </span>
            {opt.meta && (
              <span className="text-xs text-stone-500 font-mono">
                {opt.meta}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

// ================= SUBCOMPONENT 6: MIXED MATCH PAIRS =================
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
    <div className="grid grid-cols-[minmax(108px,36%)_1fr] gap-3 sm:gap-4 items-start">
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
              <span className="font-serif font-extrabold text-sm sm:text-base whitespace-normal break-words">
                {item.left}
              </span>
            </button>
          );
        })}
      </div>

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
              className={`w-full p-3.5 min-h-[70px] rounded-2xl border-2 border-b-4 text-left transition-all flex items-start ${
                isMatched
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 opacity-55 cursor-default'
                  : isWrong
                  ? 'bg-rose-50 border-rose-500 text-rose-900'
                  : isSelected
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200 cursor-pointer'
                  : 'bg-white border-stone-200 hover:border-emerald-400 text-stone-800 cursor-pointer'
              }`}
            >
              <span className="font-serif font-semibold text-xs sm:text-sm leading-relaxed whitespace-normal break-words">
                {item.right}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
