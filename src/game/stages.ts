import type {
  ActiveSkillId,
  ActiveSkillLevelSpec,
  CategoryMeta,
  PersistentSave,
  SkillDefinition,
  SkillLevels,
  StageConfig,
  StageRecord,
  TrashCategory,
  TrashDefinition,
  TrashKind,
  ValuableDefinition,
  ValuableKind,
} from './types';

export const BAG_VOLUME_CAPACITY = 260;

export const DEFAULT_SKILLS: SkillLevels = {
  colorSense: 0,
  magnet: 0,
  autoSort: 0,
  speed: 0,
  reach: 0,
  capacity: 0,
  spBonus: 0,
};

export const ACTIVE_SKILL_ORDER: ActiveSkillId[] = ['colorSense', 'magnet', 'autoSort'];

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

export const VALUABLE_DEFINITIONS: Record<ValuableKind, ValuableDefinition> = {
  wallet: {
    kind: 'wallet',
    nameJa: '汚れた革財布',
    shortJa: '財布',
    hintJa: '黒ずんだ二つ折り革財布（カードと小銭入り）',
    flavorJa: 'カビの匂いがするが、中に免許証とカードがぎっしり入っている。危なく捨てるところだった。',
    angryLineJa: '「俺の免許証とカードが入った財布を捨てただと！？ふざけるな！」',
    sizeLabelJa: '小',
  },
  photo: {
    kind: 'photo',
    nameJa: '思い出の写真立て',
    shortJa: '思い出の写真',
    hintJa: '埃をかぶった色あせた家族の写真フレーム',
    flavorJa: 'ホコリを拭うと、笑っている家族の顔が見えた。これは部屋主が必死に探していたやつだ。',
    angryLineJa: '「二度と撮れない大事な思い出の写真をゴミ扱いするなんて…信じられない！」',
    sizeLabelJa: '小',
  },
  album: {
    kind: 'album',
    nameJa: '埃まみれのアルバム',
    shortJa: 'アルバム',
    hintJa: 'シミのついた分厚い布張りアルバム（雑誌と間違い注意）',
    flavorJa: '見た目は古雑誌そっくりだが、ページをめくると子どもの頃の写真がびっしり貼ってある。',
    angryLineJa: '「子どもの頃からのアルバムを古紙と一緒に捨てたのか！？返してくれ！」',
    sizeLabelJa: '中',
  },
  keys: {
    kind: 'keys',
    nameJa: '合鍵のキーホルダー',
    shortJa: '鍵',
    hintJa: '赤タグ付きの金属キー束（不燃ゴミと間違い注意）',
    flavorJa: '赤いタグが付いた合鍵の束。不燃ゴミに紛れていたら絶対に見落とすところだった。',
    angryLineJa: '「実家と自転車の合鍵を捨ててどうしてくれるんだ！！弁償しろ！」',
    sizeLabelJa: '小',
  },
  plushie: {
    kind: 'plushie',
    nameJa: '大事なぬいぐるみ（汚れ）',
    shortJa: 'ぬいぐるみ',
    hintJa: '泥汚れとホコリでゴミに見える茶色いクマのぬいぐるみ',
    flavorJa: 'かなり黒ずんでいるけれど、首のリボンは丁寧に結び直されている。大事にしていたんだな。',
    angryLineJa: '「汚れてても一番大事にしてたぬいぐるみだったのに…ひどすぎる！！」',
    sizeLabelJa: '中',
  },
};

export const ALL_VALUABLE_KINDS: ValuableKind[] = ['wallet', 'photo', 'album', 'keys', 'plushie'];

