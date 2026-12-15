import type {
  CategoryMeta,
  PersistentSave,
  SkillDefinition,
  SkillLevels,
  StageConfig,
  StageRecord,
  TrashCategory,
  TrashDefinition,
  TrashKind,
} from './types';

export const BAG_VOLUME_CAPACITY = 100;

export const DEFAULT_SKILLS: SkillLevels = {
  capacity: 0,
  speed: 0,
  colorSense: 0,
  reach: 0,
  spBonus: 0,
};

export const CATEGORY_META: Record<TrashCategory, CategoryMeta> = {
  burnable: {
    id: 'burnable',
    nameJa: '可燃ゴミ',
    shortJa: '可燃',
    colorHex: '#EA580C',
    colorNum: 0xea580c,
    descJa: '紙くず・カップ麺・生ごみ等',
  },
  nonburnable: {
    id: 'nonburnable',
    nameJa: '不燃ゴミ',
    shortJa: '不燃',
    colorHex: '#4F46E5',
    colorNum: 0x4f46e5,
    descJa: '陶器・金属器具・小型家電等',
  },
  pet_bottle: {
    id: 'pet_bottle',
    nameJa: 'ペットボトル',
    shortJa: 'ペット',
    colorHex: '#0284C7',
    colorNum: 0x0284c7,
    descJa: '飲料用ペットボトル',
  },
  plastic: {
    id: 'plastic',
    nameJa: 'プラスチック',
    shortJa: 'プラ',
    colorHex: '#DB2777',
    colorNum: 0xdb2777,
    descJa: '弁当容器・プラ袋・プラボトル',
  },
  glass_bottle: {
    id: 'glass_bottle',
    nameJa: 'ビン',
    shortJa: 'ビン',
    colorHex: '#059669',
    colorNum: 0x059669,
    descJa: 'ガラス瓶・ジャム瓶',
  },
  can: {
    id: 'can',
    nameJa: 'カン',
    shortJa: 'カン',
    colorHex: '#0D9488',
    colorNum: 0x0d9488,
    descJa: 'アルミ缶・スチール缶・缶詰',
  },
  battery: {
    id: 'battery',
    nameJa: '電池',
    shortJa: '電池',
    colorHex: '#CA8A04',
    colorNum: 0xca8a04,
    descJa: '乾電池・角型バッテリー',
  },
  magazine: {
    id: 'magazine',
    nameJa: '雑誌・本',
    shortJa: '雑誌/本',
    colorHex: '#7C3AED',
    colorNum: 0x7c3aed,
    descJa: 'マンガ雑誌・新聞・古本',
  },
  cardboard: {
    id: 'cardboard',
    nameJa: '段ボール',
    shortJa: '段ボール',
    colorHex: '#B45309',
    colorNum: 0xb45309,
    descJa: '通販段ボール・ピザ箱',
  },
  clothes: {
    id: 'clothes',
    nameJa: '衣服',
    shortJa: '衣服',
    colorHex: '#E11D48',
    colorNum: 0xe11d48,
    descJa: '古いTシャツ・ジーンズ・古布',
  },
};

export const SKILL_DEFINITIONS: SkillDefinition[] = [
  {
    id: 'capacity',
    nameJa: '両手拡張（所持数アップ）',
    descJa: '一度に手に持てるゴミの個数を増やします。往復回数が大幅に減ります。',
    maxLevel: 3,
    costs: [1, 2, 3],
    levelLabels: ['2個（初期）', '3個', '4個', '5個'],
  },
  {
    id: 'speed',
    nameJa: '俊足ブーツ（移動速度）',
    descJa: '部屋と入口外のゴミ箱を行き来する歩行スピードが上がります。',
    maxLevel: 3,
    costs: [1, 2, 3],
    levelLabels: ['100%', '125%', '150%', '180%'],
  },
  {
    id: 'colorSense',
    nameJa: '仕分けアイ（種類別色分け）',
    descJa: 'Lv1で照準中のゴミを分別色で表示。Lv2で部屋のゴミ全体も分別カラーで識別できます。',
    maxLevel: 2,
    costs: [1, 2],
    levelLabels: ['OFF', '照準色分け', '全体色分け'],
  },
  {
    id: 'reach',
    nameJa: 'ロングリーチ（回収距離）',
    descJa: '少し離れた場所からでもゴミを拾ったりゴミ箱へ投入できるようになります。',
    maxLevel: 2,
    costs: [1, 2],
    levelLabels: ['2.4m', '3.2m', '4.2m'],
  },
  {
    id: 'spBonus',
    nameJa: '圧縮パッキング（SPボーナス）',
    descJa: 'ゴミ袋が満タンになった時の獲得スキルポイントが +1 増えます（2 SP/袋）。',
    maxLevel: 1,
    costs: [2],
    levelLabels: ['1 SP/袋', '2 SP/袋'],
  },
];

