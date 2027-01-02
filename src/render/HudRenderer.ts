import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  GAME_RULES,
  HUD_HEIGHT,
} from '../config/constants';
import {
  CREW_SYNC_STAGES,
  getFieldConsumableSpec,
  getMockScenarioSpec,
  getOtIcsSiteSpec,
} from '../config/cptConfig';
import { getEffectiveTablePalette, PALETTE, TABLE_THEMES } from '../config/palette';
import type { GameState } from '../game/GameState';
import type { HudSettings } from '../game/types';
import { drawCrewSyncCoreIcon, getCrewSyncCoreSpec } from './CrewSyncBallSprites';
import { drawPixelText, formatTimerClock, measurePixelTextWidth } from './PixelFont';

export interface HudButtonRect {
  id: 'mute' | 'pause' | 'compendium';
  x: number;
  y: number;
  w: number;
  h: number;
}

export const HUD_BUTTONS: readonly HudButtonRect[] = [
  { id: 'compendium', x: 116, y: 8, w: 46, h: 26 },
  { id: 'pause', x: 310, y: 8, w: 42, h: 48 },
  { id: 'mute', x: 240, y: 37, w: 66, h: 19 },
];

export const NUDGE_BUTTON = {
  x: 105,
  y: 604,
  w: 112,
  h: 30,
} as const;

export const BOSS_ARENA_NUDGE_BUTTON = {
  x: 124,
  y: 608,
  w: 112,
  h: 26,
} as const;

export const HUD_POCKET_PILL_RECT = {
  x: 10,
  y: 606,
  w: 88,
  h: 26,
} as const;

export function getNudgeButtonRect(
  inBossArena = false,
): { x: number; y: number; w: number; h: number } {
  return inBossArena ? BOSS_ARENA_NUDGE_BUTTON : NUDGE_BUTTON;
}

export class HudRenderer {
  render(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
    inPlungerLane: boolean,
    inBossArena = false,
    suppressReadyPrompt = false,
  ): void {
    this.drawDmdBezel(ctx, state, settings);
    this.drawMissionObjectiveTicker(ctx, state, settings);
    this.drawBottomNudgeButton(ctx, state, settings, inPlungerLane && !inBossArena, inBossArena);
    this.drawPocketConsumablePill(ctx, state, settings, inBossArena);
    this.drawBannersAndPrompts(ctx, state, settings, inPlungerLane && !inBossArena, suppressReadyPrompt);

    if (settings.crtScanlines) {
      this.drawCrtScanlines(ctx);
    }
  }

  private drawMissionObjectiveTicker(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
  ): void {
    if (state.phase === 'PAUSED' || state.phase === 'ITEM_SHOP' || state.phase === 'GAME_OVER') {
      return;
    }
    const t = getEffectiveTablePalette(settings.theme, state.getActiveOtSiteId());
    const mState = state.mission.getState();
    const obj = state.mission.getCurrentObjective();
    const counts = state.mission.getPhaseCounts();

    const barY = HUD_HEIGHT;
    const barH = 18;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
    ctx.fillRect(0, barY, CANVAS_WIDTH, barH);
    ctx.fillStyle = t.accentPrimary;
    ctx.fillRect(0, barY + barH - 1, CANVAS_WIDTH, 1);

    if (!obj || mState.phase === 'COMPLETE') {
      drawPixelText(ctx, 'MISSION COMPLETE · AAR READY', CANVAS_WIDTH / 2, barY + 6, '#8CE673', 1, 'center');
      ctx.restore();
      return;
    }

    // Left phase badge
    const isPost = mState.phase === 'POST_MISSION';
    const urgent = isPost && mState.postStageRemainingMs <= 7000;
    const pulseOn = Math.floor(performance.now() / 220) % 2 === 0;
    const phaseBg = isPost
      ? urgent && pulseOn
        ? '#E04848'
        : '#9E3422'
      : mState.phase === 'EXEC'
        ? '#2F5DA8'
        : t.accentPrimaryDark;
    const phaseText =
      mState.phase === 'PREP'
        ? `PREP ${Math.min(7, counts.prepDone + 1)}/7`
        : mState.phase === 'EXEC'
          ? `EXEC ${Math.min(5, counts.execDone + 1)}/5`
          : `POST ${Math.min(4, counts.postDone + 1)}/4`;

    ctx.fillStyle = phaseBg;
    ctx.fillRect(4, barY + 3, 56, 12);
    ctx.strokeStyle = t.white;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(4.5, barY + 3.5, 55, 11);
    drawPixelText(ctx, phaseText, 32, barY + 6, PALETTE.WHITE, 1, 'center');

    // Center active objective short label + pulsing highlighted target feature pill
    const shortEndX = 64 + measurePixelTextWidth(obj.shortLabel, 1) + 4;
    drawPixelText(ctx, obj.shortLabel, 64, barY + 6, PALETTE.WHITE, 1, 'left', t.outline);

    const featMaxRight = isPost
      ? CANVAS_WIDTH - 46
      : CANVAS_WIDTH - 10 - obj.requiredHits * 8 - (state.activeTableId === 'table5' ? 62 : 0);
    const featText = `▸${obj.targetHint}`;
    const featW = measurePixelTextWidth(featText, 1) + 6;
    if (shortEndX + featW <= featMaxRight) {
      ctx.fillStyle = pulseOn ? '#3D310A' : '#1A2D42';
      ctx.fillRect(shortEndX, barY + 3, featW, 12);
      ctx.strokeStyle = pulseOn ? '#FFE066' : t.accentPrimary;
      ctx.lineWidth = 1;
      ctx.strokeRect(shortEndX + 0.5, barY + 3.5, featW - 1, 11);
      drawPixelText(
        ctx,
        featText,
        shortEndX + 3,
        barY + 6,
        pulseOn ? '#FFF6B8' : t.charge,
        1,
        'left',
        t.outline,
      );
    }

    // Right: countdown timer (POST) or OT site tag + progress pips
    if (isPost) {
      const clk = formatTimerClock(mState.postStageRemainingMs, 1);
      drawPixelText(
        ctx,
        clk,
        CANVAS_WIDTH - 6,
        barY + 6,
        urgent ? '#FFE066' : '#FFD1A6',
        1,
        'right',
        t.outline,
      );
    } else {
      const pipsStartX = CANVAS_WIDTH - 6 - obj.requiredHits * 8;
      for (let i = 0; i < obj.requiredHits; i++) {
        const px = pipsStartX + i * 8;
        const filled = i < mState.objectiveProgress;
        ctx.fillStyle = filled ? '#FFE066' : '#1E293B';
        ctx.fillRect(px, barY + 5, 6, 7);
        ctx.strokeStyle = filled ? '#FFF9D6' : t.muted;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(px + 0.4, barY + 5.4, 5.2, 6.2);
      }
      if (state.activeTableId === 'table5') {
        const site = getOtIcsSiteSpec(state.getActiveOtSiteId());
        drawPixelText(
          ctx,
          site.hudTag,
          pipsStartX - 5,
          barY + 6,
          t.charge,
          1,
          'right',
          t.outline,
        );
      } else if (state.activeTableId === 'table4') {
        const scenario = getMockScenarioSpec(state.getActiveMockScenarioId());
        drawPixelText(
          ctx,
          scenario.hudTag,
          pipsStartX - 5,
          barY + 6,
          scenario.accentColor,
          1,
          'right',
          t.outline,
        );
      }
    }

    ctx.restore();
  }

