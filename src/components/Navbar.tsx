import React from 'react';
import { BookOpen, Sparkles, Volume2, VolumeX, Settings, Search, Calendar, Headphones, Trophy, NotebookPen } from 'lucide-react';
import { StreakFlame } from './StreakFlame';
import { TCMModuleId, UserStats } from '../types';
import { sound } from '../utils/sound';

interface NavbarProps {
  activeTab: 'dashboard' | 'challenge' | 'library' | 'walkman' | 'calendar' | 'settings';
  setActiveTab: (tab: 'dashboard' | 'challenge' | 'library' | 'walkman' | 'calendar' | 'settings') => void;
  stats: UserStats;
  currentModuleId: TCMModuleId;
  isCheckedInToday: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  onSelectModule?: (moduleId: TCMModuleId) => void;
  onOpenQuickSearch: () => void;
  onOpenQuickNotes: () => void;
  notesCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  stats,
  currentModuleId,
  isCheckedInToday,
  soundEnabled,
  onToggleSound,
  onOpenSettings,
  onSelectModule,
  onOpenQuickSearch,
  onOpenQuickNotes,
  notesCount = 0,
}) => {
  const getModuleName = (id: TCMModuleId) => {
    switch (id) {
      case 'herbs':
        return '中药学';
      case 'formulas':
        return '方剂学';
      case 'acupoints':
        return '腧穴学';
      case 'classics':
        return '中医经典';
      default:
        return '中药学';
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md text-stone-800 border-b border-stone-200 shadow-sm">
      {/* Row 1: Brand + Module Switcher + Inline Nav (xl+) + Right Tools */}
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 h-14 sm:h-15 flex items-center justify-between gap-2 min-w-0">
        {/* Brand / Logo + Quick Module Switcher (sm+) */}
        <div
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2 cursor-pointer group select-none min-w-0 shrink-0"
          title="点击返回今日背诵主页"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 border border-emerald-500/20 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform shrink-0">
            <span className="text-lg sm:text-xl font-serif text-white font-bold">岐</span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-serif font-bold text-sm sm:text-base text-stone-900 tracking-wide whitespace-nowrap">
              中医背诵打卡
            </h1>

            {/* Quick Module Switcher pills (sm+ inline) */}
            <div className="hidden sm:flex items-center bg-stone-100 rounded-lg p-0.5 border border-stone-200 text-[11px] font-serif shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectModule) onSelectModule('herbs');
                }}
                className={`px-2 py-0.5 rounded transition-all whitespace-nowrap cursor-pointer ${
                  currentModuleId === 'herbs'
                    ? 'bg-emerald-600 text-white font-bold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title="切换到中药学背诵"
              >
                🌿中药
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectModule) onSelectModule('formulas');
                }}
                className={`px-2 py-0.5 rounded transition-all whitespace-nowrap cursor-pointer ${
                  currentModuleId === 'formulas'
                    ? 'bg-amber-600 text-white font-bold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title="切换到方剂学背诵"
              >
                🍵方剂
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectModule) onSelectModule('acupoints');
                }}
                className={`px-2 py-0.5 rounded transition-all whitespace-nowrap cursor-pointer ${
                  currentModuleId === 'acupoints'
                    ? 'bg-teal-600 text-white font-bold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title="切换到针灸腧穴背诵"
              >
                📍针灸
              </button>
            </div>
          </div>
        </div>

        {/* Center Nav tabs on wide screens (xl+ >= 1280px) */}
        <nav className="hidden xl:flex items-center gap-1 bg-stone-100/90 p-1 rounded-xl border border-stone-200 shrink-0">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <BookOpen size={14} />
            <span>今日任务</span>
          </button>

          <button
            onClick={() => setActiveTab('challenge')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'challenge'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Trophy size={14} className={activeTab === 'challenge' ? 'text-white' : 'text-amber-600'} />
            <span>过关挑战</span>
          </button>

          <button
            onClick={() => setActiveTab('library')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'library'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Search size={14} />
            <span>
              {currentModuleId === 'formulas'
                ? '方剂检索'
                : currentModuleId === 'acupoints'
                ? '穴位检索'
                : '本草检索'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('walkman')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'walkman'
                ? 'bg-amber-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Headphones size={14} className={activeTab === 'walkman' ? 'text-white' : 'text-amber-600'} />
            <span>随身听</span>
          </button>

          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Calendar size={14} />
            <span>打卡日历</span>
          </button>
        </nav>

        {/* Right tools: Search, Notes, Flame Streak, XP, Sound, Settings — always fits inside viewport */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Quick Magnifying-Glass Search Button */}
          <button
            type="button"
            onClick={onOpenQuickSearch}
            className="p-1.5 sm:p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition-colors cursor-pointer shrink-0"
            title="放大镜查疑搜索（支持站内词库、内部浏览器与外部浏览器）"
            aria-label="查疑搜索"
          >
            <Search size={16} />
          </button>

          {/* Quick Study Notes Button */}
          <button
            type="button"
            onClick={onOpenQuickNotes}
            className="relative p-1.5 sm:p-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 transition-colors cursor-pointer shrink-0"
            title="学习笔记区"
            aria-label="学习笔记区"
          >
            <NotebookPen size={16} />
            {notesCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                {notesCount > 99 ? '99+' : notesCount}
              </span>
            )}
          </button>

          {/* Flame streak */}
          <StreakFlame
            streak={stats.currentStreak}
            isCheckedInToday={isCheckedInToday}
            size="sm"
          />

          {/* XP Pill */}
          <div
            className="hidden md:flex items-center gap-1 px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap shrink-0"
            title={`总经验值: ${stats.xp} EXP`}
          >
            <Sparkles size={13} className="text-amber-600 shrink-0" />
            <span>{stats.xp} EXP</span>
          </div>

          {/* Sound Toggle */}
          <button
            onClick={() => {
              onToggleSound();
              if (!soundEnabled) {
                sound.playFeedbackSound('good');
              }
            }}
            className="p-1.5 sm:p-2 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
            title={soundEnabled ? '音效已开启 (点击静音)' : '音效已关闭 (点击开启)'}
            aria-label="Toggle Sound"
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} className="text-stone-400" />}
          </button>

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-1.5 sm:p-2 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors relative cursor-pointer shrink-0"
            title="个性化设置与每日目标"
            aria-label="Settings"
          >
            <Settings size={17} />
          </button>
        </div>
      </div>

      {/* Tablet / Medium Desktop Secondary Nav Row (sm to lg: 640px–1279px) */}
      <nav className="hidden sm:flex xl:hidden items-center justify-center gap-1.5 px-4 py-1.5 border-t border-stone-100 bg-stone-50/70">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'dashboard'
              ? 'bg-emerald-600 text-white shadow-sm font-bold'
              : 'text-stone-600 hover:text-stone-900 hover:bg-white'
          }`}
        >
          <BookOpen size={14} />
          <span>今日任务</span>
        </button>

        <button
          onClick={() => setActiveTab('challenge')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'challenge'
              ? 'bg-emerald-600 text-white shadow-sm font-bold'
              : 'text-stone-600 hover:text-stone-900 hover:bg-white'
          }`}
        >
          <Trophy size={14} className={activeTab === 'challenge' ? 'text-white' : 'text-amber-600'} />
          <span>过关挑战</span>
        </button>

        <button
          onClick={() => setActiveTab('library')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'library'
              ? 'bg-emerald-600 text-white shadow-sm font-bold'
              : 'text-stone-600 hover:text-stone-900 hover:bg-white'
          }`}
        >
          <Search size={14} />
          <span>
            {currentModuleId === 'formulas'
              ? '方剂检索'
              : currentModuleId === 'acupoints'
              ? '穴位检索'
              : '本草检索'}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('walkman')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'walkman'
              ? 'bg-amber-600 text-white shadow-sm font-bold'
              : 'text-stone-600 hover:text-stone-900 hover:bg-white'
          }`}
        >
          <Headphones size={14} className={activeTab === 'walkman' ? 'text-white' : 'text-amber-600'} />
          <span>随身听</span>
        </button>

        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-emerald-600 text-white shadow-sm font-bold'
              : 'text-stone-600 hover:text-stone-900 hover:bg-white'
          }`}
        >
          <Calendar size={14} />
          <span>打卡日历</span>
        </button>
      </nav>

      {/* Mobile Module Switcher Strip (< 640px) */}
      <div className="sm:hidden flex items-center justify-center gap-1.5 px-3 py-1.5 border-t border-stone-100 bg-stone-50/70 text-[11px] font-serif">
        <button
          type="button"
          onClick={() => onSelectModule && onSelectModule('herbs')}
          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
            currentModuleId === 'herbs'
              ? 'bg-emerald-600 text-white font-bold shadow-xs'
              : 'bg-white border border-stone-200 text-stone-600'
          }`}
        >
          🌿 中药
        </button>
        <button
          type="button"
          onClick={() => onSelectModule && onSelectModule('formulas')}
          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
            currentModuleId === 'formulas'
              ? 'bg-amber-600 text-white font-bold shadow-xs'
              : 'bg-white border border-stone-200 text-stone-600'
          }`}
        >
          🍵 方剂
        </button>
        <button
          type="button"
          onClick={() => onSelectModule && onSelectModule('acupoints')}
          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
            currentModuleId === 'acupoints'
              ? 'bg-teal-600 text-white font-bold shadow-xs'
              : 'bg-white border border-stone-200 text-stone-600'
          }`}
        >
          📍 针灸
        </button>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <div className="sm:hidden grid grid-cols-5 border-t border-stone-200 bg-white text-xs text-center font-medium shadow-sm">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`py-2 flex flex-col items-center gap-0.5 ${
            activeTab === 'dashboard' ? 'text-emerald-600 font-bold' : 'text-stone-500'
          }`}
        >
          <BookOpen size={16} />
          <span className="text-[11px]">任务</span>
        </button>
        <button
          onClick={() => setActiveTab('challenge')}
          className={`py-2 flex flex-col items-center gap-0.5 ${
            activeTab === 'challenge' ? 'text-emerald-600 font-bold' : 'text-stone-500'
          }`}
        >
          <Trophy size={16} className={activeTab === 'challenge' ? 'text-emerald-600' : 'text-amber-600'} />
          <span className="text-[11px]">闯关</span>
        </button>
        <button
          onClick={() => setActiveTab('library')}
          className={`py-2 flex flex-col items-center gap-0.5 ${
            activeTab === 'library' ? 'text-emerald-600 font-bold' : 'text-stone-500'
          }`}
        >
          <Search size={16} />
          <span className="text-[11px]">检索</span>
        </button>
        <button
          onClick={() => setActiveTab('walkman')}
          className={`py-2 flex flex-col items-center gap-0.5 ${
            activeTab === 'walkman' ? 'text-amber-600 font-bold' : 'text-stone-500'
          }`}
        >
          <Headphones size={16} className={activeTab === 'walkman' ? 'text-amber-600' : 'text-stone-500'} />
          <span className="text-[11px]">随身听</span>
        </button>
        <button
          onClick={() => setActiveTab('calendar')}
          className={`py-2 flex flex-col items-center gap-0.5 ${
            activeTab === 'calendar' ? 'text-emerald-600 font-bold' : 'text-stone-500'
          }`}
        >
          <Calendar size={16} />
          <span className="text-[11px]">日历</span>
        </button>
      </div>
    </header>
  );
};

