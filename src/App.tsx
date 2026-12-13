import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Search, NotebookPen } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { DailyDashboard } from './components/DailyDashboard';
import { StudySession } from './components/StudySession';
import { HerbLibrary } from './components/HerbLibrary';
import { FormulaLibrary } from './components/FormulaLibrary';
import { AcupointLibrary } from './components/AcupointLibrary';
import { FormulaWalkman } from './components/FormulaWalkman';
import { CheckInCalendar } from './components/CheckInCalendar';
import { ChallengeArena } from './components/ChallengeArena';
import { GoalSettingsModal } from './components/GoalSettingsModal';
import { CheckInCelebrationModal } from './components/CheckInCelebrationModal';
import { QuickSearchNotesDrawer } from './components/QuickSearchNotesDrawer';
import { HERB_DATABASE } from './data/herbs';
import { FORMULA_DATABASE } from './data/formulas';
import { ACUPOINT_DATABASE } from './data/acupoints';
import {
  AnyStudyCard,
  CardProgress,
  DailyGoalSettings,
  DailyRecord,
  TCMModuleId,
  UserStats,
} from './types';
import { generateDailySchedule } from './utils/ebbinghaus';
import {
  loadCardProgress,
  saveCardProgress,
  loadUserStats,
  loadDailyGoal,
  saveDailyGoal,
  loadDailyRecords,
  loadSoundEnabled,
  saveSoundEnabled,
  loadQuickNotes,
  performDailyCheckIn,
  DEFAULT_DAILY_GOAL,
  DEFAULT_USER_STATS,
} from './utils/storage';
import { getTodayString } from './utils/date';