  private drawDmdBezel(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
  ): void {
    const t = getEffectiveTablePalette(settings.theme, state.getActiveOtSiteId());

    // Outer bezel background (y: 0..64)
    ctx.fillStyle = t.base;
    ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);

    // Outer accent bezel border
    ctx.fillStyle = t.accentPrimary;
    ctx.fillRect(0, 0, CANVAS_WIDTH, 2);
    ctx.fillRect(0, HUD_HEIGHT - 2, CANVAS_WIDTH, 2);
    ctx.fillRect(0, 0, 2, HUD_HEIGHT);
    ctx.fillRect(CANVAS_WIDTH - 2, 0, 2, HUD_HEIGHT);

    // Recessed DMD screen well
    ctx.fillStyle = t.recess;
    ctx.fillRect(6, 5, CANVAS_WIDTH - 12, HUD_HEIGHT - 10);
    ctx.strokeStyle = t.accentPrimaryDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(6.5, 5.5, CANVAS_WIDTH - 13, HUD_HEIGHT - 11);

    // Subtle DMD vertical dividers
    ctx.fillStyle = t.outline;
    ctx.fillRect(166, 7, 1, HUD_HEIGHT - 14);
    ctx.fillRect(236, 7, 1, HUD_HEIGHT - 14);

    // LEFT SECTION: Comma-Formatted Score + Hi + Bold Credit Pill Emblem
    drawPixelText(ctx, 'SCORE', 11, 8, t.muted, 1, 'left');
    if (state.easyMode) {
      ctx.fillStyle = '#1E7A46';
      ctx.fillRect(42, 6, 30, 8);
      ctx.strokeStyle = '#8CE6A8';
      ctx.lineWidth = 1;
      ctx.strokeRect(42.5, 6.5, 29, 7);
      drawPixelText(ctx, 'EASY', 57, 8, '#F4FFF7', 1, 'center');
    }
    const scoreStr = state.score.toLocaleString('en-US');
    const scoreScale = measurePixelTextWidth(scoreStr, 2) <= 102 ? 2 : 1.5;
    drawPixelText(
      ctx,
      scoreStr,
      11,
      scoreScale === 2 ? 16 : 18,
      PALETTE.WHITE,
      scoreScale,
      'left',
      t.outline,
    );

    const hiStr = `HI ${state.highScore.toLocaleString('en-US')}`;
    drawPixelText(ctx, hiStr, 11, 30, '#BFD2DE', 1, 'left');

