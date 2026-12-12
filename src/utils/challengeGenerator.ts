import { AcupointItem, FormulaItem, HerbItem } from '../types';
import { HERB_DATABASE } from '../data/herbs';
import { FORMULA_DATABASE } from '../data/formulas';
import { ACUPOINT_DATABASE } from '../data/acupoints';

export type ChallengeSubject = 'herbs' | 'formulas' | 'acupoints' | 'mixed';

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
}

export interface MatchPairItem {
  id: string;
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
}

export type ChallengeQuestion = SingleChoiceQuestion | MatchPairsQuestion;

export interface ChallengeStageConfig {
  id: number;
  unitId: number;
  title: string;
  subtitle: string;
  isBoss?: boolean;
  herbKeywords: string[];
  formulaKeywords: string[];
  acupointKeywords: string[];
  questionCount: number;
  xpReward: number;
}

export interface ChallengeUnitConfig {
  id: number;
  title: string;
  subtitle: string;
  theme: 'emerald' | 'amber' | 'teal';
}

export const CHALLENGE_UNITS: ChallengeUnitConfig[] = [
  {
    id: 1,
    title: '第一卷 · 岐黄初阶',
    subtitle: '解表清热 · 肺肠脾胃心小肠经 · 基础方药穴合参',
    theme: 'emerald',
  },
  {
    id: 2,
    title: '第二卷 · 脏腑经络',
    subtitle: '补益理气祛湿 · 膀胱肾心包三焦胆肝经 · 进阶融通',
    theme: 'amber',
  },
  {
    id: 3,
    title: '第三卷 · 融会贯通',
    subtitle: '温里安神治风固涩 · 任督奇穴与特定穴 · 宗师试炼',
    theme: 'teal',
  },
];

export const CHALLENGE_STAGES: ChallengeStageConfig[] = [
  // Unit 1
  {
    id: 1,
    unitId: 1,
    title: '风寒解表入门',
    subtitle: '解表药 · 解表剂 · 肺经与大肠经',
    herbKeywords: ['解表'],
    formulaKeywords: ['解表'],
    acupointKeywords: ['手太阴肺经', '手阳明大肠经'],
    questionCount: 7,
    xpReward: 40,
  },
  {
    id: 2,
    unitId: 1,
    title: '清热泻火辨析',
    subtitle: '清热药 · 清热剂 · 胃经与脾经',
    herbKeywords: ['清热'],
    formulaKeywords: ['清热', '祛暑'],
    acupointKeywords: ['足阳明胃经', '足太阴脾经'],
    questionCount: 7,
    xpReward: 45,
  },
  {
    id: 3,
    unitId: 1,
    title: '和解攻下枢纽',
    subtitle: '泻下/和解药 · 泻下与和解剂 · 心经与小肠经',
    herbKeywords: ['泻下', '解表', '清热'],
    formulaKeywords: ['泻下', '和解', '表里双解'],
    acupointKeywords: ['手少阴心经', '手太阳小肠经'],
    questionCount: 7,
    xpReward: 50,
  },
  {
    id: 4,
    unitId: 1,
    title: '初阶三科综合考',
    subtitle: '第一卷 Boss 关 · 中药/方剂/针灸全混测',
    isBoss: true,
    herbKeywords: ['解表', '清热', '泻下'],
    formulaKeywords: ['解表', '清热', '泻下', '和解'],
    acupointKeywords: ['肺经', '大肠经', '胃经', '脾经', '心经', '小肠经'],
    questionCount: 9,
    xpReward: 70,
  },
  // Unit 2
  {
    id: 5,
    unitId: 2,
    title: '益气养血固本',
    subtitle: '补虚药 · 补益剂 · 膀胱经与肾经',
    herbKeywords: ['补虚', '补气', '补血', '补阴', '补阳'],
    formulaKeywords: ['补益'],
    acupointKeywords: ['足太阳膀胱经', '足少阴肾经'],
    questionCount: 7,
    xpReward: 55,
  },
  {
    id: 6,
    unitId: 2,
    title: '行气活血通络',
    subtitle: '理气/活血药 · 理气与理血剂 · 心包与三焦经',
    herbKeywords: ['理气', '活血', '止血'],
    formulaKeywords: ['理气', '理血'],
    acupointKeywords: ['手厥阴心包经', '手少阳三焦经'],
    questionCount: 7,
    xpReward: 55,
  },
  {
    id: 7,
    unitId: 2,
    title: '化湿利水消痰',
    subtitle: '化湿/利水/化痰药 · 祛湿与祛痰剂 · 胆经与肝经',
    herbKeywords: ['祛风湿', '化湿', '利水', '化痰', '止咳'],
    formulaKeywords: ['祛湿', '祛痰'],
    acupointKeywords: ['足少阳胆经', '足厥阴肝经'],
    questionCount: 7,
    xpReward: 60,
  },
  {
    id: 8,
    unitId: 2,
    title: '脏腑经络综合考',
    subtitle: '第二卷 Boss 关 · 脏腑方药配穴实战',
    isBoss: true,
    herbKeywords: ['补虚', '理气', '活血', '化湿', '利水', '化痰'],
    formulaKeywords: ['补益', '理气', '理血', '祛湿', '祛痰'],
    acupointKeywords: ['膀胱经', '肾经', '心包经', '三焦经', '胆经', '肝经'],
    questionCount: 9,
    xpReward: 80,
  },
  // Unit 3
  {
    id: 9,
    unitId: 3,
    title: '温里散寒回阳',
    subtitle: '温里药 · 温里剂 · 督脉与任脉',
    herbKeywords: ['温里'],
    formulaKeywords: ['温里'],
    acupointKeywords: ['督脉', '任脉'],
    questionCount: 7,
    xpReward: 65,
  },
  {
    id: 10,
    unitId: 3,
    title: '平肝安神开窍',
    subtitle: '安神/平肝/开窍药 · 治风/安神/开窍剂 · 经外奇穴',
    herbKeywords: ['安神', '平肝', '开窍'],
    formulaKeywords: ['治风', '安神', '开窍'],
    acupointKeywords: ['经外奇穴'],
    questionCount: 7,
    xpReward: 65,
  },
  {
    id: 11,
    unitId: 3,
    title: '固涩消导治燥',
    subtitle: '收涩/消食药 · 固涩/消食/治燥剂 · 特定要穴',
    herbKeywords: ['收涩', '消食', '驱虫', '涌吐'],
    formulaKeywords: ['固涩', '消食', '治燥', '驱虫', '治痈疡'],
    acupointKeywords: ['督脉', '任脉', '胃经', '脾经', '膀胱经', '肺经'],
    questionCount: 8,
    xpReward: 70,
  },
  {
    id: 12,
    unitId: 3,
    title: '大医宗师终极考',
    subtitle: '全库三科总汇 · 中药 × 方剂 × 399腧穴',
    isBoss: true,
    herbKeywords: [],
    formulaKeywords: [],
    acupointKeywords: [],
    questionCount: 10,
    xpReward: 100,
  },
];

