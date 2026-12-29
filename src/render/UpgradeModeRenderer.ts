import { CANVAS_WIDTH, HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT } from '../config/constants';
import type { TableSlotId } from '../config/tables';
import type { Camera } from '../game/Camera';
import { TABLE3_SPECIMEN_BY_ID, type Table3SpecimenId } from '../game/Table3CompendiumData';
import type { UpgradeModeController } from '../game/UpgradeSystem';
import { TABLE2_SPECIMEN_BY_ID, type Table2SpecimenId } from '../game/Table2CompendiumData';
import { TABLE4_SPECIMEN_BY_ID, type Table4SpecimenId } from '../game/Table4CompendiumData';
import { TABLE5_SPECIMEN_BY_ID, type Table5SpecimenId } from '../game/Table5CompendiumData';
import type { Table1SpecimenId } from '../game/types';
import { drawSpecimenSprite } from './SpecimenSpriteRenderer';
import { drawPixelText, formatTimerClock } from './PixelFont';

function drawTableSpeciesSprite(
  ctx: CanvasRenderingContext2D,
  tableId: TableSlotId,
  speciesId: string,
  cx: number,
  cy: number,
  scale: number,
  isVariant: boolean,
  silhouette: boolean,
  nowMs: number,
): void {
  ctx.save();
  if (tableId === 'table1') {
    drawSpecimenSprite(ctx, speciesId as Table1SpecimenId, {
      x: cx,
      y: cy,
      scale,
      isVariant,
      silhouette,
      now: nowMs,
    });
  } else if (tableId === 'table2') {
    const spec = TABLE2_SPECIMEN_BY_ID[speciesId as Table2SpecimenId];
    if (spec) {
      drawSpecimenSprite(ctx, spec, { x: cx, y: cy, scale, isVariant, silhouette });
    }
  } else if (tableId === 'table3') {
    const spec = TABLE3_SPECIMEN_BY_ID[speciesId as Table3SpecimenId];
    if (spec) {
      drawSpecimenSprite(ctx, spec, { x: cx, y: cy, scale, isVariant, silhouette });
    }
  } else if (tableId === 'table4') {
    const spec = TABLE4_SPECIMEN_BY_ID[speciesId as Table4SpecimenId];
    if (spec) {
      drawSpecimenSprite(ctx, spec, cx, cy, { scale, isVariant, silhouette, nowMs });
    }
  } else if (tableId === 'table5') {
    const spec = TABLE5_SPECIMEN_BY_ID[speciesId as Table5SpecimenId];
    if (spec) {
      drawSpecimenSprite(ctx, spec, cx, cy, { scale, isVariant, silhouette, nowMs });
    }
  }
  ctx.restore();
}

function traceExpLetterPaths(ctx: CanvasRenderingContext2D): void {
  // Bold chunky block letters "EXP" centered at (0, 0): total width 38px (-19..+19), height 16px (-8..+8)
  ctx.beginPath();

  // Letter 'E' (x: -19..-9, y: -8..+8)
  ctx.moveTo(-19, -8);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-9, -4.4);
  ctx.lineTo(-14.6, -4.4);
  ctx.lineTo(-14.6, -1.7);
  ctx.lineTo(-10, -1.7);
  ctx.lineTo(-10, 1.7);
  ctx.lineTo(-14.6, 1.7);
  ctx.lineTo(-14.6, 4.4);
  ctx.lineTo(-9, 4.4);
  ctx.lineTo(-9, 8);
  ctx.lineTo(-19, 8);
  ctx.closePath();

  // Letter 'X' (x: -6..+6, y: -8..+8)
  ctx.moveTo(-6, -8);
  ctx.lineTo(-1.5, -8);
  ctx.lineTo(0, -3.4);
  ctx.lineTo(1.5, -8);
  ctx.lineTo(6, -8);
  ctx.lineTo(2.4, 0);
  ctx.lineTo(6, 8);
  ctx.lineTo(1.5, 8);
  ctx.lineTo(0, 3.4);
  ctx.lineTo(-1.5, 8);
  ctx.lineTo(-6, 8);
  ctx.lineTo(-2.4, 0);
  ctx.closePath();

  // Letter 'P' outer (x: +9..+19, y: -8..+8)
  ctx.moveTo(9, -8);
  ctx.lineTo(16.6, -8);
  ctx.lineTo(19, -5.6);
  ctx.lineTo(19, 0.2);
  ctx.lineTo(16.6, 2.6);
  ctx.lineTo(13.2, 2.6);
  ctx.lineTo(13.2, 8);
  ctx.lineTo(9, 8);
  ctx.closePath();

  // Letter 'P' inner counter cutout (opposite winding for evenodd fill)
  ctx.moveTo(13.2, -4.6);
  ctx.lineTo(15.2, -4.6);
  ctx.lineTo(15.2, -0.9);
  ctx.lineTo(13.2, -0.9);
  ctx.closePath();
}