export default function App() {
  const [currentModuleId, setCurrentModuleId] = useState<TCMModuleId>('herbs');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'challenge' | 'library' | 'walkman' | 'calendar' | 'study'>('dashboard');
  const [progressMap, setProgressMap] = useState<Record<string, CardProgress>>(() => loadCardProgress('herbs'));
  const [userStats, setUserStats] = useState<UserStats>(() => loadUserStats());
  const [goalSettings, setGoalSettings] = useState<DailyGoalSettings>(() => loadDailyGoal());
  const [dailyRecords, setDailyRecords] = useState<Record<string, DailyRecord>>(() => loadDailyRecords());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());

  // Reload module-specific progress when module changes
  useEffect(() => {
    setProgressMap(loadCardProgress(currentModuleId));
  }, [currentModuleId]);

  // Current dataset based on active module
  const currentDataset = useMemo(() => {
    if (currentModuleId === 'formulas') return FORMULA_DATABASE;
    if (currentModuleId === 'acupoints') return ACUPOINT_DATABASE;
    return HERB_DATABASE;
  }, [currentModuleId]);

  // Modals & Quick Search/Notes Workbench
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCelebrationOpen, setIsCelebrationOpen] = useState(false);
  const [isQuickDrawerOpen, setIsQuickDrawerOpen] = useState(false);
  const [quickDrawerInitialPanel, setQuickDrawerInitialPanel] = useState<
    'search' | 'notes'
  >('search');
  const [quickNotesCount, setQuickNotesCount] = useState<number>(
    () => loadQuickNotes().length
  );
  const [celebrationData, setCelebrationData] = useState({
    sessionMinutes: 0,
    newCount: 0,
    reviewCount: 0,
  });

  // Active study session cards queue
  const [activeStudyQueue, setActiveStudyQueue] = useState<
    Array<{ herb: AnyStudyCard; isNew: boolean }>
  >([]);

  const today = getTodayString();
  const isCheckedInToday = userStats.lastCheckInDate === today;

  const todayRecord = useMemo(() => {
    return (
      dailyRecords[today] || {
        date: today,
        completed: isCheckedInToday,
        minutesSpent: 0,
        newCardsCount: 0,
        reviewCardsCount: 0,
        totalCardsReviewed: 0,
      }
    );
  }, [dailyRecords, today, isCheckedInToday]);

  // Mastered items count
  const masteredCount = useMemo(() => {
    return (Object.values(progressMap) as CardProgress[]).filter((p) => p.status === 'mastered').length;
  }, [progressMap]);

  // Auto-generated Daily Schedule (New cards + Review cards with strict deduplication)
  const dailySchedule = useMemo(() => {
    return generateDailySchedule(
      currentDataset,
      progressMap,
      goalSettings.targetCount
    );
  }, [currentDataset, progressMap, goalSettings.targetCount]);

  // Sound toggle handler
  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }, []);

  // Update card progress callback
  const handleUpdateCardProgress = useCallback((newProgress: CardProgress) => {
    setProgressMap((prev) => {
      const updated = { ...prev, [newProgress.herbId]: newProgress };
      saveCardProgress(updated, currentModuleId);
      return updated;
    });
  }, [currentModuleId]);

  // Handle successful daily check-in
  const handleCompleteCheckIn = useCallback(
    (sessionMinutes: number, newCount: number, reviewCount: number) => {
      const { stats, isNewCheckInToday } = performDailyCheckIn(
        sessionMinutes,
        newCount,
        reviewCount
      );

      setUserStats(stats);
      setDailyRecords(loadDailyRecords());

      if (isNewCheckInToday) {
        setCelebrationData({
          sessionMinutes,
          newCount,
          reviewCount,
        });
        setIsCelebrationOpen(true);
      }
    },
    []
  );

  // Handle completing a challenge stage (also counts as daily check-in and records completed count)
  const handleCompleteChallengeCheckIn = useCallback(
    (minutesSpent: number, questionsReviewed: number, xpEarned: number) => {
      const { stats, isNewCheckInToday } = performDailyCheckIn(
        minutesSpent,
        0,
        questionsReviewed,
        1,
        xpEarned
      );

      setUserStats(stats);
      setDailyRecords(loadDailyRecords());

      if (isNewCheckInToday) {
        setCelebrationData({
          sessionMinutes: minutesSpent,
          newCount: 0,
          reviewCount: questionsReviewed,
        });
        setIsCelebrationOpen(true);
      }
    },
    []
  );

  // Start study session with today's schedule
  const handleStartStudy = useCallback(() => {
    const queue: Array<{ herb: AnyStudyCard; isNew: boolean }> = [];

    // Review cards first (spaced repetition priority)
    dailySchedule.reviewCards.forEach((item) => {
      queue.push({ herb: item, isNew: false });
    });

    // New cards next
    dailySchedule.newCards.forEach((item) => {
      queue.push({ herb: item, isNew: true });
    });

    // If today's schedule happens to be 0 due items, fallback to unlearned or random selection
    if (queue.length === 0) {
      currentDataset.slice(0, 10).forEach((item) => {
        const isNew = !progressMap[item.id] || progressMap[item.id].status === 'new';
        queue.push({ herb: item, isNew });
      });
    }

    setActiveStudyQueue(queue);
    setActiveTab('study');
  }, [dailySchedule, currentDataset, progressMap]);

  // Start custom drill from library
  const handleStartCustomDrill = useCallback(
    (itemIds: string[]) => {
      const selectedItems = currentDataset.filter((item) => itemIds.includes(item.id));
      const queue = selectedItems.map((item) => {
        const prog = progressMap[item.id];
        return {
          herb: item,
          isNew: !prog || prog.status === 'new',
        };
      });

      setActiveStudyQueue(queue);
      setActiveTab('study');
    },
    [currentDataset, progressMap]
  );

  // Goal settings update
  const handleSaveGoal = useCallback((newSettings: DailyGoalSettings) => {
    setGoalSettings(newSettings);
    saveDailyGoal(newSettings);
  }, []);

  // Reset all user data
  const handleResetAllData = useCallback(() => {
    localStorage.clear();
    setProgressMap({});
    setUserStats(DEFAULT_USER_STATS);
    setGoalSettings(DEFAULT_DAILY_GOAL);
    setDailyRecords({});
    setQuickNotesCount(0);
    setActiveTab('dashboard');
  }, []);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#fcfbf9] text-stone-850 font-sans selection:bg-emerald-600 selection:text-white flex flex-col justify-between">
      {/* Navigation Header */}
      <Navbar
        activeTab={activeTab === 'study' ? 'dashboard' : activeTab}
        setActiveTab={(tab) => {
          if (activeTab === 'study') {
            setActiveStudyQueue([]);
          }
          setActiveTab(tab);
        }}
        currentModuleId={currentModuleId}
        stats={userStats}
        isCheckedInToday={isCheckedInToday}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSelectModule={(id) => setCurrentModuleId(id)}
        onOpenQuickSearch={() => {
          setQuickDrawerInitialPanel('search');
          setIsQuickDrawerOpen(true);
        }}
        onOpenQuickNotes={() => {
          setQuickDrawerInitialPanel('notes');
          setIsQuickDrawerOpen(true);
        }}
        notesCount={quickNotesCount}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full pb-12">
        {activeTab === 'dashboard' && (
          <DailyDashboard
            schedule={dailySchedule}
            goalSettings={goalSettings}
            userStats={userStats}
            todayRecord={todayRecord}
            isCheckedInToday={isCheckedInToday}
            onStartStudy={handleStartStudy}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenLibrary={() => setActiveTab('library')}
            onOpenChallenge={() => setActiveTab('challenge')}
            allHerbsCount={currentDataset.length}
            masteredCount={masteredCount}
            currentModuleId={currentModuleId}
          />
        )}

        {activeTab === 'challenge' && (
          <ChallengeArena
            onCompleteChallengeCheckIn={handleCompleteChallengeCheckIn}
          />
        )}

        {activeTab === 'study' && (
          <StudySession
            queue={activeStudyQueue}
            progressMap={progressMap}
            goalSettings={goalSettings}
            userStats={userStats}
            todayMinutesAlready={todayRecord.minutesSpent}
            onUpdateCardProgress={handleUpdateCardProgress}
            onCompleteCheckIn={handleCompleteCheckIn}
            onExitSession={() => {
              setActiveStudyQueue([]);
              setActiveTab('dashboard');
            }}
          />
        )}

        {activeTab === 'library' && (
          currentModuleId === 'formulas' ? (
            <FormulaLibrary
              formulas={FORMULA_DATABASE}
              progressMap={progressMap}
              onStartCustomDrill={handleStartCustomDrill}
            />
          ) : currentModuleId === 'acupoints' ? (
            <AcupointLibrary
              acupoints={ACUPOINT_DATABASE}
              progressMap={progressMap}
              onStartCustomDrill={handleStartCustomDrill}
            />
          ) : (
            <HerbLibrary
              herbs={HERB_DATABASE}
              progressMap={progressMap}
              onStartCustomDrill={handleStartCustomDrill}
            />
          )
        )}

        {activeTab === 'walkman' && (
          <FormulaWalkman
            formulas={FORMULA_DATABASE}
            progressMap={progressMap}
            onStartCustomDrill={handleStartCustomDrill}
          />
        )}

        {activeTab === 'calendar' && (
          <CheckInCalendar
            userStats={userStats}
            dailyRecords={dailyRecords}
            isCheckedInToday={isCheckedInToday}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-500 font-serif">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>🌿 中医背诵打卡系统 · 艾宾浩斯智能间隔记忆 (中药/方剂/腧穴/经典)</span>
          <span className="text-[11px] text-stone-400">
            勤求古训 · 博采众方 · 每日精进
          </span>
        </div>
      </footer>

      {/* Goal Settings Modal */}
      <GoalSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        goalSettings={goalSettings}
        onSaveGoal={handleSaveGoal}
        onResetAllData={handleResetAllData}
        currentModuleId={currentModuleId}
        onSelectModule={(id) => setCurrentModuleId(id)}
      />

      {/* Duolingo-style Celebration Modal */}
      <CheckInCelebrationModal
        isOpen={isCelebrationOpen}
        onClose={() => setIsCelebrationOpen(false)}
        stats={userStats}
        sessionMinutes={celebrationData.sessionMinutes}
        newCardsLearned={celebrationData.newCount}
        reviewCardsDone={celebrationData.reviewCount}
        onContinueStudy={handleStartStudy}
      />

      {/* Floating Bottom-Right Quick Magnifying-Glass Search & Notes Dock */}
      <div className="fixed bottom-5 right-4 sm:right-6 z-40 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => {
            setQuickDrawerInitialPanel('search');
            setIsQuickDrawerOpen(true);
          }}
          className="w-12 h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg border-b-2 border-emerald-800 flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
          title="放大镜查疑搜索（站内/内部浏览器/外部浏览器）"
          aria-label="打开放大镜查疑搜索"
        >
          <Search size={20} />
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickDrawerInitialPanel('notes');
            setIsQuickDrawerOpen(true);
          }}
          className="relative w-12 h-12 rounded-2xl bg-white hover:bg-amber-50 text-amber-800 shadow-lg border border-amber-300 flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
          title="学习笔记区"
          aria-label="打开学习笔记区"
        >
          <NotebookPen size={20} />
          {quickNotesCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono font-bold flex items-center justify-center shadow-xs">
              {quickNotesCount > 99 ? '99+' : quickNotesCount}
            </span>
          )}
        </button>
      </div>

      {/* Quick Search & Study Notes Workbench Modal */}
      <QuickSearchNotesDrawer
        isOpen={isQuickDrawerOpen}
        initialPanel={quickDrawerInitialPanel}
        onClose={() => setIsQuickDrawerOpen(false)}
        onNotesCountChange={setQuickNotesCount}
      />
    </div>
  );
}
