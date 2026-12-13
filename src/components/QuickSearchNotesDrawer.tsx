import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  Globe,
  ExternalLink,
  BookOpen,
  NotebookPen,
  Plus,
  Trash2,
  Edit3,
  Check,
  RefreshCw,
  Volume2,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AcupointItem,
  FormulaItem,
  HerbItem,
  StudyQuickNote,
} from '../types';
import { HERB_DATABASE } from '../data/herbs';
import { FORMULA_DATABASE } from '../data/formulas';
import { ACUPOINT_DATABASE } from '../data/acupoints';
import { loadQuickNotes, saveQuickNotes } from '../utils/storage';
import { sound } from '../utils/sound';

interface QuickSearchNotesDrawerProps {
  isOpen: boolean;
  initialPanel: 'search' | 'notes';
  onClose: () => void;
  onNotesCountChange?: (count: number) => void;
}

type SearchMode = 'internal_db' | 'internal_browser' | 'external_browser';
type InternalBrowserEngine = 'bing' | 'wiki' | 'ahospital' | 'custom';
type NoteTag = StudyQuickNote['tag'];

type LocalSearchHit =
  | { subject: 'herbs'; item: HerbItem }
  | { subject: 'formulas'; item: FormulaItem }
  | { subject: 'acupoints'; item: AcupointItem };

const NOTE_TAG_META: Record<
  NoteTag,
  { label: string; badgeClass: string }
