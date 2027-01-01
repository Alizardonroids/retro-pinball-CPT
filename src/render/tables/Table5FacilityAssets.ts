import airportBaggageUrl from '../../assets/sprites/table5-site-airport-baggage.png';
import bridgeControlUrl from '../../assets/sprites/table5-site-bridge-control.png';
import cargoTerminalUrl from '../../assets/sprites/table5-site-cargo-terminal.png';
import grainProductionUrl from '../../assets/sprites/table5-site-grain-production.png';
import powerPlantUrl from '../../assets/sprites/table5-site-power-plant.png';
import { getOtIcsSiteSpec, type OtIcsSiteId } from '../../config/cptConfig';

export interface FacilityPreviewAssetMeta {
  readonly url: string;
  readonly width: 240;
  readonly height: 144;
}

export const TABLE5_FACILITY_PREVIEW_META: Record<OtIcsSiteId, FacilityPreviewAssetMeta> = {
  power_plant: { url: powerPlantUrl, width: 240, height: 144 },
  bridge_control: { url: bridgeControlUrl, width: 240, height: 144 },
  airport_baggage: { url: airportBaggageUrl, width: 240, height: 144 },
  grain_production: { url: grainProductionUrl, width: 240, height: 144 },
  cargo_terminal: { url: cargoTerminalUrl, width: 240, height: 144 },
};

interface PreviewEntry {
  url: string;
  image: HTMLImageElement | null;
  ready: boolean;
  requested: boolean;
}

const previewEntries: Record<OtIcsSiteId, PreviewEntry> = {
  power_plant: { url: powerPlantUrl, image: null, ready: false, requested: false },
  bridge_control: { url: bridgeControlUrl, image: null, ready: false, requested: false },
  airport_baggage: { url: airportBaggageUrl, image: null, ready: false, requested: false },
  grain_production: { url: grainProductionUrl, image: null, ready: false, requested: false },
  cargo_terminal: { url: cargoTerminalUrl, image: null, ready: false, requested: false },
};

function ensurePreviewLoaded(siteId: OtIcsSiteId): HTMLImageElement | null {
  if (typeof Image === 'undefined') {
    return null;
  }
  const entry = previewEntries[siteId];
  if (!entry.requested) {
    entry.requested = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      entry.ready = img.naturalWidth > 0 && img.naturalHeight > 0;
    };
    img.onerror = () => {
      entry.ready = false;
    };
    img.src = entry.url;
    entry.image = img;
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      entry.ready = true;
    }
  }
  return entry.ready && entry.image ? entry.image : null;
}

export function preloadTable5FacilityPreviews(): void {
  (Object.keys(previewEntries) as OtIcsSiteId[]).forEach((siteId) => {
    ensurePreviewLoaded(siteId);
  });
}

function drawProceduralFacilityFallback(
  ctx: CanvasRenderingContext2D,
  siteId: OtIcsSiteId,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsedSec: number,
): void {
  const site = getOtIcsSiteSpec(siteId);
  ctx.save();
  ctx.fillStyle = '#10161D';
  ctx.fillRect(x, y, w, h);

  // Subtle oscilloscope grid
  ctx.strokeStyle = 'rgba(152, 170, 191, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = x + 20; gx < x + w; gx += 20) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, y);
    ctx.lineTo(gx + 0.5, y + h);
    ctx.stroke();
  }
  for (let gy = y + 18; gy < y + h; gy += 18) {
    ctx.beginPath();
    ctx.moveTo(x, gy + 0.5);
    ctx.lineTo(x + w, gy + 0.5);
    ctx.stroke();
  }

  // Site silhouette bars
  ctx.fillStyle = site.palette.accentPrimaryDark;
  const baseLine = y + h - 22;
  ctx.fillRect(x + 14, baseLine, w - 28, 6);
  for (let i = 0; i < 6; i++) {
    const bw = 22;
    const bh = 24 + ((i * 19 + siteId.length * 7) % 48);
    ctx.fillRect(x + 24 + i * 31, baseLine - bh, bw, bh);
  }

  // Sweeping radar bar while PNG decodes
  const sweepX = x + ((elapsedSec * 90) % w);
  ctx.fillStyle = site.palette.accentPrimary;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(sweepX - 8, y, 16, h);
  ctx.restore();
}

export function drawTable5FacilityPreview(
  ctx: CanvasRenderingContext2D,
  siteId: OtIcsSiteId,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsedSec: number,
): boolean {
  const img = ensurePreviewLoaded(siteId);
  if (!img) {
    drawProceduralFacilityFallback(ctx, siteId, x, y, w, h, elapsedSec);
    return false;
  }
  const prevSmoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h);
  ctx.imageSmoothingEnabled = prevSmoothing;
  return true;
}