export const ACTIVE_SKILL_SPECS: Record<ActiveSkillId, ActiveSkillLevelSpec[]> = {
  colorSense: [
    { powerLabel: '未解放', durationSec: 0, cooldownSec: 0, upgradeNoteJa: 'Lv1解放：ゴミに種別サークル表示（10秒 / CT18秒）' },
    { powerLabel: '種別サークル', durationSec: 10, cooldownSec: 18, upgradeNoteJa: 'Lv2視認強化：ゴミ山の奥まで透視サークル表示' },
    { powerLabel: '透視サークル', durationSec: 10, cooldownSec: 18, upgradeNoteJa: 'Lv3時間延長：発動時間 10秒 → 17秒' },
    { powerLabel: '透視サークル', durationSec: 17, cooldownSec: 18, upgradeNoteJa: 'Lv4チャージ短縮：CT 18秒 → 10秒' },
    { powerLabel: '透視サークル', durationSec: 17, cooldownSec: 10, upgradeNoteJa: '最大レベル' },
  ],
  magnet: [
    { powerLabel: '未解放', durationSec: 0, cooldownSec: 0, upgradeNoteJa: 'Lv1解放：周囲1.4mの同種ゴミを同時2個・低速吸着（7秒 / CT18秒）' },
    { powerLabel: '同時2個 · 低速 · 1.4m', durationSec: 7, cooldownSec: 18, upgradeNoteJa: 'Lv2強化：同時2→4個 / 吸着速度アップ / 範囲1.6m / 8秒 / CT16秒' },
    { powerLabel: '同時4個 · 中速 · 1.6m', durationSec: 8, cooldownSec: 16, upgradeNoteJa: 'Lv3強化：同時4→6個 / 吸着速度アップ / 範囲1.8m / 10秒 / CT14秒' },
    { powerLabel: '同時6個 · 高速 · 1.8m', durationSec: 10, cooldownSec: 14, upgradeNoteJa: 'Lv4極強化：最速吸着 / 範囲2.0m / 12秒 / CT11秒' },
    { powerLabel: '同時6個 · 最速 · 2.0m', durationSec: 12, cooldownSec: 11, upgradeNoteJa: '最大レベル' },
  ],
  autoSort: [
    { powerLabel: '未解放', durationSec: 0, cooldownSec: 0, upgradeNoteJa: 'Lv1解放：どのゴミ箱に捨てても自動仕分け（8秒 / CT24秒）' },
    { powerLabel: '自動仕分け 8秒', durationSec: 8, cooldownSec: 24, upgradeNoteJa: 'Lv2時間延長：発動時間 8秒 → 13秒' },
    { powerLabel: '自動仕分け 13秒', durationSec: 13, cooldownSec: 24, upgradeNoteJa: 'Lv3時間延長：発動時間 13秒 → 19秒' },
    { powerLabel: '自動仕分け 19秒', durationSec: 19, cooldownSec: 24, upgradeNoteJa: 'Lv4極時間＆短縮：発動時間 26秒 / CT 15秒' },
    { powerLabel: '自動仕分け 26秒', durationSec: 26, cooldownSec: 15, upgradeNoteJa: '最大レベル' },
  ],
};