export function getCarryCapacity(skills: SkillLevels): number {
  return 2 + skills.capacity;
}

export function getMoveSpeed(skills: SkillLevels): number {
  const mults = [1.0, 1.25, 1.5, 1.8];
  return 2.85 * (mults[skills.speed] ?? 1.0);
}

export function getInteractReach(skills: SkillLevels): number {
  const reaches = [2.45, 3.25, 4.2];
  return reaches[skills.reach] ?? 2.45;
}

export const TRASH_DEFINITIONS: Record<TrashKind, TrashDefinition> = {
  // === 可燃 (burnable) ===
  cup_noodle: {
    kind: 'cup_noodle',
    nameJa: '食べ残しの紙カップ麺',
    strictCategory: 'burnable',
    coarseCategory: 'burnable',
    reasonJa: '汚れた紙容器・割り箸は可燃ゴミ',
    radius: 0.11,
    height: 0.17,
    volume: 20,
    sizeLabelJa: '中',
  },
  paper_bag: {
    kind: 'paper_bag',
    nameJa: 'テイクアウトの紙袋',
    strictCategory: 'burnable',
    coarseCategory: 'burnable',
    reasonJa: '油染みの紙袋・割り箸は可燃ゴミ',
    radius: 0.15,
    height: 0.24,
    volume: 26,
    sizeLabelJa: '中',
  },
  tissue_wad: {
    kind: 'tissue_wad',
    nameJa: 'ティッシュと紙くずの山',
    strictCategory: 'burnable',
    coarseCategory: 'burnable',
    reasonJa: '使用済みティッシュは可燃ゴミ',
    radius: 0.13,
    height: 0.11,
    volume: 14,
    sizeLabelJa: '小',
  },

  // === 不燃 (nonburnable) ===
  ceramic_mug: {
    kind: 'ceramic_mug',
    nameJa: '欠けた陶器マグカップ',
    strictCategory: 'nonburnable',
    coarseCategory: 'nonburnable',
    reasonJa: '陶磁器・瀬戸物は不燃ゴミ',
    radius: 0.1,
    height: 0.14,
    volume: 20,
    sizeLabelJa: '中',
  },
  porcelain_plate: {
    kind: 'porcelain_plate',
    nameJa: 'ヒビの入った陶器のお皿',
    strictCategory: 'nonburnable',
    coarseCategory: 'nonburnable',
    reasonJa: '割れた陶磁器は不燃ゴミ',
    radius: 0.17,
    height: 0.06,
    volume: 24,
    sizeLabelJa: '中',
  },
  frying_pan: {
    kind: 'frying_pan',
    nameJa: '焦げ付いた古いフライパン',
    strictCategory: 'nonburnable',
    coarseCategory: 'nonburnable',
    reasonJa: '金属製の調理器具は不燃ゴミ',
    radius: 0.22,
    height: 0.09,
    volume: 38,
    sizeLabelJa: '大',
  },
  broken_clock: {
    kind: 'broken_clock',
    nameJa: '壊れた目覚まし時計',
    strictCategory: 'nonburnable',
    coarseCategory: 'nonburnable',
    reasonJa: '小型家電・金属時計は不燃ゴミ',
    radius: 0.12,
    height: 0.17,
    volume: 24,
    sizeLabelJa: '中',
  },
  spray_can: {
    kind: 'spray_can',
    nameJa: '使い切ったスプレー缶',
    strictCategory: 'nonburnable',
    coarseCategory: 'nonburnable',
    reasonJa: 'ガス抜き済みスプレー缶は不燃ゴミ',
    radius: 0.08,
    height: 0.24,
    volume: 18,
    sizeLabelJa: '小',
  },

  // === ペットボトル (pet_bottle) ===
  pet_tea: {
    kind: 'pet_tea',
    nameJa: '500ml お茶ペットボトル',
    strictCategory: 'pet_bottle',
    coarseCategory: 'burnable',
    reasonJa: '飲料ペットボトルは「ペットボトル」へ',
    radius: 0.08,
    height: 0.23,
    volume: 18,
    sizeLabelJa: '小',
  },
  pet_water_2l: {
    kind: 'pet_water_2l',
    nameJa: '2L 大型ペットボトル',
    strictCategory: 'pet_bottle',
    coarseCategory: 'burnable',
    reasonJa: '2L飲料ボトルは「ペットボトル」へ',
    radius: 0.11,
    height: 0.31,
    volume: 32,
    sizeLabelJa: '大',
  },

  // === プラスチック (plastic) ===
  bento_tray: {
    kind: 'bento_tray',
    nameJa: 'コンビニ弁当プラ容器',
    strictCategory: 'plastic',
    coarseCategory: 'burnable',
    reasonJa: '弁当プラ容器は「プラスチック」へ',
    radius: 0.18,
    height: 0.08,
    volume: 26,
    sizeLabelJa: '中',
  },
  shampoo_bottle: {
    kind: 'shampoo_bottle',
    nameJa: '空のシャンプーボトル',
    strictCategory: 'plastic',
    coarseCategory: 'burnable',
    reasonJa: 'プラ製ボトルは「プラスチック」へ',
    radius: 0.09,
    height: 0.23,
    volume: 20,
    sizeLabelJa: '中',
  },
  snack_bag: {
    kind: 'snack_bag',
    nameJa: 'ポテチの空きプラ袋',
    strictCategory: 'plastic',
    coarseCategory: 'burnable',
    reasonJa: 'プラ製のお菓子袋は「プラスチック」へ',
    radius: 0.14,
    height: 0.12,
    volume: 16,
    sizeLabelJa: '小',
  },

  // === ビン (glass_bottle) ===
  glass_bottle: {
    kind: 'glass_bottle',
    nameJa: '空きガラス瓶',
    strictCategory: 'glass_bottle',
    coarseCategory: 'nonburnable',
    reasonJa: '飲料ガラス瓶は「ビン」へ',
    radius: 0.09,
    height: 0.27,
    volume: 22,
    sizeLabelJa: '中',
  },
  jam_jar: {
    kind: 'jam_jar',
    nameJa: 'ジャムの空きガラス瓶',
    strictCategory: 'glass_bottle',
    coarseCategory: 'nonburnable',
    reasonJa: 'ガラス製の空き瓶は「ビン」へ',
    radius: 0.085,
    height: 0.14,
    volume: 16,
    sizeLabelJa: '小',
  },

  // === カン (can) ===
  aluminum_can: {
    kind: 'aluminum_can',
    nameJa: '潰れた空きアルミ缶',
    strictCategory: 'can',
    coarseCategory: 'nonburnable',
    reasonJa: '飲料用アルミ缶は「カン」へ',
    radius: 0.085,
    height: 0.16,
    volume: 14,
    sizeLabelJa: '小',
  },
  food_tin: {
    kind: 'food_tin',
    nameJa: 'ツナ缶・缶詰の空き缶',
    strictCategory: 'can',
    coarseCategory: 'nonburnable',
    reasonJa: '金属製の缶詰は「カン」へ',
    radius: 0.085,
    height: 0.09,
    volume: 13,
    sizeLabelJa: '小',
  },

  // === 電池 (battery) ===
  batteries: {
    kind: 'batteries',
    nameJa: '使用済み乾電池セット',
    strictCategory: 'battery',
    coarseCategory: 'nonburnable',
    reasonJa: '単3乾電池は「電池」へ',
    radius: 0.1,
    height: 0.11,
    volume: 12,
    sizeLabelJa: '小',
  },
  box_battery: {
    kind: 'box_battery',
    nameJa: '古い9V角型電池',
    strictCategory: 'battery',
    coarseCategory: 'nonburnable',
    reasonJa: '角型電池は「電池」へ',
    radius: 0.08,
    height: 0.11,
    volume: 12,
    sizeLabelJa: '小',
  },

  // === 雑誌・本 (magazine) ===
  manga_book: {
    kind: 'manga_book',
    nameJa: '古い週刊マンガ雑誌',
    strictCategory: 'magazine',
    coarseCategory: 'burnable',
    reasonJa: '古雑誌・単行本は「雑誌・本」へ',
    radius: 0.17,
    height: 0.09,
    volume: 24,
    sizeLabelJa: '中',
  },
  newspaper: {
    kind: 'newspaper',
    nameJa: '古新聞とチラシの束',
    strictCategory: 'magazine',
    coarseCategory: 'burnable',
    reasonJa: '新聞・古紙は「雑誌・本」へ',
    radius: 0.19,
    height: 0.13,
    volume: 28,
    sizeLabelJa: '中',
  },

  // === 段ボール (cardboard) ===
  cardboard_box: {
    kind: 'cardboard_box',
    nameJa: '潰れた通販段ボール箱',
    strictCategory: 'cardboard',
    coarseCategory: 'burnable',
    reasonJa: '大型の段ボールは「段ボール」へ',
    radius: 0.24,
    height: 0.22,
    volume: 42,
    sizeLabelJa: '大',
  },
  pizza_box: {
    kind: 'pizza_box',
    nameJa: '宅配ピザの空き段ボール',
    strictCategory: 'cardboard',
    coarseCategory: 'burnable',
    reasonJa: 'ピザの段ボール箱は「段ボール」へ',
    radius: 0.25,
    height: 0.08,
    volume: 36,
    sizeLabelJa: '大',
  },

  // === 衣服 (clothes) ===
  folded_shirt: {
    kind: 'folded_shirt',
    nameJa: '丸まった古いTシャツ',
    strictCategory: 'clothes',
    coarseCategory: 'burnable',
    reasonJa: '衣類・布製品は「衣服」へ',
    radius: 0.18,
    height: 0.12,
    volume: 32,
    sizeLabelJa: '大',
  },
  old_jeans: {
    kind: 'old_jeans',
    nameJa: '脱ぎっぱなしのジーンズ',
    strictCategory: 'clothes',
    coarseCategory: 'burnable',
    reasonJa: '古着のズボンは「衣服」へ',
    radius: 0.21,
    height: 0.13,
    volume: 38,
    sizeLabelJa: '大',
  },
};

