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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md text-stone-800 border-b border-stone-200 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand / Logo */}
        <div
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2.5 cursor-pointer group select-none"
          title="点击返回今日背诵主页"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 border border-emerald-500/20 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <span className="text-xl font-serif text-white font-bold">岐</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-bold text-base sm:text-lg text-stone-900 tracking-wide">
                中医背诵打卡
              </h1>
              
              {/* Quick Module Switcher pills */}
              <div className="flex items-center bg-stone-100 rounded-lg p-0.5 border border-stone-200 text-[11px] font-serif">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectModule) onSelectModule('herbs');
                  }}
                  className={`px-2 py-0.5 rounded transition-all ${
                    currentModuleId === 'herbs'
                      ? 'bg-emerald-600 text-white font-bold shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                  title="切换到中药学背诵"
                >
                  🌿 中药
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectModule) onSelectModule('formulas');
                  }}
                  className={`px-2 py-0.5 rounded transition-all ${
                    currentModuleId === 'formulas'
                      ? 'bg-amber-600 text-white font-bold shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                  title="切换到方剂学背诵"
                >
                  🍵 方剂
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectModule) onSelectModule('acupoints');
                  }}
                  className={`px-2 py-0.5 rounded transition-all ${
                    currentModuleId === 'acupoints'
                      ? 'bg-teal-600 text-white font-bold shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                  title="切换到针灸腧穴背诵"
                >
                  📍 针灸
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Center Nav tabs: 今日任务 | 闯关挑战 | 数据库/搜索 | 随身听 | 打卡日历 */}
        <nav className="hidden sm:flex items-center gap-1 bg-stone-100/90 p-1 rounded-xl border border-stone-200">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <BookOpen size={15} />
            <span>今日任务</span>
          </button>

          <button
            onClick={() => setActiveTab('challenge')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'challenge'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Trophy size={15} className={activeTab === 'challenge' ? 'text-white' : 'text-amber-600'} />
            <span>过关挑战</span>
          </button>

          <button
            onClick={() => setActiveTab('library')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'library'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Search size={15} />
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
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'walkman'
                ? 'bg-amber-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Headphones size={15} className={activeTab === 'walkman' ? 'text-white' : 'text-amber-600'} />
            <span>随身听</span>
          </button>

          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-stone-600 hover:text-stone-900 hover:bg-white'
            }`}
          >
            <Calendar size={15} />
            <span>打卡日历</span>
          </button>
        </nav>

        {/* Right tools: Search, Notes, Flame Streak, XP, Sound, Settings */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Quick Magnifying-Glass Search Button */}
          <button
            type="button"
            onClick={onOpenQuickSearch}
            className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition-colors cursor-pointer"
            title="放大镜查疑搜索（支持站内词库、内部浏览器与外部浏览器）"
            aria-label="查疑搜索"
          >
            <Search size={17} />
          </button>

          {/* Quick Study Notes Button */}
          <button
            type="button"
            onClick={onOpenQuickNotes}
            className="relative p-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 transition-colors cursor-pointer"
            title="学习笔记区"
            aria-label="学习笔记区"
          >
            <NotebookPen size={17} />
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
            className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold"
            title={`总经验值: ${stats.xp} EXP`}
          >
            <Sparkles size={14} className="text-amber-600" />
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
            className="p-2 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer"
            title={soundEnabled ? '音效已开启 (点击静音)' : '音效已关闭 (点击开启)'}
            aria-label="Toggle Sound"
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} className="text-stone-400" />}
          </button>

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors relative cursor-pointer"
            title="个性化设置与每日目标"
            aria-label="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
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