export const DAILY_MIX_STAGE: ChallengeStageConfig = {
  id: 0,
  unitId: 0,
  title: '每日三科综合试炼',
  subtitle: '随机混合 中药 + 方剂 + 针灸穴位 · 随时开刷',
  isBoss: false,
  herbKeywords: [],
  formulaKeywords: [],
  acupointKeywords: [],
  questionCount: 9,
  xpReward: 60,
};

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

  // Also strip suffixes like 汤/散/丸/饮 to prevent partial giveaways for formulas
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

function pickUniqueDistractors<T>(
  pool: T[],
  fallbackPool: T[],
  excludeLabel: string,
  getLabel: (item: T) => string,
  count: number
): string[] {
  const chosen = new Set<string>([excludeLabel]);
  const distractors: string[] = [];

  const tryFrom = (source: T[]) => {
    for (const item of shuffle(source)) {
      if (distractors.length >= count) break;
      const label = getLabel(item);
      if (!label || chosen.has(label)) continue;
      chosen.add(label);
      distractors.push(label);
    }
  };

  tryFrom(pool);
  if (distractors.length < count) {
    tryFrom(fallbackPool);
  }
  return distractors;
}

function buildOptions(correct: string, distractors: string[]): {
  options: string[];
  correctIndex: number;
} {
  const all = shuffle([correct, ...distractors.slice(0, 3)]);
  return {
    options: all,
    correctIndex: all.indexOf(correct),
  };
}