export const SKILL_DEFINITIONS: SkillDefinition[] = [
  {
    id: 'colorSense',
    isActive: true,
    hotkeyLabel: '1',
    nameJa: '仕分けアイ（発動スキル）',
    descJa: '【1キー発動】部屋のゴミに分別カラーの種別サークルを表示。Lv2でゴミ山の奥まで透視、Lv3で時間延長、Lv4でCT短縮。',
    maxLevel: 4,
    costs: [2, 5, 7, 10],
    levelLabels: [
      '未解放',
      '種別サークル · 10秒 / CT18秒',
      '透視サークル · 10秒 / CT18秒',
      '透視サークル · 17秒 / CT18秒',
      '透視サークル · 17秒 / CT10秒',
    ],
    activeSpecs: ACTIVE_SKILL_SPECS.colorSense,
  },
  {
    id: 'magnet',
    isActive: true,
    hotkeyLabel: '2',
    nameJa: 'すいとり吸引（発動スキル）',
    descJa: '【2キー発動】ホールド中＞スタック手前＞最寄りゴミと同種別のゴミを周囲（最大2m）から足元へ吸着。レベルで同時吸着数(2→4→6)と吸着速度がアップ！',
    maxLevel: 4,
    costs: [3, 6, 8, 11],
    levelLabels: [
      '未解放',
      '同時2個 · 低速 · 1.4m · 7秒 / CT18秒',
      '同時4個 · 中速 · 1.6m · 8秒 / CT16秒',
      '同時6個 · 高速 · 1.8m · 10秒 / CT14秒',
      '同時6個 · 最速 · 2.0m · 12秒 / CT11秒',
    ],
    activeSpecs: ACTIVE_SKILL_SPECS.magnet,
  },
  {
    id: 'autoSort',
    isActive: true,
    hotkeyLabel: '3',
    nameJa: '自動仕分け（発動スキル）',
    descJa: '【3キー発動】発動中はどのゴミ箱に投げ込んでも正しい分別先へ自動振り分け！（※探し物は対象外なので注意）',
    maxLevel: 4,
    costs: [4, 7, 9, 12],
    levelLabels: [
      '未解放',
      '自動仕分け · 8秒 / CT24秒',
      '自動仕分け · 13秒 / CT24秒',
      '自動仕分け · 19秒 / CT24秒',
      '自動仕分け · 26秒 / CT15秒',
    ],
    activeSpecs: ACTIVE_SKILL_SPECS.autoSort,
  },
  {
    id: 'speed',
    isActive: false,
    nameJa: '俊足ブーツ（パッシブ・常時発動）',
    descJa: '歩行速度が常時アップします。ゴミ山と廊下の往復がグッと快適になります。',
    maxLevel: 4,
    costs: [2, 4, 6, 8],
    levelLabels: ['100%（初期）', '118%', '136%', '154%', '175%'],
  },
  {
    id: 'reach',
    isActive: false,
    nameJa: 'ロングリーチ（パッシブ・常時発動）',
    descJa: 'ゴミを掴む距離と開封・回収のリーチが常時伸びます。押し入れやロフトの奥にも手が届きます。',
    maxLevel: 4,
    costs: [2, 4, 6, 8],
    levelLabels: ['2.5m（初期）', '3.1m', '3.7m', '4.3m', '5.0m'],
  },
  {
    id: 'capacity',
    isActive: false,
    nameJa: '両手拡張（パッシブ・所持数アップ）',
    descJa: '一度にスタックして持てるゴミの個数を常時増やします。左クリック連打でまとめて回収！',
    maxLevel: 3,
    costs: [2, 4, 6],
    levelLabels: ['2個（初期）', '3個', '4個', '5個'],
  },
  {
    id: 'spBonus',
    isActive: false,
    nameJa: '圧縮パッキング（パッシブ・SPボーナス）',
    descJa: 'ゴミ袋が満タンになった時の獲得スキルポイントが常時 +1 増えます（2 SP/袋）。',
    maxLevel: 1,
    costs: [8],
    levelLabels: ['1 SP/袋', '2 SP/袋'],
  },
];

export function hasAnyUnlockableSkill(skills: SkillLevels, skillPoints: number): boolean {
  for (const sk of SKILL_DEFINITIONS) {
    const lv = skills[sk.id] ?? 0;
    if (lv < sk.maxLevel && skillPoints >= sk.costs[lv]) {
      return true;
    }
  }
  return false;
}

export function getCarryCapacity(skills: SkillLevels): number {
  return 2 + skills.capacity;
}

export function getMoveSpeed(skills: SkillLevels): number {
  const mults = [1.0, 1.18, 1.36, 1.54, 1.75];
  return 2.85 * (mults[skills.speed] ?? 1.0);
}

export function getInteractReach(skills: SkillLevels): number {
  const reaches = [2.48, 3.1, 3.7, 4.3, 5.0];
  return reaches[skills.reach] ?? 2.48;
}

