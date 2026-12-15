import {
  Bug,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Eye,
  Flashlight,
  FolderOpen,
  Hand,
  RotateCcw,
  SlidersHorizontal,
  SprayCan,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CATEGORY_META,
  computeRank,
  SKILL_DEFINITIONS,
  STAGES,
} from '../game/stages';
import type {
  GameHudState,
  SkillId,
  StageRecord,
} from '../game/types';

interface GameHudProps {
  hud: GameHudState;
  records: Record<string, StageRecord>;
  muted: boolean;
  dockCollapsed: boolean;
  stageMenuOpen: boolean;
  skillMenuOpen: boolean;
  clearPanelHidden: boolean;
  onToggleMute: () => void;
  onToggleHeadlamp: () => void;
  onToggleDock: () => void;
  onOpenStageMenu: (open: boolean) => void;
  onOpenSkillMenu: (open: boolean) => void;
  onToggleClearPanel: () => void;
  onStartGame: () => void;
  onSelectStage: (stageId: string, startImmediately: boolean) => void;
  onRestart: () => void;
  onSelectHand: (index: number) => void;
  onUnlockSkill: (skillId: SkillId) => void;
  onResetSkills: () => void;
  onResumePointerLock: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  records,
  muted,
  dockCollapsed,
  stageMenuOpen,
  skillMenuOpen,
  clearPanelHidden,
  onToggleMute,
  onToggleHeadlamp,
  onToggleDock,
  onOpenStageMenu,
  onOpenSkillMenu,
  onToggleClearPanel,
  onStartGame,
  onSelectStage,
  onRestart,
  onSelectHand,
  onUnlockSkill,
  onResetSkills,
  onResumePointerLock,
}: GameHudProps) {
  const stage = STAGES.find((s) => s.id === hud.stageId) ?? STAGES[0];
  const stageIdx = STAGES.findIndex((s) => s.id === stage.id);
  const nextStage = stageIdx >= 0 && stageIdx + 1 < STAGES.length ? STAGES[stageIdx + 1] : null;

  const progressPct =
    hud.totalItems > 0 ? Math.round((hud.clearedItems / hud.totalItems) * 100) : 0;
  const attempts = hud.correctCount + hud.mistakeCount;
  const accuracy = attempts > 0 ? Math.round((hud.correctCount / attempts) * 100) : 100;
  const clearRank = computeRank(accuracy, hud.elapsedSec, stage.targetTimeSec);

  const anyModalOpen = stageMenuOpen || skillMenuOpen;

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
      {/* === TOP HUD BAR (Playing & Cleared) === */}
      {hud.phase !== 'title' && (
        <header className="pointer-events-auto flex items-center justify-between gap-4 border-b border-white/10 bg-[#171614]/92 px-5 py-2.5 text-stone-100">
          {/* Zone 1: Stage & Progress */}
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex items-baseline gap-2 truncate">
              <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
                {stage.code}
              </span>
              <span className="text-xs text-stone-400 truncate">{stage.titleJa}</span>
            </div>

            <div className="hidden sm:flex items-center gap-2.5 shrink-0">
              <div className="h-2 w-20 overflow-hidden rounded-sm bg-stone-800">
                <div
                  className="h-full bg-amber-500 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${progressPct / 100})` }}
                />
              </div>
              <span className="font-mono-num text-xs text-stone-200 whitespace-nowrap">
                ゴミ残 {hud.remainingItems.toLocaleString()}/{hud.totalItems.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-stone-600">·</span>
              <span
                className={`inline-flex items-center gap-1 font-mono-num text-xs whitespace-nowrap ${
                  hud.roachesRemaining > 0 ? 'font-bold text-red-300' : 'text-emerald-300'
                }`}
              >
                <Bug className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {hud.roachesRemaining > 0
                    ? `G残 ${hud.roachesRemaining}/${hud.roachesTotal}`
                    : 'G駆除済'}
                </span>
              </span>
            </div>
          </div>

          {/* Zone 2: Clean Unboxed Tabular Stats */}
          <div className="hidden xl:flex items-center gap-3 text-xs text-stone-300 whitespace-nowrap shrink-0">
            <span className="font-mono-num">満タン {hud.totalBagsSealed}袋</span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="font-mono-num font-bold text-amber-300">
              SP {hud.skillPoints}
            </span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="font-mono-num">正解率 {accuracy}%</span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="font-mono-num">{formatTime(hud.elapsedSec)}</span>
          </div>

          {/* Zone 3: Primary Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleHeadlamp}
              title="ヘッドランプ切替 (Shift)"
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.headlampOn
                  ? 'border-amber-300/80 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                  : 'border-white/12 bg-stone-800/90 text-stone-300 hover:bg-stone-700'
              }`}
            >
              <Flashlight className="h-3.5 w-3.5" />
              <span className="hidden md:inline">ライト</span>
              <span className="font-mono-num text-[11px]">
                {hud.headlampOn ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSkillMenu(!skillMenuOpen)}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.skillPoints > 0
                  ? 'border-amber-400/80 bg-amber-500 text-stone-950 hover:bg-amber-400'
                  : 'border-white/12 bg-stone-800/90 text-stone-100 hover:bg-stone-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>スキル</span>
              <span className="font-mono-num">({hud.skillPoints})</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStageMenu(true)}
              className="flex items-center gap-1.5 rounded-md border border-white/12 bg-stone-800/90 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>案件</span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="最初からやり直す"
              className="flex items-center gap-1.5 rounded-md border border-white/12 bg-stone-800/90 px-2.5 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">やり直し</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? '音声をオンにする' : '音声をミュートする'}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-stone-800/90 text-stone-200 hover:bg-stone-700 transition-colors shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </header>
      )}

      {/* === POINTER LOCK HINT (Quiet single line when unlocked during play) === */}
      {hud.phase === 'playing' && !hud.isPointerLocked && !anyModalOpen && (
        <div className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2">
          <div className="rounded-md border border-white/12 bg-[#171614]/88 px-3.5 py-1.5 text-xs text-stone-200 whitespace-nowrap">
            画面クリックで一人称マウス視点ON（Escで解除 · 左ドラッグでも視点操作可）
          </div>
        </div>
      )}

      {/* === CENTER FIRST-PERSON CROSSHAIR & CONTEXTUAL TARGET LABEL === */}
      {hud.phase === 'playing' && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative flex flex-col items-center">
            {/* Active Left-Click Hold Prompt above reticle */}
            {(hud.holdingTrash || hud.holdingGokijet) && (
              <div className="absolute -top-11 whitespace-nowrap rounded-md border border-amber-400/45 bg-[#171614]/92 px-3 py-1 text-[11px] font-bold text-amber-200 shadow-lg">
                {hud.holdingGokijet ? (
                  <span className="inline-flex items-center gap-1.5">
                    <SprayCan className="h-3.5 w-3.5 text-sky-300" />
                    <span>
                      {hud.isSpraying
                        ? 'ゴキジェット噴射中！'
                        : 'ゴキジェット装備中 · 右クリック長押しで噴射 / 左離すで置く'}
                    </span>
                  </span>
                ) : (
                  <span>
                    ホールド中：{hud.holdingTrash?.nameJa} · 右クリックでスタック / 左離すで落とす
                  </span>
                )}
              </div>
            )}

            {/* Crisp minimal FPS reticle */}
            <div
              className={`h-2.5 w-2.5 rounded-full border-2 transition-transform duration-150 ${
                hud.isSpraying
                  ? 'scale-150 border-sky-300 bg-sky-300/50'
                  : hud.lookTarget?.kind === 'cockroach'
                    ? 'scale-125 border-red-400 bg-red-400/40'
                    : hud.lookTarget?.kind === 'gokijet'
                      ? 'scale-125 border-sky-400 bg-sky-400/40'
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
                  : undefined
              }
            />

            {/* Contextual inspection readout just under reticle */}
            {hud.lookTarget && (
              <div className="absolute top-6 whitespace-nowrap rounded-lg border border-white/14 bg-[#171614]/92 px-3.5 py-2 text-center shadow-lg">
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
                  {hud.lookTarget.category && (
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: CATEGORY_META[hud.lookTarget.category].colorHex }}
                    />
                  )}
                  {hud.lookTarget.kind === 'door' && (
                    <DoorOpen className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  )}
                  {hud.lookTarget.kind === 'gokijet' && (
                    <SprayCan className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  )}
                  {hud.lookTarget.kind === 'cockroach' && (
                    <Bug className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  )}
                  <span>{hud.lookTarget.nameJa}</span>
                  {hud.lookTarget.sizeLabelJa && (
                    <>
                      <span aria-hidden="true" className="text-stone-500">·</span>
                      <span className="text-stone-300">大きさ {hud.lookTarget.sizeLabelJa}</span>
                    </>
                  )}
                  {hud.lookTarget.bagFillPct !== undefined && (
                    <>
                      <span aria-hidden="true" className="text-stone-500">·</span>
                      <span className="font-mono-num text-amber-300">
                        容量 {hud.lookTarget.bagFillPct}%
                      </span>
                    </>
                  )}
                </div>
                {hud.lookTarget.kind === 'trash' && hud.lookTarget.category && (
                  <div
                    className="mt-0.5 text-[11px] font-bold"
                    style={{ color: CATEGORY_META[hud.lookTarget.category].colorHex }}
                  >
                    仕分けアイ判定：{CATEGORY_META[hud.lookTarget.category].nameJa}
                  </div>
                )}
                <div className="mt-0.5 text-[11px] text-amber-200">
                  {hud.lookTarget.actionHintJa}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* === TITLE / WORK-ORDER BRIEFING OVERLAY === */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none flex flex-1 items-center justify-center p-5 sm:justify-start sm:pl-10">
          <div className="pointer-events-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/14 bg-[#171614]/95 p-6 text-stone-100 shadow-2xl">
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
              閉まった203号室の玄関ドアを開けると、目線の上までぎっしり詰まった暗闇のゴミ屋敷。Shiftでヘッドランプを点け、ゴミを分別しながら物陰に潜むゴキブリも一掃しよう。
            </p>

            {/* 4 Escalating Stages */}
            <div className="mt-4 border-t border-white/10 pt-4">
              <div className="text-xs font-medium text-stone-400">依頼案件（徐々に分別が厳格化）</div>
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
                          {s.activeCategories.length}分別 · ゴミ {s.totalItems >= 1000 ? `最大${s.totalItems.toLocaleString()}` : s.totalItems.toLocaleString()}個 · ゴキブリ {s.roachCount}匹
                          {rec && ` · 最高 ${rec.bestRank} (${formatTime(rec.bestTimeSec)})`}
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

            {/* Active Sorting Categories for Selected Stage (Unboxed inline list, zero pills) */}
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
              WASDで歩行 · <span className="font-bold text-amber-300">Spaceでジャンプ（ゴミに乗る）</span> ·{' '}
              <span className="font-bold text-amber-300">Shiftでヘッドランプ</span> ·{' '}
              <span className="font-bold text-amber-300">左クリック長押しでホールド（離すと落とす・投入）</span> ·{' '}
              ホールド中に<span className="font-bold text-amber-300">右クリックでスタック / ゴキジェット噴射</span>
            </div>

            <button
              type="button"
              onClick={onStartGame}
              className="mt-5 w-full rounded-lg bg-amber-500 px-5 py-3 text-sm font-black text-stone-950 hover:bg-amber-400 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
            >
              清掃を開始する（{stage.code}）
            </button>
          </div>
        </div>
      )}

      {/* === FEEDBACK TOAST === */}
      {hud.phase === 'playing' && hud.feedback && !anyModalOpen && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 -translate-x-1/2 px-4">
          <div
            className={`rounded-lg border px-4 py-2 text-center shadow-lg ${
              hud.feedback.type === 'wrong'
                ? 'border-red-500/60 bg-[#2a1212]/95 text-red-100'
                : hud.feedback.type === 'bag_full'
                  ? 'border-amber-400/60 bg-[#261f0e]/95 text-amber-100'
                  : 'border-white/12 bg-[#171614]/92 text-stone-100'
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

      {/* === COLLAPSIBLE BOTTOM CONTROL DOCK (Hand Slots + Key Guide) === */}
      {hud.phase !== 'title' && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(940px,94vw)] -translate-x-1/2 flex-col items-center">
          <button
            type="button"
            onClick={onToggleDock}
            className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-md border border-white/12 bg-[#171614]/92 px-3 py-1 text-[11px] font-medium text-stone-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>手持ち・操作を表示 (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>手持ち・操作を隠す (H)</span>
              </>
            )}
          </button>

          <div
            className={`pointer-events-auto w-full rounded-xl border border-white/12 bg-[#171614]/94 px-4 py-2.5 text-stone-100 shadow-2xl transition-all duration-200 ${
              dockCollapsed
                ? 'pointer-events-none translate-y-24 opacity-0'
                : 'translate-y-0 opacity-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Active Hold + Stack Slots */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 pr-1 text-xs text-stone-400 whitespace-nowrap">
                  <Hand className="h-3.5 w-3.5" />
                  <span className="font-mono-num">
                    スタック {hud.heldItems.length}/{hud.carryCapacity}
                  </span>
                </div>

                {hud.holdingGokijet && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-sky-400/75 bg-sky-500/20 px-2.5 py-1.5 text-xs font-bold text-sky-100 whitespace-nowrap shrink-0">
                    <SprayCan className="h-3.5 w-3.5 text-sky-300" />
                    <span>{hud.isSpraying ? 'ゴキジェット噴射中' : 'ゴキジェット装備'}</span>
                  </div>
                )}

                {hud.holdingTrash && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-amber-400/20 px-2.5 py-1.5 text-xs font-bold text-amber-100 whitespace-nowrap shrink-0">
                    <span className="text-[10px] text-amber-300">ホールド</span>
                    <span className="max-w-[115px] truncate">{hud.holdingTrash.nameJa}</span>
                  </div>
                )}

                {Array.from({ length: hud.carryCapacity }).map((_, idx) => {
                  const held = hud.heldItems[idx];
                  const isActive = held !== undefined && idx === hud.activeHandIndex;
                  const slotLabel = `枠${idx + 1}`;
                  const showCatColor = held && hud.skills.colorSense >= 1;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => held && onSelectHand(idx)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-amber-400 bg-amber-500/18 text-white cursor-pointer'
                          : held
                            ? 'border-white/15 bg-stone-800/85 text-stone-200 hover:border-white/30 cursor-pointer'
                            : 'border-white/8 bg-stone-900/60 text-stone-500 cursor-default'
                      }`}
                    >
                      <span className="font-mono-num text-[10px] text-stone-400">
                        {slotLabel}
                      </span>
                      {held ? (
                        <span className="flex items-center gap-1.5 font-bold">
                          {showCatColor && (
                            <span
                              className="inline-block h-2 w-2 rounded-xs shrink-0"
                              style={{
                                backgroundColor: CATEGORY_META[held.effectiveCategory].colorHex,
                              }}
                            />
                          )}
                          <span className="max-w-[115px] truncate">{held.nameJa}</span>
                          <span className="font-mono-num text-[10px] text-stone-400">
                            ({held.sizeLabelJa})
                          </span>
                        </span>
                      ) : (
                        <span>空き</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Compact Controls Reminder */}
              <div className="text-[11px] text-stone-400 whitespace-nowrap">
                左長押し:ホールド(離す:落とす) · 右:スタック/噴射 · Space:ジャンプ · Shift:ライト · Q/ホイール:切替
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === SKILL TREE MODAL (Tab / スキルボタン) === */}
      {skillMenuOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-white/14 bg-[#171614] p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-white">清掃員スキル解放</h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  ゴミ袋が満タンになるたびにスキルポイント獲得（大きいゴミほど袋が早く満タンになります）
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
                return (
                  <div
                    key={sk.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-white/10 bg-stone-900/80 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{sk.nameJa}</span>
                        <span aria-hidden="true" className="text-stone-600">·</span>
                        <span className="font-mono-num text-xs text-amber-300">
                          Lv.{lv} / {sk.maxLevel} ({sk.levelLabels[lv]})
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-stone-400">{sk.descJa}</p>
                      <div className="mt-2 flex items-center gap-1.5">
                        {Array.from({ length: sk.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 w-8 rounded-xs ${
                              i < lv ? 'bg-amber-400' : 'bg-stone-700'
                            }`}
                          />
                        ))}
                        {!isMax && (
                          <span className="ml-2 text-[11px] text-stone-300">
                            次：{sk.levelLabels[lv + 1]}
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

            <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-stone-400">
              <span>スキルとSPは自動保存されます</span>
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

      {/* === STAGE CLEAR REPORT OVERLAY === */}
      {hud.phase === 'cleared' && !clearPanelHidden && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="pointer-events-auto w-full max-w-md rounded-xl border border-amber-400/40 bg-[#171614]/96 p-6 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-stone-400">
              <span>清掃完了レポート · {stage.code}</span>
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
                  ゴミの分別とゴキブリ駆除をすべて完了しました！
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
                <span className="text-xs text-stone-400">満タン袋 / 駆除G</span>
                <span className="font-mono-num font-bold text-stone-200">
                  {hud.totalBagsSealed}袋 · {hud.roachesTotal}匹
                </span>
              </div>
              <div className="flex items-baseline justify-between">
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
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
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
                      {s.subtitleJa}（ゴミ {s.totalItems >= 1000 ? `最大${s.totalItems.toLocaleString()}` : s.totalItems.toLocaleString()}個 · G {s.roachCount}匹）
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
