import type { TableSlotId } from '../config/tables';
import { drawPixelText } from './PixelFont';
import { drawSpecimenAtlasSprite } from './SpecimenAtlasRenderer';

export interface SpecimenDrawOptions {
  x?: number;
  y?: number;
  scale?: number;
  silhouette?: boolean;
  silhouetteColor?: string;
  isVariant?: boolean;
  flashWhite?: boolean;
  hitFlash?: boolean | number;
  wingFlap?: boolean | number;
  flameFlicker?: boolean | number;
  outlineColor?: string;
  backdrop?: boolean;
  bobAmplitude?: number;
  timeMs?: number;
  nowMs?: number;
  now?: number;
}

const TABLE_ACCENTS: Record<TableSlotId, { primary: string; dark: string; light: string }> = {
  table1: { primary: '#3EC4D4', dark: '#102C42', light: '#B8F2FF' },
  table2: { primary: '#F2643B', dark: '#36130E', light: '#FFD4B3' },
  table3: { primary: '#F2C94C', dark: '#1A243B', light: '#FFF3BD' },
  table4: { primary: '#48C26A', dark: '#102D1C', light: '#C8F7D2' },
  table5: { primary: '#9BB0C9', dark: '#182230', light: '#E3ECF5' },
};

function inferTableId(specimenId: string): TableSlotId {
  if (specimenId.startsWith('t2_')) return 'table2';
  if (specimenId.startsWith('t3_')) return 'table3';
  if (specimenId.startsWith('t4_')) return 'table4';
  if (specimenId.startsWith('t5_')) return 'table5';
  return 'table1';
}

function parseSpecimenIndex(specimenId: string): number {
  const m = specimenId.match(/_(\d+)$/);
  return m ? Number.parseInt(m[1], 10) : 1;
}

/**
 * Unified placeholder specimen sprite renderer.
 * Draws the table's PNG atlas cell when loaded, falling back to a crisp
 * deterministic geometric emblem with zero external dependencies.
 */
export function drawSpecimenSprite(
  ctx: CanvasRenderingContext2D,
  tableIdOrIdOrSpec: TableSlotId | string | { readonly id: string },
  specimenIdOrOptsOrCx?: string | SpecimenDrawOptions | number,
  cxOrCy?: number,
  cyOrOpts?: number | SpecimenDrawOptions,
  size?: number,
  options?: SpecimenDrawOptions,
): void {
  let tableId: TableSlotId;
  let specimenId: string;
  let cx = 0;
  let cy = 0;
  let drawSize = 44;
  let opts: SpecimenDrawOptions | undefined;

  if (typeof tableIdOrIdOrSpec === 'object' && tableIdOrIdOrSpec !== null) {
    // Legacy: (ctx, spec, opts) OR (ctx, spec, cx, cy, opts)
    specimenId = tableIdOrIdOrSpec.id;
    tableId = inferTableId(specimenId);
    if (typeof specimenIdOrOptsOrCx === 'object' && specimenIdOrOptsOrCx !== null) {
      opts = specimenIdOrOptsOrCx;
      cx = opts.x ?? 0;
      cy = opts.y ?? 0;
    } else {
      cx = typeof specimenIdOrOptsOrCx === 'number' ? specimenIdOrOptsOrCx : 0;
      cy = typeof cxOrCy === 'number' ? cxOrCy : 0;
      opts = typeof cyOrOpts === 'object' ? cyOrOpts : undefined;
    }
    drawSize = Math.round(38 * (opts?.scale ?? 1));
  } else if (
    typeof specimenIdOrOptsOrCx === 'object' &&
    specimenIdOrOptsOrCx !== null
  ) {
    // Legacy: (ctx, id, opts)
    specimenId = tableIdOrIdOrSpec;
    tableId = inferTableId(specimenId);
    opts = specimenIdOrOptsOrCx;
    cx = opts.x ?? 0;
    cy = opts.y ?? 0;
    drawSize = Math.round(38 * (opts.scale ?? 1));
  } else {
    // Canonical: (ctx, tableId, specimenId, cx, cy, size, options?)
    tableId = tableIdOrIdOrSpec as TableSlotId;
    specimenId = String(specimenIdOrOptsOrCx ?? 't1_01');
    cx = cxOrCy ?? 0;
    cy = typeof cyOrOpts === 'number' ? cyOrOpts : 0;
    drawSize = size ?? 44;
    opts = options;
  }

  const timeMs = opts?.timeMs ?? opts?.nowMs ?? opts?.now ?? 0;
  const drawn = drawSpecimenAtlasSprite(ctx, tableId, specimenId, cx, cy, drawSize, timeMs, {
    silhouette: opts?.silhouette,
    silhouetteColor: opts?.silhouetteColor,
    flashWhite: opts?.flashWhite,
    hitFlash: typeof opts?.hitFlash === 'number' ? opts.hitFlash : opts?.hitFlash ? 1 : 0,
    backdrop: opts?.backdrop,
    isVariant: opts?.isVariant,
    bobAmplitude: opts?.bobAmplitude ?? 0,
  });
  if (drawn) return;

  const palette = TABLE_ACCENTS[tableId];
  const idx = parseSpecimenIndex(specimenId);
  const sides = 3 + (idx % 5);
  const r = drawSize * 0.36;

  ctx.save();
  ctx.fillStyle = opts?.flashWhite
    ? '#FFFFFF'
    : opts?.silhouette
      ? opts.silhouetteColor ?? '#182438'
      : opts?.isVariant
        ? '#F4C852'
        : palette.primary;
  ctx.strokeStyle = '#080C12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / sides;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!opts?.silhouette && !opts?.flashWhite) {
    ctx.fillStyle = palette.dark;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    drawPixelText(ctx, String(idx).padStart(2, '0'), cx, cy - 3, palette.light, 1, 'center');
  }
  ctx.restore();
}