> = {
  herbs: {
    label: '🌿 中药',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  formulas: {
    label: '🍵 方剂',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  acupoints: {
    label: '📍 针灸',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  general: {
    label: '📝 综合',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
};

function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatNowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const QuickSearchNotesDrawer: React.FC<QuickSearchNotesDrawerProps> = ({
  isOpen,
  initialPanel,
  onClose,
  onNotesCountChange,
}) => {
  const [mobilePanel, setMobilePanel] = useState<'search' | 'notes'>(
    initialPanel
  );

  // Search states
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('internal_db');
  const [expandedHitKey, setExpandedHitKey] = useState<string | null>(null);

  // Internal embedded browser states
  const [browserEngine, setBrowserEngine] =
    useState<InternalBrowserEngine>('bing');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [activeBrowserUrl, setActiveBrowserUrl] = useState(
    'https://www.bing.com/search?q=%E4%B8%AD%E5%8C%BB'
  );
  const [iframeReloadKey, setIframeReloadKey] = useState(0);

  // Notes states
  const [notes, setNotes] = useState<StudyQuickNote[]>(() => loadQuickNotes());
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTag, setNoteTag] = useState<NoteTag>('general');
  const [noteFilterTag, setNoteFilterTag] = useState<'all' | NoteTag>('all');
  const [noteSearchText, setNoteSearchText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMobilePanel(initialPanel);
      setNotes(loadQuickNotes());
      setTimeout(() => {
        if (initialPanel === 'search') {
          searchInputRef.current?.focus();
        } else {
          noteTextareaRef.current?.focus();
        }
      }, 120);
    } else {
      sound.stopSpeech();
    }
  }, [isOpen, initialPanel]);

  useEffect(() => {
    if (onNotesCountChange) {
      onNotesCountChange(notes.length);
    }
  }, [notes.length, onNotesCountChange]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const buildInternalBrowserUrl = (
    engine: InternalBrowserEngine,
    keyword: string,
    customRaw: string
  ): string => {
    const kw = keyword.trim() || '中医';
    const encoded = encodeURIComponent(kw);
    if (engine === 'custom') {
      return (
        sanitizeHttpUrl(customRaw) ||
        `https://www.bing.com/search?q=${encoded}`
      );
    }
    if (engine === 'wiki') {
      return `https://zh.wikipedia.org/wiki/Special:Search?search=${encoded}`;
    }
    if (engine === 'ahospital') {
      return `https://www.a-hospital.com/w/Special:Search?search=${encoded}`;
    }
    return `https://www.bing.com/search?q=${encoded}`;
  };

  const handleTriggerBrowserSearch = (
    overrideEngine?: InternalBrowserEngine,
    overrideQuery?: string
  ) => {
    const targetEngine = overrideEngine ?? browserEngine;
    const targetQuery = overrideQuery ?? query;
    const nextUrl = buildInternalBrowserUrl(
      targetEngine,
      targetQuery,
      customUrlInput
    );
    setBrowserEngine(targetEngine);
    setActiveBrowserUrl(nextUrl);
    setIframeReloadKey((k) => k + 1);
    setSearchMode('internal_browser');
  };

  // Instant internal TCM database search across herbs, formulas, and acupoints
  const localSearchHits = useMemo<LocalSearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: LocalSearchHit[] = [];

    for (const h of HERB_DATABASE) {
      const hay = [
        h.name,
        h.pinyin,
        h.category,
        h.subCategory,
        h.natureFlavor,
        h.channelTropism,
        h.efficacy,
        h.mnemonic,
        ...(h.indications || []),
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) {
        hits.push({ subject: 'herbs', item: h });
      }
      if (hits.length >= 24) break;
    }

    for (const f of FORMULA_DATABASE) {
      const hay = [
        f.name,
        f.category,
        f.subCategory,
        f.source || '',
        f.efficacy,
        f.mnemonic,
        ...(f.composition || []),
        ...(f.indications || []),
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) {
        hits.push({ subject: 'formulas', item: f });
      }
      if (hits.length >= 48) break;
    }

    for (const a of ACUPOINT_DATABASE) {
      const hay = [
        a.name,
        a.code || '',
        a.pinyin || '',
        a.category,
        a.subCategory,
        a.locationText,
        a.specialProperties || '',
        a.mnemonic || '',
        ...(a.indications || []),
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) {
        hits.push({ subject: 'acupoints', item: a });
      }
      if (hits.length >= 72) break;
    }

    // Prioritize exact name matches first
    return hits.sort((a, b) => {
      const aExact = a.item.name.toLowerCase().includes(q) ? 0 : 1;
      const bExact = b.item.name.toLowerCase().includes(q) ? 0 : 1;
      return aExact - bExact;
    });
  }, [query]);

  // External browser engine links
  const externalEngines = useMemo(() => {
    const q = query.trim() || '中医';
    const enc = encodeURIComponent(q);
    const encTcm = encodeURIComponent(`${q} 中医 功效 主治`);
    return [
      {
        name: '百度搜索',
        desc: '中文综合与中医资料检索',
        url: `https://www.baidu.com/s?wd=${enc}`,
        accent: 'border-blue-200 bg-blue-50/60 hover:bg-blue-50 text-blue-900',
      },
      {
        name: '必应搜索 (Bing)',
        desc: '清爽无广告中英文检索',
        url: `https://www.bing.com/search?q=${enc}`,
        accent: 'border-teal-200 bg-teal-50/60 hover:bg-teal-50 text-teal-900',
      },
      {
        name: 'Google 搜索',
        desc: '学术文献与精准百科检索',
        url: `https://www.google.com/search?q=${enc}`,
        accent:
          'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 text-emerald-900',
      },
      {
        name: '中医专题检索',
        desc: '自动附加「中医 功效 主治」关键词',
        url: `https://www.baidu.com/s?wd=${encTcm}`,
        accent:
          'border-amber-200 bg-amber-50/60 hover:bg-amber-50 text-amber-900',
      },
      {
        name: '百度百科',
        desc: '快速查阅词条释义与出处',
        url: `https://baike.baidu.com/search?word=${enc}`,
        accent:
          'border-indigo-200 bg-indigo-50/60 hover:bg-indigo-50 text-indigo-900',
      },
      {
        name: '知乎辨析讨论',
        desc: '查看中医学习者易混点解析',
        url: `https://www.zhihu.com/search?type=content&q=${enc}`,
        accent: 'border-sky-200 bg-sky-50/60 hover:bg-sky-50 text-sky-900',
      },
    ];
  }, [query]);

  // Quick fill note from a search result or current query
  const handleQuoteHitToNote = (hit: LocalSearchHit) => {
    setEditingNoteId(null);
    setNoteTag(hit.subject);
    setNoteTitle(hit.item.name);

    let snippet = '';
    if (hit.subject === 'herbs') {
      snippet = `【性味归经】${hit.item.natureFlavor}；${hit.item.channelTropism}\n【功效】${hit.item.efficacy}${
        hit.item.mnemonic ? `\n【口诀】${hit.item.mnemonic}` : ''
      }`;
    } else if (hit.subject === 'formulas') {
      snippet = `【分类】${hit.item.category} · ${hit.item.subCategory}\n【方歌】${hit.item.mnemonic}\n【主治】${(
        hit.item.indications || []
      ).join('；')}`;
    } else {
      snippet = `【经脉】${hit.item.category}${
        hit.item.code ? ` (${hit.item.code})` : ''
      }\n【定位】${hit.item.locationText}${
        hit.item.specialProperties
          ? `\n【特定穴】${hit.item.specialProperties}`
          : ''
      }`;
    }

    setNoteContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
    setMobilePanel('notes');
    setTimeout(() => noteTextareaRef.current?.focus(), 80);
  };

  const handleSaveNote = () => {
    const cleanTitle = noteTitle.trim() || query.trim() || '中医学习随笔';
    const cleanContent = noteContent.trim();
    if (!cleanContent) return;

    const now = formatNowTimestamp();
    let nextNotes: StudyQuickNote[];

    if (editingNoteId) {
      nextNotes = notes.map((n) =>
        n.id === editingNoteId
          ? {
              ...n,
              title: cleanTitle,
              content: cleanContent,
              tag: noteTag,
              updatedAt: now,
            }
          : n
      );
    } else {
      const created: StudyQuickNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        content: cleanContent,
        tag: noteTag,
        sourceQuery: query.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      nextNotes = [created, ...notes];
    }

    setNotes(nextNotes);
    saveQuickNotes(nextNotes);
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleStartEditNote = (note: StudyQuickNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteTag(note.tag);
    setConfirmDeleteId(null);
    setTimeout(() => noteTextareaRef.current?.focus(), 60);
  };

  const handleDeleteNote = (id: string) => {
    const nextNotes = notes.filter((n) => n.id !== id);
    setNotes(nextNotes);
    saveQuickNotes(nextNotes);
    if (editingNoteId === id) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteContent('');
    }
    setConfirmDeleteId(null);
  };

  const filteredNotes = useMemo(() => {
    const q = noteSearchText.trim().toLowerCase();
    return notes.filter((n) => {
      if (noteFilterTag !== 'all' && n.tag !== noteFilterTag) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      );
    });
  }, [notes, noteFilterTag, noteSearchText]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fcfbf9] border border-stone-200 rounded-3xl w-full max-w-6xl h-[90vh] flex flex-col shadow-2xl overflow-hidden text-stone-900"
          >
            {/* Top Workbench Header */}
            <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-stone-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Search size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-serif font-extrabold text-base sm:text-lg text-stone-900 truncate">
                    查疑搜索与学习笔记
                  </h2>
                  <p className="text-[11px] text-stone-500 hidden sm:block">
                    站内词库 · 内部浏览器 · 外部浏览器直达，随时查疑并记入个人笔记
                  </p>
                </div>
              </div>

              {/* Mobile Panel Switcher */}
              <div className="flex lg:hidden items-center bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setMobilePanel('search')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                    mobilePanel === 'search'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <Search size={13} />
                  <span>搜索</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePanel('notes')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                    mobilePanel === 'notes'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <NotebookPen size={13} />
                  <span>笔记 ({notes.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer shrink-0"
                aria-label="关闭搜索与笔记面板"
              >
                <X size={18} />
              </button>
            </div>

            {/* Dual-Pane Body: Left = Search & Browser, Right = Notes Area */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] divide-y lg:divide-y-0 lg:divide-x divide-stone-200 overflow-hidden">
              {/* ================= LEFT PANE: SEARCH & BROWSER ================= */}
              <div
                className={`flex-col min-h-0 overflow-hidden bg-[#fcfbf9] ${
                  mobilePanel === 'search' ? 'flex' : 'hidden lg:flex'
                }`}
              >
                {/* Search Input & Mode Tabs */}
                <div className="p-4 bg-white border-b border-stone-200 space-y-3 shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (searchMode === 'internal_browser') {
                        handleTriggerBrowserSearch();
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <div className="relative flex-1">
                      <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="输入有疑问的中药、方剂、穴位或中医概念..."
                        className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-emerald-600 transition-colors"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => setQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                          aria-label="清空搜索词"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>

                    {query.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setNoteTitle(query.trim());
                          setMobilePanel('notes');
                          setTimeout(() => noteTextareaRef.current?.focus(), 60);
                        }}
                        className="px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                        title="将当前疑问填入右侧笔记标题"
                      >
                        <NotebookPen size={14} />
                        <span className="hidden sm:inline">记入笔记</span>
                      </button>
                    )}
                  </form>

                  {/* 3 Search Mode Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSearchMode('internal_db')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                        searchMode === 'internal_db'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      <BookOpen size={13} />
                      <span>
                        站内词库
                        {query.trim() ? ` (${localSearchHits.length})` : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTriggerBrowserSearch()}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                        searchMode === 'internal_browser'
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      <Globe size={13} />
                      <span>内部浏览器</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSearchMode('external_browser')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                        searchMode === 'external_browser'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      <ExternalLink size={13} />
                      <span>外部浏览器直达</span>
                    </button>
                  </div>
                </div>

                {/* Search Results / Browser Content */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col">
                  {/* MODE 1: INTERNAL TCM DATABASE */}
                  {searchMode === 'internal_db' && (
                    <div className="space-y-3">
                      {!query.trim() ? (
                        <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                            <Search size={22} />
                          </div>
                          <div className="space-y-1">
                            <div className="font-serif font-extrabold text-stone-900">
                              随时查疑，边学边记
                            </div>
                            <p className="text-xs text-stone-500 leading-relaxed">
                              输入关键词可同时检索全部中药、方剂与 399 个腧穴；也可一键切到「内部浏览器」或「外部浏览器」拓展查阅。
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            {['麻黄', '桂枝汤', '足三里', '清热解毒', '合谷'].map(
                              (example) => (
                                <button
                                  key={example}
                                  type="button"
                                  onClick={() => setQuery(example)}
                                  className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 hover:text-emerald-800 border border-stone-200 text-xs font-serif font-bold text-stone-700 transition-colors cursor-pointer"
                                >
                                  {example}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Quick Browser Jump Strip for current query */}
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-white border border-stone-200 text-xs">
                            <span className="text-stone-600 font-medium">
                              想拓展查阅「
                              <strong className="text-stone-900">
                                {query.trim()}
                              </strong>
                              」？
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleTriggerBrowserSearch('bing')}
                                className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Globe size={12} />
                                <span>内部浏览器查</span>
                              </button>
                              <a
                                href={`https://www.baidu.com/s?wd=${encodeURIComponent(
                                  query.trim()
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold inline-flex items-center gap-1"
                              >
                                <span>百度</span>
                                <ExternalLink size={11} />
                              </a>
                              <a
                                href={`https://www.bing.com/search?q=${encodeURIComponent(
                                  query.trim()
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold inline-flex items-center gap-1"
                              >
                                <span>必应</span>
                                <ExternalLink size={11} />
                              </a>
                              <a
                                href={`https://www.google.com/search?q=${encodeURIComponent(
                                  query.trim()
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold inline-flex items-center gap-1"
                              >
                                <span>Google</span>
                                <ExternalLink size={11} />
                              </a>
                            </div>
                          </div>

                          {localSearchHits.length === 0 ? (
                            <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center space-y-2.5">
                              <p className="text-sm font-serif font-bold text-stone-700">
                                站内三库暂未匹配到「{query.trim()}」
                              </p>
                              <p className="text-xs text-stone-500">
                                可直接点击上方按钮在内部浏览器或外部浏览器搜索该知识点。
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {localSearchHits.map((hit) => {
                                const hitKey = `${hit.subject}-${hit.item.id}`;
                                const isExpanded = expandedHitKey === hitKey;
                                const tagMeta = NOTE_TAG_META[hit.subject];
                                const summary =
                                  hit.subject === 'herbs'
                                    ? hit.item.efficacy
                                    : hit.subject === 'formulas'
                                    ? hit.item.efficacy || hit.item.mnemonic
                                    : hit.item.locationText;

                                return (
                                  <div
                                    key={hitKey}
                                    className="rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-2xs"
                                  >
                                    <div className="p-3.5 flex items-start justify-between gap-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedHitKey(
                                            isExpanded ? null : hitKey
                                          )
                                        }
                                        className="flex-1 text-left space-y-1 cursor-pointer min-w-0"
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${tagMeta.badgeClass}`}
                                          >
                                            {tagMeta.label}
                                          </span>
                                          <span className="font-serif font-extrabold text-base text-stone-900">
                                            {hit.item.name}
                                          </span>
                                          <span className="text-[11px] text-stone-400">
                                            {hit.item.category}
                                          </span>
                                        </div>
                                        <p className="text-xs text-stone-600 leading-relaxed whitespace-normal break-words">
                                          {summary}
                                        </p>
                                      </button>

                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleQuoteHitToNote(hit)
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                          title="引用要点到学习笔记"
                                        >
                                          <Plus size={12} />
                                          <span>记笔记</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedHitKey(
                                              isExpanded ? null : hitKey
                                            )
                                          }
                                          className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100 cursor-pointer"
                                          aria-label={
                                            isExpanded ? '收起详情' : '展开详情'
                                          }
                                        >
                                          {isExpanded ? (
                                            <ChevronUp size={16} />
                                          ) : (
                                            <ChevronDown size={16} />
                                          )}
                                        </button>
                                      </div>
                                    </div>

                                    {isExpanded && (
                                      <div className="px-4 pb-4 pt-2 bg-stone-50/80 border-t border-stone-200 space-y-2 text-xs text-stone-800">
                                        <div className="flex items-center justify-end">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (hit.subject === 'formulas') {
                                                sound.speakFormula(
                                                  hit.item.name,
                                                  hit.item.mnemonic
                                                );
                                              } else if (
                                                hit.subject === 'herbs'
                                              ) {
                                                sound.speakHerbName(
                                                  `${hit.item.name}。${hit.item.natureFlavor}，归${hit.item.channelTropism}。功效：${hit.item.efficacy}`
                                                );
                                              } else {
                                                sound.speakHerbName(
                                                  `${hit.item.name}。${hit.item.category}。定位：${hit.item.locationText}`
                                                );
                                              }
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-700 hover:text-emerald-700 font-bold cursor-pointer"
                                          >
                                            <Volume2 size={12} />
                                            <span>朗读</span>
                                          </button>
                                        </div>

                                        {hit.subject === 'herbs' && (
                                          <>
                                            <div>
                                              <strong className="text-emerald-800">
                                                性味归经：
                                              </strong>
                                              {hit.item.natureFlavor}；
                                              {hit.item.channelTropism}
                                            </div>
                                            <div>
                                              <strong className="text-emerald-800">
                                                主治：
                                              </strong>
                                              {(hit.item.indications || []).join(
                                                '；'
                                              )}
                                            </div>
                                            {hit.item.mnemonic && (
                                              <div>
                                                <strong className="text-amber-800">
                                                  口诀：
                                                </strong>
                                                {hit.item.mnemonic}
                                              </div>
                                            )}
                                          </>
                                        )}

                                        {hit.subject === 'formulas' && (
                                          <>
                                            {hit.item.source && (
                                              <div>
                                                <strong className="text-amber-800">
                                                  出处：
                                                </strong>
                                                {hit.item.source}
                                              </div>
                                            )}
                                            <div>
                                              <strong className="text-amber-800">
                                                方歌：
                                              </strong>
                                              {hit.item.mnemonic}
                                            </div>
                                            {hit.item.composition?.length >
                                              0 && (
                                              <div>
                                                <strong className="text-amber-800">
                                                  组成：
                                                </strong>
                                                {hit.item.composition.join('、')}
                                              </div>
                                            )}
                                            <div>
                                              <strong className="text-amber-800">
                                                主治：
                                              </strong>
                                              {(hit.item.indications || []).join(
                                                '；'
                                              )}
                                            </div>
                                          </>
                                        )}

                                        {hit.subject === 'acupoints' && (
                                          <>
                                            {hit.item.specialProperties && (
                                              <div>
                                                <strong className="text-teal-800">
                                                  特定穴：
                                                </strong>
                                                {hit.item.specialProperties}
                                              </div>
                                            )}
                                            <div>
                                              <strong className="text-teal-800">
                                                精准定位：
                                              </strong>
                                              {hit.item.locationText}
                                            </div>
                                            {hit.item.indications &&
                                              hit.item.indications.length >
                                                0 && (
                                                <div>
                                                  <strong className="text-teal-800">
                                                    主治：
                                                  </strong>
                                                  {hit.item.indications.join(
                                                    '；'
                                                  )}
                                                </div>
                                              )}
                                            {hit.item.mnemonic && (
                                              <div>
                                                <strong className="text-amber-800">
                                                  速记：
                                                </strong>
                                                {hit.item.mnemonic}
                                              </div>
                                            )}
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* MODE 2: INTERNAL EMBEDDED BROWSER */}
                  {searchMode === 'internal_browser' && (
                    <div className="flex-1 flex flex-col gap-2.5 min-h-[360px]">
                      {/* Engine Selector + Custom URL */}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {(
                          [
                            { id: 'bing', label: '必应内嵌' },
                            { id: 'wiki', label: '维基百科' },
                            { id: 'ahospital', label: 'A+医学百科' },
                            { id: 'custom', label: '自定义网址' },
                          ] as const
                        ).map((eng) => (
                          <button
                            key={eng.id}
                            type="button"
                            onClick={() => {
                              if (eng.id === 'custom') {
                                setBrowserEngine('custom');
                              } else {
                                handleTriggerBrowserSearch(eng.id);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                              browserEngine === eng.id
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {eng.label}
                          </button>
                        ))}
                      </div>

                      {browserEngine === 'custom' && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleTriggerBrowserSearch('custom');
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={customUrlInput}
                            onChange={(e) => setCustomUrlInput(e.target.value)}
                            placeholder="输入 https:// 网址，例如 https://zh.wikipedia.org"
                            className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-xs text-stone-800 focus:outline-none focus:border-teal-600"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                          >
                            前往
                          </button>
                        </form>
                      )}

                      {/* Mini Address Bar with External Browser Fallback */}
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs">
                        <span className="text-stone-500 font-mono truncate flex-1">
                          {activeBrowserUrl}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setIframeReloadKey((k) => k + 1)}
                            className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                            title="刷新页面"
                            aria-label="刷新页面"
                          >
                            <RefreshCw size={13} />
                          </button>
                          <a
                            href={activeBrowserUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <span>外部浏览器打开</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>
                      </div>

                      {/* Embedded Iframe Viewer */}
                      <div className="flex-1 min-h-[280px] rounded-2xl border border-stone-200 bg-white overflow-hidden relative flex flex-col">
                        <iframe
                          key={`${activeBrowserUrl}-${iframeReloadKey}`}
                          src={activeBrowserUrl}
                          title="内置查疑浏览器"
                          sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                          referrerPolicy="no-referrer"
                          className="w-full flex-1 border-0 bg-white"
                        />
                        <div className="px-3 py-1.5 bg-stone-50 border-t border-stone-200 text-[11px] text-stone-500 flex items-center justify-between gap-2">
                          <span>
                            提示：若目标网站禁止网页内嵌显示空白，请点击右上角「外部浏览器打开」直接访问。
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* MODE 3: EXTERNAL BROWSER DIRECT LINKS */}
                  {searchMode === 'external_browser' && (
                    <div className="space-y-3">
                      <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 font-serif">
                        当前搜索词：
                        <strong className="font-sans font-extrabold mx-1">
                          {query.trim() || '中医'}
                        </strong>
                        （点击任意引擎将在外部浏览器新标签页打开）
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {externalEngines.map((eng) => (
                          <a
                            key={eng.name}
                            href={eng.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${eng.accent}`}
                          >
                            <div className="space-y-1">
                              <div className="font-serif font-extrabold text-sm">
                                {eng.name}
                              </div>
                              <div className="text-xs opacity-80">
                                {eng.desc}
                              </div>
                            </div>
                            <ExternalLink
                              size={16}
                              className="shrink-0 mt-0.5 opacity-75"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* ================= RIGHT PANE: STUDY NOTES AREA ================= */}
              <div
                className={`flex-col min-h-0 overflow-hidden bg-white ${
                  mobilePanel === 'notes' ? 'flex' : 'hidden lg:flex'
                }`}
              >
                {/* Notes Header & Composer */}
                <div className="p-4 border-b border-stone-200 bg-[#fcfbf9] space-y-3 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <NotebookPen size={17} className="text-amber-700" />
                      <h3 className="font-serif font-extrabold text-base text-stone-900">
                        学习笔记区
                      </h3>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-stone-200/80 text-stone-700">
                        {notes.length} 条
                      </span>
                    </div>
                    {savedFeedback && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <Check size={14} />
                        <span>已保存</span>
                      </span>
                    )}
                  </div>

                  {/* Title + Tag */}
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="笔记标题 / 疑问关键词（留空则自动使用当前搜索词）"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm font-serif font-bold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-amber-500"
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(NOTE_TAG_META) as NoteTag[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setNoteTag(t)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            noteTag === t
                              ? 'bg-stone-900 text-white border-stone-900'
                              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {NOTE_TAG_META[t].label}
                        </button>
                      ))}
                    </div>

                    <textarea
                      ref={noteTextareaRef}
                      rows={4}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder="记录查到的解答、易混辨析、歌诀联想或心得体会..."
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-amber-500 resize-none leading-relaxed"
                    />

                    <div className="flex items-center justify-between gap-2">
                      {editingNoteId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(null);
                            setNoteTitle('');
                            setNoteContent('');
                          }}
                          className="text-xs font-bold text-stone-500 hover:text-stone-800 cursor-pointer"
                        >
                          取消编辑
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!noteTitle && !noteContent}
                          onClick={() => {
                            setNoteTitle('');
                            setNoteContent('');
                          }}
                          className="text-xs font-medium text-stone-400 hover:text-stone-700 disabled:opacity-40 cursor-pointer"
                        >
                          清空内容
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!noteContent.trim()}
                        onClick={handleSaveNote}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border-b-2 transition-all ${
                          noteContent.trim()
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white shadow-xs cursor-pointer active:translate-y-0.5'
                            : 'bg-stone-200 border-stone-300 text-stone-400 cursor-not-allowed'
                        }`}
                      >
                        <Sparkles size={13} />
                        <span>{editingNoteId ? '保存修改' : '保存笔记'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Notes Filter & Saved List */}
                <div className="px-4 py-2.5 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'all', label: '全部' },
                        { id: 'herbs', label: '中药' },
                        { id: 'formulas', label: '方剂' },
                        { id: 'acupoints', label: '针灸' },
                        { id: 'general', label: '综合' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setNoteFilterTag(f.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          noteFilterTag === f.id
                            ? 'bg-emerald-700 text-white'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={noteSearchText}
                    onChange={(e) => setNoteSearchText(e.target.value)}
                    placeholder="筛选笔记..."
                    className="px-2.5 py-1 rounded-lg bg-stone-50 border border-stone-200 text-xs text-stone-700 placeholder:text-stone-400 focus:outline-none focus:border-emerald-500 w-28 sm:w-36"
                  />
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
                  {filteredNotes.length === 0 ? (
                    <div className="rounded-2xl bg-stone-50 border border-dashed border-stone-300 p-6 text-center space-y-1.5">
                      <p className="text-xs font-serif font-bold text-stone-600">
                        {notes.length === 0
                          ? '还没有学习笔记'
                          : '当前筛选下没有匹配的笔记'}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {notes.length === 0
                          ? '遇到易混的中药、方剂或穴位疑问时，查完后随时在上方记下来吧！'
                          : '试试切换分类或清空筛选关键词。'}
                      </p>
                    </div>
                  ) : (
                    filteredNotes.map((note) => {
                      const meta = NOTE_TAG_META[note.tag] || NOTE_TAG_META.general;
                      const isConfirmingDelete = confirmDeleteId === note.id;

                      return (
                        <div
                          key={note.id}
                          className={`p-3.5 rounded-2xl border transition-colors space-y-2 ${
                            editingNoteId === note.id
                              ? 'bg-amber-50/70 border-amber-400'
                              : 'bg-[#fcfbf9] border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <h4 className="font-serif font-extrabold text-sm text-stone-900 break-words">
                                {note.title}
                              </h4>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuery(note.title);
                                  setMobilePanel('search');
                                }}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title="搜一下这条笔记主题"
                                aria-label="搜一下这条笔记主题"
                              >
                                <Search size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartEditNote(note)}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                                title="编辑笔记"
                                aria-label="编辑笔记"
                              >
                                <Edit3 size={13} />
                              </button>
                              {isConfirmingDelete ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(note.id)}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  确认删
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(note.id)}
                                  className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="删除笔记"
                                  aria-label="删除笔记"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-wrap break-words">
                            {note.content}
                          </p>

                          <div className="text-[10px] font-mono text-stone-400 text-right">
                            更新于 {note.updatedAt}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
