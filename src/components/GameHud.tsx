import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Brush,
  Bug,
  DoorOpen,
  Droplets,
  Eye,
  Flashlight,
  FolderOpen,
  Magnet,
  Menu,
  PackageSearch,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  SprayCan,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  CATEGORY_META,
  CLEANING_TOOL_ORDER,
  CLEANING_TOOLS,
  computeRank,
  SKILL_DEFINITIONS,
  STAGES,
} from '../game/stages';
import type {
  ActiveSkillId,
  ActiveSkillRuntimeHud,
  CleaningToolId,
  GameHudState,
  SkillId,
  StageRecord,
  TrashCategory,
} from '../game/types';

interface GameHudProps {
  hud: GameHudState;
  records: Record<string, StageRecord>;
  muted: boolean;
  stageMenuOpen: boolean;
  skillMenuOpen: boolean;
  clearPanelHidden: boolean;
  onToggleMute: () => void;
  onToggleHeadlamp: () => void;
  onOpenStageMenu: (open: boolean) => void;
  onOpenSkillMenu: (open: boolean) => void;
  onToggleClearPanel: () => void;
  onStartGame: () => void;
  onSelectStage: (stageId: string, startImmediately: boolean) => void;
  onRestart: () => void;
  onUnlockSkill: (skillId: SkillId) => void;
  onActivateSkill: (skillId: ActiveSkillId) => void;
  onSelectCleaningTool: (toolId: CleaningToolId) => void;
  onExitCleaningMode: () => void;
  onResetSkills: () => void;
  onResumePointerLock: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function renderSkillGlyph(id: ActiveSkillId, className: string) {
  switch (id) {
    case 'colorSense':
      return <Eye className={className} />;
    case 'magnet':
      return <Magnet className={className} />;
    case 'autoSort':
      return <ArrowRightLeft className={className} />;
  }
}

function renderCleaningToolGlyph(id: CleaningToolId, className: string) {
  switch (id) {
    case 'neutral_mop':
      return <Droplets className={className} />;
    case 'alkaline_spray':
      return <SprayCan className={className} />;
    case 'acid_brush':
      return <Brush className={className} />;
    case 'chlorine_spray':
      return <ShieldAlert className={className} />;
    case 'rust_scraper':
      return <Wrench className={className} />;
  }
}

type SkillPhase = 'idle' | 'active' | 'cooldown';

function ActiveSkillIconButton({
  skill,
  onClick,
}: {
  skill: ActiveSkillRuntimeHud;
  onClick: () => void;
}) {
  const unlocked = skill.level > 0;
  const phase: SkillPhase = skill.isActive
    ? 'active'
    : skill.cooldownRemainingSec > 0
      ? 'cooldown'
      : 'idle';

  const prevPhaseRef = useRef<SkillPhase>(phase);
  const [flashKind, setFlashKind] = useState<'none' | 'end' | 'ready'>('none');
  const [flashKey, setFlashKey] = useState(0);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (prev === 'active' && phase === 'cooldown') {
      setFlashKind('end');
      setFlashKey((k) => k + 1);
      const t = window.setTimeout(() => setFlashKind('none'), 360);
      return () => window.clearTimeout(t);
    }
    if (prev === 'cooldown' && phase === 'idle') {
      setFlashKind('ready');
      setFlashKey((k) => k + 1);
      const t = window.setTimeout(() => setFlashKind('none'), 380);
      return () => window.clearTimeout(t);
    }
  }, [phase]);

  // 0 -> 1 full clockwise revolution over exact duration or cooldown
  const activeProgress =
    phase === 'active' && skill.activeDurationSec > 0
      ? Math.min(1, Math.max(0, 1 - skill.activeRemainingSec / skill.activeDurationSec))
      : 0;
  const cooldownProgress =
    phase === 'cooldown' && skill.cooldownDurationSec > 0
      ? Math.min(1, Math.max(0, 1 - skill.cooldownRemainingSec / skill.cooldownDurationSec))
      : 0;

  const sweepDeg =
    phase === 'active'
      ? activeProgress * 360
      : phase === 'cooldown'
        ? cooldownProgress * 360
        : 0;

  // SVG circle circumference (r = 21 => C ≈ 131.95)
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    phase === 'active'
      ? circumference * (1 - activeProgress)
      : phase === 'cooldown'
        ? circumference * (1 - cooldownProgress)
        : circumference;

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${skill.nameJa} [${skill.hotkey}]${unlocked ? ` Lv.${skill.level}` : '（未解放 · Tabで解放）'}`}
      aria-label={`${skill.nameJa} ホットキー${skill.hotkey}`}
      className={`relative flex h-14 w-14 items-center justify-center rounded-xl border transition-colors cursor-pointer select-none ${
        !unlocked
          ? 'border-white/10 bg-[#171614]/65 text-stone-600 hover:border-white/20'
          : phase === 'active'
            ? 'border-emerald-400/80 bg-[#112018]/92 text-emerald-200 shadow-lg'
            : phase === 'cooldown'
              ? 'border-red-500/55 bg-[#211313]/88 text-stone-400 shadow-lg'
              : 'border-white/18 bg-[#171614]/88 text-stone-100 hover:border-amber-300/75 hover:text-white shadow-lg'
      }`}
    >
      {/* Skill Icon */}
      {renderSkillGlyph(skill.id, 'h-6 w-6 relative z-10')}

      {/* Hotkey number (1-9) */}
      <span
        className={`font-mono-num absolute top-1 left-1.5 z-20 text-[10px] font-black leading-none ${
          !unlocked
            ? 'text-stone-600'
            : phase === 'active'
              ? 'text-emerald-300'
              : phase === 'cooldown'
                ? 'text-red-300'
                : 'text-amber-300'
        }`}
      >
        {skill.hotkey}
      </span>

      {/* Circular Clock-Style Radial Gauge Overlay (Green = Active, Red = Cooldown) */}
      {(phase === 'active' || phase === 'cooldown') && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center"
        >
          {/* Clock Pie Fill */}
          <div
            className="h-11 w-11 rounded-full"
            style={{
              background:
                phase === 'active'
                  ? `conic-gradient(from 0deg, rgba(34, 197, 94, 0.44) ${sweepDeg}deg, rgba(34, 197, 94, 0.08) ${sweepDeg}deg)`
                  : `conic-gradient(from 0deg, rgba(239, 68, 68, 0.5) ${sweepDeg}deg, rgba(239, 68, 68, 0.09) ${sweepDeg}deg)`,
            }}
          />
          {/* Crisp Outer Clock Ring & Sweep Hand */}
          <svg
            viewBox="0 0 48 48"
            className="absolute h-12 w-12 -rotate-90"
          >
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke={phase === 'active' ? 'rgba(74, 222, 128, 0.22)' : 'rgba(248, 113, 113, 0.22)'}
              strokeWidth="2.5"
            />
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke={phase === 'active' ? '#4ade80' : '#f87171'}
              strokeWidth="2.75"
              strokeLinecap="butt"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
        </div>
      )}

      {/* Brief Transition Flash Burst (Active End & Cooldown Complete) */}
      {flashKind !== 'none' && (
        <span
          key={flashKey}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-30 rounded-xl ${
            flashKind === 'end'
              ? 'animate-skill-flash-end bg-emerald-200/80 ring-2 ring-emerald-300'
              : 'animate-skill-flash-ready bg-amber-100/85 ring-2 ring-white'
          }`}
        />
      )}
    </button>
  );
}

