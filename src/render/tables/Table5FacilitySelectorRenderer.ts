import { HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT } from '../../config/constants';
import {
  getOtIcsSiteSpec,
  OT_ICS_SITES,
  TABLE_FEATURE_LABELS,
  type OtIcsSiteSpec,
  type PinballTargetKind,
} from '../../config/cptConfig';
import type { GameState } from '../../game/GameState';
import { drawPixelText, measurePixelTextWidth } from '../PixelFont';
import { drawTable5FacilityPreview } from './Table5FacilityAssets';

/** Screen-space layout constants inside the 360x640 logical canvas. */
export const OT_SELECTOR_PANEL_RECT = {
  x: 12,
  y: 112,
  w: 288,
  h: 356,
} as const;

export const OT_SELECTOR_PREV_RECT = {
  x: 18,
  y: 182,
  w: 24,
  h: 68,
} as const;

export const OT_SELECTOR_NEXT_RECT = {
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
  drop_targets: 'BREAKER',
  spinner_orbit: 'SPINNER',
  ramp: 'BUSWAY',
  skyway_ramp: 'GIRDER',
  bumpers: 'RELAYS',
  center_pocket: 'LOCK',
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

function buildRouteSummary(site: OtIcsSiteSpec): string {
  const prep = summarizeTopTargets(site.missionProfile.prep.map((s) => s.primaryTarget));
  const exec = summarizeTopTargets(site.missionProfile.exec.map((s) => s.primaryTarget));
  const post = summarizeTopTargets(site.missionProfile.post.map((s) => s.primaryTarget));
  return `P:${prep} E:${exec} R:${post}`;
}

function drawScrew(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = '#0A0E14';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6D7F94';
  ctx.beginPath();
  ctx.arc(cx - 0.4, cy - 0.4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1E252E';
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
  ctx.fillStyle = held ? accent : '#161C24';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = held ? '#FFFFFF' : darkAccent;
  ctx.lineWidth = held ? 1.8 : 1.3;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

  // Subtle horizontal grip grooves
  ctx.fillStyle = held ? 'rgba(11, 15, 20, 0.25)' : 'rgba(152, 170, 191, 0.12)';
  ctx.fillRect(rect.x + 3, rect.y + 6, rect.w - 6, 2);
  ctx.fillRect(rect.x + 3, rect.y + rect.h - 8, rect.w - 6, 2);

  // Crisp triangle arrow
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.fillStyle = held ? '#0B0F14' : accent;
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

export function drawTable5FacilitySelector(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  elapsedMs: number,
  switchFlashMs: number,
  leftHeld: boolean,
  rightHeld: boolean,
): void {
  const siteId = state.getActiveOtSiteId();
  const site = getOtIcsSiteSpec(siteId);
  const siteIdx = Math.max(0, OT_ICS_SITES.findIndex((s) => s.id === siteId));
  const siteRec = state.missionLog.getOtSiteGradeRecord(siteId);
  const elapsedSec = elapsedMs / 1000;
  const p = OT_SELECTOR_PANEL_RECT;
  const vp = CRT_VIEWPORT_RECT;

  ctx.save();

  // Dim left/center playfield while leaving the right plunger lane (x >= 306) clear and visible
  ctx.fillStyle = 'rgba(8, 12, 18, 0.44)';
  ctx.fillRect(0, HUD_HEIGHT + 18, 306, PLAYFIELD_VIEW_HEIGHT - 18);

  // Outer drop shadow for grounded CRT housing
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(p.x + 4, p.y + 4, p.w, p.h);

  // Heavy riveted gunmetal SCADA CRT housing
  const housingGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
  housingGrad.addColorStop(0, '#2C343E');
  housingGrad.addColorStop(0.5, '#1B2129');
  housingGrad.addColorStop(1, '#12171D');
  ctx.fillStyle = housingGrad;
  ctx.fillRect(p.x, p.y, p.w, p.h);

  // Double metallic bevel border accented by active facility color
  ctx.strokeStyle = site.palette.accentPrimary;
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 3.5, p.y + 3.5, p.w - 7, p.h - 7);

  // Corner mounting screws
  drawScrew(ctx, p.x + 9, p.y + 9);
  drawScrew(ctx, p.x + p.w - 9, p.y + 9);
  drawScrew(ctx, p.x + 9, p.y + p.h - 9);
  drawScrew(ctx, p.x + p.w - 9, p.y + p.h - 9);

  // Header strip inside CRT bezel
  const hdrY = p.y + 14;
  ctx.fillStyle = '#0D1218';
  ctx.fillRect(p.x + 14, hdrY - 2, p.w - 28, 17);
  ctx.strokeStyle = 'rgba(152, 170, 191, 0.32)';
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 14.5, hdrY - 1.5, p.w - 29, 16);

  drawPixelText(
    ctx,
    `SITE ${siteIdx + 1}/${OT_ICS_SITES.length}`,
    p.x + 20,
    hdrY + 3,
    '#FFE066',
    1,
    'left',
    '#070A0E',
  );

  // 5 pixel pagination LED pips centered in header
  const pipStartX = p.x + Math.round(p.w / 2) - 21;
  for (let i = 0; i < OT_ICS_SITES.length; i++) {
    const px = pipStartX + i * 9;
    const isActive = i === siteIdx;
    const pSite = OT_ICS_SITES[i];
    ctx.fillStyle = isActive ? pSite.palette.accentPrimary : '#242D38';
    ctx.fillRect(px, hdrY + 3.5, 6, 6);
    ctx.strokeStyle = isActive ? '#FFFFFF' : 'rgba(152, 170, 191, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(px + 0.4, hdrY + 3.9, 5.2, 5.2);
  }

  // Site best grade badge on right side of header
  const gradeLabel = siteRec.bestGrade ? `BEST:${siteRec.bestGrade}` : 'BEST:--';
  drawPixelText(
    ctx,
    gradeLabel,
    p.x + p.w - 20,
    hdrY + 3,
    siteRec.bestGrade ? site.palette.charge : '#8E9FB2',
    1,
    'right',
    '#070A0E',
  );

  // Flanking tactile arrow buttons
  drawArrowButton(
    ctx,
    OT_SELECTOR_PREV_RECT,
    '◀',
    leftHeld,
    site.palette.accentPrimary,
    site.palette.accentPrimaryDark,
  );
  drawArrowButton(
    ctx,
    OT_SELECTOR_NEXT_RECT,
    '▶',
    rightHeld,
    site.palette.accentPrimary,
    site.palette.accentPrimaryDark,
  );

  // Recessed CRT screen bezel
  ctx.fillStyle = '#070B10';
  ctx.fillRect(vp.x - 2, vp.y - 2, vp.w + 4, vp.h + 4);
  ctx.strokeStyle = site.palette.accentPrimaryDark;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vp.x - 1.5, vp.y - 1.5, vp.w + 3, vp.h + 3);

  // Draw clipped Nano Banana facility preview inside CRT viewport
  ctx.save();
  ctx.beginPath();
  ctx.rect(vp.x, vp.y, vp.w, vp.h);
  ctx.clip();

  drawTable5FacilityPreview(ctx, siteId, vp.x, vp.y, vp.w, vp.h, elapsedSec);

  // Crisp CRT scanlines inside screen
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  for (let sy = vp.y; sy < vp.y + vp.h; sy += 2) {
    ctx.fillRect(vp.x, sy, vp.w, 1);
  }

  // Subtle top/bottom phosphor inner shadow frame
  const vigTop = ctx.createLinearGradient(0, vp.y, 0, vp.y + 18);
  vigTop.addColorStop(0, 'rgba(7, 11, 16, 0.55)');
  vigTop.addColorStop(1, 'rgba(7, 11, 16, 0)');
  ctx.fillStyle = vigTop;
  ctx.fillRect(vp.x, vp.y, vp.w, 18);

  const vigBot = ctx.createLinearGradient(0, vp.y + vp.h - 20, 0, vp.y + vp.h);
  vigBot.addColorStop(0, 'rgba(7, 11, 16, 0)');
  vigBot.addColorStop(1, 'rgba(7, 11, 16, 0.65)');
  ctx.fillStyle = vigBot;
  ctx.fillRect(vp.x, vp.y + vp.h - 20, vp.w, 20);

  // Brief horizontal static/channel-switch flash when cycling facilities
  if (switchFlashMs > 0) {
    const ratio = Math.min(1, switchFlashMs / 160);
    ctx.fillStyle = `rgba(230, 248, 255, ${0.48 * ratio})`;
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    ctx.fillStyle = `rgba(11, 15, 20, ${0.65 * ratio})`;
    for (let i = 0; i < 6; i++) {
      const bandY = vp.y + ((i * 23 + Math.floor(elapsedMs * 0.7)) % vp.h);
      ctx.fillRect(vp.x, bandY, vp.w, 3);
    }
  }

  // Small live LED badge corner inside CRT viewport
  const ledPulse = Math.floor(elapsedMs / 420) % 2 === 0;
  ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
  ctx.fillRect(vp.x + 5, vp.y + 5, 44, 11);
  ctx.fillStyle = ledPulse ? '#FF5E5E' : '#802525';
  ctx.fillRect(vp.x + 9, vp.y + 8.5, 4, 4);
  drawPixelText(ctx, 'LIVE', vp.x + 17, vp.y + 7, '#E6EEF8', 1, 'left');

  ctx.restore();

  // Facility nameplate band below viewport
  const centerX = p.x + p.w / 2;
  const nameScale = measurePixelTextWidth(site.marqueeLabel, 2) <= p.w - 28 ? 2 : 1.5;
  drawPixelText(
    ctx,
    site.marqueeLabel,
    centerX,
    vp.y + vp.h + 10,
    site.palette.accentPrimary,
    nameScale,
    'center',
    '#070A0E',
  );

  const safeTagline = site.tagline.toUpperCase().replace(/&/g, '+').replace(/·/g, '-');
  const tagLines = wrapPixelLines(safeTagline, p.w - 30, 1).slice(0, 2);
  let tagY = vp.y + vp.h + (nameScale === 2 ? 28 : 25);
  for (const line of tagLines) {
    drawPixelText(ctx, line, centerX, tagY, '#C8D6E5', 1, 'center', '#070A0E');
    tagY += 9;
  }

  // Live Tasking Briefing Strip (recessed terminal sub-panel)
  const taskX = p.x + 14;
  const taskY = p.y + 218;
  const taskW = p.w - 28;
  const taskH = 86;
  ctx.fillStyle = '#0B1016';
  ctx.fillRect(taskX, taskY, taskW, taskH);
  ctx.strokeStyle = site.palette.accentPrimaryDark;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(taskX + 0.5, taskY + 0.5, taskW - 1, taskH - 1);

  // Tasking header bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(taskX + 1, taskY + 1, taskW - 2, 13);
  drawPixelText(
    ctx,
    'MISSION TASKING - 16 STEPS',
    taskX + 6,
    taskY + 4,
    site.palette.charge,
    1,
    'left',
  );
  drawPixelText(ctx, 'ROE ON', taskX + taskW - 6, taskY + 4, '#FF8A75', 1, 'right');

  // Opening objective line (dynamically reflects fly_away_kit perk if equipped!)
  const activeObj = state.mission.getCurrentObjective();
  const prep1Label = activeObj
    ? `${activeObj.phase === 'PREP' ? `P${activeObj.index + 1}` : activeObj.phase}: ${activeObj.shortLabel}`
    : 'P1: COMPLETE';
  const prep1Hint = activeObj
    ? activeObj.actionInstruction
    : `HIT ${TABLE_FEATURE_LABELS.table5.drop_targets}`;
  drawPixelText(ctx, prep1Label, taskX + 6, taskY + 20, '#FFFFFF', 1, 'left');
  drawPixelText(ctx, prep1Hint, taskX + 6, taskY + 30, site.palette.accentPrimary, 1, 'left');

  // Divider
  ctx.fillStyle = 'rgba(152, 170, 191, 0.2)';
  ctx.fillRect(taskX + 6, taskY + 42, taskW - 12, 1);

  // Unique MITRE T-codes line
  const uniqueCodes = Array.from(new Set(site.execMitreTasks.map((t) => t.code)));
  drawPixelText(
    ctx,
    `EXEC TTPS: ${uniqueCodes.join(' / ')}`,
    taskX + 6,
    taskY + 48,
    '#8CE6FF',
    1,
    'left',
  );

  // Route target summary across PREP / EXEC / POST phases
  const routeLine = buildRouteSummary(site);
  drawPixelText(ctx, routeLine, taskX + 6, taskY + 59, '#B8C8D9', 1, 'left');

  // First EXEC task preview
  drawPixelText(
    ctx,
    `EXEC 1: ${site.missionProfile.exec[0].shortLabel}`,
    taskX + 6,
    taskY + 71,
    '#FFE066',
    1,
    'left',
  );

  // Footer control bar
  const footY = p.y + p.h - 42;
  const footX = p.x + 14;
  const footW = p.w - 28;
  const pulseOn = Math.floor(elapsedMs / 500) % 2 === 0;
  ctx.fillStyle = '#0D131A';
  ctx.fillRect(footX, footY, footW, 28);
  ctx.strokeStyle = pulseOn ? site.palette.accentPrimary : 'rgba(152, 170, 191, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(footX + 0.5, footY + 0.5, footW - 1, 27);

  drawPixelText(
    ctx,
    'L-FLIP / R-FLIP : CYCLE SITE',
    centerX,
    footY + 6,
    '#DCE6F2',
    1,
    'center',
  );
  drawPixelText(
    ctx,
    'PULL PLUNGER OR SPACE TO DEPLOY',
    centerX,
    footY + 17,
    pulseOn ? '#FFE066' : site.palette.charge,
    1,
    'center',
  );

  ctx.restore();
}
