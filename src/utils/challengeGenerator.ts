import { AcupointItem, FormulaItem, HerbItem } from '../types';
import { HERB_DATABASE } from '../data/herbs';
import { FORMULA_DATABASE } from '../data/formulas';
import { ACUPOINT_DATABASE } from '../data/acupoints';

export type ChallengeSubject = 'herbs' | 'formulas' | 'acupoints' | 'mixed';

export interface SourceItemRef {
  subject: 'herbs' | 'formulas' | 'acupoints';
  id: string;
}

export interface SingleChoiceQuestion {
  id: string;
  kind: 'single_choice';
  subject: 'herbs' | 'formulas' | 'acupoints';
  badge: string;
  prompt: string;
  contextBox?: string;
  subHint?: string;
  options: string[];
  correctIndex: number;
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export interface MultiSelectQuestion {
  id: string;
  kind: 'multi_select';
  subject: 'herbs' | 'formulas' | 'acupoints';
  badge: string;
  prompt: string;
  subHint?: string;
  options: string[];
  correctIndices: number[];
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export interface ClozeChipsQuestion {
  id: string;
  kind: 'cloze_chips';
  subject: 'herbs' | 'formulas' | 'acupoints';
  badge: string;
  prompt: string;
  subjectTitle: string;
  segments: string[];
  answers: string[];
  chipBank: string[];
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export interface TrueFalseQuestion {
  id: string;
  kind: 'true_false';
  subject: 'herbs' | 'formulas' | 'acupoints';
  badge: string;
  prompt: string;
  statement: string;
  subHint?: string;
  isTrue: boolean;
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export interface OddOneOutQuestion {
  id: string;
  kind: 'odd_one_out';
  subject: 'herbs' | 'formulas' | 'acupoints';
  badge: string;
  prompt: string;
  subHint?: string;
  options: Array<{ label: string; meta?: string }>;
  correctIndex: number;
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export interface MatchPairItem {
  id: string;
  itemId: string;
  subject: 'herbs' | 'formulas' | 'acupoints';
  left: string;
  right: string;
}

export interface MatchPairsQuestion {
  id: string;
  kind: 'match_pairs';
  subject: 'mixed';
  badge: string;
  prompt: string;
  pairs: MatchPairItem[];
  explanationTitle: string;
  explanationBody: string;
  sourceItems: SourceItemRef[];
}

export type ChallengeQuestion =
  | SingleChoiceQuestion
  | MultiSelectQuestion
  | ClozeChipsQuestion
  | TrueFalseQuestion
  | OddOneOutQuestion
  | MatchPairsQuestion;

export const DAILY_TRIAL_QUESTION_COUNT = 15;
export const DAILY_TRIAL_BASE_XP = 80;

export const TOTAL_HERBS_COUNT = HERB_DATABASE.length;
export const TOTAL_FORMULAS_COUNT = FORMULA_DATABASE.length;
export const TOTAL_ACUPOINTS_COUNT = ACUPOINT_DATABASE.length;
export const TOTAL_ALL_TCM_COUNT =
  TOTAL_HERBS_COUNT + TOTAL_FORMULAS_COUNT + TOTAL_ACUPOINTS_COUNT;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cleanText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  const cleaned = cleanText(text);
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).replace(/[，、；：。,.]+$/, '') + '…';
}

function maskNameInText(text: string, name: string): string {
  let result = cleanText(text);
  const parts = name
    .split(/[、，,\s·]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 1);

  const tokens = new Set<string>([name, ...parts]);
  parts.forEach((p) => {
    if (p.length >= 3 && /[汤散丸饮丹膏露煎]$/.test(p)) {
      tokens.add(p.slice(0, -1));
    }
  });

  Array.from(tokens)
    .sort((a, b) => b.length - a.length)
    .forEach((token) => {
      if (token.length >= 2 || name.length <= 2) {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        result = result.replace(new RegExp(escaped, 'g'), '「____」');
      }
    });

  return result;
}

/**
 * Prioritizes unmastered items (~80%) while mixing in ~20% already-covered items for reinforcement.
 */
function prioritizeDeck<T extends { id: string }>(
  all: T[],
  coveredSet?: Set<string>
): T[] {
  if (!coveredSet || coveredSet.size === 0) return shuffle(all);
  const uncovered = shuffle(all.filter((x) => !coveredSet.has(x.id)));
  const covered = shuffle(all.filter((x) => coveredSet.has(x.id)));

  const merged: T[] = [];
  let u = 0;
  let c = 0;
  while (u < uncovered.length || c < covered.length) {
    // 4 new items, then 1 review item
    for (let k = 0; k < 4 && u < uncovered.length; k++) {
      merged.push(uncovered[u++]);
    }
    if (c < covered.length) {
      merged.push(covered[c++]);
    }
  }
  return merged;
}

/**
 * Picks hard distractors: prioritizes items from the SAME subCategory / category first.
 */
function pickHardDistractors<T extends { category: string; subCategory?: string }>(
  target: T,
  fullPool: T[],
  excludeLabel: string,
  getLabel: (item: T) => string,
  count: number
): string[] {
  const chosen = new Set<string>([excludeLabel]);
  const distractors: string[] = [];

  const sameSub = fullPool.filter(
    (x) =>
      x.subCategory && target.subCategory && x.subCategory === target.subCategory
  );
  const sameCat = fullPool.filter((x) => x.category === target.category);

  const tryFrom = (source: T[]) => {
    for (const item of shuffle(source)) {
      if (distractors.length >= count) break;
      const label = getLabel(item);
      if (!label || chosen.has(label)) continue;
      chosen.add(label);
      distractors.push(label);
    }
  };

  tryFrom(sameSub);
  if (distractors.length < count) tryFrom(sameCat);
  if (distractors.length < count) tryFrom(fullPool);

  return distractors;
}

function buildOptions(
  correct: string,
  distractors: string[]
): {
  options: string[];
  correctIndex: number;
} {
  const all = shuffle([correct, ...distractors.slice(0, 3)]);
  return {
    options: all,
    correctIndex: all.indexOf(correct),
  };
}

// ================= 1. HARD SINGLE CHOICE =================
function buildHerbSingle(
  target: HerbItem,
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;
  const sourceItems: SourceItemRef[] = [{ subject: 'herbs', id: target.id }];

  if (mode === 0) {
    const distractors = pickHardDistractors(
      target,
      HERB_DATABASE,
      target.name,
      (h) => h.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `sc-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'herbs',
      badge: '🌿 中药精辨 · 同类易混',
      prompt: '下列同类易混药材中，哪一味的核心功效为：',
      contextBox: target.efficacy,
      subHint: `性味归经：${target.natureFlavor}；${target.channelTropism}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.pinyin}）`,
      explanationBody: `【功效】${target.efficacy} ｜ 【性味归经】${target.natureFlavor}；${target.channelTropism}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
      sourceItems,
    };
  }

  if (mode === 1) {
    const correctLabel = truncateText(target.efficacy, 32);
    const distractors = pickHardDistractors(
      target,
      HERB_DATABASE,
      correctLabel,
      (h) => truncateText(h.efficacy, 32),
      3
    );
    const { options, correctIndex } = buildOptions(correctLabel, distractors);
    return {
      id: `sc-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'herbs',
      badge: '🌿 中药辨析 · 药名辨功',
      prompt: `辨析「${target.name}」的准确核心功效：`,
      contextBox: `${target.pinyin} · ${target.natureFlavor} · ${target.channelTropism}`,
      options,
      correctIndex,
      explanationTitle: `${target.name} · ${target.category}`,
      explanationBody: `【核心功效】${target.efficacy}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
      sourceItems,
    };
  }

  const masked = target.mnemonic
    ? maskNameInText(target.mnemonic, target.name)
    : target.efficacy;
  const distractors = pickHardDistractors(
    target,
    HERB_DATABASE,
    target.name,
    (h) => h.name,
    3
  );
  const { options, correctIndex } = buildOptions(target.name, distractors);
  return {
    id: `sc-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'single_choice',
    subject: 'herbs',
    badge: '🌿 本草歌诀 · 听韵识药',
    prompt: '以下药性歌诀所咏的是哪味中药？',
    contextBox: `“${masked}”`,
    subHint: `归经线索：${target.channelTropism}`,
    options,
    correctIndex,
    explanationTitle: `${target.name}（${target.pinyin}）`,
    explanationBody: `【原诀】${target.mnemonic || target.efficacy} ｜ 【功效】${target.efficacy}`,
    sourceItems,
  };
}

function buildFormulaSingle(
  target: FormulaItem,
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;
  const indicationStr = Array.isArray(target.indications)
    ? target.indications.join('；')
    : cleanText(target.efficacy);
  const sourceItems: SourceItemRef[] = [{ subject: 'formulas', id: target.id }];

  if (mode === 0 && cleanText(target.mnemonic).length >= 8) {
    const masked = maskNameInText(target.mnemonic, target.name);
    const distractors = pickHardDistractors(
      target,
      FORMULA_DATABASE,
      target.name,
      (f) => f.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `sc-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'formulas',
      badge: '🍵 方歌精辨 · 同类选方',
      prompt: '下列同类易混名方中，与该方歌对应的是：',
      contextBox: masked,
      subHint: target.source ? `出处线索：${target.source}` : undefined,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.category}·${target.subCategory}）`,
      explanationBody: `【完整方歌】${cleanText(target.mnemonic)} ｜ 【主治】${indicationStr}`,
      sourceItems,
    };
  }

  if (mode === 1 && indicationStr.length >= 4) {
    const distractors = pickHardDistractors(
      target,
      FORMULA_DATABASE,
      target.name,
      (f) => f.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `sc-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'formulas',
      badge: '🍵 辨证论治 · 证候选方',
      prompt: '临床见以下病证，最宜选用哪首名方？',
      contextBox: truncateText(indicationStr, 68),
      options,
      correctIndex,
      explanationTitle: `${target.name}${target.source ? ` · ${target.source}` : ''}`,
      explanationBody: `【主治】${indicationStr} ｜ 【方歌】${cleanText(target.mnemonic)}`,
      sourceItems,
    };
  }

