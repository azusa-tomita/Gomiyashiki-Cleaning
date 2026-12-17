import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { CleaningGameEngine } from './game/GameEngine';
import {
  computeRank,
  DEFAULT_SKILLS,
  loadSave,
  mergeStageRecord,
  STAGES,
} from './game/stages';
import type {
  ActiveSkillId,
  CleaningToolId,
  GameHudState,
  SkillId,
  StageRecord,
} from './game/types';

const INITIAL_HUD: GameHudState = {
  phase: 'title',
  stageId: STAGES[0].id,
  isPointerLocked: false,
  doorOpen: false,
  totalItems: STAGES[0].totalItems,
  clearedItems: 0,
  remainingItems: STAGES[0].totalItems,
  stuffedBagsTotal: STAGES[0].stuffedBagCount,
  stuffedBagsRemaining: STAGES[0].stuffedBagCount,
  bagOpenProgress: 0,
  bagOpenLabelJa: null,
  valuables: [],
  valuablesRecovered: 0,
  valuablesTotal: STAGES[0].valuableCount,
  gameOverReasonJa: null,
  gameOverItemNameJa: null,
  roachesTotal: STAGES[0].roachCount,
  roachesRemaining: STAGES[0].roachCount,
  headlampOn: false,
  holdingTrash: null,
  holdingGokijet: false,
  isSpraying: false,
  cleaningMode: false,
  activeCleaningTool: 'neutral_mop',
  isCleaningAction: false,
  stainsTotal: STAGES[0].stains.length,
  stainsCleaned: 0,
  stainsRemaining: STAGES[0].stains.length,
  totalBagsSealed: 0,
  binFillMap: {},
  binSealedMap: {},
  heldItems: [],
  activeHandIndex: 0,
  carryCapacity: 2,
  lastStackedCategory: null,
  activeSkills: [],
  hasUnlockableSkill: false,
  lookTarget: null,
  skillPoints: 0,
  skills: { ...DEFAULT_SKILLS },
  combo: 0,
  maxCombo: 0,
  correctCount: 0,
  mistakeCount: 0,
  elapsedSec: 0,
  feedback: null,
  sortPopup: null,
  holdThought: null,
  webglError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CleaningGameEngine | null>(null);
  const savedClearRef = useRef<string | null>(null);

  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD);
  const [records, setRecords] = useState<Record<string, StageRecord>>(() => loadSave().records);
  const [muted, setMuted] = useState(false);
  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [clearPanelHidden, setClearPanelHidden] = useState(false);

  // Mount WebGL scene once in dedicated empty container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new CleaningGameEngine(mountEl, (nextState) => {
      setHud(nextState);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync modal state with engine so Pointer Lock cleanly pauses when modals are open
  useEffect(() => {
    engineRef.current?.setUiModalOpen(stageMenuOpen || skillMenuOpen);
  }, [stageMenuOpen, skillMenuOpen]);

  // Close menus cleanly if game over triggers
  useEffect(() => {
    if (hud.phase === 'gameover') {
      setStageMenuOpen(false);
      setSkillMenuOpen(false);
    }
  }, [hud.phase]);

  // Save stage best record on clear
  useEffect(() => {
    if (hud.phase === 'cleared') {
      const clearKey = `${hud.stageId}-${Math.floor(hud.elapsedSec)}-${hud.correctCount}`;
      if (savedClearRef.current !== clearKey) {
        savedClearRef.current = clearKey;
        const stage = STAGES.find((s) => s.id === hud.stageId) ?? STAGES[0];
        const attempts = hud.correctCount + hud.mistakeCount;
        const accuracy = attempts > 0 ? Math.round((hud.correctCount / attempts) * 100) : 100;
        const rank = computeRank(accuracy, hud.elapsedSec, stage.targetTimeSec);
        const updated = mergeStageRecord(
          loadSave(),
          stage.id,
          hud.elapsedSec,
          accuracy,
          hud.maxCombo,
          rank,
        );
        setRecords(updated.records);
        setClearPanelHidden(false);
      }
    } else {
      savedClearRef.current = null;
    }
  }, [hud.phase, hud.stageId, hud.elapsedSec, hud.correctCount, hud.mistakeCount, hud.maxCombo]);

  // Global shortcut: Tab = toggle skill tree
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && hud.phase !== 'title' && hud.phase !== 'gameover') {
        e.preventDefault();
        setStageMenuOpen(false);
        setSkillMenuOpen((prev) => {
          const next = !prev;
          if (!next) {
            setTimeout(() => engineRef.current?.requestPointerLockSafe(), 30);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase]);

  const blurActiveElement = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const handleToggleMute = useCallback(() => {
    blurActiveElement();
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleHeadlamp = useCallback(() => {
    blurActiveElement();
    engineRef.current?.toggleHeadlamp();
  }, []);

  const handleStartGame = useCallback(() => {
    blurActiveElement();
    setClearPanelHidden(false);
    setStageMenuOpen(false);
    setSkillMenuOpen(false);
    engineRef.current?.startGame();
  }, []);

  const handleSelectStage = useCallback((stageId: string, startImmediately: boolean) => {
    blurActiveElement();
    setClearPanelHidden(false);
    engineRef.current?.loadStage(stageId, startImmediately ? 'playing' : 'title');
    if (startImmediately) {
      setTimeout(() => engineRef.current?.requestPointerLockSafe(), 40);
    }
  }, []);

  const handleRestart = useCallback(() => {
    blurActiveElement();
    setClearPanelHidden(false);
    engineRef.current?.restartStage();
  }, []);

  const handleUnlockSkill = useCallback((skillId: SkillId) => {
    engineRef.current?.unlockSkill(skillId);
  }, []);

  const handleActivateSkill = useCallback((skillId: ActiveSkillId) => {
    blurActiveElement();
    engineRef.current?.activateSkill(skillId);
  }, []);

  const handleSelectCleaningTool = useCallback((toolId: CleaningToolId) => {
    blurActiveElement();
    engineRef.current?.selectCleaningTool(toolId);
  }, []);

  const handleExitCleaningMode = useCallback(() => {
    blurActiveElement();
    engineRef.current?.exitCleaningMode();
  }, []);

  const handleResetSkills = useCallback(() => {
    engineRef.current?.resetSkillsAndPoints();
  }, []);

  const handleResumePointerLock = useCallback(() => {
    blurActiveElement();
    setTimeout(() => engineRef.current?.requestPointerLockSafe(), 40);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-stone-950">
      <div ref={canvasMountRef} className="h-full w-full" />

      <GameHud
        hud={hud}
        records={records}
        muted={muted}
        stageMenuOpen={stageMenuOpen}
        skillMenuOpen={skillMenuOpen}
        clearPanelHidden={clearPanelHidden}
        onToggleMute={handleToggleMute}
        onToggleHeadlamp={handleToggleHeadlamp}
        onOpenStageMenu={(open) => {
          blurActiveElement();
          setSkillMenuOpen(false);
          setStageMenuOpen(open);
        }}
        onOpenSkillMenu={(open) => {
          blurActiveElement();
          setStageMenuOpen(false);
          setSkillMenuOpen(open);
        }}
        onToggleClearPanel={() => {
          blurActiveElement();
          setClearPanelHidden((p) => !p);
        }}
        onStartGame={handleStartGame}
        onSelectStage={handleSelectStage}
        onRestart={handleRestart}
        onUnlockSkill={handleUnlockSkill}
        onActivateSkill={handleActivateSkill}
        onSelectCleaningTool={handleSelectCleaningTool}
        onExitCleaningMode={handleExitCleaningMode}
        onResetSkills={handleResetSkills}
        onResumePointerLock={handleResumePointerLock}
      />
    </main>
  );
}