function buildHerbQuestion(
  target: HerbItem,
  pool: HerbItem[],
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;

  if (mode === 0) {
    // Given efficacy (+ nature/flavor hint) -> pick herb name
    const distractors = pickUniqueDistractors(
      pool,
      HERB_DATABASE,
      target.name,
      (h) => h.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `herb-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'herbs',
      badge: '🌿 中药辨析 · 功效选药',
      prompt: '下列哪味中药的核心功效为：',
      contextBox: target.efficacy,
      subHint: `提示：${target.category} · 性味 ${target.natureFlavor}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.pinyin}）`,
      explanationBody: `【功效】${target.efficacy} ｜ 【性味归经】${target.natureFlavor}；${target.channelTropism}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
    };
  }

  if (mode === 1) {
    // Given herb name -> pick efficacy
    const correctLabel = truncateText(target.efficacy, 32);
    const distractors = pickUniqueDistractors(
      pool,
      HERB_DATABASE,
      correctLabel,
      (h) => truncateText(h.efficacy, 32),
      3
    );
    const { options, correctIndex } = buildOptions(correctLabel, distractors);
    return {
      id: `herb-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'herbs',
      badge: '🌿 中药辨析 · 药名选功',
      prompt: `「${target.name}」的核心功效是？`,
      contextBox: `${target.pinyin} · ${target.natureFlavor} · ${target.channelTropism}`,
      subHint: `所属分类：${target.category} · ${target.subCategory}`,
      options,
      correctIndex,
      explanationTitle: `${target.name} · ${target.category}`,
      explanationBody: `【核心功效】${target.efficacy}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
    };
  }

  // mode 2: Given masked mnemonic -> pick herb name
  const maskedMnemonic = target.mnemonic
    ? maskNameInText(target.mnemonic, target.name)
    : target.efficacy;
  const distractors = pickUniqueDistractors(
    pool,
    HERB_DATABASE,
    target.name,
    (h) => h.name,
    3
  );
  const { options, correctIndex } = buildOptions(target.name, distractors);
  return {
    id: `herb-${target.id}-${qIdx}-${Date.now()}`,
    kind: 'single_choice',
    subject: 'herbs',
    badge: '🌿 中药歌诀 · 听韵识药',
    prompt: '根据以下记忆歌诀，选出对应的中药材：',
    contextBox: `“${maskedMnemonic}”`,
    subHint: `归经：${target.channelTropism}`,
    options,
    correctIndex,
    explanationTitle: `${target.name}（${target.pinyin}）`,
    explanationBody: `【原诀】${target.mnemonic || target.efficacy} ｜ 【功效】${target.efficacy}`,
  };
}

function buildFormulaQuestion(
  target: FormulaItem,
  pool: FormulaItem[],
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;
  const indicationStr = Array.isArray(target.indications)
    ? target.indications.join('；')
    : cleanText(target.efficacy);

  if (mode === 0 && cleanText(target.mnemonic).length >= 8) {
    // Masked mnemonic -> pick formula name
    const masked = maskNameInText(target.mnemonic, target.name);
    const distractors = pickUniqueDistractors(
      pool,
      FORMULA_DATABASE,
      target.name,
      (f) => f.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `formula-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'formulas',
      badge: '🍵 方剂歌诀 · 以歌识方',
      prompt: '以下经典方歌对应的是哪首名方？',
      contextBox: masked,
      subHint: `分类：${target.category} · ${target.subCategory}${target.source ? ` · ${target.source}` : ''}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.category}）`,
      explanationBody: `【完整方歌】${cleanText(target.mnemonic)} ｜ 【主治】${indicationStr}`,
    };
  }

  if (mode === 1 && indicationStr.length >= 4) {
    // Indications -> pick formula name
    const distractors = pickUniqueDistractors(
      pool,
      FORMULA_DATABASE,
      target.name,
      (f) => f.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `formula-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'formulas',
      badge: '🍵 方剂辨证 · 证候选方',
      prompt: '下列哪首方剂主治以下病证？',
      contextBox: truncateText(indicationStr, 64),
      subHint: `治法属：${target.category} · ${target.subCategory}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}${target.source ? ` · ${target.source}` : ''}`,
      explanationBody: `【方歌】${cleanText(target.mnemonic)} ｜ 【主治】${indicationStr}`,
    };
  }

  // Formula name -> pick indications / subCategory
  const correctLabel = truncateText(
    indicationStr || `${target.category} · ${target.subCategory}`,
    34
  );
  const distractors = pickUniqueDistractors(
    pool,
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
    id: `formula-${target.id}-${qIdx}-${Date.now()}`,
    kind: 'single_choice',
    subject: 'formulas',
    badge: '🍵 方剂主治 · 以方辨证',
    prompt: `名方「${target.name}」的核心主治/功用是？`,
    contextBox: `${target.category} · ${target.subCategory}${target.source ? ` · 出自${target.source}` : ''}`,
    options,
    correctIndex,
    explanationTitle: `${target.name}`,
    explanationBody: `【主治】${indicationStr} ｜ 【方歌】${cleanText(target.mnemonic)}`,
  };
}