  const correctLabel = truncateText(
    indicationStr || `${target.category} · ${target.subCategory}`,
    34
  );
  const distractors = pickHardDistractors(
    target,
    FORMULA_DATABASE,
    correctLabel,
    (f) =>
      truncateText(
        (Array.isArray(f.indications) ? f.indications.join('；') : f.efficacy) ||
          `${f.category} · ${f.subCategory}`,
        34
      ),
    3
  );
  const { options, correctIndex } = buildOptions(correctLabel, distractors);
  return {
    id: `sc-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'single_choice',
    subject: 'formulas',
    badge: '🍵 方剂辨证 · 以方析证',
    prompt: `名方「${target.name}」的核心主治证候是？`,
    contextBox: `${target.category} · ${target.subCategory}${target.source ? ` · ${target.source}` : ''}`,
    options,
    correctIndex,
    explanationTitle: target.name,
    explanationBody: `【主治】${indicationStr} ｜ 【方歌】${cleanText(target.mnemonic)}`,
    sourceItems,
  };
}

function buildAcupointSingle(
  target: AcupointItem,
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;
  const locationClean = cleanText(target.locationText || target.locationHtml);
  const sourceItems: SourceItemRef[] = [{ subject: 'acupoints', id: target.id }];

  if (mode === 0) {
    const distractors = pickHardDistractors(
      target,
      ACUPOINT_DATABASE,
      target.name,
      (a) => a.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `sc-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'acupoints',
      badge: '📍 经穴精定位 · 同经易混',
      prompt: '精准取穴：以下体表解剖定位属于哪个穴位？',
      contextBox: truncateText(locationClean, 90),
      subHint: target.specialProperties
        ? `特定穴线索：${target.specialProperties}`
        : `区域：${target.subCategory}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.code || target.category}）`,
      explanationBody: `【经脉】${target.category} ｜ 【定位】${locationClean}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
      sourceItems,
    };
  }

  if (mode === 1) {
    const allMeridians = Array.from(
      new Set(ACUPOINT_DATABASE.map((a) => a.category))
    ).filter(Boolean);
    const otherMeridians = shuffle(
      allMeridians.filter((m) => m !== target.category)
    ).slice(0, 3);
    const { options, correctIndex } = buildOptions(
      target.category,
      otherMeridians
    );
    return {
      id: `sc-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'single_choice',
      subject: 'acupoints',
      badge: '📍 辨穴归经 · 经络定位',
      prompt: `穴位「${target.name}」归属于下列哪条经脉？`,
      contextBox: `${target.pinyin || ''}${target.subCategory ? ` · ${target.subCategory}` : ''}${target.specialProperties ? ` · ${target.specialProperties}` : ''}`,
      options,
      correctIndex,
      explanationTitle: `${target.name} ${target.code ? `(${target.code})` : ''} · ${target.category}`,
      explanationBody: `【定位】${locationClean}${target.indications && target.indications.length > 0 ? ` ｜ 【主治】${target.indications.join('；')}` : ''}`,
      sourceItems,
    };
  }

  const clueSource = target.mnemonic
    ? `歌诀：${maskNameInText(target.mnemonic, target.name)}`
    : target.specialProperties
    ? `特定穴：${target.specialProperties}；位置：${truncateText(locationClean, 48)}`
    : locationClean;
  const distractors = pickHardDistractors(
    target,
    ACUPOINT_DATABASE,
    target.name,
    (a) => a.name,
    3
  );
  const { options, correctIndex } = buildOptions(target.name, distractors);
  return {
    id: `sc-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'single_choice',
    subject: 'acupoints',
    badge: '📍 特定穴与歌诀 · 深度识穴',
    prompt: '根据以下腧穴特点与歌诀，选出正确穴名：',
    contextBox: clueSource,
    options,
    correctIndex,
    explanationTitle: `${target.name} ${target.code ? `(${target.code})` : ''}`,
    explanationBody: `【经脉】${target.category} ｜ 【定位】${locationClean}${target.mnemonic ? ` ｜ 【原诀】${target.mnemonic}` : ''}`,
    sourceItems,
  };
}

// ================= 2. MULTI-SELECT QUESTION (多选题) =================
function buildMultiSelectQuestion(
  subject: 'herbs' | 'formulas' | 'acupoints',
  prioritizedPool: Array<HerbItem | FormulaItem | AcupointItem>,
  qIdx: number
): MultiSelectQuestion | null {
  const fullPool: Array<HerbItem | FormulaItem | AcupointItem> =
    subject === 'herbs'
      ? HERB_DATABASE
      : subject === 'formulas'
      ? FORMULA_DATABASE
      : ACUPOINT_DATABASE;

  // Pick a category anchored on one of the top prioritized items
  const anchor = prioritizedPool[0];
  if (!anchor?.category) return null;
  const targetCat = anchor.category;
  const catItems = prioritizedPool.filter((i) => i.category === targetCat);
  if (catItems.length < 2) return null;

  const desiredCorrectCount =
    catItems.length >= 3 && Math.random() > 0.45 ? 3 : 2;
  const correctItems = catItems.slice(0, desiredCorrectCount);
  const correctNames = new Set(correctItems.map((i) => i.name));

  const otherItems = shuffle(
    fullPool.filter((i) => i.category !== targetCat && !correctNames.has(i.name))
  ).slice(0, 4 - correctItems.length);

  if (otherItems.length < 4 - correctItems.length) return null;

  const combined = shuffle([...correctItems, ...otherItems]);
  const correctIndices: number[] = [];
  combined.forEach((item, idx) => {
    if (correctNames.has(item.name)) correctIndices.push(idx);
  });

  const subjectMeta =
    subject === 'herbs'
      ? {
          badge: '🌿 中药多选 · 治法归类',
          prompt: `【多选】以下哪些中药属于「${targetCat}」？`,
        }
      : subject === 'formulas'
      ? {
          badge: '🍵 方剂多选 · 方类甄别',
          prompt: `【多选】以下哪些名方归属于「${targetCat}」？`,
        }
      : {
          badge: '📍 针灸多选 · 经脉辨穴',
          prompt: `【多选】以下哪些穴位归属于「${targetCat}」？`,
        };

  return {
    id: `ms-${subject}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'multi_select',
    subject,
    badge: subjectMeta.badge,
    prompt: subjectMeta.prompt,
    subHint: `共有 ${correctIndices.length} 个正确选项，多选或漏选均不得分`,
    options: combined.map((i) => i.name),
    correctIndices,
    explanationTitle: `正确选项：${correctItems.map((i) => i.name).join('、')}`,
    explanationBody: combined
      .map((i) => `${i.name}（${i.category}）`)
      .join(' ｜ '),
    sourceItems: correctItems.map((i) => ({ subject, id: i.id })),
  };
}

