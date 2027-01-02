import { HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT } from '../../config/constants';
import {
  getMockScenarioSpec,
  MOCK_MISSION_SCENARIOS,
  TABLE_FEATURE_LABELS,
  type MockScenarioSpec,
  type PinballTargetKind,
} from '../../config/cptConfig';
import type { GameState } from '../../game/GameState';
import { drawPixelText, measurePixelTextWidth } from '../PixelFont';
import { drawTable4ScenarioPreview } from './Table4ScenarioAssets';

/** Screen-space layout constants inside the 360x640 logical canvas. */
export const MOCK_SELECTOR_PANEL_RECT = {
  x: 12,
  y: 112,
  w: 288,
  h: 356,
} as const;

export const MOCK_SELECTOR_PREV_RECT = {
  x: 18,
  y: 182,
  w: 24,
  h: 68,
} as const;

export const MOCK_SELECTOR_NEXT_RECT = {
  x: 270,
  y: 182,
  w: 24,
  h: 68,
} as const;

const CRT_VIEWPORT_RECT = {
  x: 46,
  y: 148,
  w: 220,
  h: 132,
} as const;

const SHORT_TARGET_TOKEN: Record<PinballTargetKind, string> = {
  rollovers: 'LANES',
  drop_targets: 'INJECT',
  spinner_orbit: 'TELEM',
  ramp: 'RED-RAIL',
  skyway_ramp: 'BLU-RAIL',
  bumpers: 'NODES',
  center_pocket: 'SCOOP',
  armory_door: 'ARMORY',
  capture_or_boss: 'BOSS',
};

function wrapPixelLines(text: string, maxWidthPx: number, scale: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measurePixelTextWidth(candidate, scale) <= maxWidthPx) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function summarizeTopTargets(targets: readonly PinballTargetKind[]): string {
  const counts = new Map<PinballTargetKind, number>();
  for (const t of targets) {
    if (t === 'rollovers') continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => SHORT_TARGET_TOKEN[k]);
  return top.length > 0 ? top.join('/') : 'LANES';
}

function buildRouteSummary(scenario: MockScenarioSpec): string {
  const prep = summarizeTopTargets(scenario.missionProfile.prep.map((s) => s.primaryTarget));
  const exec = summarizeTopTargets(scenario.missionProfile.exec.map((s) => s.primaryTarget));
  const post = summarizeTopTargets(scenario.missionProfile.post.map((s) => s.primaryTarget));
  return `P:${prep} E:${exec} R:${post}`;
}