function buildAcupointQuestion(
  target: AcupointItem,
  pool: AcupointItem[],
  variantIdx: number,
  qIdx: number
): SingleChoiceQuestion {
  const mode = variantIdx % 3;
  const locationClean = cleanText(target.locationText || target.locationHtml);

  if (mode === 0) {
    // Given location -> pick acupoint name
    const distractors = pickUniqueDistractors(
      pool,
      ACUPOINT_DATABASE,
      target.name,
      (a) => a.name,
      3
    );
    const { options, correctIndex } = buildOptions(target.name, distractors);
    return {
      id: `acu-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'acupoints',
      badge: '📍 针灸定位 · 依位识穴',
      prompt: '以下腧穴定位描述的是哪个穴位？',
      contextBox: truncateText(locationClean, 84),
      subHint: `所属经脉：${target.category}${target.specialProperties ? ` · ${target.specialProperties}` : ''}`,
      options,
      correctIndex,
      explanationTitle: `${target.name}（${target.code || target.pinyin || target.category}）`,
      explanationBody: `【定位】${locationClean}${target.specialProperties ? ` ｜ 【特定穴】${target.specialProperties}` : ''}${target.mnemonic ? ` ｜ 【歌诀】${target.mnemonic}` : ''}`,
    };
  }

  if (mode === 1) {
    // Given acupoint name (+ code) -> pick meridian (category)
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
      id: `acu-${target.id}-${qIdx}-${Date.now()}`,
      kind: 'single_choice',
      subject: 'acupoints',
      badge: '📍 经络归属 · 辨穴归经',
      prompt: `穴位「${target.name}」归属于哪条经脉？`,
      contextBox: `${target.pinyin ? target.pinyin : ''}${target.subCategory ? ` · 位于${target.subCategory}` : ''}${target.specialProperties ? ` · ${target.specialProperties}` : ''}`,
      options,
      correctIndex,
      explanationTitle: `${target.name} ${target.code ? `(${target.code})` : ''} · ${target.category}`,
      explanationBody: `【定位】${locationClean}${target.indications && target.indications.length > 0 ? ` ｜ 【主治】${target.indications.join('；')}` : ''}`,
    };
  }

  // mode 2: Special property / mnemonic / indications -> pick acupoint name
  const clueSource = target.mnemonic
    ? `歌诀：${maskNameInText(target.mnemonic, target.name)}`
    : target.specialProperties
    ? `特定穴属性：${target.specialProperties}；定位：${truncateText(locationClean, 42)}`
    : locationClean;

  const distractors = pickUniqueDistractors(
    pool,
    ACUPOINT_DATABASE,
    target.name,
    (a) => a.name,
    3
  );
  const { options, correctIndex } = buildOptions(target.name, distractors);
  return {
    id: `acu-${target.id}-${qIdx}-${Date.now()}`,
    kind: 'single_choice',
    subject: 'acupoints',
    badge: '📍 针灸速记 · 特点识穴',
    prompt: '根据以下腧穴要点，选出正确的穴位名称：',
    contextBox: clueSource,
    subHint: `所属：${target.category} · ${target.subCategory}`,
    options,
    correctIndex,
    explanationTitle: `${target.name} ${target.code ? `(${target.code})` : ''}`,
    explanationBody: `【经脉】${target.category} ｜ 【定位】${locationClean}${target.mnemonic ? ` ｜ 【原诀】${target.mnemonic}` : ''}`,
  };
}

function buildMixedMatchQuestion(
  herbs: HerbItem[],
  formulas: FormulaItem[],
  acupoints: AcupointItem[],
  qIdx: number
): MatchPairsQuestion | null {
  const pickedHerbs = shuffle(herbs).slice(0, 2);
  const pickedFormulas = shuffle(formulas).slice(0, 1);
  const pickedAcupoints = shuffle(acupoints).slice(0, 1);

  const pairs: MatchPairItem[] = [];
  const usedRight = new Set<string>();

  const addPair = (
    id: string,
    subject: 'herbs' | 'formulas' | 'acupoints',
    left: string,
    right: string
  ) => {
    const cleanRight = truncateText(right, 20);
    if (!left || !cleanRight || usedRight.has(cleanRight)) return;
    usedRight.add(cleanRight);
    pairs.push({ id, subject, left, right: cleanRight });
  };

  if (pickedHerbs[0]) {
    addPair(
      `mp-h-${pickedHerbs[0].id}`,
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
      'formulas',
      pickedFormulas[0].name,
      ind || pickedFormulas[0].category
    );
  }
  if (pickedAcupoints[0]) {
    addPair(
      `mp-a-${pickedAcupoints[0].id}`,
      'acupoints',
      pickedAcupoints[0].name,
      pickedAcupoints[0].specialProperties || pickedAcupoints[0].category
    );
  }
  if (pickedHerbs[1] && pairs.length < 4) {
    addPair(
      `mp-h2-${pickedHerbs[1].id}`,
      'herbs',
      pickedHerbs[1].name,
      pickedHerbs[1].efficacy
    );
  }

  // Fill to 4 pairs if needed from remaining acupoints/formulas
  if (pairs.length < 4) {
    for (const f of shuffle(formulas)) {
      if (pairs.length >= 4) break;
      if (pairs.some((p) => p.left === f.name)) continue;
      const ind = Array.isArray(f.indications) ? f.indications[0] : f.efficacy;
      addPair(`mp-fx-${f.id}`, 'formulas', f.name, ind || f.subCategory);
    }
  }

  if (pairs.length < 4) return null;

  return {
    id: `match-${qIdx}-${Date.now()}`,
    kind: 'match_pairs',
    subject: 'mixed',
    badge: '✨ 三科综合连线 · 药方穴合参',
    prompt: '将左侧的中药、方剂、穴位与右侧对应的功效/主治/经脉配对：',
    pairs: pairs.slice(0, 4),
    explanationTitle: '三科配对全部完成！',
    explanationBody: pairs
      .slice(0, 4)
      .map((p) => `${p.left} → ${p.right}`)
      .join(' ｜ '),
  };
}

function filterPool<T extends { category: string; subCategory?: string }>(
  all: T[],
  keywords: string[],
  minCount: number
): T[] {
  if (keywords.length === 0) return all;
  const matched = all.filter((item) =>
    keywords.some(
      (kw) =>
        item.category.includes(kw) ||
        (item.subCategory && item.subCategory.includes(kw))
    )
  );
  return matched.length >= minCount ? matched : all;
}

export function generateStageQuestions(
  stage: ChallengeStageConfig
): ChallengeQuestion[] {
  const herbPool = filterPool(HERB_DATABASE, stage.herbKeywords, 6);
  const formulaPool = filterPool(FORMULA_DATABASE, stage.formulaKeywords, 6);
  const acupointPool = filterPool(ACUPOINT_DATABASE, stage.acupointKeywords, 6);

  const selectedHerbs = shuffle(herbPool);
  const selectedFormulas = shuffle(formulaPool);
  const selectedAcupoints = shuffle(acupointPool);

  const questions: ChallengeQuestion[] = [];

  // Reserve 1 slot for a mixed 3-subject match-pairs question (or 2 on Boss stages)
  const matchCount = stage.isBoss ? 2 : 1;
  const singleCount = Math.max(3, stage.questionCount - matchCount);

  // Interleave herbs -> formulas -> acupoints evenly
  let hIdx = 0;
  let fIdx = 0;
  let aIdx = 0;

  for (let i = 0; i < singleCount; i++) {
    const slot = i % 3;
    if (slot === 0) {
      const herb = selectedHerbs[hIdx % selectedHerbs.length];
      questions.push(buildHerbQuestion(herb, herbPool, hIdx, i));
      hIdx++;
    } else if (slot === 1) {
      const formula = selectedFormulas[fIdx % selectedFormulas.length];
      questions.push(buildFormulaQuestion(formula, formulaPool, fIdx, i));
      fIdx++;
    } else {
      const acupoint = selectedAcupoints[aIdx % selectedAcupoints.length];
      questions.push(buildAcupointQuestion(acupoint, acupointPool, aIdx, i));
      aIdx++;
    }
  }

  // Insert Match Pairs questions cleanly in the middle / near end
  for (let m = 0; m < matchCount; m++) {
    const matchQ = buildMixedMatchQuestion(
      selectedHerbs.slice(hIdx),
      selectedFormulas.slice(fIdx),
      selectedAcupoints.slice(aIdx),
      singleCount + m
    );
    if (matchQ) {
      const insertPos = Math.min(
        questions.length,
        m === 0 ? Math.floor(questions.length / 2) : questions.length
      );
      questions.splice(insertPos, 0, matchQ);
    }
  }

  return questions;
}
