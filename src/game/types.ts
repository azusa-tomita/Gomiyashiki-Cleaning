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

export type ValuableKind =
  | 'wallet'
  | 'photo'
  | 'album'
  | 'keys'
  | 'plushie';

export interface ValuableDefinition {
  kind: ValuableKind;
  nameJa: string;
  shortJa: string;
  hintJa: string;
  flavorJa: string;
  angryLineJa: string;
  sizeLabelJa: '小' | '中';
}

export type ApartmentLayoutId =
  | 'studio_1r'
  | 'loft_1r'
  | 'bath_toilet_1k'
  | 'oshiire_mega';

export type WeatherMode = 'dim_day' | 'overcast' | 'rain' | 'heavy_rain';

export type StainKind =
  | 'dust_spill'
  | 'pink_mold'
  | 'oil_grease'
  | 'nicotine_tar'
  | 'water_scale'
  | 'urine_stone'
  | 'black_mold'
  | 'rust';

export type CleaningToolId =
  | 'neutral_mop'
  | 'alkaline_spray'
  | 'acid_brush'
  | 'chlorine_spray'
  | 'rust_scraper';

export type ChemicalResidue = 'none' | 'acid' | 'chlorine';

export interface CleaningToolDefinition {
  id: CleaningToolId;
  hotkey: string;
  nameJa: string;
  shortJa: string;
  chemicalClassJa: string;
  descJa: string;
  targetSummaryJa: string;
  colorHex: string;
  colorNum: number;
  actionVerbJa: string;
}

export interface StainDefinition {
  kind: StainKind;
  nameJa: string;
  shortJa: string;
  properTool: CleaningToolId;
  descJa: string;
  hintJa: string;
  colorHex: string;
  colorNum: number;
  defaultRadius: number;
}

export interface StainPlacementSpec {
  kind: StainKind;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  radius?: number;
}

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
  flavorJa: string;
  radius: number;
  height: number;
  /** Volume units added to the 45L bag. Larger trash swells the bag more. */
  volume: number;
  sizeLabelJa: '小' | '中' | '大';
}

export interface StageConfig {
  id: string;
  code: string;
  titleJa: string;
  subtitleJa: string;
  difficultyJa: string;
  layoutId: ApartmentLayoutId;
  layoutLabelJa: string;
  weather: WeatherMode;
  weatherLabelJa: string;
  activeCategories: TrashCategory[];
  totalItems: number;
  stuffedBagCount: number;
  valuableCount: number;
  roachCount: number;
  pileMaxLayers: number;
  dustOpacity: number;
  targetTimeSec: number;
  stains: StainPlacementSpec[];
}

export type ActiveSkillId = 'colorSense' | 'magnet' | 'autoSort';
export type SkillId =
  | 'colorSense'
  | 'magnet'
  | 'autoSort'
  | 'speed'
  | 'reach'
  | 'capacity'
  | 'spBonus';

export interface SkillLevels {
  colorSense: number; // 0..4 -> active sorting vision (rings -> x-ray rings -> duration -> cooldown)
  magnet: number;     // 0..4 -> active same-category suction to player's feet
  autoSort: number;   // 0..4 -> active auto-sorting regardless of which bin trash is put into
  speed: number;      // 0..4 -> PASSIVE move speed boost (always active)
  reach: number;      // 0..4 -> PASSIVE long interact reach (always active)
  capacity: number;   // 0..3 -> PASSIVE stack carry slots (2, 3, 4, 5)
  spBonus: number;    // 0..1 -> PASSIVE +1 extra SP whenever a bag fills up
}

export interface ActiveSkillLevelSpec {
  powerLabel: string;
  durationSec: number;
  cooldownSec: number;
  upgradeNoteJa: string;
}

export interface SkillDefinition {
  id: SkillId;
  isActive: boolean;
  hotkeyLabel?: string;
  nameJa: string;
  descJa: string;
  maxLevel: number;
  costs: number[];
  levelLabels: string[];
  activeSpecs?: ActiveSkillLevelSpec[];
}