export function getColorSenseActiveTier(skills: SkillLevels, colorActive: boolean): 0 | 1 | 2 {
  if (!colorActive || skills.colorSense <= 0) return 0;
  return skills.colorSense >= 2 ? 2 : 1;
}

export function getMagnetPullSpeed(skills: SkillLevels): number {
  const speeds = [0, 1.1, 1.9, 2.8, 4.0];
  return speeds[skills.magnet] ?? 1.1;
}

export function getMagnetMaxPullCount(skills: SkillLevels): number {
  const counts = [0, 2, 4, 6, 6];
  return counts[skills.magnet] ?? 2;
}

export function getMagnetPullRadius(skills: SkillLevels): number {
  const radii = [0, 1.4, 1.6, 1.8, 2.0];
  return radii[skills.magnet] ?? 1.4;
}

export const TRASH_DEFINITIONS: Record<TrashKind, TrashDefinition> = {
  // === 可燃 (burnable) ===
  cup_noodle: {
    kind: 'cup_noodle',
    nameJa: '食べ残しの紙カップ麺',
    strictCategory: 'burnable',
    coarseCategory: 'burnable',
    reasonJa: '汚れた紙容器・割り箸は可燃ゴミ',
    flavorJa: '底に乾ききったスープの塊がこびりついている。何ヶ月前の夜食だろう…。',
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
    flavorJa: '揚げ物の油がじっとり染み込んだ紙袋。レシートと割り箸がそのまま突っ込まれている。',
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
    flavorJa: '丸めて投げ捨てたティッシュの塊。鼻をかんだだけだと信じたい。',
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
    flavorJa: '内側に茶渋の年輪ができているマグカップ。飲み口が鋭く欠けていて危ない。',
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
    flavorJa: '真っ二つになる寸前の瀬戸物の皿。ソースの跡が化石みたいに固まっている。',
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
    flavorJa: 'テフロンが完全に剥がれ、真っ黒に焦げ付いている。自炊を諦めた記念碑だ。',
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
    flavorJa: '朝の7時12分で針が止まっている。叩き止めた拍子にベルが歪んだらしい。',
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
    flavorJa: '振ってもカラカラと軽い音しかしない。一応ガスは抜けきっているようだ。',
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
    flavorJa: 'ラベルが色あせた緑茶のボトル。微妙に飲み残しが入っていた跡がある。',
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
    flavorJa: '妙にかさばる2リットル容器。潰さずに放り投げていたせいで山が膨らんだのか。',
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
    flavorJa: '半額シールが貼られた唐揚げ弁当の空容器。仕切りの隅にマヨネーズの名残がある。',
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
    flavorJa: 'ポンプを押してもスカッと空気しか出ない。水で薄めて最後まで粘った形跡がある。',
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
    flavorJa: 'うすしお味のアルミ蒸着袋。指先が少しベタつくが、中身は粉すら残っていない。',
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
    flavorJa: 'ずっしり重い栄養ドリンクと酒の空き瓶。床に転がっていて踏むと危ないやつだ。',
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
    flavorJa: '苺ジャムの空き瓶。金属のフタが硬く締まったまま放置されていたらしい。',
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
    flavorJa: '缶コーヒーとチューハイの潰れた空き缶。甘い匂いが虫を呼び寄せていた原因だ。',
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
    flavorJa: 'オイル漬けツナ缶の空き容器。ギザギザのフチで指を切らないよう気をつけないと。',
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
    flavorJa: 'リモコンから抜いたまま転がっていた単3電池。少し白い粉が吹き始めている。',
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
    flavorJa: '何の機器に使っていたのか謎な角型バッテリー。端子がうっすら錆びている。',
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
    flavorJa: '数年前の合併号。湿気を吸ってページが波打っている。連載はもう完結していそうだ。',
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
    flavorJa: '日焼けして茶色くなった新聞とスーパーの特売チラシ。紐もほどけかけている。',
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
    flavorJa: '通販のロゴ入り段ボール。ゴキブリが一番好む温床なので、さっさと外へ出したい。',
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
    flavorJa: 'チーズと油のシミがくっきり残るLサイズの箱。一人暮らしでこれを平らげたのか…。',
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
    flavorJa: '首元がヨレヨレになった部屋着のTシャツ。洗濯カゴに辿り着けなかったらしい。',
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
    flavorJa: '膝に穴が開いたまま丸まっているジーンズ。ポケットは空っぽだ。',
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
    subtitleJa: '薄暗い1R。ドアの張り紙で部屋主の探し物を確認し、誤って捨てないよう「可燃 / 不燃」へ仕分けよう。',
    difficultyJa: '初級',
    layoutId: 'studio_1r',
    layoutLabelJa: '1R',
    weather: 'dim_day',
    weatherLabelJa: '薄曇り',
    activeCategories: ['burnable', 'nonburnable'],
    totalItems: 72,
    stuffedBagCount: 0,
    valuableCount: 1,
    roachCount: 4,
    pileMaxLayers: 11,
    dustOpacity: 0.78,
    targetTimeSec: 220,
  },
  {
    id: 'stage-2',
    code: '案件 02',
    titleJa: 'ロフト付き 1R（中級・5分別）',
    subtitleJa: 'どんより曇り空のロフト付き1R！暗い奥はライト(R)で照らし、ロフトの上までゴミと探し物を回収せよ。',
    difficultyJa: '中級',
    layoutId: 'loft_1r',
    layoutLabelJa: '1R＋ロフト',
    weather: 'overcast',
    weatherLabelJa: '曇天',
    activeCategories: ['burnable', 'nonburnable', 'pet_bottle', 'plastic', 'can'],
    totalItems: 132,
    stuffedBagCount: 3,
    valuableCount: 2,
    roachCount: 6,
    pileMaxLayers: 13,
    dustOpacity: 0.85,
    targetTimeSec: 360,
  },
  {
    id: 'stage-3',
    code: '案件 03',
    titleJa: 'バス・トイレ別 1K（上級・7分別）',
    subtitleJa: '冷たい雨が降る1K！薄暗い浴室・トイレ奥に積まれたパンパン袋を開封し、ビン・電池まで一掃せよ。',
    difficultyJa: '上級',
    layoutId: 'bath_toilet_1k',
    layoutLabelJa: '1K（バス・トイレ別）',
    weather: 'rain',
    weatherLabelJa: '雨天',
    activeCategories: [
      'burnable',
      'nonburnable',
      'pet_bottle',
      'plastic',
      'glass_bottle',
      'can',
      'battery',
    ],
    totalItems: 260,
    stuffedBagCount: 10,
    valuableCount: 2,
    roachCount: 9,
    pileMaxLayers: 16,
    dustOpacity: 0.92,
    targetTimeSec: 650,
  },
  {
    id: 'stage-4',
    code: '案件 04',
    titleJa: '築30年 魔窟フル間取り（極限・天井まで満杯）',
    subtitleJa: '本降りの雨で闇に沈んだ全室に最大1,200個＋パンパン袋20個！ライトと全スキルを駆使して挑め。',
    difficultyJa: '極限',
    layoutId: 'oshiire_mega',
    layoutLabelJa: '1DK（ロフト・押し入れ・バストイレ別）',
    weather: 'heavy_rain',
    weatherLabelJa: '豪雨',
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
    stuffedBagCount: 20,
    valuableCount: 3,
    roachCount: 14,
    pileMaxLayers: 28,
    dustOpacity: 0.97,
    targetTimeSec: 2600,
  },
];

const SAVE_KEY = 'katazuke_fps_save_v4';

export function loadSave(): PersistentSave {
  try {
    const raw =
      window.localStorage.getItem(SAVE_KEY) ||
      window.localStorage.getItem('katazuke_fps_save_v3') ||
      window.localStorage.getItem('katazuke_fps_save_v2');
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
