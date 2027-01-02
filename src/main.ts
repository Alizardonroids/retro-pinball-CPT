import './styles.css';
import { RetroAudio } from './audio/RetroAudio';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_DT_MS,
  HUD_HEIGHT,
  MAX_FRAME_DELTA_MS,
  PLAYFIELD_VIEW_HEIGHT,
} from './config/constants';
import { syncDocumentTheme, type ThemeId } from './config/palette';
import type { KnowledgeDomain } from './config/knowledgeCatalog';
import type { TableSlotId } from './config/tables';
import { Camera } from './game/Camera';
import { UpgradeModeController, getUpgradableCandidates, getUnupgradedCandidates } from './game/UpgradeSystem';
import { GameState } from './game/GameState';
import { Table1Engine } from './game/tables/Table1Engine';
import { TableRegistry } from './game/TableRegistry';
import { Table2Engine } from './game/tables/Table2Engine';
import { Table4Engine } from './game/tables/Table4Engine';
import { Table5Engine } from './game/tables/Table5Engine';
import { Table3Engine } from './game/tables/Table3Engine';
import type { HudSettings } from './game/types';
import { haptics } from './input/HapticsManager';
import { InputManager, requiresIosMotionPermission } from './input/InputManager';
import { HudRenderer } from './render/HudRenderer';
import {
  renderMissionBeaconsWorld,
  renderMissionEdgeIndicator,
} from './render/MissionBeaconRenderer';
import { Table1Renderer } from './render/tables/Table1Renderer';
import { BossArenaRenderer } from './render/BossArenaRenderer';
import { UpgradeModeRenderer } from './render/UpgradeModeRenderer';
import { TutorialSnapshotRenderer } from './render/TutorialSnapshotRenderer';
import { Table2Renderer } from './render/tables/Table2Renderer';
import { Table4Renderer } from './render/tables/Table4Renderer';
import { Table5Renderer } from './render/tables/Table5Renderer';
import { Table3Renderer } from './render/tables/Table3Renderer';
import { AchievementsModal } from './ui/AchievementsModal';
import { AchievementToast } from './ui/AchievementToast';
import { ChangelogModal } from './ui/ChangelogModal';
import { IntelCheckModal } from './ui/IntelCheckModal';
import { IntelDrillModal } from './ui/IntelDrillModal';
import { UpgradePickerModal } from './ui/UpgradePickerModal';
import { GameOverModal } from './ui/GameOverModal';
import { PauseModal } from './ui/PauseModal';
import { ItemShopModal } from './ui/ItemShopModal';
import { CompendiumModal } from './ui/CompendiumModal';
import { SplashTitleModal } from './ui/SplashTitleModal';
import { TitleScreenModal } from './ui/TitleScreenModal';
import { TutorialModal } from './ui/TutorialModal';