function drawScrew(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = '#07120B';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4E7D5E';
  ctx.beginPath();
  ctx.arc(cx - 0.4, cy - 0.4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12291A';
  ctx.fillRect(cx - 1.5, cy - 0.4, 3, 0.9);
}

function drawArrowButton(
  ctx: CanvasRenderingContext2D,
  rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  glyph: '◀' | '▶',
  held: boolean,
  accent: string,
  darkAccent: string,
): void {
  ctx.save();
  ctx.fillStyle = held ? accent : '#0D2416';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = held ? '#FFFFFF' : darkAccent;
  ctx.lineWidth = held ? 1.8 : 1.3;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

  ctx.fillStyle = held ? 'rgba(7, 26, 15, 0.25)' : 'rgba(72, 194, 106, 0.14)';
  ctx.fillRect(rect.x + 3, rect.y + 6, rect.w - 6, 2);
  ctx.fillRect(rect.x + 3, rect.y + rect.h - 8, rect.w - 6, 2);

  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.fillStyle = held ? '#071A0F' : accent;
  ctx.beginPath();
  if (glyph === '◀') {
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 4, cy - 8);
    ctx.lineTo(cx + 4, cy + 8);
  } else {
    ctx.moveTo(cx + 5, cy);
    ctx.lineTo(cx - 4, cy - 8);
    ctx.lineTo(cx - 4, cy + 8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawTable4ScenarioSelector(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  elapsedMs: number,
  switchFlashMs: number,
  leftHeld: boolean,
  rightHeld: boolean,
): void {
  const scenarioId = state.getActiveMockScenarioId();
  const scenario = getMockScenarioSpec(scenarioId);
  const scenarioIdx = Math.max(
    0,
    MOCK_MISSION_SCENARIOS.findIndex((s) => s.id === scenarioId),
  );
  const rec = state.missionLog.getMockScenarioGradeRecord(scenarioId);
  const elapsedSec = elapsedMs / 1000;
  const p = MOCK_SELECTOR_PANEL_RECT;
  const vp = CRT_VIEWPORT_RECT;

  ctx.save();

  // Dim left/center playfield while leaving the right plunger lane (x >= 306) clear
  ctx.fillStyle = 'rgba(5, 16, 10, 0.48)';
  ctx.fillRect(0, HUD_HEIGHT + 18, 306, PLAYFIELD_VIEW_HEIGHT - 18);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fillRect(p.x + 4, p.y + 4, p.w, p.h);

  // Phosphor emerald tactical CRT housing
  const housingGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
  housingGrad.addColorStop(0, '#133B22');
  housingGrad.addColorStop(0.5, '#0D2617');
  housingGrad.addColorStop(1, '#071A0F');
  ctx.fillStyle = housingGrad;
  ctx.fillRect(p.x, p.y, p.w, p.h);

  // Double bevel border trimmed by active rehearsal archetype accent
  ctx.strokeStyle = scenario.accentColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  ctx.strokeStyle = 'rgba(72, 194, 106, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 3.5, p.y + 3.5, p.w - 7, p.h - 7);

  drawScrew(ctx, p.x + 9, p.y + 9);
  drawScrew(ctx, p.x + p.w - 9, p.y + 9);
  drawScrew(ctx, p.x + 9, p.y + p.h - 9);
  drawScrew(ctx, p.x + p.w - 9, p.y + p.h - 9);

  // Header strip inside CRT bezel
  const hdrY = p.y + 14;
  ctx.fillStyle = '#05140B';
  ctx.fillRect(p.x + 14, hdrY - 2, p.w - 28, 17);
  ctx.strokeStyle = 'rgba(72, 194, 106, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 14.5, hdrY - 1.5, p.w - 29, 16);

  drawPixelText(
    ctx,
    `SIM ${scenarioIdx + 1}/${MOCK_MISSION_SCENARIOS.length}`,
    p.x + 20,
    hdrY + 3,
    '#8CE673',
    1,
    'left',
    '#040D07',
  );

  // 4 pagination LED pips centered
  const pipStartX = p.x + Math.round(p.w / 2) - 16;
  for (let i = 0; i < MOCK_MISSION_SCENARIOS.length; i++) {
    const px = pipStartX + i * 9;
    const isActive = i === scenarioIdx;
    const pSpec = MOCK_MISSION_SCENARIOS[i];
    ctx.fillStyle = isActive ? pSpec.accentColor : '#1A3B26';
    ctx.fillRect(px, hdrY + 3.5, 6, 6);
    ctx.strokeStyle = isActive ? '#FFFFFF' : 'rgba(72, 194, 106, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(px + 0.4, hdrY + 3.9, 5.2, 5.2);
  }

  const gradeLabel = rec.bestGrade ? `BEST:${rec.bestGrade}` : 'BEST:--';
  drawPixelText(
    ctx,
    gradeLabel,
    p.x + p.w - 20,
    hdrY + 3,
    rec.bestGrade ? '#FFE066' : '#7FA88B',
    1,
    'right',
    '#040D07',
  );

  // Flanking arrow buttons
  drawArrowButton(
    ctx,
    MOCK_SELECTOR_PREV_RECT,
    '◀',
    leftHeld,
    scenario.accentColor,
    scenario.accentDark,
  );
  drawArrowButton(
    ctx,
    MOCK_SELECTOR_NEXT_RECT,
    '▶',
    rightHeld,
    scenario.accentColor,
    scenario.accentDark,
  );

  // Recessed CRT screen bezel
  ctx.fillStyle = '#040D07';
  ctx.fillRect(vp.x - 2, vp.y - 2, vp.w + 4, vp.h + 4);
  ctx.strokeStyle = scenario.accentDark;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vp.x - 1.5, vp.y - 1.5, vp.w + 3, vp.h + 3);

  // Clipped scenario preview viewport
  ctx.save();
  ctx.beginPath();
  ctx.rect(vp.x, vp.y, vp.w, vp.h);
  ctx.clip();

  drawTable4ScenarioPreview(ctx, scenarioId, vp.x, vp.y, vp.w, vp.h, elapsedSec);

  // Crisp CRT scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let sy = vp.y; sy < vp.y + vp.h; sy += 2) {
    ctx.fillRect(vp.x, sy, vp.w, 1);
  }

  // Inner phosphor vignette
  const vigTop = ctx.createLinearGradient(0, vp.y, 0, vp.y + 18);
  vigTop.addColorStop(0, 'rgba(4, 13, 7, 0.55)');
  vigTop.addColorStop(1, 'rgba(4, 13, 7, 0)');
  ctx.fillStyle = vigTop;
  ctx.fillRect(vp.x, vp.y, vp.w, 18);

  const vigBot = ctx.createLinearGradient(0, vp.y + vp.h - 20, 0, vp.y + vp.h);
  vigBot.addColorStop(0, 'rgba(4, 13, 7, 0)');
  vigBot.addColorStop(1, 'rgba(4, 13, 7, 0.65)');
  ctx.fillStyle = vigBot;
  ctx.fillRect(vp.x, vp.y + vp.h - 20, vp.w, 20);

  if (switchFlashMs > 0) {
    const ratio = Math.min(1, switchFlashMs / 160);
    ctx.fillStyle = `rgba(180, 255, 205, ${0.46 * ratio})`;
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    ctx.fillStyle = `rgba(7, 26, 15, ${0.65 * ratio})`;
    for (let i = 0; i < 6; i++) {
      const bandY = vp.y + ((i * 23 + Math.floor(elapsedMs * 0.7)) % vp.h);
      ctx.fillRect(vp.x, bandY, vp.w, 3);
    }
  }

  const ledPulse = Math.floor(elapsedMs / 420) % 2 === 0;
  ctx.fillStyle = 'rgba(5, 16, 10, 0.8)';
  ctx.fillRect(vp.x + 5, vp.y + 5, 42, 11);
  ctx.fillStyle = ledPulse ? '#48C26A' : '#1E5E31';
  ctx.fillRect(vp.x + 9, vp.y + 8.5, 4, 4);
  drawPixelText(ctx, 'SIM', vp.x + 17, vp.y + 7, '#D6FFE0', 1, 'left');

  ctx.restore();

  // Scenario nameplate
  const centerX = p.x + p.w / 2;
  const nameScale = measurePixelTextWidth(scenario.marqueeLabel, 1.5) <= p.w - 28 ? 1.5 : 1;
  drawPixelText(
    ctx,
    scenario.marqueeLabel,
    centerX,
    vp.y + vp.h + 11,
    scenario.accentColor,
    nameScale,
    'center',
    '#040D07',
  );

  const safeTagline = scenario.tagline.toUpperCase().replace(/&/g, '+').replace(/·/g, '-');
  const tagLines = wrapPixelLines(safeTagline, p.w - 30, 1).slice(0, 2);
  let tagY = vp.y + vp.h + 26;
  for (const line of tagLines) {
    drawPixelText(ctx, line, centerX, tagY, '#C0E0C8', 1, 'center', '#040D07');
    tagY += 9;
  }

  // Live Tasking Briefing Strip
  const taskX = p.x + 14;
  const taskY = p.y + 218;
  const taskW = p.w - 28;
  const taskH = 86;
  ctx.fillStyle = '#06150C';
  ctx.fillRect(taskX, taskY, taskW, taskH);
  ctx.strokeStyle = scenario.accentDark;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(taskX + 0.5, taskY + 0.5, taskW - 1, taskH - 1);

  ctx.fillStyle = 'rgba(72, 194, 106, 0.08)';
  ctx.fillRect(taskX + 1, taskY + 1, taskW - 2, 13);
  drawPixelText(ctx, 'REHEARSAL QUEUE - 16 STEPS', taskX + 6, taskY + 4, '#8CE673', 1, 'left');
  drawPixelText(ctx, 'ROE ON', taskX + taskW - 6, taskY + 4, '#FF8A75', 1, 'right');

  const activeObj = state.mission.getCurrentObjective();
  const prep1Label = activeObj
    ? `${activeObj.phase === 'PREP' ? `P${activeObj.index + 1}` : activeObj.phase}: ${activeObj.shortLabel}`
    : 'P1: COMPLETE';
  const prep1Hint = activeObj
    ? activeObj.actionInstruction
    : `HIT ${TABLE_FEATURE_LABELS.table4.drop_targets}`;
  drawPixelText(ctx, prep1Label, taskX + 6, taskY + 20, '#FFFFFF', 1, 'left');
  drawPixelText(ctx, prep1Hint, taskX + 6, taskY + 30, scenario.accentColor, 1, 'left');

  ctx.fillStyle = 'rgba(72, 194, 106, 0.2)';
  ctx.fillRect(taskX + 6, taskY + 42, taskW - 12, 1);

  drawPixelText(
    ctx,
    `EXEC TTPS: ${scenario.mitreCodes.join(' / ')}`,
    taskX + 6,
    taskY + 48,
    '#FFE066',
    1,
    'left',
  );

  drawPixelText(ctx, buildRouteSummary(scenario), taskX + 6, taskY + 59, '#B0D4B9', 1, 'left');

  const shortDomainMap = {
    mock_hunt: 'THREAT HUNTING',
    mock_pentest: 'OFFENSIVE OPS',
    mock_ir: 'INCIDENT RESP',
    mock_ot: 'SCADA / ICS',
  } as const;
  drawPixelText(
    ctx,
    `ALL 12 PERKS · ${shortDomainMap[scenario.id]}`,
    taskX + 6,
    taskY + 71,
    '#7CE8A0',
    1,
    'left',
  );

  // Footer control bar
  const footY = p.y + p.h - 42;
  const footX = p.x + 14;
  const footW = p.w - 28;
  const pulseOn = Math.floor(elapsedMs / 500) % 2 === 0;
  ctx.fillStyle = '#071A0F';
  ctx.fillRect(footX, footY, footW, 28);
  ctx.strokeStyle = pulseOn ? scenario.accentColor : 'rgba(72, 194, 106, 0.38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(footX + 0.5, footY + 0.5, footW - 1, 27);

  drawPixelText(ctx, 'L-FLIP / R-FLIP : CYCLE SIM', centerX, footY + 6, '#DCF5E2', 1, 'center');
  drawPixelText(
    ctx,
    'PULL PLUNGER OR SPACE TO DEPLOY',
    centerX,
    footY + 17,
    pulseOn ? '#FFE066' : '#8CE673',
    1,
    'center',
  );

  ctx.restore();
}