export function GameHud({
  hud,
  records,
  muted,
  stageMenuOpen,
  skillMenuOpen,
  clearPanelHidden,
  onToggleMute,
  onToggleHeadlamp,
  onOpenStageMenu,
  onOpenSkillMenu,
  onToggleClearPanel,
  onStartGame,
  onSelectStage,
  onRestart,
  onUnlockSkill,
  onActivateSkill,
  onSelectCleaningTool,
  onExitCleaningMode,
  onResetSkills,
  onResumePointerLock,
}: GameHudProps) {
  const stage = STAGES.find((s) => s.id === hud.stageId) ?? STAGES[0];
  const stageIdx = STAGES.findIndex((s) => s.id === stage.id);
  const nextStage = stageIdx >= 0 && stageIdx + 1 < STAGES.length ? STAGES[stageIdx + 1] : null;

  const attempts = hud.correctCount + hud.mistakeCount;
  const accuracy = attempts > 0 ? Math.round((hud.correctCount / attempts) * 100) : 100;
  const clearRank = computeRank(accuracy, hud.elapsedSec, stage.targetTimeSec);

  const anyModalOpen = stageMenuOpen || skillMenuOpen;

  const activeToolDef = CLEANING_TOOLS[hud.activeCleaningTool];

  const frontStackedItem =
    hud.heldItems.length > 0
      ? hud.heldItems[Math.min(hud.activeHandIndex, hud.heldItems.length - 1)]
      : null;
  const colorSenseActive = hud.activeSkills.some((sk) => sk.id === 'colorSense' && sk.isActive);
  const headerDisplayItem: {
    nameJa: string;
    isValuable?: boolean;
    isGokijet?: boolean;
    cleaningToolId?: CleaningToolId;
    category?: TrashCategory;
  } | null = hud.cleaningMode
    ? {
        nameJa: `${activeToolDef.nameJa}（${activeToolDef.chemicalClassJa}）`,
        cleaningToolId: hud.activeCleaningTool,
      }
    : hud.holdingGokijet
      ? { nameJa: 'ゴキジェット PRO', isGokijet: true }
      : hud.holdingTrash
        ? {
            nameJa: hud.holdingTrash.nameJa,
            isValuable: hud.holdingTrash.isValuable,
            category: hud.holdingTrash.effectiveCategory,
          }
        : frontStackedItem
          ? {
              nameJa: frontStackedItem.nameJa,
              isValuable: frontStackedItem.isValuable,
              category: frontStackedItem.effectiveCategory,
            }
          : null;

  if (hud.webglError) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/95 p-6">
        <div className="max-w-md rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100">
          <h1 className="text-lg font-bold">3D表示を初期化できませんでした</h1>
          <p className="mt-2 text-sm text-stone-300">{hud.webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* === TOP-LEFT MENU BUTTON + COMPACT STAIN CLEANING PROGRESS === */}
      {hud.phase !== 'title' && hud.phase !== 'gameover' && (
        <div className="fixed top-4 left-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (skillMenuOpen) {
                onOpenSkillMenu(false);
                onResumePointerLock();
              } else {
                onOpenSkillMenu(true);
              }
            }}
            aria-label="メニュー・スキルを開く (Tab)"
            title={
              hud.hasUnlockableSkill
                ? '獲得可能なスキルがあります (Tab)'
                : 'メニュー・スキル (Tab)'
            }
            className={`pointer-events-auto relative flex h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border px-3 transition-colors cursor-pointer select-none shadow-lg ${
              skillMenuOpen
                ? 'border-amber-300/80 bg-[#261f0d]/92 text-amber-200'
                : 'border-white/15 bg-[#171614]/88 text-stone-200 hover:border-white/30 hover:bg-[#22201d]'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span className="font-mono-num text-xs font-black">Tab</span>
            {hud.hasUnlockableSkill && (
              <span
                aria-label="獲得可能スキルあり"
                className="pointer-events-none absolute -top-1 -right-1 h-3 w-3 rounded-full bg-orange-500 ring-2 ring-[#171614]"
              />
            )}
          </button>

          {hud.phase === 'playing' && !anyModalOpen && hud.stainsTotal > 0 && (
            <div
              title="壁・床の室内清掃の進捗"
              className={`pointer-events-none flex h-12 items-center gap-1.5 rounded-xl border px-3 shadow-lg select-none ${
                hud.stainsRemaining === 0
                  ? 'border-emerald-400/65 bg-[#102218]/90 text-emerald-200'
                  : hud.cleaningMode
                    ? 'border-teal-400/75 bg-[#0e2224]/92 text-teal-100'
                    : 'border-white/12 bg-[#171614]/84 text-stone-300'
              }`}
            >
              <Sparkles
                className={`h-4 w-4 shrink-0 ${
                  hud.stainsRemaining === 0
                    ? 'text-emerald-300'
                    : hud.cleaningMode
                      ? 'text-teal-300'
                      : 'text-stone-400'
                }`}
              />
              <span className="text-[11px] font-bold">汚れ</span>
              <span className="font-mono-num text-xs font-black text-white">
                {hud.stainsCleaned}/{hud.stainsTotal}
              </span>
            </div>
          )}
        </div>
      )}

      {/* === TOP-CENTER ACTIVE ITEM / CLEANING TOOL SLOT === */}
      {hud.phase === 'playing' && !anyModalOpen && headerDisplayItem && (
        <div
          aria-live="polite"
          className={`pointer-events-none fixed top-4 left-1/2 z-20 flex h-12 max-w-[calc(100vw-16rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-4 shadow-lg select-none ${
            headerDisplayItem.cleaningToolId
              ? 'border-teal-400/70 bg-[#0e2022]/92 text-teal-50'
              : headerDisplayItem.isValuable
                ? 'border-amber-400/70 bg-[#1e170b]/92 text-amber-100'
                : headerDisplayItem.isGokijet
                  ? 'border-sky-400/65 bg-[#101c28]/92 text-sky-100'
                  : 'border-white/15 bg-[#171614]/88 text-white'
          }`}
        >
          {headerDisplayItem.cleaningToolId ? (
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-xs"
              style={{
                backgroundColor: CLEANING_TOOLS[headerDisplayItem.cleaningToolId].colorHex,
              }}
            />
          ) : headerDisplayItem.isValuable ? (
            <PackageSearch className="h-4 w-4 shrink-0 text-amber-300" />
          ) : headerDisplayItem.isGokijet ? (
            <SprayCan className="h-4 w-4 shrink-0 text-sky-300" />
          ) : colorSenseActive && headerDisplayItem.category ? (
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-xs"
              style={{ backgroundColor: CATEGORY_META[headerDisplayItem.category].colorHex }}
            />
          ) : null}
          <span className="truncate text-sm font-bold tracking-tight">
            {headerDisplayItem.nameJa}
          </span>
        </div>
      )}

      {/* === TOP-RIGHT LIGHT TOGGLE BUTTON ONLY (No Top Menu Bar) === */}
      {hud.phase !== 'title' && hud.phase !== 'gameover' && (
        <button
          type="button"
          onClick={onToggleHeadlamp}
          aria-label="ヘッドランプ切替 (R)"
          title="ライト切替 (R)"
          className={`pointer-events-auto fixed top-4 right-4 z-20 flex h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border px-3 transition-colors cursor-pointer select-none shadow-lg ${
            hud.headlampOn
              ? 'border-amber-300/80 bg-[#261f0d]/92 hover:bg-[#312810]'
              : 'border-white/15 bg-[#171614]/88 hover:border-white/30 hover:bg-[#22201d]'
          }`}
        >
          <Flashlight
            className={`h-5 w-5 transition-colors ${
              hud.headlampOn ? 'text-amber-300' : 'text-stone-400'
            }`}
          />
          <span
            className={`font-mono-num text-xs font-black ${
              hud.headlampOn ? 'text-amber-200' : 'text-stone-300'
            }`}
          >
            R
          </span>
        </button>
      )}

      {/* === CENTER FIRST-PERSON CROSSHAIR & MINIMAL TARGET NAME === */}
      {hud.phase === 'playing' && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative flex flex-col items-center">
            {/* Success! / Miss! Sorting Popup */}
            {hud.sortPopup && (
              <div
                key={hud.sortPopup.id}
                className={`animate-sort-pop pointer-events-none absolute -top-16 whitespace-nowrap font-mono-num text-2xl font-black tracking-wide select-none ${
                  hud.sortPopup.kind === 'success'
                    ? 'text-emerald-300 drop-shadow-[0_2px_12px_rgba(16,185,129,0.75)]'
                    : 'text-red-400 drop-shadow-[0_2px_12px_rgba(239,68,68,0.8)]'
                }`}
              >
                {hud.sortPopup.kind === 'success' ? 'Success!' : 'Miss!'}
              </div>
            )}

            {/* Stuffed Bag Hold-to-Open Progress Gauge */}
            {hud.bagOpenProgress > 0 && (
              <div className="absolute -top-14 w-56 rounded-lg border border-sky-400/70 bg-[#121a24]/92 px-3 py-2 shadow-xl">
                <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
                  <span>{hud.bagOpenLabelJa ?? '開封中…'}</span>
                  <span className="font-mono-num">{Math.round(hud.bagOpenProgress * 100)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-stone-800">
                  <div
                    className="h-full bg-sky-400 transition-transform duration-75 origin-left"
                    style={{ transform: `scaleX(${Math.min(1, hud.bagOpenProgress)})` }}
                  />
                </div>
              </div>
            )}

            {/* Crisp minimal FPS reticle */}
            <div
              className={`h-2.5 w-2.5 rounded-full border-2 transition-transform duration-150 ${
                hud.isSpraying || hud.isCleaningAction
                  ? 'scale-150 border-teal-300 bg-teal-300/50'
                  : hud.lookTarget?.kind === 'cockroach'
                    ? 'scale-125 border-red-400 bg-red-400/40'
                    : hud.lookTarget?.kind === 'cleaning_toolkit' ||
                        hud.lookTarget?.kind === 'cleaning_dock'
                      ? 'scale-135 border-teal-300 bg-teal-300/45'
                      : hud.lookTarget?.kind === 'stain'
                        ? hud.lookTarget.stainBlocked
                          ? 'scale-125 border-red-400 bg-red-400/40'
                          : 'scale-135 border-teal-300 bg-teal-300/45'
                        : hud.lookTarget?.kind === 'stuffed_bag' || hud.lookTarget?.kind === 'gokijet'
                          ? 'scale-125 border-sky-400 bg-sky-400/40'
                          : hud.lookTarget?.kind === 'valuable' || hud.lookTarget?.kind === 'keepsake_box'
                            ? 'scale-150 border-amber-400 bg-amber-400/50'
                            : hud.lookTarget
                              ? 'scale-125 border-amber-300 bg-amber-300/40'
                              : 'border-white/85 bg-transparent'
              }`}
              style={
                hud.lookTarget?.category
                  ? {
                      borderColor: CATEGORY_META[hud.lookTarget.category].colorHex,
                      backgroundColor: `${CATEGORY_META[hud.lookTarget.category].colorHex}55`,
                    }
                  : hud.lookTarget?.stainRecommendedTool
                    ? {
                        borderColor: CLEANING_TOOLS[hud.lookTarget.stainRecommendedTool].colorHex,
                        backgroundColor: `${CLEANING_TOOLS[hud.lookTarget.stainRecommendedTool].colorHex}55`,
                      }
                    : undefined
              }
            />

            {/* Target Label: Strictly NAME ONLY for Trash; Informative Inspector for Stains & World Interactables */}
            {hud.lookTarget && hud.bagOpenProgress === 0 && (
              hud.lookTarget.kind === 'trash' ? (
                <div className="absolute top-5 whitespace-nowrap rounded-md bg-[#171614]/84 px-2.5 py-1 text-xs font-bold text-white shadow">
                  {hud.lookTarget.nameJa}
                </div>
              ) : hud.lookTarget.kind === 'stain' ? (
                <div
                  className={`absolute top-5 min-w-52 rounded-lg border px-3 py-2 text-center shadow-xl ${
                    hud.lookTarget.stainBlocked
                      ? 'border-red-400/70 bg-[#251212]/94'
                      : 'border-teal-400/60 bg-[#0f1d1f]/92'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                    <span>{hud.lookTarget.nameJa}</span>
                    {hud.lookTarget.stainRecommendedTool && (
                      <span
                        className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black text-stone-950"
                        style={{
                          backgroundColor:
                            CLEANING_TOOLS[hud.lookTarget.stainRecommendedTool].colorHex,
                        }}
                      >
                        {CLEANING_TOOLS[hud.lookTarget.stainRecommendedTool].hotkey}:
                        {CLEANING_TOOLS[hud.lookTarget.stainRecommendedTool].shortJa}
                      </span>
                    )}
                  </div>

                  {hud.lookTarget.stainBlocked ? (
                    <div className="mt-1 flex items-center justify-center gap-1 text-[11px] font-bold text-red-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>ゴミをどかしてから掃除しよう</span>
                    </div>
                  ) : (
                    <>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-xs bg-stone-800">
                          <div
                            className="h-full bg-teal-400 transition-transform duration-75 origin-left"
                            style={{
                              transform: `scaleX(${Math.min(1, (hud.lookTarget.stainProgressPct ?? 0) / 100)})`,
                            }}
                          />
                        </div>
                        <span className="font-mono-num text-[10px] font-black text-teal-200">
                          {hud.lookTarget.stainProgressPct ?? 0}%
                        </span>
                      </div>

                      {hud.lookTarget.stainResidue && hud.lookTarget.stainResidue !== 'none' && (
                        <div className="mt-1 text-[10px] font-bold text-amber-300">
                          {hud.lookTarget.stainResidue === 'acid'
                            ? '⚠ 酸性洗剤付着中（塩素系はまぜるな危険）'
                            : '⚠ 塩素系付着中（酸性洗剤はまぜるな危険）'}
                        </div>
                      )}

                      {!hud.cleaningMode && (
                        <div className="mt-1 text-[10px] text-stone-300">
                          廊下の清掃ツールキットで掃除可能
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div
                  className={`absolute top-5 whitespace-nowrap rounded-md border px-3 py-1.5 text-center shadow-lg ${
                    hud.lookTarget.kind === 'cleaning_toolkit' ||
                    hud.lookTarget.kind === 'cleaning_dock'
                      ? 'border-teal-400/70 bg-[#0e2123]/92'
                      : hud.lookTarget.kind === 'valuable' || hud.lookTarget.kind === 'keepsake_box'
                        ? 'border-amber-400/65 bg-[#1e170b]/92'
                        : hud.lookTarget.kind === 'stuffed_bag'
                          ? 'border-sky-400/55 bg-[#111924]/92'
                          : 'border-white/12 bg-[#171614]/88'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white">
                    {hud.lookTarget.category && (
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: CATEGORY_META[hud.lookTarget.category].colorHex }}
                      />
                    )}
                    {(hud.lookTarget.kind === 'door' || hud.lookTarget.kind === 'interior_door') && (
                      <DoorOpen className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    )}
                    {(hud.lookTarget.kind === 'cleaning_toolkit' ||
                      hud.lookTarget.kind === 'cleaning_dock') && (
                      <Sparkles className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                    )}
                    {hud.lookTarget.kind === 'gokijet' && (
                      <SprayCan className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                    )}
                    {hud.lookTarget.kind === 'cockroach' && (
                      <Bug className="h-3.5 w-3.5 text-red-400 shrink-0" />
                    )}
                    {hud.lookTarget.kind === 'stuffed_bag' && (
                      <ShoppingBag className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                    )}
                    {hud.lookTarget.kind === 'valuable' && (
                      <PackageSearch className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    )}
                    {hud.lookTarget.kind === 'keepsake_box' && (
                      <Archive className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    )}
                    <span>{hud.lookTarget.nameJa}</span>
                  </div>
                  {(hud.lookTarget.kind === 'cleaning_toolkit' ||
                    hud.lookTarget.kind === 'cleaning_dock') && (
                    <div className="mt-0.5 text-[10px] text-teal-200">
                      {hud.lookTarget.actionHintJa}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* === TITLE / WORK-ORDER BRIEFING OVERLAY === */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-5 sm:justify-start sm:pl-10">
          <div className="pointer-events-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/14 bg-[#171614]/96 p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-stone-400">
              <span>一人称3D ゴミ屋敷清掃シミュレーター</span>
              <button
                type="button"
                onClick={onToggleMute}
                className="flex items-center gap-1 text-stone-300 hover:text-white transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muted ? '消音中' : '効果音 ON'}</span>
              </button>
            </div>

            <h1 className="mt-2 text-2xl font-black tracking-tight text-white [text-wrap:balance] sm:text-3xl">
              かたづけ一番
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-300">
              玄関ドアの張り紙で部屋主の「探し物」を確認し、暗闇のゴミ屋敷へ突入。パンパンのゴミ袋を長押しで開封し、探し物は外の回収BOXへ、ゴミは分別して片付けよう。
            </p>

            {/* 4 Escalating Stages with Expanding Room Layouts */}
            <div className="mt-4 border-t border-white/10 pt-4">
              <div className="text-xs font-medium text-stone-400">
                依頼案件（間取り拡大・ゴミ袋・分別が段階的に増加）
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {STAGES.map((s) => {
                  const active = s.id === stage.id;
                  const rec = records[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectStage(s.id, false)}
                      className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-500/80 bg-amber-500/12 text-white'
                          : 'border-white/10 bg-stone-900/70 text-stone-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2 text-sm font-bold">
                          <span className="whitespace-nowrap">{s.code}</span>
                          <span aria-hidden="true" className="text-stone-500">·</span>
                          <span className="truncate">{s.titleJa}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-stone-400">
                          {s.layoutLabelJa} · 天気:{s.weatherLabelJa} · {s.activeCategories.length}分別 · ゴミ{s.totalItems.toLocaleString()}個
                          {s.stuffedBagCount > 0 ? ` · 袋${s.stuffedBagCount}個` : ''} · 汚れ{s.stains.length}箇所 · 探し物{s.valuableCount}個 · G{s.roachCount}匹
                          {rec && ` · 最高${rec.bestRank}`}
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-amber-400 whitespace-nowrap shrink-0">
                        {active ? '選択中' : '選ぶ'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Sorting Categories for Selected Stage */}
            <div className="mt-4 border-t border-white/10 pt-3.5">
              <div className="text-xs font-medium text-stone-400">
                この案件の分別ルール（入口の外に設置）
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-stone-200">
                {stage.activeCategories.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  return (
                    <span key={cat} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: meta.colorHex }}
                      />
                      <span className="font-bold">{meta.nameJa}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Controls Summary */}
            <div className="mt-4 border-t border-white/10 pt-3.5 text-xs leading-relaxed text-stone-300">
              <span className="font-bold text-white">操作方法：</span>
              WASD移動 · Spaceジャンプ · <span className="font-bold text-amber-300">Rライト</span> ·{' '}
              <span className="font-bold text-amber-300">左クリック：ホールド / 2回目でスタック（袋は長押し開封）</span> ·{' '}
              <span className="font-bold text-amber-300">右クリック：スローイング / 空手時はスタック取り出し / ゴキジェット噴射</span> ·{' '}
              <span className="font-bold text-teal-300">廊下の清掃ツールキット：室内清掃モード（1〜5/ホイールで洗剤切替・左長押しで掃除・Fで戻る）</span> ·{' '}
              <span className="font-bold text-sky-300">1〜3（清掃中はZ/X/C）：発動スキル</span> · Tab：メニュー
            </div>

            <button
              type="button"
              onClick={onStartGame}
              className="mt-5 w-full rounded-lg bg-amber-500 px-5 py-3 text-sm font-black text-stone-950 hover:bg-amber-400 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
            >
              清掃を開始する（{stage.code} · {stage.layoutLabelJa}）
            </button>
          </div>
        </div>
      )}

      {/* === PROTAGONIST IDLE-HOLD INNER THOUGHT (Flavor Text + Trash Category) === */}
      {hud.phase === 'playing' && hud.holdThought && !anyModalOpen && (
        <div className="animate-thought-in pointer-events-none fixed bottom-24 left-1/2 z-20 w-full max-w-md -translate-x-1/2 px-4">
          <div
            className={`rounded-xl border px-4 py-3 shadow-2xl ${
              hud.holdThought.isValuable
                ? 'border-amber-400/70 bg-[#1e160a]/94 text-amber-50'
                : 'border-white/16 bg-[#141413]/92 text-stone-100'
            }`}
          >
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-bold text-stone-300 truncate">{hud.holdThought.itemNameJa}</span>
              <span className="inline-flex items-center gap-1.5 font-black whitespace-nowrap shrink-0">
                {hud.holdThought.categoryColorHex && (
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: hud.holdThought.categoryColorHex }}
                  />
                )}
                <span className={hud.holdThought.isValuable ? 'text-amber-300' : 'text-white'}>
                  {hud.holdThought.categoryLabelJa}
                </span>
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
              「{hud.holdThought.flavorJa}」
            </p>
          </div>
        </div>
      )}

      {/* === FEEDBACK TOAST (Hidden when holdThought is shown so they never overlap) === */}
      {hud.phase === 'playing' && hud.feedback && !hud.holdThought && !anyModalOpen && (
        <div
          className={`pointer-events-none fixed left-1/2 z-20 -translate-x-1/2 px-4 ${
            hud.cleaningMode ? 'bottom-28' : 'bottom-24'
          }`}
        >
          <div
            className={`rounded-lg border px-4 py-2 text-center shadow-lg ${
              hud.feedback.type === 'wrong'
                ? 'border-red-500/60 bg-[#2a1212]/94 text-red-100'
                : hud.feedback.type === 'bag_full' || hud.feedback.type === 'valuable'
                  ? 'border-amber-400/70 bg-[#261d0b]/94 text-amber-100'
                  : 'border-white/12 bg-[#171614]/90 text-stone-100'
            }`}
          >
            <div className="text-xs font-bold sm:text-sm whitespace-nowrap">
              {hud.feedback.message}
            </div>
            {hud.feedback.subMessage && (
              <div className="mt-0.5 text-[11px] text-stone-300 whitespace-nowrap">
                {hud.feedback.subMessage}
              </div>
            )}
          </div>
        </div>
      )}

      {/* === BOTTOM-CENTER: CLEANING TOOLBAR (Cleaning Mode) OR ACTIVE SKILL ICONS (Normal Mode) === */}
      {hud.phase === 'playing' && !anyModalOpen && hud.cleaningMode && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-end gap-3">
          {/* 5 Chemical Cleaning Tool Slots (1-5 / Mouse Wheel) */}
          <div className="flex items-center gap-1.5 rounded-xl border border-teal-400/35 bg-[#10191a]/92 p-1.5 shadow-2xl">
            {CLEANING_TOOL_ORDER.map((toolId) => {
              const tDef = CLEANING_TOOLS[toolId];
              const selected = hud.activeCleaningTool === toolId;
              return (
                <button
                  key={toolId}
                  type="button"
                  onClick={() => onSelectCleaningTool(toolId)}
                  title={`${tDef.hotkey}: ${tDef.nameJa}（${tDef.chemicalClassJa}） — ${tDef.descJa}`}
                  className={`relative flex h-16 w-20 flex-col items-center justify-center rounded-lg border px-1.5 transition-all cursor-pointer select-none sm:w-24 ${
                    selected
                      ? 'bg-[#192b2d] text-white shadow-lg'
                      : 'border-white/10 bg-[#151717]/85 text-stone-400 hover:border-white/25 hover:text-stone-200'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: tDef.colorHex,
                          boxShadow: `0 0 0 1px ${tDef.colorHex}55`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="font-mono-num absolute top-1 left-1.5 text-[10px] font-black leading-none"
                    style={{ color: selected ? tDef.colorHex : '#78716c' }}
                  >
                    {tDef.hotkey}
                  </span>
                  <span
                    className="mt-0.5"
                    style={{ color: selected ? tDef.colorHex : undefined }}
                  >
                    {renderCleaningToolGlyph(toolId, 'h-5 w-5')}
                  </span>
                  <span className="mt-1 w-full truncate text-center text-[10px] font-bold leading-tight">
                    {tDef.shortJa}
                  </span>
                  <span
                    className="mt-0.5 h-1 w-8 rounded-full"
                    style={{
                      backgroundColor: selected ? tDef.colorHex : 'rgba(255,255,255,0.12)',
                    }}
                  />
                </button>
              );
            })}

            <button
              type="button"
              onClick={onExitCleaningMode}
              title="片付けモードに戻る (F)"
              className="ml-1 flex h-16 flex-col items-center justify-center gap-1 rounded-lg border border-white/15 bg-stone-900/90 px-2.5 text-stone-200 transition-colors hover:border-amber-400/70 hover:text-amber-200 cursor-pointer select-none whitespace-nowrap"
            >
              <Undo2 className="h-4 w-4" />
              <span className="text-[10px] font-black">片付け[F]</span>
            </button>
          </div>

          {/* Active Skills Accessible via Z / X / C during Cleaning Mode */}
          {hud.activeSkills.length > 0 && (
            <div className="hidden items-center gap-1.5 sm:flex">
              {hud.activeSkills.map((sk) => (
                <ActiveSkillIconButton
                  key={sk.id}
                  skill={sk}
                  onClick={() => {
                    if (sk.level === 0) {
                      onOpenSkillMenu(true);
                    } else {
                      onActivateSkill(sk.id);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {hud.phase === 'playing' && !anyModalOpen && !hud.cleaningMode && hud.activeSkills.length > 0 && (
        <div className="pointer-events-auto fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5">
          {hud.activeSkills.map((sk) => (
            <ActiveSkillIconButton
              key={sk.id}
              skill={sk}
              onClick={() => {
                if (sk.level === 0) {
                  onOpenSkillMenu(true);
                } else {
                  onActivateSkill(sk.id);
                }
              }}
            />
          ))}
        </div>
      )}

      {/* === SKILL TREE MODAL (Tab) === */}
      {skillMenuOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-white/14 bg-[#171614] p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-white">清掃員スキル解放</h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  ゴミ袋満タン・汚れ3箇所清掃・探し物回収・ゴキブリ全滅でSP獲得。発動型スキルは1〜3キー（清掃中はZ/X/C）で発動。
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="text-[11px] text-stone-400">所持ポイント</div>
                  <div className="font-mono-num text-xl font-black text-amber-400">
                    {hud.skillPoints} SP
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenSkillMenu(false);
                    onResumePointerLock();
                  }}
                  className="rounded-md border border-white/15 bg-stone-800 px-3 py-1.5 text-xs font-bold text-stone-200 hover:bg-stone-700 cursor-pointer whitespace-nowrap"
                >
                  閉じる (Tab)
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {SKILL_DEFINITIONS.map((sk) => {
                const lv = hud.skills[sk.id];
                const isMax = lv >= sk.maxLevel;
                const nextCost = isMax ? 0 : sk.costs[lv];
                const canAfford = !isMax && hud.skillPoints >= nextCost;
                const curSpec = sk.activeSpecs?.[lv];
                return (
                  <div
                    key={sk.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-white/10 bg-stone-900/85 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {sk.isActive && sk.hotkeyLabel && (
                          <span className="font-mono-num text-xs font-black text-amber-300">
                            [{sk.hotkeyLabel}]
                          </span>
                        )}
                        <span className="text-sm font-bold text-white">{sk.nameJa}</span>
                        <span aria-hidden="true" className="text-stone-600">·</span>
                        <span className="font-mono-num text-xs text-amber-300">
                          Lv.{lv} / {sk.maxLevel}（{sk.levelLabels[lv]}）
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-stone-400">{sk.descJa}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {Array.from({ length: sk.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 w-8 rounded-xs ${
                              i < lv ? 'bg-amber-400' : 'bg-stone-700'
                            }`}
                          />
                        ))}
                        {!isMax && (
                          <span className="ml-2 text-[11px] font-medium text-sky-300">
                            {curSpec ? curSpec.upgradeNoteJa : `次：${sk.levelLabels[lv + 1]}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isMax ? (
                        <span className="inline-block px-3 py-2 font-mono-num text-xs font-bold text-stone-400">
                          最大レベル
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onUnlockSkill(sk.id)}
                          className={`rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                            canAfford
                              ? 'bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer'
                              : 'border border-white/10 bg-stone-800 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          解放する ({nextCost} SP)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs text-stone-400">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenStageMenu(true)}
                  className="inline-flex items-center gap-1 text-stone-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>案件選択</span>
                </button>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenSkillMenu(false);
                    onRestart();
                  }}
                  className="inline-flex items-center gap-1 text-stone-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>やり直し</span>
                </button>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="inline-flex items-center gap-1 text-stone-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{muted ? '消音中' : '音声ON'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onResetSkills}
                className="text-stone-400 underline hover:text-stone-200 cursor-pointer"
              >
                スキルを初期化する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === ANGRY ROOM-OWNER GAME OVER OVERLAY === */}
      {hud.phase === 'gameover' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#1c0606]/86 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/80 bg-[#1a0c0c] p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-black tracking-wider text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>GAME OVER · 部屋主が激怒！</span>
            </div>

            <h2 className="mt-2.5 text-xl font-black text-white">
              大事な探し物を捨ててしまいました…
            </h2>
            {hud.gameOverItemNameJa && (
              <p className="mt-1 text-xs font-bold text-amber-300">
                誤って廃棄したアイテム：{hud.gameOverItemNameJa}
              </p>
            )}

            <blockquote className="mt-4 rounded-lg border border-red-500/40 bg-red-950/55 px-4 py-3 text-sm font-bold leading-relaxed text-red-100">
              {hud.gameOverReasonJa ?? '「大事なものをゴミと一緒に捨てるなんて許さない！」'}
            </blockquote>

            <p className="mt-3 text-xs leading-relaxed text-stone-300">
              玄関ドアに貼られた「探し物リスト」の品は、ゴミ箱に入れずドア横の
              <span className="font-bold text-amber-300">「拾い物回収BOX」</span>
              へ入れて確保してください。
            </p>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 rounded-lg bg-red-500 px-4 py-2.5 text-sm font-black text-white hover:bg-red-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                この案件をやり直す
              </button>
              <button
                type="button"
                onClick={() => onOpenStageMenu(true)}
                className="rounded-lg border border-white/15 bg-stone-800 px-4 py-2.5 text-sm font-bold text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                案件選択
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === STAGE CLEAR REPORT OVERLAY === */}
      {hud.phase === 'cleared' && !clearPanelHidden && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="pointer-events-auto w-full max-w-md rounded-xl border border-amber-400/40 bg-[#171614]/96 p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-stone-400">
              <span>清掃完了レポート · {stage.code}（{stage.layoutLabelJa}）</span>
              <button
                type="button"
                onClick={onToggleClearPanel}
                className="flex items-center gap-1 text-stone-300 hover:text-white transition-colors cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>部屋を歩き回る</span>
              </button>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div>
                <h2 className="text-xl font-black text-white">{stage.titleJa}</h2>
                <p className="mt-0.5 text-xs text-stone-300">
                  ゴミ分別・探し物回収・ゴキブリ駆除・室内汚れ清掃をすべて完了しました！
                </p>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-stone-400">評価ランク</div>
                <div className="font-mono-num text-4xl font-black text-amber-400">
                  {clearRank}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-white/10 py-4 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-stone-400">クリア時間</span>
                <span className="font-mono-num font-bold text-white">
                  {formatTime(hud.elapsedSec)}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-stone-400">仕分け正解率</span>
                <span className="font-mono-num font-bold text-white">{accuracy}%</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-stone-400">室内汚れ清掃</span>
                <span className="font-mono-num font-bold text-teal-300">
                  {hud.stainsCleaned}/{hud.stainsTotal}箇所
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-stone-400">探し物 / 駆除G</span>
                <span className="font-mono-num font-bold text-stone-200">
                  {hud.valuablesRecovered}/{hud.valuablesTotal} · {hud.roachesTotal}匹
                </span>
              </div>
              <div className="col-span-2 flex items-baseline justify-between border-t border-white/8 pt-2">
                <span className="text-xs text-stone-400">現在の所持SP</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.skillPoints} SP
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {nextStage ? (
                <button
                  type="button"
                  onClick={() => onSelectStage(nextStage.id, true)}
                  className="flex-1 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-black text-stone-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  次の案件へ（{nextStage.code}）
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex-1 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-black text-stone-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  もう一度清掃する
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenSkillMenu(true)}
                className="rounded-lg border border-amber-400/40 bg-stone-800 px-4 py-2.5 text-sm font-bold text-amber-300 hover:bg-stone-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                スキル強化
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === STAGE SELECTOR MODAL === */}
      {stageMenuOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/14 bg-[#171614] p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">清掃案件を選択</h2>
              <button
                type="button"
                onClick={() => {
                  onOpenStageMenu(false);
                  onResumePointerLock();
                }}
                className="rounded-md px-2.5 py-1 text-xs text-stone-400 hover:bg-stone-800 hover:text-white transition-colors cursor-pointer"
              >
                閉じる
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {STAGES.map((s) => {
                const isCurrent = s.id === stage.id;
                const rec = records[s.id];
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStage(s.id, true);
                      onOpenStageMenu(false);
                    }}
                    className={`w-full rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-amber-500/75 bg-amber-500/12'
                        : 'border-white/10 bg-stone-900 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">
                        {s.code} · {s.titleJa}
                      </span>
                      <span className="font-mono-num text-xs text-amber-400">
                        {rec ? `最高 ${rec.bestRank}` : s.difficultyJa}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-400">
                      {s.layoutLabelJa} · ゴミ{s.totalItems.toLocaleString()}個
                      {s.stuffedBagCount > 0 ? ` · ゴミ袋${s.stuffedBagCount}個` : ''} · 汚れ{s.stains.length}箇所 · 探し物{s.valuableCount}個 · G{s.roachCount}匹
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-stone-300">
                      {s.activeCategories.map((cat) => (
                        <span key={cat} className="inline-flex items-center gap-1">
                          <span
                            className="inline-block h-2 w-2 rounded-xs"
                            style={{ backgroundColor: CATEGORY_META[cat].colorHex }}
                          />
                          <span>{CATEGORY_META[cat].shortJa}</span>
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