    // Bold golden Credit pill emblem
    const credits = state.shopStore.getBalance();
    const cashStr = credits.toLocaleString('en-US');
    const cashW = Math.min(82, Math.max(36, 17 + measurePixelTextWidth(cashStr, 1) + 5));
    const cashX = 11;
    const cashY = 40;
    const cashH = 15;
    ctx.fillStyle = '#2B2106';
    ctx.fillRect(cashX, cashY, cashW, cashH);
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cashX + 0.5, cashY + 0.5, cashW - 1, cashH - 1);
    // Crisp mini gold coin emblem with C credit mark
    ctx.fillStyle = '#F2C94C';
    ctx.beginPath();
    ctx.arc(cashX + 8, cashY + 7.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B2904';
    ctx.fillRect(cashX + 6.5, cashY + 5, 3, 1.2);
    ctx.fillRect(cashX + 6.5, cashY + 5, 1.2, 5);
    ctx.fillRect(cashX + 6.5, cashY + 8.8, 3, 1.2);
    drawPixelText(ctx, cashStr, cashX + 16, cashY + 5, '#FFF6C2', 1, 'left', '#1A1202');

    if (state.isTilted) {
      const tiltClock = formatTimerClock(state.tiltLockRemainingMs, 1);
      drawPixelText(ctx, `LOCK ${tiltClock}`, 162, 45, t.danger, 1, 'right');
    } else if (state.phase === 'PAUSED') {
      drawPixelText(ctx, 'PAUSED', 162, 45, t.white, 1, 'right');
    } else if (state.phase === 'ITEM_SHOP') {
      drawPixelText(ctx, 'ARMORY', 162, 45, t.accentSecondary, 1, 'right');
    } else if (state.itemShopOpen) {
      const pulse = Math.floor(performance.now() / 220) % 2 === 0;
      drawPixelText(
        ctx,
        'ARMORY:ON',
        162,
        45,
        pulse ? t.white : t.accentSecondary,
        1,
        'right',
      );
    } else if (state.guaranteedCaptureActive) {
      drawPixelText(ctx, 'PERF-LK', 162, 45, PALETTE.PURPLE, 1, 'right');
    } else if (state.creditBoostActive) {
      drawPixelText(ctx, 'CRED 2X', 162, 45, t.charge, 1, 'right');
    } else if (state.captureModeQueued) {
      drawPixelText(ctx, 'HUNT ON', 162, 45, t.accentSecondary, 1, 'right');
    } else if (state.powerBoostActive) {
      drawPixelText(ctx, 'X-ATK 2X', 162, 45, t.accentSecondary, 1, 'right');
    } else if (state.skillShotRemainingMs > 0) {
      const skillClock = formatTimerClock(state.skillShotRemainingMs, 1);
      drawPixelText(ctx, `SKILL ${skillClock}`, 162, 45, t.accentSecondary, 1, 'right');
    } else {
      const equippedCount = state.toolsetStore.getEquippedCount();
      const maxSlots = state.toolsetStore.getMaxEquippedPerks();
      drawPixelText(ctx, `CASE:${equippedCount}/${maxSlots}`, 162, 45, t.muted, 1, 'right');
    }

    // MIDDLE SECTION: Redesigned Left-to-Right Ball Slots + Multiplier Emblem
    drawPixelText(ctx, 'BALL', 173, 8, t.muted, 1, 'left');
    drawPixelText(
      ctx,
      `${state.ballNumber}/${state.ballsTotal}`,
      232,
      8,
      t.accentPrimary,
      1,
      'right',
    );

    const ballTheme = state.getBallColorTheme();
    const slotCount = Math.min(5, state.ballsTotal);
    const slotSpacing = slotCount <= 3 ? 18 : slotCount === 4 ? 14.5 : 12;
    const slotStartX = 201 - ((slotCount - 1) * slotSpacing) * 0.5;
    const slotY = 25;
    for (let i = 0; i < slotCount; i++) {
      const sx = slotStartX + i * slotSpacing;
      const isDrained = i < state.ballNumber - 1;
      const isCurrent = i === state.ballNumber - 1;

      if (isCurrent) {
        const coreSpec = getCrewSyncCoreSpec(ballTheme.id);
        // Downward active pointer chevron above the current ball
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.moveTo(sx, slotY - 8.2);
        ctx.lineTo(sx - 3, slotY - 11.2);
        ctx.lineTo(sx + 3, slotY - 11.2);
        ctx.closePath();
        ctx.fill();

        // Crisp glowing octagonal ring framing the active Cyber-Tactical Energy Core
        ctx.strokeStyle = coreSpec.primary;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k * Math.PI) / 4;
          const hx = sx + Math.cos(a) * 7.4;
          const hy = slotY + Math.sin(a) * 7.4;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#070B14';
        ctx.beginPath();
        ctx.arc(sx, slotY, 6.2, 0, Math.PI * 2);
        ctx.fill();

        // Live active Crew Sync Nano Banana Energy Core sprite
        drawCrewSyncCoreIcon(ctx, sx, slotY, 5.7, ballTheme.id, { scale: 1.06 });
      } else if (isDrained) {
        // Offline dark octagonal socket for drained balls
        ctx.fillStyle = '#0A1018';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k * Math.PI) / 4;
          const hx = sx + Math.cos(a) * 4.2;
          const hy = slotY + Math.sin(a) * 4.2;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#253242';
        ctx.fillRect(sx - 1.5, slotY - 0.5, 3, 1);
      } else {
        // Dimmed tactical reserve hex-core for upcoming spare balls
        ctx.fillStyle = '#152233';
        ctx.strokeStyle = '#52708C';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 3;
          const hx = sx + Math.cos(a) * 4.4;
          const hy = slotY + Math.sin(a) * 4.4;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8FB2CC';
        ctx.beginPath();
        ctx.arc(sx, slotY, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const totalMult = state.getTotalMultiplier();
    const syncStage =
      CREW_SYNC_STAGES[Math.max(0, Math.min(3, state.ballColorIndex))] ?? CREW_SYNC_STAGES[0];
    const multBoxX = 172;
    const multBoxY = 38;
    ctx.fillStyle = syncStage.darkColor;
    ctx.fillRect(multBoxX, multBoxY, 60, 17);
    ctx.strokeStyle = syncStage.color;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(multBoxX + 0.5, multBoxY + 0.5, 59, 16);
    drawPixelText(
      ctx,
      `${syncStage.shortLabel} ${totalMult}X`,
      multBoxX + 30,
      multBoxY + 6,
      t.white,
      1,
      'center',
    );

    // RIGHT SECTION: Mode-Scoped ROE Indicator (Pentest & OT only; Threat Hunt & IR show ROE:FREE)
    if (state.isRoeEnforced()) {
      const roeThreshold = state.getRoeThreshold();
      const tiltPips = state.getTiltPips();
      drawPixelText(
        ctx,
        state.isTilted ? 'LOCK!' : 'ROE',
        240,
        9,
        state.isTilted ? t.danger : t.muted,
        1,
        'left',
      );

      const pipW = roeThreshold > 3 ? 10 : 12;
      const pipStep = roeThreshold > 3 ? 12 : 15;
      for (let i = 0; i < roeThreshold; i++) {
        const px = 263 + i * pipStep;
        const py = 9;
        const active = i < tiltPips;
        ctx.fillStyle = t.outline;
        ctx.fillRect(px - 1, py - 1, pipW + 2, 9);
        ctx.fillStyle = active ? t.danger : t.dangerDark;
        ctx.fillRect(px, py, pipW, 7);
      }

      ctx.fillStyle = t.outline;
      ctx.fillRect(240, 24, 66, 6);
      const fillW = Math.round((state.tiltMeter / roeThreshold) * 64);
      if (fillW > 0) {
        ctx.fillStyle = state.isTilted ? t.danger : t.dangerDark;
        ctx.fillRect(241, 25, Math.min(64, fillW), 4);
      }
    } else {
      ctx.fillStyle = '#133D26';
      ctx.fillRect(240, 8, 66, 21);
      ctx.strokeStyle = '#5CE68A';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(240.5, 8.5, 65, 20);
      drawPixelText(ctx, 'ROE:FREE', 273, 12, '#A8FFD0', 1, 'center');
      drawPixelText(ctx, 'NO TILT', 273, 21, '#68C48C', 1, 'center');
    }

    for (const btn of HUD_BUTTONS) {
      if (btn.id === 'pause') {
        this.drawCyberMenuButton(ctx, btn, state.phase === 'PAUSED', state.getBallColorTheme().id, t);
        continue;
      }
      if (btn.id === 'compendium') {
        this.drawCompendiumButton(ctx, btn, state, t);
        continue;
      }

      // Single wide master mute toggle (speaker icon + SOUND / MUTED)
      const active = !settings.muted;
      const activeColor: string = active ? t.accentSecondary : t.dangerDark;
      ctx.fillStyle = activeColor;
      ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
      ctx.strokeStyle = active ? t.white : '#FF8A8A';
      ctx.lineWidth = 1;
      ctx.strokeRect(btn.x + 0.5, btn.y + 0.5, btn.w - 1, btn.h - 1);

      const useDarkText = active && settings.theme === 'table2' && activeColor === t.accentSecondary;
      const fg = useDarkText ? '#160806' : t.white;

      // Crisp pixel speaker glyph at left of button
      const spX = btn.x + 8;
      const spY = btn.y + 5;
      ctx.fillStyle = fg;
      ctx.fillRect(spX, spY + 3, 3, 3);
      ctx.fillRect(spX + 3, spY + 2, 2, 5);
      ctx.fillRect(spX + 5, spY + 1, 1, 7);
      if (active) {
        ctx.fillRect(spX + 8, spY + 2, 1, 5);
        ctx.fillRect(spX + 10, spY + 1, 1, 7);
      } else {
        ctx.fillStyle = '#FFE0E0';
        ctx.fillRect(spX + 8, spY + 2, 1, 1);
        ctx.fillRect(spX + 9, spY + 3, 1, 1);
        ctx.fillRect(spX + 10, spY + 4, 1, 1);
        ctx.fillRect(spX + 10, spY + 2, 1, 1);
        ctx.fillRect(spX + 8, spY + 4, 1, 1);
      }

      drawPixelText(
        ctx,
        active ? 'SOUND' : 'MUTED',
        btn.x + 41,
        btn.y + 7,
        fg,
        1,
        'center',
      );
    }
  }

  private drawCompendiumButton(
    ctx: CanvasRenderingContext2D,
    btn: HudButtonRect,
    state: GameState,
    t: (typeof TABLE_THEMES)[keyof typeof TABLE_THEMES],
  ): void {
    const stats = state.missionLog.getMitreSummary();
    ctx.save();

    // Cyber-ops slate & cyan Mission Log / MITRE Codex terminal button
    ctx.fillStyle = '#0A1320';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.fillStyle = '#12263B';
    ctx.fillRect(btn.x + 1, btn.y + 1, btn.w - 2, btn.h - 2);
    ctx.strokeStyle = '#38D4EC';
    ctx.lineWidth = 1;
    ctx.strokeRect(btn.x + 0.5, btn.y + 0.5, btn.w - 1, btn.h - 1);

    // Subtle header accent bar
    ctx.fillStyle = '#1C4E69';
    ctx.fillRect(btn.x + 1, btn.y + 1, btn.w - 2, 11);

    // Mini diamond status beacon in upper-left corner
    ctx.fillStyle = '#38D4EC';
    ctx.beginPath();
    ctx.moveTo(btn.x + 7, btn.y + 3.5);
    ctx.lineTo(btn.x + 10, btn.y + 6.5);
    ctx.lineTo(btn.x + 7, btn.y + 9.5);
    ctx.lineTo(btn.x + 4, btn.y + 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E6FAFF';
    ctx.fillRect(btn.x + 6.2, btn.y + 5.7, 1.6, 1.6);

    // Crisp LOG label + live unlocked MITRE count
    drawPixelText(ctx, 'LOG', btn.x + 28, btn.y + 4, PALETTE.WHITE, 1, 'center', t.outline);
    drawPixelText(
      ctx,
      `${stats.unlockedCount}/${stats.totalCount}`,
      btn.x + btn.w / 2,
      btn.y + 15,
      '#FFE27A',
      1,
      'center',
      t.outline,
    );

    ctx.restore();
  }

  private drawCyberMenuButton(
    ctx: CanvasRenderingContext2D,
    btn: HudButtonRect,
    isPaused: boolean,
    ballTierId: string,
    t: (typeof TABLE_THEMES)[keyof typeof TABLE_THEMES],
  ): void {
    const cx = btn.x + btn.w / 2;
    const cy = btn.y + 19;
    const r = 13.5;
    const coreSpec = getCrewSyncCoreSpec(ballTierId);

    ctx.save();

    // Dark tactical command frame
    ctx.fillStyle = isPaused ? t.accentSecondaryDark : '#0F1A29';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.strokeStyle = isPaused ? '#FFE066' : coreSpec.primary;
    ctx.lineWidth = 1;
    ctx.strokeRect(btn.x + 0.5, btn.y + 0.5, btn.w - 1, btn.h - 1);

    // Octagonal tactical bezel matching the Cyber-Tactical Energy Core language
    const drawOct = (rad: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    ctx.fillStyle = '#060A10';
    drawOct(r + 1.4);
    ctx.fill();

    // Subtle Crew Sync core sprite glow behind menu bars
    drawCrewSyncCoreIcon(ctx, cx, cy, r - 0.5, coreSpec.tierId, {
      scale: 1.05,
      alpha: isPaused ? 0.85 : 0.48,
    });

    ctx.strokeStyle = isPaused ? '#FFE066' : coreSpec.primary;
    ctx.lineWidth = 1.4;
    drawOct(r);
    ctx.stroke();

    // Dark translucent inner pill so 3-bar command glyph is razor-sharp
    ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
    ctx.fillRect(Math.round(cx - 8), Math.round(cy - 7), 16, 14);
    ctx.fillStyle = isPaused ? '#FFE066' : PALETTE.WHITE;
    ctx.fillRect(Math.round(cx - 6), Math.round(cy - 5), 12, 2);
    ctx.fillRect(Math.round(cx - 6), Math.round(cy - 1), 12, 2);
    ctx.fillRect(Math.round(cx - 6), Math.round(cy + 3), 12, 2);

    drawPixelText(
      ctx,
      'MENU',
      cx,
      btn.y + 39,
      isPaused ? '#FFE066' : t.white,
      1,
      'center',
      t.outline,
    );

    ctx.restore();
  }

  private drawBottomNudgeButton(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
    inPlungerLane: boolean,
    inBossArena: boolean,
  ): void {
    if (state.phase === 'ITEM_SHOP' || state.phase === 'PAUSED' || state.phase === 'GAME_OVER') {
      return;
    }

    const t = getEffectiveTablePalette(settings.theme, state.getActiveOtSiteId());
    const tid = t.id;
    const isTableTheme = tid !== 'classic';
    const btn = getNudgeButtonRect(inBossArena);
    const canNudge = state.phase === 'PLAYING' && !inPlungerLane && !state.isTilted;
    const pressed = state.nudgeFlashMs > 0;
    const tiltPips = state.getTiltPips();
    const tiltWarn = tiltPips >= GAME_RULES.TILT_THRESHOLD - 1 && !state.isTilted;
    const yOff = pressed ? 2 : 0;
    const now = performance.now();
    const r = 11;

    const paletteByTheme = {
      table1: {
        baseLip: '#0B243B',
        body: '#123556',
        press: '#6CD6DC',
        rim: t.charge,
        icon: t.charge,
      },
      table2: {
        baseLip: '#2A0A06',
        body: '#33110B',
        press: '#FFB84D',
        rim: '#FF9F1C',
        icon: '#FFE066',
      },
      table3: {
        baseLip: '#09101E',
        body: '#111A2E',
        press: '#FFE066',
        rim: '#F2C94C',
        icon: '#5CE1E6',
      },
      table4: {
        baseLip: '#061A0F',
        body: '#113822',
        press: '#7FF5A2',
        rim: '#7FF5A2',
        icon: '#F2C94C',
      },
      table5: {
        baseLip: '#0D141E',
        body: '#1D293B',
        press: '#E6FAFF',
        rim: '#9BB0C9',
        icon: '#72D9E6',
      },
      classic: {
        baseLip: '#14161B',
        body: t.base,
        press: t.white,
        rim: t.accentPrimary,
        icon: t.white,
      },
    } as const;
    const np = paletteByTheme[tid];

    const traceCapsule = (x: number, y: number, w: number, h: number, rad: number): void => {
      const rr = Math.min(rad, h / 2, w / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.arcTo(x + w, y, x + w, y + rr, rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
      ctx.lineTo(x + rr, y + h);
      ctx.arcTo(x, y + h, x, y + h - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
      ctx.closePath();
    };

    ctx.save();

    // 1. Tactile 3D arcade push-button base lip / shadow
    ctx.fillStyle = t.outline;
    traceCapsule(btn.x - 1.5, btn.y + 2, btn.w + 3, btn.h + 2.5, r + 1.5);
    ctx.fill();

    // Recessed base lip visible when unpressed
    if (!pressed) {
      ctx.fillStyle = state.isTilted
        ? '#5C1B1B'
        : tiltWarn
          ? t.dangerDark
          : np.baseLip;
      traceCapsule(btn.x, btn.y + 3, btn.w, btn.h, r);
      ctx.fill();
    }

    const by = btn.y + yOff;

    // 2. Crisp dark outer outline
    ctx.fillStyle = t.outline;
    traceCapsule(btn.x - 1, by - 1, btn.w + 2, btn.h + 2, r + 1);
    ctx.fill();

    // 3. Main button body
    const bodyFill = state.isTilted
      ? t.dangerDark
      : pressed
        ? np.press
        : canNudge
          ? tiltWarn
            ? t.dangerDark
            : np.body
          : t.recess;
    ctx.fillStyle = bodyFill;
    traceCapsule(btn.x, by, btn.w, btn.h, r);
    ctx.fill();

    // 4. Table-themed animated fill clipped neatly inside the capsule
    if (isTableTheme && !pressed) {
      ctx.save();
      traceCapsule(btn.x + 1, by + 1, btn.w - 2, btn.h - 2, r - 1);
      ctx.clip();

      if (tid === 'table1') {
        const waveColor = state.isTilted
          ? '#732320'
          : tiltWarn
            ? '#A83B32'
            : canNudge
              ? '#1C567D'
              : '#112A42';
        const waveTopY = by + btn.h * 0.56;
        const phase = now * 0.0045;
        ctx.fillStyle = waveColor;
        ctx.beginPath();
        ctx.moveTo(btn.x, by + btn.h);
        for (let wx = btn.x; wx <= btn.x + btn.w; wx += 4) {
          const wy = waveTopY + Math.sin(wx * 0.14 - phase) * 2.2;
          ctx.lineTo(wx, wy);
        }
        ctx.lineTo(btn.x + btn.w, by + btn.h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = state.isTilted
          ? t.danger
          : tiltWarn
            ? '#F0988C'
            : canNudge
              ? t.charge
              : t.accentPrimaryDark;
        ctx.globalAlpha = canNudge ? 0.65 : 0.35;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let wx = btn.x; wx <= btn.x + btn.w; wx += 4) {
          const wy = waveTopY + Math.sin(wx * 0.14 - phase) * 2.2;
          if (wx === btn.x) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      } else if (tid === 'table2') {
        const alpha = canNudge ? 1 : 0.38;
        const outerCol = state.isTilted ? '#7D221B' : tiltWarn ? '#B52D1E' : '#C7351B';
        const innerCol = state.isTilted ? '#A63A2A' : tiltWarn ? '#E85D2E' : '#FF8C1C';
        const coreCol = state.isTilted ? '#F0988C' : '#FFE066';
        ctx.globalAlpha = alpha;
        // Back layer: flickering crimson flame tongues
        ctx.fillStyle = outerCol;
        ctx.beginPath();
        ctx.moveTo(btn.x, by + btn.h);
        for (let i = 0; i <= 14; i++) {
          const fx = btn.x + (btn.w * i) / 14;
          const flick =
            Math.sin(now * 0.015 + i * 1.45) * 3.1 + Math.cos(now * 0.023 + i * 0.9) * 1.8;
          const fy = by + btn.h * (i % 2 === 0 ? 0.56 : 0.34) + flick;
          ctx.lineTo(fx, fy);
        }
        ctx.lineTo(btn.x + btn.w, by + btn.h);
        ctx.closePath();
        ctx.fill();

        // Mid layer: brighter amber-orange licks
        ctx.fillStyle = innerCol;
        ctx.beginPath();
        ctx.moveTo(btn.x, by + btn.h);
        for (let i = 0; i <= 12; i++) {
          const fx = btn.x + (btn.w * i) / 12;
          const flick = Math.cos(now * 0.019 + i * 1.9) * 2.4;
          const fy = by + btn.h * (i % 2 === 0 ? 0.78 : 0.56) + flick;
          ctx.lineTo(fx, fy);
        }
        ctx.lineTo(btn.x + btn.w, by + btn.h);
        ctx.closePath();
        ctx.fill();

        // Rising golden ember motes
        ctx.fillStyle = coreCol;
        for (let i = 0; i < 6; i++) {
          const life = ((now * 0.0011 + i * 0.21) % 1);
          const ex = btn.x + 12 + ((i * 19) % (btn.w - 24)) + Math.sin(now * 0.008 + i * 2) * 3;
          const ey = by + btn.h - 2 - life * (btn.h - 4);
          ctx.globalAlpha = alpha * (1 - life) * 0.9;
          ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
        }
      } else if (tid === 'table3') {
        const alpha = canNudge ? 1 : 0.36;
        // Subtle pulsing bottom plasma floor
        const pGrad = ctx.createLinearGradient(0, by + btn.h, 0, by + btn.h * 0.3);
        pGrad.addColorStop(0, state.isTilted ? '#6E2020' : tiltWarn ? '#9C3A2C' : 'rgba(92, 225, 230, 0.38)');
        pGrad.addColorStop(1, 'rgba(92, 225, 230, 0)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(btn.x, by, btn.w, btn.h);

        // Two animated zigzag lightning arcs snapping across the capsule
        const stepBucket = Math.floor(now / 65);
        const arcSpecs = [
          { yBase: by + btn.h * 0.38, col: state.isTilted ? '#FF9E9E' : '#5CE1E6', seed: 1.7, lw: 1.4 },
          { yBase: by + btn.h * 0.72, col: state.isTilted ? '#FFD1C1' : '#FFE066', seed: 3.1, lw: 1.2 },
        ];
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const arc of arcSpecs) {
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = arc.col;
          ctx.lineWidth = arc.lw;
          ctx.beginPath();
          const segs = 10;
          for (let i = 0; i <= segs; i++) {
            const ax = btn.x + 2 + ((btn.w - 4) * i) / segs;
            const jitter =
              i === 0 || i === segs
                ? 0
                : Math.sin(stepBucket * 7.3 + i * 2.9 + arc.seed) * 4.2;
            const ay = arc.yBase + jitter;
            if (i === 0) ctx.moveTo(ax, ay);
            else ctx.lineTo(ax, ay);
          }
          ctx.stroke();
        }

        // Bright pinpoint electric sparks
        ctx.fillStyle = '#FFF8CC';
        for (let i = 0; i < 4; i++) {
          const on = ((stepBucket + i * 3) % 4) < 2;
          if (!on) continue;
          const sx = btn.x + 14 + ((stepBucket * 17 + i * 29) % (btn.w - 28));
          const sy = by + 4 + ((stepBucket * 11 + i * 13) % (btn.h - 8));
          ctx.globalAlpha = alpha * 0.9;
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        }
      } else if (tid === 'table4') {
        const alpha = canNudge ? 1 : 0.38;
        const sway = Math.sin(now * 0.0032);
        // Inner mossy emerald ambient gradient glow (zero shadowBlur)
        const gGrad = ctx.createLinearGradient(btn.x, by, btn.x, by + btn.h);
        gGrad.addColorStop(0, state.isTilted ? '#5C1B1B' : tiltWarn ? '#8A302C' : 'rgba(127, 245, 162, 0.24)');
        gGrad.addColorStop(0.55, state.isTilted ? '#3F1111' : 'rgba(20, 66, 38, 0.32)');
        gGrad.addColorStop(1, state.isTilted ? '#6E2226' : '#19542F');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = gGrad;
        ctx.fillRect(btn.x, by, btn.w, btn.h);

        // Rolling mossy botanical canopy bed along bottom rim
        ctx.fillStyle = state.isTilted ? '#6E2226' : tiltWarn ? '#9C3B38' : '#1E5E33';
        ctx.beginPath();
        ctx.moveTo(btn.x, by + btn.h);
        for (let gx = btn.x; gx <= btn.x + btn.w; gx += 6) {
          const gy = by + btn.h * 0.62 + Math.sin(gx * 0.11 + sway * 1.4) * 2.2;
          ctx.lineTo(gx, gy);
        }
        ctx.lineTo(btn.x + btn.w, by + btn.h);
        ctx.closePath();
        ctx.fill();

        // Botanical leaf silhouettes lining the bottom edge
        for (let i = 0; i < 6; i++) {
          const lx = btn.x + 12 + i * 19;
          const ly = by + btn.h - 2;
          ctx.fillStyle =
            state.isTilted
              ? '#A63A3E'
              : tiltWarn
                ? '#C7584A'
                : i % 2 === 0
                  ? '#2E914E'
                  : '#54D178';
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(Math.sin(now * 0.0036 + i * 1.15) * 0.2 + (i % 2 === 0 ? -0.34 : 0.34));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(4.6, -5.2, 0, -10.5);
          ctx.quadraticCurveTo(-4.6, -5.2, 0, 0);
          ctx.fill();
          ctx.restore();
        }

        // Drifting golden sunlit pollen / botanical spore motes
        for (let i = 0; i < 6; i++) {
          const life = (now * 0.00055 + i * 0.19) % 1;
          const mx = btn.x + 10 + ((i * 21) % (btn.w - 20)) + Math.sin(now * 0.004 + i * 1.7) * 4;
          const my = by + btn.h - 2 - life * (btn.h - 5);
          ctx.fillStyle = i % 2 === 0 ? '#FFE27A' : '#EBFFD6';
          ctx.globalAlpha = alpha * Math.sin(life * Math.PI) * 0.9;
          ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
        }
      } else if (tid === 'table5') {
        const alpha = canNudge ? 1 : 0.36;
        // Subtle horizontal brushed-steel grain lines
        ctx.globalAlpha = alpha * 0.3;
        ctx.strokeStyle = '#9BB0C9';
        ctx.lineWidth = 1;
        for (let ly = by + 5; ly < by + btn.h - 2; ly += 4) {
          ctx.beginPath();
          ctx.moveTo(btn.x, ly);
          ctx.lineTo(btn.x + btn.w, ly);
          ctx.stroke();
        }

        // Sweeping diagonal brushed-chrome metallic sheen
        const sweep = ((now * 0.055) % (btn.w + 56)) - 28;
        const sheen = ctx.createLinearGradient(btn.x + sweep - 14, by, btn.x + sweep + 14, by + btn.h);
        sheen.addColorStop(0, 'rgba(230, 250, 255, 0)');
        sheen.addColorStop(0.5, state.isTilted ? 'rgba(255, 160, 150, 0.35)' : 'rgba(230, 250, 255, 0.42)');
        sheen.addColorStop(1, 'rgba(230, 250, 255, 0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sheen;
        ctx.beginPath();
        ctx.moveTo(btn.x + sweep - 14, by);
        ctx.lineTo(btn.x + sweep + 6, by);
        ctx.lineTo(btn.x + sweep - 8, by + btn.h);
        ctx.lineTo(btn.x + sweep - 28, by + btn.h);
        ctx.closePath();
        ctx.fill();

        // Forge-weld amber & cyan micro-sparks near rim
        for (let i = 0; i < 5; i++) {
          const phase = (now * 0.0022 + i * 0.27) % 1;
          const sx = btn.x + (i % 2 === 0 ? 10 : btn.w - 10) + (i % 2 === 0 ? phase * 18 : -phase * 18);
          const sy = by + btn.h * 0.5 + Math.sin(phase * Math.PI * 2 + i) * 6;
          ctx.fillStyle = i % 2 === 0 ? '#F0A848' : '#72D9E6';
          ctx.globalAlpha = alpha * (1 - phase) * 0.95;
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        }
      }

      ctx.restore();
    }

    // 5. Top specular bevel arc when active & unpressed
    if (canNudge && !pressed) {
      ctx.strokeStyle = tiltWarn ? t.danger : np.rim;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(btn.x + r, by + 2.2);
      ctx.lineTo(btn.x + btn.w - r, by + 2.2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 6. Crisp outer rim stroke
    ctx.strokeStyle = state.isTilted
      ? t.danger
      : pressed
        ? t.white
        : canNudge
          ? tiltWarn
            ? t.danger
            : np.rim
          : t.accentPrimaryDark;
    ctx.lineWidth = 1.4;
    traceCapsule(btn.x + 0.5, by + 0.5, btn.w - 1, btn.h - 1, r);
    ctx.stroke();

    // 7. Flanking tactile theme-matched icons
    const fg = state.isTilted
      ? t.white
      : pressed
        ? t.outline
        : canNudge
          ? t.white
          : t.muted;

    for (const side of [-1, 1]) {
      const ix = side < 0 ? btn.x + 17 : btn.x + btn.w - 17;
      const iy = by + btn.h * 0.5;
      const iconCol = pressed ? t.outline : canNudge ? (tiltWarn ? '#F4B4AC' : np.icon) : t.muted;

      if (tid === 'table1') {
        ctx.strokeStyle = iconCol;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (const dy of [-2.5, 1.5]) {
          ctx.beginPath();
          ctx.arc(ix, iy + dy + 4, 5.2, -Math.PI * 0.78, -Math.PI * 0.22);
          ctx.stroke();
        }
      } else if (tid === 'table2') {
        ctx.fillStyle = iconCol;
        ctx.beginPath();
        ctx.moveTo(ix, iy - 5);
        ctx.quadraticCurveTo(ix + 4.5, iy - 0.5, ix + 3.2, iy + 3.5);
        ctx.quadraticCurveTo(ix, iy + 5.8, ix - 3.2, iy + 3.5);
        ctx.quadraticCurveTo(ix - 4.5, iy - 0.5, ix, iy - 5);
        ctx.fill();
      } else if (tid === 'table3') {
        ctx.strokeStyle = iconCol;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ix + 1.8, iy - 5);
        ctx.lineTo(ix - 2.6, iy + 0.2);
        ctx.lineTo(ix + 1.6, iy + 0.2);
        ctx.lineTo(ix - 2.0, iy + 5.2);
        ctx.stroke();
      } else if (tid === 'table4') {
        // Twin golden-amber petal droplets flanking NUDGE
        ctx.save();
        ctx.translate(ix, iy + 4.2);
        ctx.rotate(side * 0.28);
        ctx.fillStyle = iconCol;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(4.8, -3.4, 0, -10.2);
        ctx.quadraticCurveTo(-4.8, -3.4, 0, 0);
        ctx.fill();
        if (!pressed && canNudge && !tiltWarn) {
          ctx.fillStyle = '#FFF0A6';
          ctx.beginPath();
          ctx.moveTo(-0.5, -2);
          ctx.quadraticCurveTo(2.1, -4.4, -0.5, -8.2);
          ctx.quadraticCurveTo(-1.8, -4.4, -0.5, -2);
          ctx.fill();
        }
        ctx.restore();
      } else if (tid === 'table5') {
        // Forged chrome corner rivet
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(ix, iy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = iconCol;
        ctx.beginPath();
        ctx.arc(ix, iy, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = t.white;
        ctx.fillRect(Math.round(ix - 1.2), Math.round(iy - 1.2), 1.4, 1.4);
      } else {
        ctx.fillStyle = fg;
        for (const dy of [-2, 2]) {
          ctx.fillRect(ix - 1, Math.round(iy) + dy - 1, 2, 2);
          ctx.fillRect(ix - 3, Math.round(iy) + dy + 1, 2, 2);
          ctx.fillRect(ix + 1, Math.round(iy) + dy + 1, 2, 2);
        }
      }
    }

    // 8. Bold centered label
    const tiltClock = state.isTilted ? formatTimerClock(state.tiltLockRemainingMs, 1) : '';
    const label = state.isTilted ? `TILT ${tiltClock}` : 'NUDGE';
    const textY = by + (btn.h <= 26 ? 6.5 : 8);
    if (!pressed) {
      drawPixelText(ctx, label, btn.x + btn.w / 2, textY + 1, t.outline, 1.35, 'center');
    }
    drawPixelText(ctx, label, btn.x + btn.w / 2, textY, fg, 1.35, 'center');

    // 9. Compact tilt-meter warning dots nestled along the bottom center rim
    const pipTotal = GAME_RULES.TILT_THRESHOLD;
    const pipSpacing = 8;
    const pipStartX = btn.x + btn.w / 2 - ((pipTotal - 1) * pipSpacing) / 2;
    const pipY = by + btn.h - 4.5;
    for (let i = 0; i < pipTotal; i++) {
      const lit = i < tiltPips;
      ctx.fillStyle = lit ? t.danger : t.outline;
      ctx.beginPath();
      ctx.arc(pipStartX + i * pipSpacing, pipY, lit ? 2.0 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPocketConsumablePill(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
    inBossArena: boolean,
  ): void {
    if (inBossArena || state.phase !== 'PLAYING' || state.pocketConsumables.length === 0) {
      return;
    }
    const spec = getFieldConsumableSpec(state.pocketConsumables[0]);
    if (!spec) return;
    const t = getEffectiveTablePalette(settings.theme, state.getActiveOtSiteId());
    const r = HUD_POCKET_PILL_RECT;
    const pulse = Math.floor(performance.now() / 360) % 2 === 0;

    ctx.save();
    ctx.fillStyle = '#080E18';
    ctx.fillRect(r.x + 1, r.y + 2, r.w, r.h);

    ctx.fillStyle = '#112238';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = pulse ? '#FFE066' : spec.accentColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);

    // Compact key badge
    ctx.fillStyle = spec.accentColor;
    ctx.fillRect(r.x + 3, r.y + 4, 16, r.h - 8);
    drawPixelText(ctx, 'C', r.x + 11, r.y + 9, '#091321', 1, 'center');

    // Pocketed consumable tag
    drawPixelText(
      ctx,
      spec.hudTag,
      r.x + 24,
      r.y + 9,
      PALETTE.WHITE,
      1,
      'left',
      t.outline,
    );

    // Second slot dot indicator when 2/2 items pocketed
    if (state.pocketConsumables.length >= 2) {
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(r.x + r.w - 7, r.y + 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBannersAndPrompts(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    settings: HudSettings,
    inPlungerLane: boolean,
    suppressReadyPrompt = false,
  ): void {
    if (state.phase === 'ITEM_SHOP' || state.phase === 'PAUSED') return;
    const t = getEffectiveTablePalette(settings.theme, state.getActiveOtSiteId());

    if (state.banner) {
      const isGameOver = state.phase === 'GAME_OVER';
      const boxW = 240;
      const boxH = state.banner.subtext ? 40 : 26;
      const boxX = Math.round((CANVAS_WIDTH - boxW) / 2);
      const boxY = isGameOver ? 270 : 74;

      // Smooth fade-out over the last 350ms for active in-play notifications
      const fadeAlpha = isGameOver
        ? 1
        : Math.max(0, Math.min(1, state.banner.lifeMs / 350));

      ctx.save();
      if (isGameOver) {
        ctx.fillStyle = t.outline;
        ctx.fillRect(boxX + 3, boxY + 3, boxW, boxH);

        ctx.fillStyle = state.banner.bgColor;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = t.white;
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.strokeRect(boxX - 0.5, boxY - 0.5, boxW + 1, boxH + 1);
      } else {
        // Translucent overlay during active play so the ball & table remain clearly visible underneath
        ctx.globalAlpha = 0.34 * fadeAlpha;
        ctx.fillStyle = state.banner.bgColor;
        ctx.fillRect(boxX, boxY, boxW, boxH);

        ctx.globalAlpha = 0.65 * fadeAlpha;
        ctx.strokeStyle = t.white;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(boxX + 0.75, boxY + 0.75, boxW - 1.5, boxH - 1.5);
      }

      ctx.globalAlpha = (isGameOver ? 1 : 0.88) * fadeAlpha;
      drawPixelText(
        ctx,
        state.banner.text,
        CANVAS_WIDTH / 2,
        boxY + 7,
        state.banner.color,
        2,
        'center',
        t.outline,
      );

      if (state.banner.subtext) {
        drawPixelText(
          ctx,
          state.banner.subtext,
          CANVAS_WIDTH / 2,
          boxY + 25,
          t.white,
          1,
          'center',
          t.outline,
        );
      }
      ctx.restore();
      return;
    }

    if (state.phase === 'READY' && inPlungerLane && !suppressReadyPrompt) {
      const boxW = 204;
      const boxH = 26;
      const boxX = Math.round((CANVAS_WIDTH - boxW) / 2 - 12);
      const boxY = 474;

      ctx.fillStyle = t.base;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = t.accentPrimary;
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

      drawPixelText(ctx, 'DRAG PLUNGER OR HOLD SPACE', boxX + boxW / 2, boxY + 6, t.white, 1, 'center');
      drawPixelText(ctx, 'SWIPE TOP OR TAP NUDGE', boxX + boxW / 2, boxY + 15, t.muted, 1, 'center');
    }
  }

  private drawCrtScanlines(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(22, 24, 29, 0.06)';
    for (let y = 0; y < CANVAS_HEIGHT; y += 2) {
      ctx.fillRect(0, y, CANVAS_WIDTH, 1);
    }
  }
}