export function resolveEffectiveCategory(
  def: TrashDefinition,
  activeCategories: TrashCategory[],
): TrashCategory {
  if (activeCategories.includes(def.strictCategory)) {
    return def.strictCategory;
  }
  return def.coarseCategory;
}

export const STAGES: StageConfig[] = [
  {
    id: 'stage-1',
    code: '案件 01',
    titleJa: '駅チカ 1R（初級・2分別）',
    subtitleJa: '閉まった玄関ドアを開けるとゴミの壁！ヘッドランプとゴキジェットを頼りに「可燃 / 不燃」へ仕分けよう。',
    difficultyJa: '初級',
    activeCategories: ['burnable', 'nonburnable'],
    totalItems: 72,
    roachCount: 4,
    pileMaxLayers: 11,
    dustOpacity: 0.78,
    targetTimeSec: 200,
  },
  {
    id: 'stage-2',
    code: '案件 02',
    titleJa: '角部屋 1R（中級・5分別）',
    subtitleJa: '暗がりのゴミ山をジャンプで登り、物陰に潜むゴキブリを駆除しつつペット・プラ・カンまで分別。',
    difficultyJa: '中級',
    activeCategories: ['burnable', 'nonburnable', 'pet_bottle', 'plastic', 'can'],
    totalItems: 120,
    roachCount: 6,
    pileMaxLayers: 13,
    dustOpacity: 0.85,
    targetTimeSec: 320,
  },
  {
    id: 'stage-3',
    code: '案件 03',
    titleJa: '商店街横 1R（上級・7分別）',
    subtitleJa: 'カビと汚れがこびりつく本格ゴミ屋敷。ビン・電池も個別回収しながら道を切り開け。',
    difficultyJa: '上級',
    activeCategories: [
      'burnable',
      'nonburnable',
      'pet_bottle',
      'plastic',
      'glass_bottle',
      'can',
      'battery',
    ],
    totalItems: 240,
    roachCount: 8,
    pileMaxLayers: 16,
    dustOpacity: 0.92,
    targetTimeSec: 580,
  },
  {
    id: 'stage-4',
    code: '案件 04',
    titleJa: '築30年 魔窟1R（極限・天井まで満杯）',
    subtitleJa: '部屋じゅう天井ギリギリまで限界パンパンの1,200個超え絶望ゴミ屋敷！全10分別＆ゴキブリを一掃せよ。',
    difficultyJa: '極限',
    activeCategories: [
      'burnable',
      'nonburnable',
      'pet_bottle',
      'plastic',
      'glass_bottle',
      'can',
      'battery',
      'magazine',
      'cardboard',
      'clothes',
    ],
    totalItems: 1200,
    roachCount: 12,
    pileMaxLayers: 28,
    dustOpacity: 0.97,
    targetTimeSec: 2400,
  },
];