function draw3DExpLetters(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tSec: number,
  phaseOffset: number,
  scale = 1,
  alpha = 1,
  inBubble = false,
): void {
  // Compact collectible with slow 3D coin-flip Y-axis spin (slightly larger inside the clear glass bubble)
  const baseScale = (inBubble ? 0.46 : 0.43) * scale;
  const bobY = inBubble
    ? Math.sin(tSec * 4.2 + phaseOffset - 0.55) * 0.6
    : Math.sin(tSec * 4.2 + phaseOffset) * 2.4;
  const spinAngle = tSec * 2.1 + phaseOffset; // ~3.0s per full rupgrade
  const cosSpin = Math.cos(spinAngle);
  const sinSpin = Math.sin(spinAngle);
  const flipX = Math.max(0.14, Math.abs(cosSpin));
  const isEdgeOn = Math.abs(cosSpin) < 0.28;

  ctx.save();
  ctx.globalAlpha = inBubble ? ctx.globalAlpha * alpha : alpha;
  ctx.translate(x, y);

  ctx.translate(0, bobY);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Deep navy-indigo 3D extrusion stack rotating horizontally with sinSpin (edge glint when edge-on)
  const extrudeLayers: readonly { depth: number; fill: string; stroke?: string; lw?: number }[] = [
    { depth: 5.0, fill: '#070B14', stroke: '#070B14', lw: 3.4 },
    { depth: 3.7, fill: isEdgeOn ? '#FFE066' : '#0F1A33', stroke: '#070B14', lw: 2.0 },
    { depth: 2.4, fill: isEdgeOn ? '#FFFCE0' : '#192A4E' },
    { depth: 1.2, fill: isEdgeOn ? '#FFE066' : '#263E6C' },
  ];
  for (const layer of extrudeLayers) {
    ctx.save();
    ctx.translate(sinSpin * layer.depth * baseScale, layer.depth * 0.45 * baseScale);
    ctx.scale(baseScale * flipX, baseScale);
    traceExpLetterPaths(ctx);
    ctx.fillStyle = layer.fill;
    ctx.fill('evenodd');
    if (layer.stroke && layer.lw) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.lw;
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.scale(baseScale * flipX, baseScale);

  // Front metallic gold-to-amber face (flashes bright white-gold briefly edge-on)
  const faceGrad = ctx.createLinearGradient(0, -8, 0, 8);
  if (isEdgeOn) {
    faceGrad.addColorStop(0, '#FFFFFF');
    faceGrad.addColorStop(0.5, '#FFFCE0');
    faceGrad.addColorStop(1, '#FFD447');
  } else {
    faceGrad.addColorStop(0, '#FFF8C8');
    faceGrad.addColorStop(0.42, '#FFD447');
    faceGrad.addColorStop(1, '#E6881A');
  }

  traceExpLetterPaths(ctx);
  ctx.fillStyle = faceGrad;
  ctx.fill('evenodd');

  // Animated diagonal white specular glint clipped strictly inside the "EXP" letters
  ctx.save();
  traceExpLetterPaths(ctx);
  ctx.clip('evenodd');
  const glintCycle = ((tSec * 0.95 + phaseOffset * 0.25) % 1 + 1) % 1;
  const glintX = -32 + glintCycle * 64;
  const glintGrad = ctx.createLinearGradient(glintX - 6, -8, glintX + 6, 8);
  glintGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glintGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
  glintGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glintGrad;
  ctx.beginPath();
  ctx.moveTo(glintX - 8, -10);
  ctx.lineTo(glintX + 4, -10);
  ctx.lineTo(glintX - 2, 10);
  ctx.lineTo(glintX - 14, 10);
  ctx.closePath();
  ctx.fill();

  // Crisp top inner bevel rim highlight
  ctx.strokeStyle = 'rgba(255, 254, 232, 0.8)';
  ctx.lineWidth = 1.6;
  ctx.translate(0, 0.9);
  traceExpLetterPaths(ctx);
  ctx.stroke();
  ctx.restore();

  // Crisp outer contour around the front face (kept readable at compact ~16px size)
  traceExpLetterPaths(ctx);
  ctx.strokeStyle = isEdgeOn ? '#FFFCE0' : '#070B14';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.restore();
}

function drawExpBubbleToken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tSec: number,
  phaseOffset: number,
  scale = 1,
  alpha = 1,
): void {
  const r = 18 * scale;
  const bobY = Math.sin(tSec * 4.2 + phaseOffset) * 2.4;
  const wobble = Math.sin(tSec * 3.4 + phaseOffset) * 0.035;
  const rx = r * (1 + wobble);
  const ry = r * (1 - wobble);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  // Layer 1: Soft ground drop-shadow beneath the floating bubble
  const shadowScale = 1 - (bobY + 2.4) * 0.035;
  ctx.save();
  ctx.fillStyle = `rgba(5, 8, 16, ${(0.36 * Math.max(0.55, shadowScale)).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(
    0,
    r + 4.5 - bobY * 0.14,
    rx * 0.72 * shadowScale,
    3.2 * scale * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // Layer 2: Soft outer halo + pulsing awareness ring (zero shadowBlur for 60fps mobile)
  const haloGrad = ctx.createRadialGradient(0, bobY, r - 2, 0, bobY, r + 7);
  haloGrad.addColorStop(0, 'rgba(124, 232, 255, 0.22)');
  haloGrad.addColorStop(1, 'rgba(124, 232, 255, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(0, bobY, r + 7, 0, Math.PI * 2);
  ctx.fill();

  const pulsePhase = ((tSec * 0.85 + phaseOffset * 0.3) % 1 + 1) % 1;
  const pulseR = r + 2.5 + pulsePhase * 7;
  const pulseAlpha = (1 - pulsePhase) * 0.52;
  ctx.strokeStyle = `rgba(158, 242, 255, ${pulseAlpha.toFixed(3)})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, bobY, pulseR, 0, Math.PI * 2);
  ctx.stroke();

  // Layers 3–5: Gently breathing clear glass bubble encapsulating the 3D spinning "EXP"
  ctx.save();
  ctx.translate(0, bobY);
  ctx.scale(rx / r, ry / r);

  // Layer 3: Subtle dark-tinted interior gradient so spinning gold "EXP" pops over any table palette
  const backGrad = ctx.createRadialGradient(-r * 0.22, -r * 0.25, r * 0.1, 0, 0, r);
  backGrad.addColorStop(0, 'rgba(12, 24, 46, 0.36)');
  backGrad.addColorStop(0.58, 'rgba(18, 38, 66, 0.24)');
  backGrad.addColorStop(0.84, 'rgba(140, 232, 255, 0.22)');
  backGrad.addColorStop(1, 'rgba(225, 252, 255, 0.48)');
  ctx.fillStyle = backGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Layer 4: 3D spinning gold "EXP" letters inside the bubble
  draw3DExpLetters(ctx, 0, 0, tSec, phaseOffset, scale, 1, true);

  // Layer 5: Foreground glass sheen, contrast hairline, iridescent rim arcs & specular highlights
  const sheenGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.38, 1, -r * 0.25, -r * 0.28, r * 0.78);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
  ctx.fill();

  // Outer dark hairline for crisp separation against bright Electric/Fire playfields
  ctx.strokeStyle = 'rgba(7, 11, 20, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r + 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Primary bright cyan-white glass rim
  ctx.strokeStyle = 'rgba(228, 252, 255, 0.92)';
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // Slowly drifting iridescent prism shimmer arcs along inner rim
  const rimSpin = tSec * 0.9 + phaseOffset;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.4;
  const iridArcs: readonly { offset: number; span: number; color: string }[] = [
    { offset: 0, span: 0.65, color: 'rgba(124, 232, 255, 0.72)' },
    { offset: 2.1, span: 0.55, color: 'rgba(255, 224, 102, 0.65)' },
    { offset: 4.2, span: 0.55, color: 'rgba(247, 178, 255, 0.58)' },
  ];
  for (const arc of iridArcs) {
    ctx.strokeStyle = arc.color;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.8, rimSpin + arc.offset, rimSpin + arc.offset + arc.span);
    ctx.stroke();
  }

  // Glossy upper-left curved specular highlight arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, -2.55, -1.75);
  ctx.stroke();

  // Crisp upper-left specular pinpoint dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(-r * 0.42, -r * 0.52, r * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // Soft lower-right bounce crescent
  ctx.strokeStyle = 'rgba(158, 242, 255, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.76, 0.45, 1.15);
  ctx.stroke();

  ctx.restore();

  // Layer 6: Two orbiting sparkle pixels outside the bubble rim
  const sparkleR = 22.5 * scale;
  for (let s = 0; s < 2; s++) {
    const sAng = tSec * 2.4 + phaseOffset + s * Math.PI;
    const sx = Math.round(Math.cos(sAng) * sparkleR - 1);
    const sy = Math.round(bobY + Math.sin(sAng) * (sparkleR * 0.62) - 1);
    ctx.fillStyle = s === 0 ? '#FFE066' : '#7CE8FF';
    ctx.fillRect(sx, sy, 2, 2);
  }

  ctx.restore();
}

