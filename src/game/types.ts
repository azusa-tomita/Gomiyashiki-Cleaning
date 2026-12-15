export type TrashCategory =
  | 'burnable'
  | 'nonburnable'
  | 'pet_bottle'
  | 'plastic'
  | 'glass_bottle'
  | 'can'
  | 'battery'
  | 'magazine'
  | 'cardboard'
  | 'clothes';

export type TrashKind =
  // 可燃 (burnable)
  | 'cup_noodle'
  | 'paper_bag'
  | 'tissue_wad'
  // 不燃 (nonburnable)
  | 'ceramic_mug'
  | 'porcelain_plate'
  | 'frying_pan'
  | 'broken_clock'
  | 'spray_can'
  // ペットボトル (pet_bottle)
  | 'pet_tea'
  | 'pet_water_2l'
  // プラスチック (plastic)
  | 'bento_tray'
  | 'shampoo_bottle'
  | 'snack_bag'
  // ビン (glass_bottle)
  | 'glass_bottle'
  | 'jam_jar'
  // カン (can)
  | 'aluminum_can'
  | 'food_tin'
  // 電池 (battery)
  | 'batteries'
  | 'box_battery'
  // 雑誌・本 (magazine)
  | 'manga_book'
  | 'newspaper'
  // 段ボール (cardboard)
  | 'cardboard_box'
  | 'pizza_box'
  // 衣服 (clothes)
  | 'folded_shirt'
  | 'old_jeans';

export interface CategoryMeta {
  id: TrashCategory;
  nameJa: string;
  shortJa: string;
  colorHex: string;
  colorNum: number;
  descJa: string;
}

export interface TrashDefinition {
  kind: TrashKind;
  nameJa: string;
  strictCategory: TrashCategory;
  coarseCategory: 'burnable' | 'nonburnable';
  reasonJa: string;
  radius: number;
  height: number;
  /** Volume units added to the 45L bag (capacity = 100). Larger trash swells the bag more. */
  volume: number;
  sizeLabelJa: '小' | '中' | '大';
}

export interface StageConfig {
  id: string;
  code: string;
  titleJa: string;
  subtitleJa: string;
  difficultyJa: string;
  activeCategories: TrashCategory[];
  totalItems: number;
  roachCount: number;
  pileMaxLayers: number;
  dustOpacity: number;
  targetTimeSec: number;
}

export type SkillId = 'capacity' | 'speed' | 'colorSense' | 'reach' | 'spBonus';

export interface SkillLevels {
  capacity: number;   // 0..3 -> 2, 3, 4, 5 stack carry slots
  speed: number;      // 0..3 -> 1.0x, 1.25x, 1.5x, 1.8x walk speed
  colorSense: number; // 0..2 -> 0: off, 1: target tint/badge, 2: room aura + target tint
  reach: number;      // 0..2 -> 2.45m, 3.25m, 4.2m pickup/drop reach
  spBonus: number;    // 0..1 -> +1 extra SP whenever a bag fills up
}

export interface SkillDefinition {
  id: SkillId;
  nameJa: string;
  descJa: string;
  maxLevel: number;
  costs: number[];
  levelLabels: string[];
}

export type GamePhase = 'title' | 'playing' | 'cleared';

export interface HeldItemHud {
  id: number;
  kind: TrashKind;
  nameJa: string;
  effectiveCategory: TrashCategory;
  sizeLabelJa: '小' | '中' | '大';
  volume: number;
}

export interface LookTargetHud {
  kind: 'trash' | 'bin' | 'gokijet' | 'cockroach' | 'door';
  nameJa: string;
  category?: TrashCategory;
  sizeLabelJa?: '小' | '中' | '大';
  bagFillPct?: number;
  actionHintJa: string;
}

export interface FeedbackToast {
  id: number;
  type: 'correct' | 'wrong' | 'bag_full' | 'info';
  message: string;
  subMessage?: string;
}

export interface GameHudState {
  phase: GamePhase;
  stageId: string;
  isPointerLocked: boolean;
  doorOpen: boolean;
  totalItems: number;
  clearedItems: number;
  remainingItems: number;
  roachesTotal: number;
  roachesRemaining: number;
  headlampOn: boolean;
  holdingTrash: HeldItemHud | null;
  holdingGokijet: boolean;
  isSpraying: boolean;
  totalBagsSealed: number;
  binFillMap: Partial<Record<TrashCategory, number>>;
  binSealedMap: Partial<Record<TrashCategory, number>>;
  heldItems: HeldItemHud[];
  activeHandIndex: number;
  carryCapacity: number;
  lookTarget: LookTargetHud | null;
  skillPoints: number;
  skills: SkillLevels;
  combo: number;
  maxCombo: number;
  correctCount: number;
  mistakeCount: number;
  elapsedSec: number;
  feedback: FeedbackToast | null;
  webglError: string | null;
}

export interface StageRecord {
  bestTimeSec: number;
  bestAccuracy: number;
  bestRank: 'S' | 'A' | 'B';
  bestCombo: number;
  clears: number;
}

export interface PersistentSave {
  records: Record<string, StageRecord>;
  skillPoints: number;
  skills: SkillLevels;
}