const SAVE_KEY = 'katazuke_fps_save_v2';

export function loadSave(): PersistentSave {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return { records: {}, skillPoints: 0, skills: { ...DEFAULT_SKILLS } };
    }
    const parsed = JSON.parse(raw) as Partial<PersistentSave>;
    return {
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      skillPoints: typeof parsed.skillPoints === 'number' ? parsed.skillPoints : 0,
      skills: {
        ...DEFAULT_SKILLS,
        ...(parsed.skills ?? {}),
      },
    };
  } catch {
    return { records: {}, skillPoints: 0, skills: { ...DEFAULT_SKILLS } };
  }
}

export function persistSave(save: PersistentSave): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function computeRank(
  accuracy: number,
  elapsedSec: number,
  targetTimeSec: number,
): 'S' | 'A' | 'B' {
  if (accuracy >= 94 && elapsedSec <= targetTimeSec * 1.15) return 'S';
  if (accuracy >= 82 && elapsedSec <= targetTimeSec * 1.6) return 'A';
  return 'B';
}

const RANK_ORDER: Record<'S' | 'A' | 'B', number> = { S: 3, A: 2, B: 1 };

export function mergeStageRecord(
  save: PersistentSave,
  stageId: string,
  elapsedSec: number,
  accuracy: number,
  maxCombo: number,
  rank: 'S' | 'A' | 'B',
): PersistentSave {
  const prev = save.records[stageId];
  const nextRec: StageRecord = prev
    ? {
        bestTimeSec: Math.min(prev.bestTimeSec, elapsedSec),
        bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
        bestRank: RANK_ORDER[rank] >= RANK_ORDER[prev.bestRank] ? rank : prev.bestRank,
        bestCombo: Math.max(prev.bestCombo, maxCombo),
        clears: prev.clears + 1,
      }
    : {
        bestTimeSec: elapsedSec,
        bestAccuracy: accuracy,
        bestRank: rank,
        bestCombo: maxCombo,
        clears: 1,
      };
  const updated: PersistentSave = {
    ...save,
    records: {
      ...save.records,
      [stageId]: nextRec,
    },
  };
  persistSave(updated);
  return updated;
}