function drawExpBubblePop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  prog: number,
  tSec: number,
  phaseOffset: number,
): void {
  const alpha = Math.max(0, 1 - prog);
  const ringAlpha = Math.max(0, 1 - prog * 1.45);
  const ringR = 18 + prog * 18;

  ctx.save();
  // Broken iridescent expanding pop-ring segments
  if (ringAlpha > 0) {
    ctx.globalAlpha = ringAlpha;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, 2.2 * (1 - prog * 0.6));
    const popColors = ['#C8F7FF', '#FFE066', '#F7B2FF', '#C8F7FF', '#FFE066', '#F7B2FF'];
    const segStep = (Math.PI * 2) / 6;
    for (let i = 0; i < 6; i++) {
      const a0 = i * segStep + prog * 0.45 + phaseOffset;
      ctx.strokeStyle = popColors[i];
      ctx.beginPath();
      ctx.arc(x, y, ringR, a0, a0 + segStep * 0.48);
      ctx.stroke();
    }
  }

  // 8 radial burst droplets alternating tiny clear bubble rings and gold sparkles
  ctx.globalAlpha = alpha;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI * 2) / 8 + prog * 0.9;
    const dist = 14 + prog * 26;
    const px = x + Math.cos(a) * dist;
    const py = y + Math.sin(a) * dist;
    if (k % 2 === 0) {
      const dropR = Math.max(1.0, 2.4 * (1 - prog * 0.5));
      ctx.strokeStyle = '#C8F7FF';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(px, py, dropR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - dropR * 0.45, py - dropR * 0.5, 1, 1);
    } else {
      ctx.fillStyle = k % 4 === 1 ? '#FFE066' : '#FFFFFF';
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }
  ctx.restore();

  // Freed 3D "EXP" rising, scaling up, and fading out cleanly
  draw3DExpLetters(ctx, x, y - prog * 16, tSec, phaseOffset, 1 + prog * 0.5, alpha, false);
}