function bootstrap(): void {
  const canvas = document.getElementById('pinball-canvas') as HTMLCanvasElement | null;
  const debugRoot = document.getElementById('debug-root');
  const martRoot = document.getElementById('shop-root');
  const pauseRoot = document.getElementById('pause-root');
  const compendiumRoot = document.getElementById('compendium-root');
  const titleRoot = document.getElementById('title-root');
  const splashRoot = document.getElementById('splash-root');
  if (!canvas || !debugRoot || !martRoot || !pauseRoot || !compendiumRoot || !titleRoot || !splashRoot) {
    throw new Error('Pinball DOM mount elements missing');
  }

  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
  canvas.width = Math.round(CANVAS_WIDTH * dpr);
  canvas.height = Math.round(CANVAS_HEIGHT * dpr);

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Failed to initialize 2D canvas context');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const initialTheme: ThemeId = 'table1';

  const settings: HudSettings = {
    muted: false,
    crtScanlines: true,
    motionNudgeEnabled: !requiresIosMotionPermission(),
    hapticsEnabled: haptics.isEnabled(),
    theme: initialTheme,
  };

  syncDocumentTheme(initialTheme);

  const audio = new RetroAudio();
  audio.setTheme(initialTheme);
  // Unlock Web Audio on the very first gesture anywhere on the page; detach once running
  const unlockAudioOnce = (): void => {
    audio.unlock();
    if (audio.isAudioUnlocked()) {
      window.removeEventListener('pointerdown', unlockAudioOnce, { capture: true });
      window.removeEventListener('keydown', unlockAudioOnce, { capture: true });
    }
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { capture: true, passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { capture: true });
  const state = new GameState();
  state.theme = initialTheme;
  const camera = new Camera();
  const waterEngine = new Table1Engine(state, audio, camera);
  const fireEngine = new Table2Engine(state, audio, camera);
  const electricEngine = new Table3Engine(state, audio, camera);
  const grassEngine = new Table4Engine(state, audio, camera);
  const steelEngine = new Table5Engine(state, audio, camera);
  const playfieldRenderer = new Table1Renderer();
  const fireRenderer = new Table2Renderer();
  const electricRenderer = new Table3Renderer();
  const grassRenderer = new Table4Renderer();
  const steelRenderer = new Table5Renderer();
  const bossArenaRenderer = new BossArenaRenderer();

  const tableRegistry = new TableRegistry();
  tableRegistry.register({
    id: 'table1',
    theme: 'table1',
    engine: waterEngine,
    render: (c, s, cam) => playfieldRenderer.render(c, waterEngine, s, cam),
  });
  tableRegistry.register({
    id: 'table2',
    theme: 'table2',
    engine: fireEngine,
    render: (c, s, cam) => fireRenderer.render(c, fireEngine, s, cam),
  });
  tableRegistry.register({
    id: 'table3',
    theme: 'table3',
    engine: electricEngine,
    render: (c, s, cam) => electricRenderer.render(c, electricEngine, s, cam),
  });
  tableRegistry.register({
    id: 'table4',
    theme: 'table4',
    engine: grassEngine,
    render: (c, s, cam) => grassRenderer.render(c, grassEngine, s, cam),
  });
  tableRegistry.register({
    id: 'table5',
    theme: 'table5',
    engine: steelEngine,
    render: (c, s, cam) => steelRenderer.render(c, steelEngine, s, cam),
  });

  const syncAudioJukeboxForTable = (tableId: TableSlotId): void => {
    if (tableId === 'table1') {
      audio.setMusicSelection(
        state.shopStore.getSelectedMusicTrackForTable('table1'),
        ['t1Track1', 't1Track2', 't1Track3', 't1Track4'],
      );
    } else if (tableId === 'table2') {
      audio.setFireTrackSelection(audio.getFireTrackSelection(), 4);
    } else if (tableId === 'table3') {
      audio.setElectricTrackSelection(audio.getElectricTrackSelection(), 4);
    } else if (tableId === 'table4') {
      audio.setGrassTrackSelection(audio.getGrassTrackSelection(), 4);
    } else if (tableId === 'table5') {
      audio.setSteelTrackSelection(audio.getSteelTrackSelection(), 4);
    }
  };
  for (const id of ['table1', 'table2', 'table3', 'table4', 'table5'] as const) {
    syncAudioJukeboxForTable(id);
  }

  let activeTable: TableSlotId = 'table1';
  const askedInRunIds = new Set<string>();
  let wasBossArenaActive = false;
  const getActiveKnowledgeDomain = (): KnowledgeDomain => activeTable;
  const getActiveBundle = () => tableRegistry.get(activeTable);
  const engine = new Proxy(waterEngine, {
    get(_target, prop) {
      const cur = getActiveBundle().engine as unknown as Record<PropertyKey, unknown>;
      const owner = prop in cur ? cur : (waterEngine as unknown as Record<PropertyKey, unknown>);
      const val = owner[prop];
      return typeof val === 'function' ? val.bind(owner) : val;
    },
    set(_target, prop, value) {
      const cur = getActiveBundle().engine as unknown as Record<PropertyKey, unknown>;
      cur[prop] = value;
      return true;
    },
  });
  const switchToTable = (tableId: TableSlotId): void => {
    const bundle = tableRegistry.get(tableId);
    activeTable = bundle.id;
    askedInRunIds.clear();
    state.setActiveTable(bundle.id);
    state.theme = bundle.theme;
    settings.theme = bundle.theme;
    syncDocumentTheme(bundle.theme, state.getActiveOtSiteId(), state.getActiveMockScenarioId());
    audio.setTheme(bundle.theme);
    syncAudioJukeboxForTable(bundle.id);
    bundle.engine.syncHardwareMods();
    wasBossArenaActive = bundle.engine.isBossArenaActive();
  };
  const hudRenderer = new HudRenderer();
  const input = new InputManager(canvas, engine, state, camera, audio, settings);
  const martModal = new ItemShopModal(martRoot, engine, state, audio);
  const compendiumModal = new CompendiumModal(compendiumRoot, engine, state);
  const achievementsRoot = document.createElement('div');
  achievementsRoot.id = 'achievements-root';
  achievementsRoot.className = 'hidden';
  document.body.appendChild(achievementsRoot);
  const achievementsModal = new AchievementsModal(achievementsRoot, state, audio);
  const achievementToast = new AchievementToast();
  const gameOverRoot = document.createElement('div');
  gameOverRoot.id = 'gameover-root';
  gameOverRoot.className = 'hidden';
  document.body.appendChild(gameOverRoot);
  const tutorialRoot = document.createElement('div');
  tutorialRoot.id = 'tutorial-root';
  tutorialRoot.className = 'hidden';
  document.body.appendChild(tutorialRoot);
  const tutorialSnapshotRenderer = new TutorialSnapshotRenderer();
  const tutorialModal = new TutorialModal(tutorialRoot, audio, tutorialSnapshotRenderer);
  const changelogRoot = document.createElement('div');
  changelogRoot.id = 'changelog-root';
  changelogRoot.className = 'hidden';
  changelogRoot.setAttribute('role', 'dialog');
  changelogRoot.setAttribute('aria-modal', 'true');
  changelogRoot.setAttribute('aria-label', "What's New Changelog");
  document.body.appendChild(changelogRoot);
  const intelCheckRoot = document.createElement('div');
  intelCheckRoot.id = 'intel-check-root';
  intelCheckRoot.className = 'hidden';
  intelCheckRoot.setAttribute('role', 'dialog');
  intelCheckRoot.setAttribute('aria-modal', 'true');
  intelCheckRoot.setAttribute('aria-label', 'Tactical Intel Check');
  document.body.appendChild(intelCheckRoot);
  const intelDrillRoot = document.createElement('div');
  intelDrillRoot.id = 'intel-drill-root';
  intelDrillRoot.className = 'hidden';
  intelDrillRoot.setAttribute('role', 'dialog');
  intelDrillRoot.setAttribute('aria-modal', 'true');
  intelDrillRoot.setAttribute('aria-label', 'Intel Drill');
  document.body.appendChild(intelDrillRoot);
  const intelCheckModal = new IntelCheckModal(intelCheckRoot, audio);
  const intelDrillModal = new IntelDrillModal(intelDrillRoot, state, audio);
  state.setOnAchievementUnlocked((spec) => {
    audio.playAchievementUnlock(spec.tier);
    achievementToast.enqueue(spec);
  });
  state.setOnDailyCompleted((status, payout) => {
    audio.playAchievementUnlock('gold');
    achievementToast.enqueueCustom({
      kicker: `DAILY COMPLETE! · STREAK ${status.streak}D`,
      name: status.spec.title,
      rewardCredits: payout,
      tier: 'gold',
    });
  });
  state.setOnMissionStepCompleted((_label, phase, isPhaseChange) => {
    audio.playObjectiveStepComplete(phase);
    if (isPhaseChange && phase === 'POST_MISSION') {
      audio.playCrewSyncEscalation(3);
    }
  });
  state.setOnPostMissionTick(() => {
    audio.playPostMissionTick();
  });
  state.setOnRoeLockout(() => {
    audio.playRoeLockoutAlarm();
  });
  state.setOnRoeWaiverUsed(() => {
    audio.playRoeWaiverDeflect();
  });
  state.setOnCrewSyncEscalated((stageIndex) => {
    audio.playCrewSyncEscalation(stageIndex);
  });
  state.setOnPhaseIntelCheck((phase) => {
    if (
      intelCheckModal.getIsOpen() ||
      intelDrillModal.getIsOpen() ||
      state.phase !== 'PLAYING'
    ) {
      return;
    }
    if (!state.pauseGame()) return;
    engine.releaseAllFlippers();
    audio.setCatchMusicPaused(true);
    const question = state.knowledgeStore.selectQuestion({
      domain: getActiveKnowledgeDomain(),
      includeSharedFallback: true,
      tier: state.knowledgeStore.getPreferredTier(),
      adaptiveContext: phase === 'EXEC' ? 'phase_exec' : 'phase_post',
      excludeIds: askedInRunIds,
    });
    askedInRunIds.add(question.id);
    const stakesSummary = state.isRoeEnforced()
      ? 'PASS: +120 CR · 12S SAVER · +1 PIP  |  MISS: +1 HEAT'
      : 'PASS: +120 CR · 12S SAVER · +1 PIP  |  MISS: -5S SAVER';
    intelCheckModal.open({
      kind: phase === 'EXEC' ? 'phase_exec' : 'phase_post',
      question,
      stakesSummary,
      onEvaluate: (isCorrect) => state.applyPhaseIntelOutcome(phase, question, isCorrect),
      onContinue: () => {
        engine.syncHardwareMods();
        audio.setCatchMusicPaused(false);
        state.resumeGame();
      },
    });
  });
  // Retroactively credit any pre-existing Compendium catches/variants & high scores silently on boot
  state.checkAchievements(true);

  let titleScreen!: TitleScreenModal;
  let splashTitle!: SplashTitleModal;
  const changelogModal = new ChangelogModal(changelogRoot, audio, () => {
    splashTitle.syncChangelogEmblem();
    titleScreen.refreshIfOpen();
  });
  const pauseModal = new PauseModal(
    pauseRoot,
    engine,
    state,
    audio,
    settings,
    (id) => input.toggleSetting(id),
    () => compendiumModal.open(state.activeTableId),
    () => {
      engine.saveRunState(activeTable);
      audio.stopCaptureModeMusic();
      audio.stopItemShopMusic();
      audio.stopBossMusic();
      audio.setCatchMusicPaused(true);
      audio.startTitleMusic();
      titleScreen.open();
    },
    () => achievementsModal.open(state.activeTableId),
    () => tutorialModal.open(),
  );
  splashTitle = new SplashTitleModal(
    splashRoot,
    audio,
    settings,
    () => titleScreen.open(),
    () => tutorialModal.open(),
    async () => {
      await input.toggleSetting('mute');
      splashTitle.syncMuteState();
    },
    () => changelogModal.open(),
  );
  titleScreen = new TitleScreenModal(
    titleRoot,
    state,
    audio,
    (tableId) => tableRegistry.get(tableId).engine.getSavedRunSummary(tableId),
    (tableId) => {
      switchToTable(tableId);
      askedInRunIds.clear();
      audio.stopTitleMusic();
      engine.loadSavedRunState(tableId);
      if (tableId === 'table5') {
        syncDocumentTheme('table5', state.getActiveOtSiteId());
      } else if (tableId === 'table4') {
        syncDocumentTheme('table4', state.getActiveOtSiteId(), state.getActiveMockScenarioId());
      }
      wasBossArenaActive = engine.isBossArenaActive();
      audio.setCatchMusicPaused(false);
      audio.startAmbientMusic();
    },
    (tableId, resetEconomy = false) => {
      if (resetEconomy) {
        state.toolsetStore.resetTableEconomy(tableId);
      }
      switchToTable(tableId);
      askedInRunIds.clear();
      audio.stopTitleMusic();
      engine.restartGame();
      wasBossArenaActive = engine.isBossArenaActive();
      audio.setCatchMusicPaused(false);
      audio.startAmbientMusic();
    },
    (tableId) => compendiumModal.open(tableId),
    (tableId) => {
      syncAudioJukeboxForTable(tableId);
      pauseModal.openSoundFromTitle(() => {
        audio.setCatchMusicPaused(true);
      }, tableId);
    },
    (tableId) => achievementsModal.open(tableId),
    () => splashTitle.open(),
    () => changelogModal.open(),
    (tableId) => {
      martModal.openStandalone(tableId, () => {
        titleScreen.refreshIfOpen();
      });
    },
    (tableId) => {
      intelDrillModal.open(tableId, () => {
        titleScreen.refreshIfOpen();
      });
    },
  );
  const gameOverModal = new GameOverModal(
    gameOverRoot,
    state,
    audio,
    () => {
      askedInRunIds.clear();
      engine.restartGame();
      wasBossArenaActive = engine.isBossArenaActive();
      audio.setCatchMusicPaused(false);
      audio.startAmbientMusic();
    },
    () => {
      audio.stopCaptureModeMusic();
      audio.stopItemShopMusic();
      audio.stopBossMusic();
      audio.setCatchMusicPaused(true);
      audio.startTitleMusic();
      titleScreen.open();
    },
    () => {
      martModal.openStandalone(activeTable, () => {
        gameOverModal.open();
      });
    },
  );
  pauseModal.setOnOpenToolset(() => {
    martModal.openStandalone(activeTable, () => {
      pauseModal.refreshIfOpen();
    });
  });
  pauseModal.setOnOpenIntelDrill(() => {
    intelDrillModal.open(activeTable, () => {
      pauseModal.refreshIfOpen();
    });
  });
  compendiumModal.setOnOpenIntelDrill(() => {
    intelDrillModal.open(activeTable, () => {
      titleScreen.refreshIfOpen();
      pauseModal.refreshIfOpen();
    });
  });
  state.setOnMissionCompleted((report) => {
    audio.playMissionCompleteFanfare(report.grade);
    gameOverModal.open();
  });
  const isTitleOverlayOpen = (): boolean => splashTitle.getIsOpen() || titleScreen.getIsOpen();

  // Persist active run & suspend Web Audio cleanly whenever the user switches apps, locks phone, or closes tab
  const saveOnLeave = (): void => {
    if (!isTitleOverlayOpen()) {
      engine.saveRunState(activeTable);
    }
  };
  const onAppHide = (): void => {
    saveOnLeave();
    audio.setBackgroundSuspended(true);
  };
  const onAppShow = (): void => {
    audio.setBackgroundSuspended(false);
  };
  window.addEventListener('beforeunload', onAppHide);
  window.addEventListener('pagehide', onAppHide);
  window.addEventListener('pageshow', onAppShow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      onAppHide();
    } else {
      onAppShow();
    }
  });

  // Show Animated Title Screen on launch; play Title Music once unlocked and hold gameplay music until PLAY / RESUME
  audio.setCatchMusicPaused(true);
  audio.startTitleMusic();
  splashTitle.open();

  input.setOnTogglePause(() => {
    if (intelCheckModal.getIsOpen()) {
      return;
    }
    if (intelDrillModal.getIsOpen()) {
      intelDrillModal.close();
      return;
    }
    if (martModal.getIsOpen()) {
      martModal.closeAndEject();
      return;
    }
    if (changelogModal.getIsOpen()) {
      changelogModal.close();
      return;
    }
    if (tutorialModal.getIsOpen()) {
      tutorialModal.close();
      return;
    }
    if (achievementsModal.getIsOpen()) {
      achievementsModal.close();
      return;
    }
    if (compendiumModal.getIsOpen()) {
      compendiumModal.close();
      return;
    }
    if (pauseModal.isStandaloneSoundOpen()) {
      pauseModal.closeStandaloneSound();
      return;
    }
    if (isTitleOverlayOpen()) return;
    pauseModal.toggle();
  });
  input.setOnToggleCompendium(() => {
    pauseModal.forceClose();
    compendiumModal.toggle();
  });
  const openMart = (): void => {
    splashTitle.close();
    titleScreen.close();
    tutorialModal.close();
    changelogModal.close();
    intelDrillModal.forceClose();
    audio.stopTitleMusic();
    pauseModal.forceClose();
    compendiumModal.forceClose();
    audio.setCatchMusicPaused(false);
    martModal.open();
  };
  const closeMart = (): void => {
    splashTitle.close();
    titleScreen.close();
    tutorialModal.close();
    changelogModal.close();
    intelDrillModal.forceClose();
    audio.stopTitleMusic();
    martModal.forceClose();
    pauseModal.forceClose();
    compendiumModal.forceClose();
    audio.setCatchMusicPaused(false);
  };
  for (const bundle of tableRegistry.all()) {
    bundle.engine.setOnOpenItemShop(openMart);
    bundle.engine.setOnCloseItemShop(closeMart);
  }
  let debugDrawer: import('./ui/DebugDrawer').DebugDrawer | null = null;
  if (import.meta.env.DEV) {
    void import('./ui/DebugDrawer').then(({ DebugDrawer }) => {
      debugDrawer = new DebugDrawer(debugRoot, engine, state);
    });
  } else {
    debugRoot.classList.add('hidden');
  }
  const evoPickerRoot = document.createElement('div');
  evoPickerRoot.className = 'hidden';
  document.body.appendChild(evoPickerRoot);
  const evoMode = new UpgradeModeController(state, audio);
  const evoPicker = new UpgradePickerModal(evoPickerRoot, state, audio);
  const evoModeRenderer = new UpgradeModeRenderer();

  input.setIsOverlayOpen(
    () =>
      isTitleOverlayOpen() ||
      pauseModal.getIsOpen() ||
      compendiumModal.getIsOpen() ||
      martModal.getIsOpen() ||
      evoPicker.getIsOpen() ||
      gameOverModal.getIsOpen() ||
      tutorialModal.getIsOpen() ||
      changelogModal.getIsOpen() ||
      achievementsModal.getIsOpen() ||
      intelCheckModal.getIsOpen() ||
      intelDrillModal.getIsOpen(),
  );

  martModal.setOnIntelBounty(() => {
    if (intelCheckModal.getIsOpen()) return;
    martModal.suspendForSubModal();
    const question = state.knowledgeStore.selectQuestion({
      domain: getActiveKnowledgeDomain(),
      includeSharedFallback: true,
      tier: state.knowledgeStore.getPreferredTier(),
      adaptiveContext: 'armory_bounty',
      excludeIds: askedInRunIds,
    });
    askedInRunIds.add(question.id);
    intelCheckModal.open({
      kind: 'armory_bounty',
      question,
      stakesSummary: 'PASS: +120 CR  |  MISS: -40 CR (FLOOR 0)',
      onEvaluate: (isCorrect) => state.applyArmoryBountyOutcome(question, isCorrect, activeTable),
      onContinue: (isCorrect, timedOut) => {
        martModal.markIntelBountyUsed();
        martModal.resumeFromSubModal({
          headline: isCorrect
            ? 'INTEL BOUNTY VERIFIED!'
            : timedOut
              ? 'BOUNTY TIMED OUT'
              : 'INTEL BOUNTY MISSED',
          detail: isCorrect
            ? '+120 CR credited to Armory balance.'
            : 'Intel review logged — keep sharpening your TTPs!',
        });
      },
    });
  });

  martModal.setOnUpgradeCoreSelected(() => {
    const candidates = getUnupgradedCandidates(state, activeTable);
    if (candidates.length === 0) return;
    martModal.suspendForSubModal();
    evoPicker.open(
      candidates,
      (chosen) => {
        const ok = state.purchaseConsumable('upgradeCore');
        if (!ok) {
          martModal.resumeFromSubModal();
          return;
        }
        state.upgradeModeQueued = false;
        audio.playItemShopBuy();
        engine.ejectFromItemShop();
        evoMode.startHunt(chosen);
      },
      () => {
        martModal.resumeFromSubModal({
          headline: 'Changed your mind?',
          detail: 'Pick another item or mod, or press LEAVE.',
        });
      },
      '← BACK TO ARMORY',
    );
  });

  // Expose live handles strictly in local dev builds for debugging
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__pinball = {
      engine,
      state,
      camera,
      audio,
      settings,
      splashTitle,
      titleScreen,
      tutorialModal,
      changelogModal,
      martModal,
      pauseModal,
      compendiumModal,
      intelCheckModal,
      intelDrillModal,
      evoMode,
    };
  }

  let accumulatorMs = 0;
  let lastFrameMs = performance.now();
  let telemetryAccumMs = 0;

  const loop = (nowMs: number): void => {
    const rawDelta = nowMs - lastFrameMs;
    lastFrameMs = nowMs;
    const dtMs = Math.min(MAX_FRAME_DELTA_MS, Math.max(0, rawDelta));

    input.update(dtMs);

    const isMorphingFreeze =
      !isTitleOverlayOpen() &&
      evoMode.phase === 'MORPHING' &&
      state.phase === 'PLAYING' &&
      !engine.isBossArenaActive();

    if (!isTitleOverlayOpen() && (state.phase === 'READY' || state.phase === 'PLAYING')) {
      state.upgradeModeActive = evoMode.isActive();
      if (isMorphingFreeze) {
        accumulatorMs = 0;
      } else {
        const speedScale = state.phase === 'PLAYING' ? state.getBallSpeedScale() : 1;
        accumulatorMs = Math.min(MAX_FRAME_DELTA_MS * 1.5, accumulatorMs + dtMs * speedScale);
        while (accumulatorMs >= FIXED_DT_MS) {
          if (state.phase === 'READY' || state.phase === 'PLAYING') {
            engine.step(FIXED_DT_MS);
          }
          accumulatorMs -= FIXED_DT_MS;
        }
      }

      // Trigger Classic Upgrade Mode Picker or Capture Beacon Capture Mode whenever queued
      const busyCheck = engine as unknown as {
        whirlpool?: { phase: string };
        catchMode?: { phase: string };
        tableBoss1Boss?: { phase: string };
        volcanoRoulette?: { phase: string };
        teslaRoulette?: { phase: string };
        fireCatch?: { phase: string };
        fireBoss?: { active: boolean };
        catchEncounter?: { active: boolean };
        skywayBoss?: { active: boolean };
        dynamoBoss?: { phase: string };
        startCatchModeFromLure?: () => boolean;
      };
      const isTableEventBusy =
        (busyCheck.whirlpool !== undefined && busyCheck.whirlpool.phase !== 'IDLE') ||
        (busyCheck.catchMode !== undefined && busyCheck.catchMode.phase !== 'IDLE') ||
        (busyCheck.tableBoss1Boss !== undefined && busyCheck.tableBoss1Boss.phase !== 'IDLE') ||
        (busyCheck.volcanoRoulette !== undefined && busyCheck.volcanoRoulette.phase !== 'IDLE') ||
        (busyCheck.teslaRoulette !== undefined && busyCheck.teslaRoulette.phase !== 'IDLE') ||
        (busyCheck.fireCatch !== undefined && busyCheck.fireCatch.phase !== 'IDLE') ||
        Boolean(busyCheck.fireBoss?.active) ||
        Boolean(busyCheck.catchEncounter?.active) ||
        Boolean(busyCheck.skywayBoss?.active) ||
        Boolean(busyCheck.dynamoBoss && busyCheck.dynamoBoss.phase !== 'ANCHOR');
      if (
        !isMorphingFreeze &&
        state.captureModeQueued &&
        state.phase === 'PLAYING' &&
        !isTableEventBusy &&
        !engine.isBossArenaActive() &&
        !evoMode.isActive() &&
        !evoPicker.getIsOpen()
      ) {
        const started = busyCheck.startCatchModeFromLure?.() ?? false;
        if (started) {
          state.captureModeQueued = false;
        }
      }
      if (
        !isMorphingFreeze &&
        state.upgradeModeQueued &&
        state.phase === 'PLAYING' &&
        !isTableEventBusy &&
        !engine.isBossArenaActive() &&
        !evoMode.isActive() &&
        !evoPicker.getIsOpen()
      ) {
        state.upgradeModeQueued = false;
        const candidates = getUpgradableCandidates(state, activeTable);
        if (candidates.length > 0) {
          evoPicker.open(
            candidates,
            (chosen) => evoMode.startHunt(chosen),
            () => {
              state.addScore(2000, false, 180, 420, '#FFE066');
            },
          );
        }
      }

      if (evoMode.isActive() && state.phase === 'PLAYING' && !engine.isBossArenaActive()) {
        if (isMorphingFreeze) {
          evoMode.step(dtMs, []);
        } else {
          const multi = (engine as unknown as { balls?: { body: { position: { x: number; y: number } } }[] }).balls;
          const positions = multi && multi.length > 0 ? multi.map((b) => b.body.position) : [engine.ball.position];
          evoMode.step(dtMs, positions);
        }
      }
      state.upgradeModeActive = evoMode.isActive();

      // Boss Pre-Breach Check edge trigger (false -> true on any active table)
      const bossNowActive = engine.isBossArenaActive();
      if (
        !wasBossArenaActive &&
        bossNowActive &&
        state.phase === 'PLAYING' &&
        state.knowledgeStore.isInRunChecksEnabled() &&
        !intelCheckModal.getIsOpen() &&
        !intelDrillModal.getIsOpen() &&
        !isTitleOverlayOpen()
      ) {
        if (state.pauseGame()) {
          engine.releaseAllFlippers();
          audio.setCatchMusicPaused(true);
          const question = state.knowledgeStore.selectQuestion({
            domain: getActiveKnowledgeDomain(),
            includeSharedFallback: true,
            tier: state.knowledgeStore.getPreferredTier(),
            adaptiveContext: 'boss_breach',
            preferredPillars: ['apt_malware', 'mitre_ttp'],
            excludeIds: askedInRunIds,
          });
          askedInRunIds.add(question.id);
          intelCheckModal.open({
            kind: 'boss_breach',
            question,
            stakesSummary: 'PASS: +2 DMG · EXPOSED 6S · +8S  |  MISS: +2 HP · -5S',
            onEvaluate: (isCorrect) => state.applyBossBreachOutcome(question, isCorrect),
            onContinue: (isCorrect) => {
              engine.syncHardwareMods();
              if (isCorrect) {
                engine.bossArena.applyIntelBreachBuff();
              } else {
                engine.bossArena.applyIntelBreachPenalty();
              }
              audio.setCatchMusicPaused(false);
              state.resumeGame();
            },
          });
        }
      }
      wasBossArenaActive = bossNowActive;
    } else {
      wasBossArenaActive = engine.isBossArenaActive();
      accumulatorMs = 0;
      if (
        isTitleOverlayOpen() ||
        state.phase === 'BONUS_TALLY' ||
        state.phase === 'GAME_OVER'
      ) {
        if (evoMode.isActive()) {
          evoMode.reset();
        }
        state.upgradeModeActive = false;
        if (evoPicker.getIsOpen()) {
          evoPicker.close();
        }
        state.upgradeModeQueued = false;
        state.captureModeQueued = false;
      }
    }

    const readyToAdvance = isTitleOverlayOpen() || isMorphingFreeze ? false : state.updateTimers(dtMs);
    if (readyToAdvance) {
      const outcome = state.advanceAfterDrain();
      if (outcome === 'NEXT_BALL') {
        evoMode.reset();
        state.upgradeModeActive = false;
        evoPicker.close();
        state.upgradeModeQueued = false;
        state.captureModeQueued = false;
        engine.spawnBallInPlunger();
      } else if (outcome === 'GAME_OVER') {
        gameOverModal.open();
      }
    }
    if (state.phase !== 'GAME_OVER' && gameOverModal.getIsOpen()) {
      gameOverModal.close();
    }

    const activeEngine = getActiveBundle().engine;
    const camTarget = activeEngine.getCameraTarget?.() ?? {
      position: engine.ball.position,
      velocity: engine.ball.velocity,
      isMultiball: false,
    };
    camera.update(
      camTarget.position,
      camTarget.velocity,
      !camTarget.isMultiball && activeEngine.isBallInPlungerLane(),
      dtMs,
      engine.tuning.cameraLerp,
      Boolean(camTarget.isMultiball),
    );

    const anyModalOpen =
      isTitleOverlayOpen() ||
      pauseModal.getIsOpen() ||
      compendiumModal.getIsOpen() ||
      martModal.getIsOpen() ||
      evoPicker.getIsOpen() ||
      gameOverModal.getIsOpen() ||
      tutorialModal.getIsOpen() ||
      changelogModal.getIsOpen() ||
      achievementsModal.getIsOpen() ||
      intelCheckModal.getIsOpen() ||
      intelDrillModal.getIsOpen();
    haptics.syncProxyOverlay(state.phase === 'PLAYING' && !anyModalOpen);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (engine.isBossArenaActive()) {
      bossArenaRenderer.render(ctx, engine.bossArena, state);
    } else {
      getActiveBundle().render(ctx, state, camera);
      const activeObj = state.mission.getCurrentObjective();
      const showBeacon =
        activeObj &&
        !anyModalOpen &&
        state.phase === 'PLAYING' &&
        !evoMode.isActive();
      const beaconAnchors = showBeacon
        ? (activeEngine.getMissionFeatureAnchors?.(activeObj.primaryTarget) ?? [])
        : [];
      if (activeObj && beaconAnchors.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
        ctx.clip();
        ctx.translate(0, HUD_HEIGHT - camera.cameraY);
        renderMissionBeaconsWorld(ctx, beaconAnchors, activeObj.targetHint, nowMs);
        ctx.restore();
      }
      evoModeRenderer.render(ctx, evoMode, camera, Boolean(state.banner));
    }
    const suppressReadyPrompt = Boolean(
      (
        activeEngine as unknown as {
          isOtFacilitySelectorOpen?: () => boolean;
          isScenarioSelectorOpen?: () => boolean;
        }
      ).isOtFacilitySelectorOpen?.() ||
        (activeEngine as unknown as { isScenarioSelectorOpen?: () => boolean })
          .isScenarioSelectorOpen?.(),
    );
    hudRenderer.render(
      ctx,
      state,
      settings,
      engine.isBallInPlungerLane(),
      engine.isBossArenaActive(),
      suppressReadyPrompt,
    );
    if (!engine.isBossArenaActive() && !anyModalOpen && state.phase === 'PLAYING' && !evoMode.isActive()) {
      const activeObj = state.mission.getCurrentObjective();
      if (activeObj) {
        const beaconAnchors = activeEngine.getMissionFeatureAnchors?.(activeObj.primaryTarget) ?? [];
        if (beaconAnchors.length > 0) {
          renderMissionEdgeIndicator(
            ctx,
            beaconAnchors,
            activeObj.targetHint,
            camera.cameraY,
            CANVAS_WIDTH,
            PLAYFIELD_VIEW_HEIGHT,
            nowMs,
          );
        }
      }
    }

    if (debugDrawer) {
      telemetryAccumMs += dtMs;
      if (telemetryAccumMs >= 66) {
        telemetryAccumMs = 0;
        debugDrawer.updateTelemetry();
      }
    }

    window.requestAnimationFrame(loop);
  };

  window.requestAnimationFrame(loop);
}

bootstrap();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      // Ignore SW registration failures in restricted environments
    });
  });
}