// ================= 3. CLOZE CHIPS (核心词句挖空填词) =================
function buildClozeChipsQuestion(
  subject: 'herbs' | 'formulas' | 'acupoints',
  prioritizedPool: Array<HerbItem | FormulaItem | AcupointItem>,
  qIdx: number
): ClozeChipsQuestion | null {
  if (subject === 'herbs') {
    const target = (prioritizedPool as HerbItem[]).find((h) => {
      const chunks = cleanText(h.efficacy)
        .split(/[，、；。,]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 2 && c.length <= 6);
      return chunks.length >= 3;
    });
    if (!target) return null;

    const eff = cleanText(target.efficacy);
    const parts = eff.split(/([，、；。,])/);
    const phrasePositions: number[] = [];
    parts.forEach((p, idx) => {
      const trimmed = p.trim();
      if (
        trimmed.length >= 2 &&
        trimmed.length <= 6 &&
        !/^[，、；。,]+$/.test(trimmed)
      ) {
        phrasePositions.push(idx);
      }
    });
    if (phrasePositions.length < 2) return null;

    const pickedPos = shuffle(phrasePositions)
      .slice(0, 2)
      .sort((a, b) => a - b);

    const answers = pickedPos.map((pos) => parts[pos].trim());
    const seg0 = parts.slice(0, pickedPos[0]).join('');
    const seg1 = parts.slice(pickedPos[0] + 1, pickedPos[1]).join('');
    const seg2 = parts.slice(pickedPos[1] + 1).join('');

    const distractorPhrases: string[] = [];
    const used = new Set(answers);
    for (const h of shuffle(HERB_DATABASE)) {
      if (distractorPhrases.length >= 4) break;
      if (h.id === target.id) continue;
      const chunks = cleanText(h.efficacy)
        .split(/[，、；。,]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 2 && c.length <= 6);
      for (const c of shuffle(chunks)) {
        if (!used.has(c)) {
          used.add(c);
          distractorPhrases.push(c);
          break;
        }
      }
    }

    return {
      id: `cz-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'cloze_chips',
      subject: 'herbs',
      badge: '🌿 核心功效 · 挖空补全',
      prompt: '点击下方词块，按顺序补全该药材的完整核心功效：',
      subjectTitle: `${target.name}（${target.natureFlavor} · ${target.category}）`,
      segments: [seg0, seg1, seg2],
      answers,
      chipBank: shuffle([...answers, ...distractorPhrases]),
      explanationTitle: `${target.name} 核心功效`,
      explanationBody: `【完整功效】${eff}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
      sourceItems: [{ subject: 'herbs', id: target.id }],
    };
  }

  if (subject === 'formulas') {
    const target = (prioritizedPool as FormulaItem[]).find((f) => {
      const m = cleanText(f.mnemonic);
      const clauses = m
        .split(/[，。；,]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 4 && c.length <= 9);
      return clauses.length >= 3;
    });
    if (!target) return null;

    const fullMnemonic = cleanText(target.mnemonic);
    const parts = fullMnemonic.split(/([，。；,])/);
    const clausePositions: number[] = [];
    parts.forEach((p, idx) => {
      const trimmed = p.trim();
      if (
        trimmed.length >= 4 &&
        trimmed.length <= 9 &&
        !/^[，。；,]+$/.test(trimmed)
      ) {
        clausePositions.push(idx);
      }
    });
    if (clausePositions.length < 2) return null;

    const pickedPos = shuffle(clausePositions)
      .slice(0, 2)
      .sort((a, b) => a - b);

    const answers = pickedPos.map((pos) => parts[pos].trim());
    const seg0 = parts.slice(0, pickedPos[0]).join('');
    const seg1 = parts.slice(pickedPos[0] + 1, pickedPos[1]).join('');
    const seg2 = parts.slice(pickedPos[1] + 1).join('');

    const distractorClauses: string[] = [];
    const used = new Set(answers);
    for (const f of shuffle(FORMULA_DATABASE)) {
      if (distractorClauses.length >= 4) break;
      if (f.id === target.id) continue;
      const clauses = cleanText(f.mnemonic)
        .split(/[，。；,]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 4 && c.length <= 9);
      for (const c of shuffle(clauses)) {
        if (!used.has(c)) {
          used.add(c);
          distractorClauses.push(c);
          break;
        }
      }
    }

    return {
      id: `cz-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'cloze_chips',
      subject: 'formulas',
      badge: '🍵 经典方歌 · 挖空接龙',
      prompt: '按顺序点选下方词句，将经典方歌补充完整：',
      subjectTitle: `${target.name}（${target.category} · ${target.subCategory}）`,
      segments: [seg0, seg1, seg2],
      answers,
      chipBank: shuffle([...answers, ...distractorClauses]),
      explanationTitle: `${target.name} 完整方歌`,
      explanationBody: `${fullMnemonic} ｜ 【主治】${Array.isArray(target.indications) ? target.indications.join('；') : target.efficacy}`,
      sourceItems: [{ subject: 'formulas', id: target.id }],
    };
  }

  const target = (prioritizedPool as AcupointItem[]).find((a) => {
    const loc = cleanText(a.locationText || a.locationHtml);
    const chunks = loc
      .split(/[，。；,]+/)
      .map((c) => c.trim())
      .filter((c) => c.length >= 3 && c.length <= 12);
    return chunks.length >= 3;
  });
  if (!target) return null;

  const fullLoc = cleanText(target.locationText || target.locationHtml);
  const parts = fullLoc.split(/([，。；,])/);
  const chunkPositions: number[] = [];
  parts.forEach((p, idx) => {
    const trimmed = p.trim();
    if (
      trimmed.length >= 3 &&
      trimmed.length <= 12 &&
      !/^[，。；,]+$/.test(trimmed)
    ) {
      chunkPositions.push(idx);
    }
  });
  if (chunkPositions.length < 2) return null;

  const pickedPos = shuffle(chunkPositions)
    .slice(0, 2)
    .sort((a, b) => a - b);

  const answers = pickedPos.map((pos) => parts[pos].trim());
  const seg0 = parts.slice(0, pickedPos[0]).join('');
  const seg1 = parts.slice(pickedPos[0] + 1, pickedPos[1]).join('');
  const seg2 = parts.slice(pickedPos[1] + 1).join('');

  const distractorChunks: string[] = [];
  const used = new Set(answers);
  for (const a of shuffle(ACUPOINT_DATABASE)) {
    if (distractorChunks.length >= 4) break;
    if (a.id === target.id) continue;
    const chunks = cleanText(a.locationText || a.locationHtml)
      .split(/[，。；,]+/)
      .map((c) => c.trim())
      .filter((c) => c.length >= 3 && c.length <= 12);
    for (const c of shuffle(chunks)) {
      if (!used.has(c)) {
        used.add(c);
        distractorChunks.push(c);
        break;
      }
    }
  }

  return {
    id: `cz-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'cloze_chips',
    subject: 'acupoints',
    badge: '📍 精准取穴 · 定位填词',
    prompt: '按顺序点选解剖标志词块，补全该穴位的精准定位：',
    subjectTitle: `${target.name} ${target.code ? `(${target.code})` : ''} · ${target.category}`,
    segments: [seg0, seg1, seg2],
    answers,
    chipBank: shuffle([...answers, ...distractorChunks]),
    explanationTitle: `${target.name} 完整定位`,
    explanationBody: `【定位】${fullLoc}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
    sourceItems: [{ subject: 'acupoints', id: target.id }],
  };
}

// ================= 4. TRUE / FALSE CLINICAL TRAP (是非辨误) =================
function buildTrueFalseQuestion(
  subject: 'herbs' | 'formulas' | 'acupoints',
  prioritizedPool: Array<HerbItem | FormulaItem | AcupointItem>,
  qIdx: number
): TrueFalseQuestion | null {
  const isTrue = Math.random() > 0.52;

  if (subject === 'herbs') {
    const target = prioritizedPool[0] as HerbItem | undefined;
    if (!target) return null;

    if (isTrue) {
      return {
        id: `tf-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'true_false',
        subject: 'herbs',
        badge: '🌿 中药辨误 · 精准判断',
        prompt: '判断下列本草知识点表述是否正确：',
        statement: `中药「${target.name}」属${target.category}，性味${target.natureFlavor}，核心功效为：${target.efficacy}。`,
        isTrue: true,
        explanationTitle: `表述正确 · ${target.name}`,
        explanationBody: `【归经】${target.channelTropism}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
        sourceItems: [{ subject: 'herbs', id: target.id }],
      };
    }

    const sameCatDonor = shuffle(
      HERB_DATABASE.filter(
        (h) =>
          h.id !== target.id &&
          h.category === target.category &&
          h.efficacy !== target.efficacy
      )
    )[0];
    const trapDonor =
      sameCatDonor ||
      shuffle(
        HERB_DATABASE.filter(
          (h) => h.id !== target.id && h.efficacy !== target.efficacy
        )
      )[0];
    if (!trapDonor) return null;

    return {
      id: `tf-h-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'true_false',
      subject: 'herbs',
      badge: '🌿 中药辨误 · 易混排雷',
      prompt: '判断下列本草知识点表述是否正确：',
      statement: `中药「${target.name}」的核心功效为：${trapDonor.efficacy}。`,
      isTrue: false,
      explanationTitle: `表述有误 · 移花接木陷阱`,
      explanationBody: `题干描述的其实是「${trapDonor.name}」的功效！「${target.name}」的真正核心功效为：${target.efficacy}（性味：${target.natureFlavor}）。`,
      sourceItems: [{ subject: 'herbs', id: target.id }],
    };
  }

  if (subject === 'formulas') {
    const target = prioritizedPool[0] as FormulaItem | undefined;
    if (!target) return null;
    const ind = Array.isArray(target.indications)
      ? target.indications.join('；')
      : cleanText(target.efficacy);

    if (isTrue) {
      return {
        id: `tf-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'true_false',
        subject: 'formulas',
        badge: '🍵 方剂辨误 · 精准判断',
        prompt: '判断下列方剂知识点表述是否正确：',
        statement: `名方「${target.name}」属${target.category}（${target.subCategory}），临床主治：${truncateText(ind, 48)}。`,
        isTrue: true,
        explanationTitle: `表述正确 · ${target.name}`,
        explanationBody: `【完整方歌】${cleanText(target.mnemonic)}`,
        sourceItems: [{ subject: 'formulas', id: target.id }],
      };
    }

    const trapDonor =
      shuffle(
        FORMULA_DATABASE.filter(
          (f) => f.id !== target.id && f.category === target.category
        )
      )[0] || shuffle(FORMULA_DATABASE.filter((f) => f.id !== target.id))[0];
    if (!trapDonor) return null;
    const donorInd = Array.isArray(trapDonor.indications)
      ? trapDonor.indications.join('；')
      : cleanText(trapDonor.efficacy);

    return {
      id: `tf-f-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'true_false',
      subject: 'formulas',
      badge: '🍵 方剂辨误 · 证候排雷',
      prompt: '判断下列方剂知识点表述是否正确：',
      statement: `名方「${target.name}」的临床主治证候为：${truncateText(donorInd, 48)}。`,
      isTrue: false,
      explanationTitle: `表述有误 · 证方错配`,
      explanationBody: `题干主治实为「${trapDonor.name}」所治！「${target.name}」的真正主治是：${ind}。`,
      sourceItems: [{ subject: 'formulas', id: target.id }],
    };
  }

  const target = prioritizedPool[0] as AcupointItem | undefined;
  if (!target) return null;
  const loc = cleanText(target.locationText || target.locationHtml);

  if (isTrue) {
    return {
      id: `tf-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'true_false',
      subject: 'acupoints',
      badge: '📍 腧穴辨误 · 精准判断',
      prompt: '判断下列针灸穴位定位与归经是否正确：',
      statement: `穴位「${target.name}」归属${target.category}，定位为：${truncateText(loc, 58)}。`,
      isTrue: true,
      explanationTitle: `表述正确 · ${target.name} (${target.code || target.category})`,
      explanationBody: `${target.specialProperties ? `【特定穴】${target.specialProperties} ｜ ` : ''}【定位】${loc}`,
      sourceItems: [{ subject: 'acupoints', id: target.id }],
    };
  }

  const wrongMeridian =
    shuffle(
      Array.from(new Set(ACUPOINT_DATABASE.map((a) => a.category))).filter(
        (m) => m !== target.category
      )
    )[0] || '足太阳膀胱经';

  return {
    id: `tf-a-${target.id}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'true_false',
    subject: 'acupoints',
    badge: '📍 腧穴辨误 · 归经排雷',
    prompt: '判断下列针灸穴位归经表述是否正确：',
    statement: `穴位「${target.name}」归属于「${wrongMeridian}」，位于${target.subCategory}。`,
    isTrue: false,
    explanationTitle: `表述有误 · 归经混淆`,
    explanationBody: `「${target.name}」${target.code ? `(${target.code})` : ''} 实际归属于「${target.category}」，并非${wrongMeridian}！【定位】${loc}`,
    sourceItems: [{ subject: 'acupoints', id: target.id }],
  };
}

// ================= 5. ODD ONE OUT (慧眼辨异 · 找出不同类) =================
function buildOddOneOutQuestion(
  subject: 'herbs' | 'formulas' | 'acupoints',
  prioritizedPool: Array<HerbItem | FormulaItem | AcupointItem>,
  qIdx: number
): OddOneOutQuestion | null {
  const fullPool: Array<HerbItem | FormulaItem | AcupointItem> =
    subject === 'herbs'
      ? HERB_DATABASE
      : subject === 'formulas'
      ? FORMULA_DATABASE
      : ACUPOINT_DATABASE;

  const anchor = prioritizedPool[0];
  if (!anchor?.category) return null;
  const majorityCat = anchor.category;

  const sameCatList = prioritizedPool.filter((i) => i.category === majorityCat);
  if (sameCatList.length < 3) return null;

  const threeSame = sameCatList.slice(0, 3);
  const intruder = shuffle(
    fullPool.filter((x) => x.category !== majorityCat)
  )[0];
  if (!intruder) return null;

  const mixed = shuffle([...threeSame, intruder]);
  const correctIndex = mixed.findIndex((x) => x.id === intruder.id);

  const badge =
    subject === 'herbs'
      ? '🌿 慧眼辨异 · 药类甄别'
      : subject === 'formulas'
      ? '🍵 慧眼辨异 · 方剂归类'
      : '📍 慧眼辨异 · 经脉归属';

  const prompt =
    subject === 'herbs'
      ? '以下 4 味中药中，哪一味的治法分类与其余 3 味不同？'
      : subject === 'formulas'
      ? '以下 4 首名方中，哪一首的治法大类与其余 3 首不同？'
      : '以下 4 个穴位中，哪一个所属经脉与其余 3 个不同？';

  return {
    id: `odd-${subject}-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'odd_one_out',
    subject,
    badge,
    prompt,
    options: mixed.map((item) => ({
      label: item.name,
      meta:
        'pinyin' in item && item.pinyin
          ? item.pinyin
          : 'source' in item && item.source
          ? item.source
          : undefined,
    })),
    correctIndex,
    explanationTitle: `不同类的是：${intruder.name}（${intruder.category}）`,
    explanationBody: `其余 3 项（${threeSame.map((i) => i.name).join('、')}）均归属于「${majorityCat}」，而「${intruder.name}」属于「${intruder.category}」。`,
    sourceItems: mixed.map((i) => ({ subject, id: i.id })),
  };
}

// ================= 6. MIXED 3-SUBJECT MATCH PAIRS =================
function buildMixedMatchQuestion(
  herbs: HerbItem[],
  formulas: FormulaItem[],
  acupoints: AcupointItem[],
  qIdx: number
): MatchPairsQuestion | null {
  const pickedHerbs = herbs.slice(0, 2);
  const pickedFormulas = formulas.slice(0, 2);
  const pickedAcupoints = acupoints.slice(0, 2);

  const pairs: MatchPairItem[] = [];
  const usedRight = new Set<string>();

  const addPair = (
    id: string,
    itemId: string,
    subject: 'herbs' | 'formulas' | 'acupoints',
    left: string,
    right: string
  ) => {
    const cleanRight = truncateText(right, 22);
    if (!left || !cleanRight || usedRight.has(cleanRight)) return;
    usedRight.add(cleanRight);
    pairs.push({ id, itemId, subject, left, right: cleanRight });
  };

  if (pickedHerbs[0]) {
    addPair(
      `mp-h-${pickedHerbs[0].id}`,
      pickedHerbs[0].id,
      'herbs',
      pickedHerbs[0].name,
      pickedHerbs[0].efficacy
    );
  }
  if (pickedFormulas[0]) {
    const ind = Array.isArray(pickedFormulas[0].indications)
      ? pickedFormulas[0].indications[0]
      : pickedFormulas[0].efficacy;
    addPair(
      `mp-f-${pickedFormulas[0].id}`,
      pickedFormulas[0].id,
      'formulas',
      pickedFormulas[0].name,
      ind || pickedFormulas[0].category
    );
  }
  if (pickedAcupoints[0]) {
    addPair(
      `mp-a-${pickedAcupoints[0].id}`,
      pickedAcupoints[0].id,
      'acupoints',
      pickedAcupoints[0].name,
      pickedAcupoints[0].specialProperties ||
        truncateText(
          pickedAcupoints[0].locationText || pickedAcupoints[0].category,
          22
        )
    );
  }
  if (pickedHerbs[1] && pairs.length < 4) {
    addPair(
      `mp-h2-${pickedHerbs[1].id}`,
      pickedHerbs[1].id,
      'herbs',
      pickedHerbs[1].name,
      pickedHerbs[1].efficacy
    );
  }
  if (pickedAcupoints[1] && pairs.length < 4) {
    addPair(
      `mp-a2-${pickedAcupoints[1].id}`,
      pickedAcupoints[1].id,
      'acupoints',
      pickedAcupoints[1].name,
      pickedAcupoints[1].category
    );
  }

  if (pairs.length < 4) return null;

  const finalPairs = pairs.slice(0, 4);
  return {
    id: `mp-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'match_pairs',
    subject: 'mixed',
    badge: '✨ 药方穴合参 · 连线配对',
    prompt: '将左侧的中药、方剂、穴位与右侧对应的核心功效/主治/定位准确配对：',
    pairs: finalPairs,
    explanationTitle: '三科配对全部完成！',
    explanationBody: finalPairs.map((p) => `${p.left} → ${p.right}`).join(' ｜ '),
    sourceItems: finalPairs.map((p) => ({ subject: p.subject, id: p.itemId })),
  };
}

/**
 * Generates a 15-question Daily Trial deck combining Herbs, Formulas, and Acupoints
 * across all 6 high-discriminability question formats, prioritizing uncovered items
 * to steadily advance the user's global 3-subject progress bar.
 */
export function generateDailyTrialQuestions(
  coveredIds?: {
    herbs: Set<string>;
    formulas: Set<string>;
    acupoints: Set<string>;
  },
  questionCount = DAILY_TRIAL_QUESTION_COUNT
): ChallengeQuestion[] {
  const herbDeck = prioritizeDeck(HERB_DATABASE, coveredIds?.herbs);
  const formulaDeck = prioritizeDeck(FORMULA_DATABASE, coveredIds?.formulas);
  const acupointDeck = prioritizeDeck(ACUPOINT_DATABASE, coveredIds?.acupoints);

  let hCursor = 0;
  let fCursor = 0;
  let aCursor = 0;

  const nextHerbs = (n: number) => {
    const res: HerbItem[] = [];
    for (let k = 0; k < n; k++) {
      res.push(herbDeck[hCursor % herbDeck.length]);
      hCursor++;
    }
    return res;
  };
  const nextFormulas = (n: number) => {
    const res: FormulaItem[] = [];
    for (let k = 0; k < n; k++) {
      res.push(formulaDeck[fCursor % formulaDeck.length]);
      fCursor++;
    }
    return res;
  };
  const nextAcupoints = (n: number) => {
    const res: AcupointItem[] = [];
    for (let k = 0; k < n; k++) {
      res.push(acupointDeck[aCursor % acupointDeck.length]);
      aCursor++;
    }
    return res;
  };

  // 15-question varied blueprint spanning all 6 formats
  const formatSequence: Array<
    'single' | 'cloze' | 'true_false' | 'multi' | 'match' | 'odd_one_out'
  > = [
    'single',
    'cloze',
    'true_false',
    'multi',
    'match',
    'single',
    'odd_one_out',
    'cloze',
    'true_false',
    'match',
    'single',
    'multi',
    'cloze',
    'odd_one_out',
    'true_false',
  ];

  const subjectsOrder: Array<'herbs' | 'formulas' | 'acupoints'> = shuffle([
    'herbs',
    'formulas',
    'acupoints',
  ]);

  const questions: ChallengeQuestion[] = [];

  for (let i = 0; i < questionCount; i++) {
    const fmt = formatSequence[i % formatSequence.length];
    const subject = subjectsOrder[i % 3];

    let generated: ChallengeQuestion | null = null;

    if (fmt === 'match') {
      generated = buildMixedMatchQuestion(
        nextHerbs(2),
        nextFormulas(2),
        nextAcupoints(2),
        i
      );
    } else {
      const slice =
        subject === 'herbs'
          ? herbDeck.slice(hCursor).concat(herbDeck.slice(0, hCursor))
          : subject === 'formulas'
          ? formulaDeck.slice(fCursor).concat(formulaDeck.slice(0, fCursor))
          : acupointDeck.slice(aCursor).concat(acupointDeck.slice(0, aCursor));

      if (fmt === 'cloze') {
        generated = buildClozeChipsQuestion(subject, slice, i);
      } else if (fmt === 'multi') {
        generated = buildMultiSelectQuestion(subject, slice, i);
      } else if (fmt === 'true_false') {
        generated = buildTrueFalseQuestion(subject, slice, i);
      } else if (fmt === 'odd_one_out') {
        generated = buildOddOneOutQuestion(subject, slice, i);
      }

      if (generated) {
        if (subject === 'herbs') hCursor += 2;
        else if (subject === 'formulas') fCursor += 2;
        else aCursor += 2;
      }
    }

    if (!generated) {
      if (subject === 'herbs') {
        const [target] = nextHerbs(1);
        generated = buildHerbSingle(target, i, i);
      } else if (subject === 'formulas') {
        const [target] = nextFormulas(1);
        generated = buildFormulaSingle(target, i, i);
      } else {
        const [target] = nextAcupoints(1);
        generated = buildAcupointSingle(target, i, i);
      }
    }

    questions.push(generated);
  }

  return questions;
}

// ================= MASTERED KNOWLEDGE REVIEW QUIZ GENERATOR =================
function buildMasteredMatchQuestion(
  herbs: HerbItem[],
  formulas: FormulaItem[],
  acupoints: AcupointItem[],
  qIdx: number
): MatchPairsQuestion | null {
  const candidates: Array<{
    id: string;
    itemId: string;
    subject: 'herbs' | 'formulas' | 'acupoints';
    left: string;
    right: string;
  }> = [];

  herbs.forEach((h) => {
    candidates.push({
      id: `rmp-h-${h.id}`,
      itemId: h.id,
      subject: 'herbs',
      left: h.name,
      right: h.efficacy,
    });
  });
  formulas.forEach((f) => {
    const ind = Array.isArray(f.indications) ? f.indications[0] : f.efficacy;
    candidates.push({
      id: `rmp-f-${f.id}`,
      itemId: f.id,
      subject: 'formulas',
      left: f.name,
      right: ind || f.efficacy || f.category,
    });
  });
  acupoints.forEach((a) => {
    candidates.push({
      id: `rmp-a-${a.id}`,
      itemId: a.id,
      subject: 'acupoints',
      left: a.name,
      right:
        a.specialProperties ||
        truncateText(a.locationText || a.category, 22),
    });
  });

  const shuffled = shuffle(candidates);
  const pairs: MatchPairItem[] = [];
  const usedLeft = new Set<string>();
  const usedRight = new Set<string>();

  for (const c of shuffled) {
    if (pairs.length >= 4) break;
    const cleanRight = truncateText(c.right, 22);
    if (!c.left || !cleanRight) continue;
    if (usedLeft.has(c.left) || usedRight.has(cleanRight)) continue;
    usedLeft.add(c.left);
    usedRight.add(cleanRight);
    pairs.push({
      id: c.id,
      itemId: c.itemId,
      subject: c.subject,
      left: c.left,
      right: cleanRight,
    });
  }

  if (pairs.length < 4) return null;

  return {
    id: `rmp-${qIdx}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'match_pairs',
    subject: 'mixed',
    badge: '✨ 温故连线 · 已学配对',
    prompt: '将左侧已掌握的知识点与右侧对应的功效/主治/定位准确配对：',
    pairs,
    explanationTitle: '已学知识点配对完成！',
    explanationBody: pairs.map((p) => `${p.left} → ${p.right}`).join(' ｜ '),
    sourceItems: pairs.map((p) => ({ subject: p.subject, id: p.itemId })),
  };
}

/**
 * Generates an active-recall review quiz strictly from the user's already-mastered
 * knowledge points across herbs, formulas, and acupoints.
 */
export function generateMasteredReviewQuestions(
  coveredIds: {
    herbs: Set<string>;
    formulas: Set<string>;
    acupoints: Set<string>;
  },
  maxQuestions = DAILY_TRIAL_QUESTION_COUNT,
  subjectFilter: 'all' | 'herbs' | 'formulas' | 'acupoints' = 'all'
): ChallengeQuestion[] {
  const masteredHerbs =
    subjectFilter === 'all' || subjectFilter === 'herbs'
      ? shuffle(HERB_DATABASE.filter((h) => coveredIds.herbs.has(h.id)))
      : [];
  const masteredFormulas =
    subjectFilter === 'all' || subjectFilter === 'formulas'
      ? shuffle(FORMULA_DATABASE.filter((f) => coveredIds.formulas.has(f.id)))
      : [];
  const masteredAcupoints =
    subjectFilter === 'all' || subjectFilter === 'acupoints'
      ? shuffle(ACUPOINT_DATABASE.filter((a) => coveredIds.acupoints.has(a.id)))
      : [];

  const totalMastered =
    masteredHerbs.length + masteredFormulas.length + masteredAcupoints.length;
  if (totalMastered === 0) return [];

  const questionCount = Math.min(maxQuestions, totalMastered);

  const availableSubjects: Array<'herbs' | 'formulas' | 'acupoints'> = [];
  if (masteredHerbs.length > 0) availableSubjects.push('herbs');
  if (masteredFormulas.length > 0) availableSubjects.push('formulas');
  if (masteredAcupoints.length > 0) availableSubjects.push('acupoints');

  const shuffledSubjects = shuffle(availableSubjects);

  let hCursor = 0;
  let fCursor = 0;
  let aCursor = 0;

  const formatSequence: Array<
    'single' | 'cloze' | 'true_false' | 'multi' | 'match' | 'odd_one_out'
  > = [
    'single',
    'cloze',
    'true_false',
    'match',
    'multi',
    'single',
    'odd_one_out',
    'cloze',
    'true_false',
    'match',
    'single',
    'multi',
    'cloze',
    'odd_one_out',
    'true_false',
  ];

  const questions: ChallengeQuestion[] = [];

  for (let i = 0; i < questionCount; i++) {
    const fmt = formatSequence[i % formatSequence.length];

    // Pick a subject that still has unvisited items if possible, otherwise rotate
    let subject = shuffledSubjects[i % shuffledSubjects.length];
    const hasRemaining = (s: 'herbs' | 'formulas' | 'acupoints') => {
      if (s === 'herbs') return hCursor < masteredHerbs.length;
      if (s === 'formulas') return fCursor < masteredFormulas.length;
      return aCursor < masteredAcupoints.length;
    };
    if (!hasRemaining(subject)) {
      const nextAvail = shuffledSubjects.find((s) => hasRemaining(s));
      if (nextAvail) subject = nextAvail;
    }

    let generated: ChallengeQuestion | null = null;

    if (fmt === 'match' && totalMastered >= 4) {
      generated = buildMasteredMatchQuestion(
        masteredHerbs,
        masteredFormulas,
        masteredAcupoints,
        i
      );
    } else {
      const slice =
        subject === 'herbs'
          ? masteredHerbs
              .slice(hCursor % masteredHerbs.length)
              .concat(masteredHerbs.slice(0, hCursor % masteredHerbs.length))
          : subject === 'formulas'
          ? masteredFormulas
              .slice(fCursor % masteredFormulas.length)
              .concat(
                masteredFormulas.slice(0, fCursor % masteredFormulas.length)
              )
          : masteredAcupoints
              .slice(aCursor % masteredAcupoints.length)
              .concat(
                masteredAcupoints.slice(0, aCursor % masteredAcupoints.length)
              );

      if (fmt === 'cloze') {
        generated = buildClozeChipsQuestion(subject, slice, i);
      } else if (fmt === 'true_false') {
        generated = buildTrueFalseQuestion(subject, slice, i);
      } else if (fmt === 'multi' && slice.length >= 2) {
        generated = buildMultiSelectQuestion(subject, slice, i);
      } else if (fmt === 'odd_one_out' && slice.length >= 3) {
        generated = buildOddOneOutQuestion(subject, slice, i);
      }

      if (generated) {
        if (subject === 'herbs') hCursor += 1;
        else if (subject === 'formulas') fCursor += 1;
        else aCursor += 1;
      }
    }

    if (!generated) {
      if (subject === 'herbs') {
        const target = masteredHerbs[hCursor % masteredHerbs.length];
        hCursor += 1;
        generated = buildHerbSingle(target, i, i);
      } else if (subject === 'formulas') {
        const target = masteredFormulas[fCursor % masteredFormulas.length];
        fCursor += 1;
        generated = buildFormulaSingle(target, i, i);
      } else {
        const target = masteredAcupoints[aCursor % masteredAcupoints.length];
        aCursor += 1;
        generated = buildAcupointSingle(target, i, i);
      }
    }

    questions.push(generated);
  }

  return questions;
}