export class UpgradeModeRenderer {
  render(
    ctx: CanvasRenderingContext2D,
    evo: UpgradeModeController,
    camera: Camera,
    hasActiveBanner = false,
  ): void {
    if (!evo.isActive() || !evo.candidate) return;
    const tSec = evo.elapsedMs / 1000;

    // 1. World-space glowing EXP Orb during HUNTING (1 active orb at a time)
    if (evo.phase === 'HUNTING') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
      ctx.clip();
      ctx.translate(camera.shakeX, HUD_HEIGHT - camera.cameraY + camera.shakeY);

      for (const orb of evo.orbs) {
        if (orb.collected && orb.collectFlashMs <= 0) continue;
        const ox = orb.x;
        const oy = orb.y;

        if (orb.collected) {
          // Bubble-pop burst ring + droplets as the freed 3D "EXP" rises and fades out
          const prog = 1 - orb.collectFlashMs / 450;
          drawExpBubblePop(ctx, ox, oy, prog, tSec, orb.phaseOffset);
          continue;
        }

        // Iridescent clear glass bubble encapsulating the spinning 3D gold "EXP" letters
        drawExpBubbleToken(ctx, ox, oy, tSec, orb.phaseOffset, 1, 1);
      }
      ctx.restore();

      // Screen-space Upgrade Mode status pill (shifted below HUD banner when a banner is active so they never overlap)
      const clock = formatTimerClock(evo.timeRemainingMs, 0);
      const pillY = hasActiveBanner ? HUD_HEIGHT + 54 : HUD_HEIGHT + 6;
      ctx.save();
      ctx.fillStyle = 'rgba(11, 16, 29, 0.88)';
      ctx.fillRect(34, pillY, 292, 18);
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(34.5, pillY + 0.5, 291, 17);
      drawPixelText(
        ctx,
        `UPG ${evo.candidate.fromName}->${evo.candidate.toName} ${evo.collectedCount}/3 ${clock}`,
        180,
        pillY + 6,
        '#FFE066',
        1,
        'center',
      );
      ctx.restore();
      return;
    }