export interface ActiveSkillRuntimeHud {
  id: ActiveSkillId;
  hotkey: string;
  nameJa: string;
  level: number;
  isActive: boolean;
  activeRemainingSec: number;
  activeDurationSec: number;
  cooldownRemainingSec: number;
  cooldownDurationSec: number;
  targetCategoryLabel?: string;
}

export type GamePhase = 'title' | 'playing' | 'cleared' | 'gameover';

export interface HeldItemHud {
  id: number;
  isValuable?: boolean;
  valuableKind?: ValuableKind;
  kind?: TrashKind;
  nameJa: string;
  effectiveCategory?: TrashCategory;
  sizeLabelJa: '小' | '中' | '大';
  volume: number;
}

export interface ValuableStatusHud {
  kind: ValuableKind;
  nameJa: string;
  shortJa: string;
  recovered: boolean;
}

export interface LookTargetHud {
  kind:
    | 'trash'
    | 'bin'
    | 'gokijet'
    | 'cockroach'
    | 'door'
    | 'stuffed_bag'
    | 'valuable'
    | 'keepsake_box'
    | 'interior_door'
    | 'cleaning_toolkit'
    | 'cleaning_dock'
    | 'stain';
  nameJa: string;
  category?: TrashCategory;
  sizeLabelJa?: '小' | '中' | '大';
  bagFillPct?: number;
  stainKind?: StainKind;
  stainProgressPct?: number;
  stainBlocked?: boolean;
  stainRecommendedTool?: CleaningToolId;
  stainResidue?: ChemicalResidue;
  actionHintJa: string;
}

export interface FeedbackToast {
  id: number;
  type: 'correct' | 'wrong' | 'bag_full' | 'info' | 'valuable';
  message: string;
  subMessage?: string;
}

export interface SortPopupHud {
  id: number;
  kind: 'success' | 'miss';
}

export interface HoldThoughtHud {
  itemNameJa: string;
  flavorJa: string;
  categoryLabelJa: string;
  categoryColorHex?: string;
  isValuable: boolean;
}

export interface GameHudState {
  phase: GamePhase;
  stageId: string;
  isPointerLocked: boolean;
  doorOpen: boolean;
  totalItems: number;
  clearedItems: number;
  remainingItems: number;
  stuffedBagsTotal: number;
  stuffedBagsRemaining: number;
  bagOpenProgress: number; // 0..1 while holding LMB on a stuffed bag
  bagOpenLabelJa: string | null;
  valuables: ValuableStatusHud[];
  valuablesRecovered: number;
  valuablesTotal: number;
  gameOverReasonJa: string | null;
  gameOverItemNameJa: string | null;
  roachesTotal: number;
  roachesRemaining: number;
  headlampOn: boolean;
  holdingTrash: HeldItemHud | null;
  holdingGokijet: boolean;
  isSpraying: boolean;
  cleaningMode: boolean;
  activeCleaningTool: CleaningToolId;
  isCleaningAction: boolean;
  stainsTotal: number;
  stainsCleaned: number;
  stainsRemaining: number;
  totalBagsSealed: number;
  binFillMap: Partial<Record<TrashCategory, number>>;
  binSealedMap: Partial<Record<TrashCategory, number>>;
  heldItems: HeldItemHud[];
  activeHandIndex: number;
  carryCapacity: number;
  lastStackedCategory: TrashCategory | null;
  activeSkills: ActiveSkillRuntimeHud[];
  hasUnlockableSkill: boolean;
  lookTarget: LookTargetHud | null;
  skillPoints: number;
  skills: SkillLevels;
  combo: number;
  maxCombo: number;
  correctCount: number;
  mistakeCount: number;
  elapsedSec: number;
  feedback: FeedbackToast | null;
  sortPopup: SortPopupHud | null;
  holdThought: HoldThoughtHud | null;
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
