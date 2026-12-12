import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  X,
  Clock,
  Award,
  PenTool,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  Eye,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence, PanInfo } from 'motion/react';
import {
  AnyStudyCard,
  CardProgress,
  DailyGoalSettings,
  SRSFeedback,
  UserStats,
} from '../types';
import { Flashcard } from './Flashcard';
import { DictationModal } from './DictationModal';
import { calculateNextSRSState } from '../utils/ebbinghaus';
import { formatTime } from '../utils/date';
import { sound } from '../utils/sound';

interface StudySessionProps {
  queue: Array<{ herb: AnyStudyCard; isNew: boolean }>;
  progressMap: Record<string, CardProgress>;
  goalSettings: DailyGoalSettings;
  userStats: UserStats;
  todayMinutesAlready: number;
  onUpdateCardProgress: (newProgress: CardProgress) => void;
  onCompleteCheckIn: (
    sessionMinutes: number,
    newCount: number,
    reviewCount: number
  ) => void;
  onExitSession: () => void;
}

const FEEDBACK_META: Record<
  SRSFeedback,
  { label: string; badgeClass: string; dotClass: string }
> = {
  again: {
    label: '忘记',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  hard: {
    label: '模糊',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  good: {
    label: '认识',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  easy: {
    label: '精通',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-500',
  },
};

const cardSlideVariants = {
  enter: (direction: number) => ({
    x: direction >= 0 ? 220 : -220,
    opacity: 0,
    scale: 0.96,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? -220 : 220,
    opacity: 0,
    scale: 0.96,
  }),
};

export const StudySession: React.FC<StudySessionProps> = ({
  queue,
  progressMap,
  goalSettings,
  todayMinutesAlready,
  onUpdateCardProgress,
  onCompleteCheckIn,
  onExitSession,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [gradedMap, setGradedMap] = useState<Record<number, SRSFeedback>>({});
  const [sessionCompleted, setSessionCompleted] = useState(false);

  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [isSessionActive, setIsSessionActive] = useState(true);
  const [isDictationOpen, setIsDictationOpen] = useState(false);

  // Session counters
  const [reviewedCount, setReviewedCount] = useState(0);
  const [newLearnedCount, setNewLearnedCount] = useState(0);
  const [againCardsQueue, setAgainCardsQueue] = useState<
    Array<{ herb: AnyStudyCard; isNew: boolean }>
  >([]);

  // Guards & refs
  const checkInTriggeredRef = useRef(false);
  const justDraggedRef = useRef(false);
  const dragClearTimerRef = useRef<number | null>(null);

  // Combine initial queue + re-queued 'again' items
  const fullCardsList = useMemo(
    () => [...queue, ...againCardsQueue],
    [queue, againCardsQueue]
  );

  // Timer interval
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isSessionActive && !sessionCompleted) {
      interval = setInterval(() => {
        setSessionSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isSessionActive, sessionCompleted]);

  useEffect(() => {
    return () => {
      if (dragClearTimerRef.current) {
        window.clearTimeout(dragClearTimerRef.current);
      }
    };
  }, []);

  // Safe active index & card
  const safeIndex = Math.min(
    Math.max(0, currentIndex),
    Math.max(0, fullCardsList.length - 1)
  );
  const currentCard = fullCardsList[safeIndex];
  const isFlipped = !!flippedMap[safeIndex];
  const currentGradedFeedback = gradedMap[safeIndex];

  // First card in fullCardsList that hasn't been graded yet
  const firstUngradedIndex = useMemo(() => {
    for (let i = 0; i < fullCardsList.length; i++) {
      if (!gradedMap[i]) return i;
    }
    return -1;
  }, [fullCardsList.length, gradedMap]);

  const gradedTotalCount = useMemo(
    () => Object.keys(gradedMap).length,
    [gradedMap]
  );

  // Mode A: Time-based target check
  const totalMinutesToday =
    todayMinutesAlready + Math.floor(sessionSeconds / 60);

  useEffect(() => {
    if (goalSettings.mode === 'time' && !checkInTriggeredRef.current) {
      if (totalMinutesToday >= goalSettings.targetMinutes) {
        checkInTriggeredRef.current = true;
        onCompleteCheckIn(
          Math.max(1, Math.floor(sessionSeconds / 60)),
          newLearnedCount,
          reviewedCount
        );
      }
    }
  }, [
    goalSettings.mode,
    goalSettings.targetMinutes,
    totalMinutesToday,
    sessionSeconds,
    newLearnedCount,
    reviewedCount,
    onCompleteCheckIn,
  ]);

  // Navigate to specific index with directional animation
  const goToIndex = useCallback(
    (targetIdx: number) => {
      if (targetIdx < 0 || targetIdx >= fullCardsList.length) return;
      if (targetIdx === safeIndex) return;
      sound.stopSpeech();
      setSlideDirection(targetIdx > safeIndex ? 1 : -1);
      setCurrentIndex(targetIdx);
      setIsDictationOpen(false);
    },
    [fullCardsList.length, safeIndex]
  );

  const handlePrevCard = useCallback(() => {
    if (safeIndex > 0) {
      goToIndex(safeIndex - 1);
    }
  }, [safeIndex, goToIndex]);

  const handleNextCard = useCallback(() => {
    if (safeIndex < fullCardsList.length - 1) {
      goToIndex(safeIndex + 1);
    }
  }, [safeIndex, fullCardsList.length, goToIndex]);

  // Flip handler (guards against accidental flip right after horizontal drag)
  const handleFlip = useCallback(() => {
    if (justDraggedRef.current) return;
    setFlippedMap((prev) => {
      sound.playCardFlip();
      return { ...prev, [safeIndex]: !prev[safeIndex] };
    });
  }, [safeIndex]);

  // Drag gesture handlers for swipeable recitation
  const handleDragStart = useCallback(() => {
    justDraggedRef.current = false;
  }, []);

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      const movedX = info.offset.x;
      const velocityX = info.velocity.x;

      if (Math.abs(movedX) > 10) {
        justDraggedRef.current = true;
        if (dragClearTimerRef.current) {
          window.clearTimeout(dragClearTimerRef.current);
        }
        dragClearTimerRef.current = window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 160);
      }

      const swipeThreshold = 60;
      const velocityThreshold = 280;

      if (movedX < -swipeThreshold || velocityX < -velocityThreshold) {
        if (safeIndex < fullCardsList.length - 1) {
          handleNextCard();
        }
      } else if (movedX > swipeThreshold || velocityX > velocityThreshold) {
        if (safeIndex > 0) {
          handlePrevCard();
        }
      }
    },
    [safeIndex, fullCardsList.length, handleNextCard, handlePrevCard]
  );

  // Answer Feedback handler
  const handleFeedback = useCallback(
    (feedback: SRSFeedback) => {
      if (!currentCard) return;

      const { herb, isNew } = currentCard;
      sound.playFeedbackSound(feedback);

      const existingProgress = progressMap[herb.id];
      const nextSRS = calculateNextSRSState(existingProgress, herb.id, feedback);
      onUpdateCardProgress(nextSRS);

      const wasAlreadyGraded = !!gradedMap[safeIndex];
      const nextGradedMap: Record<number, SRSFeedback> = {
        ...gradedMap,
        [safeIndex]: feedback,
      };
      setGradedMap(nextGradedMap);

      let updatedNewCount = newLearnedCount;
      let updatedReviewCount = reviewedCount;

      if (!wasAlreadyGraded) {
        if (isNew) {
          updatedNewCount += 1;
          setNewLearnedCount(updatedNewCount);
        } else {
          updatedReviewCount += 1;
          setReviewedCount(updatedReviewCount);
        }
      }

      // Re-queue forgotten cards if this is the first time grading this slot as 'again'
      let addedAgainCard = false;
      if (feedback === 'again' && !wasAlreadyGraded) {
        addedAgainCard = true;
        setAgainCardsQueue((prev) => [...prev, { herb, isNew: false }]);
      }

      const nextTotalLength = fullCardsList.length + (addedAgainCard ? 1 : 0);

      // Count how many initial queue cards are now graded
      let gradedInitialCount = 0;
      for (let i = 0; i < queue.length; i++) {
        if (nextGradedMap[i]) gradedInitialCount++;
      }

      // Mode B: Trigger daily check-in once all initial queue cards are graded
      if (goalSettings.mode === 'count' && !checkInTriggeredRef.current) {
        if (gradedInitialCount >= queue.length) {
          checkInTriggeredRef.current = true;
          onCompleteCheckIn(
            Math.max(1, Math.floor(sessionSeconds / 60)),
            updatedNewCount,
            updatedReviewCount
          );
        }
      }

      // Find next ungraded card (prefer forward from safeIndex, then wrap from 0)
      let nextUngradedIdx = -1;
      for (let i = safeIndex + 1; i < nextTotalLength; i++) {
        if (!nextGradedMap[i]) {
          nextUngradedIdx = i;
          break;
        }
      }
      if (nextUngradedIdx === -1) {
        for (let i = 0; i < safeIndex; i++) {
          if (!nextGradedMap[i]) {
            nextUngradedIdx = i;
            break;
          }
        }
      }

      setIsDictationOpen(false);

      if (nextUngradedIdx === -1) {
        setIsSessionActive(false);
        setSessionCompleted(true);
      } else {
        setSlideDirection(nextUngradedIdx > safeIndex ? 1 : -1);
        setCurrentIndex(nextUngradedIdx);
      }
    },
    [
      currentCard,
      safeIndex,
      gradedMap,
      progressMap,
      queue.length,
      fullCardsList.length,
      goalSettings.mode,
      newLearnedCount,
      reviewedCount,
      sessionSeconds,
      onUpdateCardProgress,
      onCompleteCheckIn,
    ]
  );

  const isAcupoint =
    currentCard &&
    ('locationHtml' in currentCard.herb || 'locationText' in currentCard.herb);

  // Keyboard Shortcuts (including Left/Right arrows for swiping cards)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        sessionCompleted ||
        isDictationOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevCard();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextCard();
        return;
      }

      if (
        (e.key === 'w' || e.key === 'W' || e.key === 'm' || e.key === 'M') &&
        !isAcupoint
      ) {
        e.preventDefault();
        setIsDictationOpen(true);
        return;
      }

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        handleFlip();
      } else if (isFlipped) {
        if (e.key === '1') {
          e.preventDefault();
          handleFeedback('again');
        } else if (e.key === '2') {
          e.preventDefault();
          handleFeedback('hard');
        } else if (e.key === '3') {
          e.preventDefault();
          handleFeedback('good');
        } else if (e.key === '4') {
          e.preventDefault();
          handleFeedback('easy');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    sessionCompleted,
    handleFlip,
    handleFeedback,
    handlePrevCard,
    handleNextCard,
    isFlipped,
    isDictationOpen,
    isAcupoint,
  ]);

  // Finish session summary view
  if (sessionCompleted || fullCardsList.length === 0) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4 text-center text-stone-900 animate-fade-in">
        <div className="bg-white border border-stone-200 rounded-3xl p-8 shadow-xl space-y-6">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
            <Award size={36} />
          </div>

          <div>
            <h2 className="text-2xl font-serif font-bold text-stone-900 mb-2">
              今日背诵任务已全部完成！
            </h2>
            <p className="text-sm text-stone-600">
              中医药记忆已按艾宾浩斯曲线自动排程，温故而知新。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 bg-stone-50 p-4 rounded-2xl border border-stone-200 text-left">
            <div className="p-2.5 bg-white border border-stone-200 rounded-xl shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">本次用时</span>
              <span className="text-lg font-bold text-emerald-700 font-mono">
                {formatTime(sessionSeconds)}
              </span>
            </div>
            <div className="p-2.5 bg-white border border-stone-200 rounded-xl shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">新学条目</span>
              <span className="text-lg font-bold text-amber-700 font-mono">
                {newLearnedCount} 个
              </span>
            </div>
            <div className="p-2.5 bg-white border border-stone-200 rounded-xl shadow-xs">
              <span className="text-xs text-stone-500 block mb-1">复习巩固</span>
              <span className="text-lg font-bold text-teal-700 font-mono">
                {reviewedCount} 个
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {fullCardsList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSessionCompleted(false);
                  setCurrentIndex(0);
                  setSlideDirection(-1);
                }}
                className="flex-1 py-3.5 px-5 rounded-xl font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw size={16} />
                <span>滑动回顾本组卡片</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitSession}
              className="flex-1 py-3.5 px-6 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
            >
              返回今日主页
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = Math.round(
    (gradedTotalCount / Math.max(1, fullCardsList.length)) * 100
  );

  const prevCardItem = safeIndex > 0 ? fullCardsList[safeIndex - 1] : null;
  const nextCardItem =
    safeIndex < fullCardsList.length - 1 ? fullCardsList[safeIndex + 1] : null;

  const isViewingCurrentTarget =
    firstUngradedIndex !== -1 && safeIndex === firstUngradedIndex;

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 sm:py-6 flex flex-col justify-between min-h-[calc(100vh-5rem)]">
      {/* Top Session Bar */}
      <div className="space-y-3 mb-3">
        <div className="flex items-center justify-between gap-3 sm:gap-4">
          {/* Exit Button */}
          <button
            type="button"
            onClick={onExitSession}
            className="p-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors flex items-center gap-1.5 text-xs font-medium border border-stone-200 bg-white shadow-xs shrink-0 cursor-pointer"
          >
            <X size={18} />
            <span className="hidden sm:inline">暂存退出</span>
          </button>

          {/* Progress Bar & Counter */}
          <div className="flex-1 max-w-md">
            <div className="flex items-center justify-between text-xs text-stone-600 mb-1.5 font-mono">
              <span>
                第{' '}
                <strong className="text-emerald-700 text-sm">
                  {safeIndex + 1}
                </strong>
                /{fullCardsList.length} 张 · 已背{' '}
                <strong className="text-stone-800">{gradedTotalCount}</strong>
              </span>
              <span>{progressPercent}%</span>
            </div>

            <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Session Timer */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-stone-200 shadow-xs shrink-0">
            <Clock size={16} className="text-emerald-600" />
            <span className="font-mono text-xs sm:text-sm font-bold text-stone-800">
              {formatTime(sessionSeconds)}
            </span>
            {goalSettings.mode === 'time' && (
              <span className="text-[10px] text-stone-500 border-l border-stone-200 pl-2 hidden sm:inline">
                目标: {goalSettings.targetMinutes}分
              </span>
            )}
          </div>
        </div>

        {/* Card Status & Quick Jump Strip */}
        <div className="max-w-xl mx-auto flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            {currentGradedFeedback ? (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${FEEDBACK_META[currentGradedFeedback].badgeClass}`}
              >
                <CheckCircle2 size={13} />
                <span>已背过 · {FEEDBACK_META[currentGradedFeedback].label}</span>
              </span>
            ) : isViewingCurrentTarget ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Sparkles size={13} />
                <span>当前待背</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-stone-100 text-stone-700 border border-stone-200">
                <Eye size={13} />
                <span>未背过 · 预览中</span>
              </span>
            )}

            <span className="text-[11px] text-stone-500 hidden sm:inline">
              左右滑动或按 ← → 切换卡片
            </span>
          </div>

          {firstUngradedIndex !== -1 && safeIndex !== firstUngradedIndex && (
            <button
              type="button"
              onClick={() => goToIndex(firstUngradedIndex)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              回到待背 #{firstUngradedIndex + 1}
            </button>
          )}
        </div>
      </div>

      {/* Center Swipeable 3D Flashcard Deck */}
      <div className="my-auto py-1 relative">
        <div className="relative flex items-center justify-center gap-2 sm:gap-4">
          {/* Desktop Left Navigation Button */}
          <button
            type="button"
            onClick={handlePrevCard}
            disabled={!prevCardItem}
            title={prevCardItem ? `上一张：${prevCardItem.herb.name}` : '已是第一张'}
            className={`hidden md:flex w-11 h-11 rounded-2xl border items-center justify-center transition-all shrink-0 ${
              prevCardItem
                ? 'bg-white border-stone-200 text-stone-700 hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50/60 shadow-sm active:scale-95 cursor-pointer'
                : 'bg-stone-50 border-stone-200/60 text-stone-300 cursor-not-allowed'
            }`}
            aria-label="上一张卡片"
          >
            <ChevronLeft size={22} />
          </button>

          {/* Swipeable Viewport */}
          <div className="w-full max-w-xl overflow-hidden py-1">
            <AnimatePresence mode="popLayout" initial={false} custom={slideDirection}>
              <motion.div
                key={`${safeIndex}-${currentCard.herb.id}`}
                custom={slideDirection}
                variants={cardSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  x: { type: 'spring', stiffness: 360, damping: 32 },
                  opacity: { duration: 0.2 },
                }}
                drag="x"
                dragDirectionLock
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.42}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 0.985, cursor: 'grabbing' }}
                className="w-full touch-pan-y"
              >
                <Flashcard
                  herb={currentCard.herb}
                  isFlipped={isFlipped}
                  onFlip={handleFlip}
                  progress={progressMap[currentCard.herb.id]}
                  isNew={currentCard.isNew}
                  onOpenDictation={
                    !isAcupoint ? () => setIsDictationOpen(true) : undefined
                  }
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Desktop Right Navigation Button */}
          <button
            type="button"
            onClick={handleNextCard}
            disabled={!nextCardItem}
            title={nextCardItem ? `下一张：${nextCardItem.herb.name}` : '已是最后一张'}
            className={`hidden md:flex w-11 h-11 rounded-2xl border items-center justify-center transition-all shrink-0 ${
              nextCardItem
                ? 'bg-white border-stone-200 text-stone-700 hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50/60 shadow-sm active:scale-95 cursor-pointer'
                : 'bg-stone-50 border-stone-200/60 text-stone-300 cursor-not-allowed'
            }`}
            aria-label="下一张卡片"
          >
            <ChevronRight size={22} />
          </button>
        </div>

        {/* Adjacent Card Switcher & Interactive Dot Strip */}
        <div className="max-w-xl mx-auto mt-3 flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={handlePrevCard}
            disabled={!prevCardItem}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-serif border transition-all max-w-[38%] ${
              prevCardItem
                ? 'bg-white border-stone-200 text-stone-700 hover:border-emerald-300 hover:text-emerald-800 shadow-xs cursor-pointer'
                : 'bg-stone-50 border-stone-200/60 text-stone-300 cursor-not-allowed'
            }`}
          >
            <ChevronLeft size={14} className="shrink-0" />
            <span className="truncate">
              {prevCardItem ? prevCardItem.herb.name : '首张卡片'}
            </span>
          </button>

          {/* Compact Card Index Dots (up to 24 visible or scrollable) */}
          <div className="flex items-center justify-center gap-1 overflow-x-auto max-w-[44%] py-1 px-1">
            {fullCardsList.map((item, idx) => {
              const fb = gradedMap[idx];
              const isActive = idx === safeIndex;
              return (
                <button
                  key={`${idx}-${item.herb.id}`}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  title={`第 ${idx + 1} 张：${item.herb.name}${fb ? `（已背：${FEEDBACK_META[fb].label}）` : '（未背）'}`}
                  className={`h-2 rounded-full transition-all shrink-0 cursor-pointer ${
                    isActive
                      ? 'w-5 bg-emerald-600 ring-2 ring-emerald-200'
                      : fb
                      ? `w-2 ${FEEDBACK_META[fb].dotClass} opacity-80 hover:opacity-100`
                      : 'w-2 bg-stone-300 hover:bg-stone-400'
                  }`}
                  aria-label={`跳转到第 ${idx + 1} 张卡片`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNextCard}
            disabled={!nextCardItem}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-serif border transition-all max-w-[38%] ${
              nextCardItem
                ? 'bg-white border-stone-200 text-stone-700 hover:border-emerald-300 hover:text-emerald-800 shadow-xs cursor-pointer'
                : 'bg-stone-50 border-stone-200/60 text-stone-300 cursor-not-allowed'
            }`}
          >
            <span className="truncate">
              {nextCardItem ? nextCardItem.herb.name : '末张卡片'}
            </span>
            <ChevronRight size={14} className="shrink-0" />
          </button>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="mt-3 pt-2">
        {!isFlipped ? (
          <div className="max-w-xl mx-auto flex items-center gap-3">
            {!isAcupoint && (
              <button
                type="button"
                onClick={() => setIsDictationOpen(true)}
                className="py-4 px-5 rounded-2xl font-serif font-bold text-sm sm:text-base bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 shadow-sm flex items-center justify-center gap-2 transition-all shrink-0 hover:scale-[1.02] active:scale-95 cursor-pointer"
                title="默写核心功效并智能比对答案 (快捷键 W)"
              >
                <PenTool size={18} />
                <span>默写自测</span>
                <kbd className="hidden sm:inline-block text-[10px] bg-white px-1.5 py-0.5 rounded text-amber-800 font-mono border border-amber-300">
                  W
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={handleFlip}
              className="flex-1 py-4 px-6 rounded-2xl font-serif font-bold text-base sm:text-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center gap-3 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <span>查看答案</span>
              <kbd className="hidden sm:inline-block text-xs bg-emerald-700 px-2 py-0.5 rounded text-emerald-100 font-mono">
                Space
              </kbd>
            </button>
          </div>
        ) : (
          <div className="max-w-xl mx-auto space-y-2">
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {/* 1. 忘记 (Again) */}
              <button
                type="button"
                onClick={() => handleFeedback('again')}
                className={`py-3 px-1 sm:px-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border text-rose-800 font-medium flex flex-col items-center justify-center gap-1 transition-all group active:scale-95 shadow-xs cursor-pointer ${
                  currentGradedFeedback === 'again'
                    ? 'border-rose-500 ring-2 ring-rose-200'
                    : 'border-rose-200'
                }`}
              >
                <span className="text-xs sm:text-sm font-bold group-hover:scale-105 transition-transform">
                  🔴 忘记
                </span>
                <span className="text-[10px] text-rose-600 font-mono">
                  1天内重来
                </span>
                <kbd className="hidden sm:inline-block text-[9px] bg-white px-1.5 py-0.5 rounded text-rose-700 font-mono border border-rose-200">
                  1
                </kbd>
              </button>

              {/* 2. 模糊 (Hard) */}
              <button
                type="button"
                onClick={() => handleFeedback('hard')}
                className={`py-3 px-1 sm:px-2 rounded-2xl bg-amber-50 hover:bg-amber-100 border text-amber-800 font-medium flex flex-col items-center justify-center gap-1 transition-all group active:scale-95 shadow-xs cursor-pointer ${
                  currentGradedFeedback === 'hard'
                    ? 'border-amber-500 ring-2 ring-amber-200'
                    : 'border-amber-200'
                }`}
              >
                <span className="text-xs sm:text-sm font-bold group-hover:scale-105 transition-transform">
                  🟡 模糊
                </span>
                <span className="text-[10px] text-amber-700 font-mono">
                  减缓间隔
                </span>
                <kbd className="hidden sm:inline-block text-[9px] bg-white px-1.5 py-0.5 rounded text-amber-700 font-mono border border-amber-200">
                  2
                </kbd>
              </button>

              {/* 3. 认识 (Good) */}
              <button
                type="button"
                onClick={() => handleFeedback('good')}
                className={`py-3 px-1 sm:px-2 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border text-emerald-800 font-bold flex flex-col items-center justify-center gap-1 transition-all group active:scale-95 shadow-xs cursor-pointer ${
                  currentGradedFeedback === 'good'
                    ? 'border-emerald-500 ring-2 ring-emerald-200'
                    : 'border-emerald-300'
                }`}
              >
                <span className="text-xs sm:text-sm font-extrabold group-hover:scale-105 transition-transform">
                  🟢 认识
                </span>
                <span className="text-[10px] text-emerald-700 font-mono">
                  进阶复习
                </span>
                <kbd className="hidden sm:inline-block text-[9px] bg-white px-1.5 py-0.5 rounded text-emerald-800 font-mono border border-emerald-300">
                  3
                </kbd>
              </button>

              {/* 4. 精通 (Easy) */}
              <button
                type="button"
                onClick={() => handleFeedback('easy')}
                className={`py-3 px-1 sm:px-2 rounded-2xl bg-teal-50 hover:bg-teal-100 border text-teal-800 font-medium flex flex-col items-center justify-center gap-1 transition-all group active:scale-95 shadow-xs cursor-pointer ${
                  currentGradedFeedback === 'easy'
                    ? 'border-teal-500 ring-2 ring-teal-200'
                    : 'border-teal-200'
                }`}
              >
                <span className="text-xs sm:text-sm font-bold group-hover:scale-105 transition-transform">
                  💎 精通
                </span>
                <span className="text-[10px] text-teal-700 font-mono">
                  长间隔
                </span>
                <kbd className="hidden sm:inline-block text-[9px] bg-white px-1.5 py-0.5 rounded text-teal-800 font-mono border border-teal-200">
                  4
                </kbd>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dictation Modal */}
      {currentCard && !isAcupoint && (
        <DictationModal
          herb={currentCard.herb}
          isOpen={isDictationOpen}
          onClose={() => setIsDictationOpen(false)}
          onSubmitFeedback={handleFeedback}
        />
      )}
    </div>
  );
};