    // 2. Dramatic 2.4s Classic Upgrade Morph & Full-Color Upgraded Sprite Reveal
    if (evo.phase === 'MORPHING') {
      const prog = Math.min(1, evo.morphTimerMs / evo.morphDurationMs);
      const cx = CANVAS_WIDTH / 2;
      const cy = HUD_HEIGHT + PLAYFIELD_VIEW_HEIGHT * 0.42;
      const isRevealed = prog >= 0.62;
      const flashFreq = 6 + prog * 26;
      const showUpgraded = isRevealed || Math.sin(evo.morphTimerMs * 0.001 * flashFreq * Math.PI) > 0;
      const activeId = showUpgraded ? evo.candidate.toId : evo.candidate.fromId;
      const label = showUpgraded ? evo.candidate.toName : evo.candidate.fromName;

      ctx.save();
      ctx.fillStyle = `rgba(8, 12, 24, ${(0.62 + prog * 0.22).toFixed(2)})`;
      ctx.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);

      // Expanding starburst upgrade rays
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tSec * 2.2);
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 102, 0.34)' : 'rgba(92, 225, 230, 0.28)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-10, -72 - prog * 54);
        ctx.lineTo(10, -72 - prog * 54);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Glowing backdrop medallion behind the actual Specimen sprite
      const coreR = isRevealed ? 46 : 36 + Math.sin(prog * Math.PI * 4) * 8;
      const coreGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, coreR + 12);
      if (isRevealed) {
        coreGrad.addColorStop(0, 'rgba(255, 252, 224, 0.96)');
        coreGrad.addColorStop(0.65, 'rgba(140, 230, 168, 0.72)');
        coreGrad.addColorStop(1, 'rgba(140, 230, 168, 0)');
      } else {
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        coreGrad.addColorStop(0.7, 'rgba(255, 224, 102, 0.55)');
        coreGrad.addColorStop(1, 'rgba(255, 224, 102, 0)');
      }
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR + 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isRevealed ? '#8CE6A8' : '#FFE066';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.stroke();

      // Render the real Specimen sprite (silhouette flicker during morph, full-color / variant on reveal!)
      const spriteScale = isRevealed ? 1.85 : 1.55 + Math.sin(prog * Math.PI * 6) * 0.14;
      drawTableSpeciesSprite(
        ctx,
        evo.candidate.tableId,
        activeId,
        cx,
        cy,
        spriteScale,
        evo.candidate.isVariant,
        !isRevealed,
        evo.elapsedMs,
      );

      // Brief bright flash right at the 0.62 reveal moment
      if (prog >= 0.58 && prog <= 0.72) {
        const flashAlpha = 1 - Math.abs(prog - 0.62) / 0.1;
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, flashAlpha * 0.75).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR + 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Celebratory orbiting sparkles after reveal
      if (isRevealed) {
        for (let i = 0; i < 6; i++) {
          const a = tSec * 3.2 + (i * Math.PI * 2) / 6;
          const sx = cx + Math.cos(a) * 54;
          const sy = cy + Math.sin(a) * 54;
          ctx.fillStyle = i % 2 === 0 ? '#FFE066' : '#FFFFFF';
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
      }

      drawPixelText(
        ctx,
        isRevealed ? 'UPGRADED!' : 'EVOLVING...',
        cx,
        cy - 70,
        isRevealed ? '#8CE6A8' : '#FFE066',
        2,
        'center',
        '#070B14',
      );
      drawPixelText(
        ctx,
        `${evo.candidate.isVariant && isRevealed ? '* ' : ''}${label}`,
        cx,
        cy + 56,
        '#FFFFFF',
        2,
        'center',
        '#070B14',
      );
      ctx.restore();
    }
  }
}
