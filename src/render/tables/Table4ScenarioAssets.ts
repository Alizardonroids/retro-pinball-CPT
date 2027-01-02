import mockHuntUrl from '../../assets/sprites/table4-sim-mock-hunt.png';
import mockIrUrl from '../../assets/sprites/table4-sim-mock-ir.png';
import mockOtUrl from '../../assets/sprites/table4-sim-mock-ot.png';
import mockPentestUrl from '../../assets/sprites/table4-sim-mock-pentest.png';
import { getMockScenarioSpec, type MockScenarioId } from '../../config/cptConfig';

export interface ScenarioPreviewAssetMeta {
  readonly url: string;
  readonly width: 240;
  readonly height: 144;
}

export const TABLE4_SCENARIO_PREVIEW_META: Record<MockScenarioId, ScenarioPreviewAssetMeta> = {
  mock_hunt: { url: mockHuntUrl, width: 240, height: 144 },
  mock_pentest: { url: mockPentestUrl, width: 240, height: 144 },
  mock_ir: { url: mockIrUrl, width: 240, height: 144 },
  mock_ot: { url: mockOtUrl, width: 240, height: 144 },
};

interface PreviewEntry {
  url: string;
  image: HTMLImageElement | null;
  ready: boolean;
  requested: boolean;
}

const previewEntries: Record<MockScenarioId, PreviewEntry> = {
  mock_hunt: { url: mockHuntUrl, image: null, ready: false, requested: false },
  mock_pentest: { url: mockPentestUrl, image: null, ready: false, requested: false },
  mock_ir: { url: mockIrUrl, image: null, ready: false, requested: false },
  mock_ot: { url: mockOtUrl, image: null, ready: false, requested: false },
};

function ensurePreviewLoaded(scenarioId: MockScenarioId): HTMLImageElement | null {
  if (typeof Image === 'undefined') {
    return null;
  }
  const entry = previewEntries[scenarioId];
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

export function preloadTable4ScenarioPreviews(): void {
  (Object.keys(previewEntries) as MockScenarioId[]).forEach((scenarioId) => {
    ensurePreviewLoaded(scenarioId);
  });
}

function drawProceduralScenarioFallback(
  ctx: CanvasRenderingContext2D,
  scenarioId: MockScenarioId,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsedSec: number,
): void {
  const scenario = getMockScenarioSpec(scenarioId);
  ctx.save();
  ctx.fillStyle = '#071A0F';
  ctx.fillRect(x, y, w, h);

  // Phosphor tactical grid
  ctx.strokeStyle = 'rgba(72, 194, 106, 0.2)';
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

  // Domain accent target rings
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.strokeStyle = scenario.accentColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Radar sweep bar
  const sweepX = x + ((elapsedSec * 90) % w);
  ctx.fillStyle = scenario.accentColor;
  ctx.globalAlpha = 0.24;
  ctx.fillRect(sweepX - 8, y, 16, h);
  ctx.restore();
}

export function drawTable4ScenarioPreview(
  ctx: CanvasRenderingContext2D,
  scenarioId: MockScenarioId,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsedSec: number,
): boolean {
  const img = ensurePreviewLoaded(scenarioId);
  if (!img) {
    drawProceduralScenarioFallback(ctx, scenarioId, x, y, w, h, elapsedSec);
    return false;
  }
  const prevSmoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h);
  ctx.imageSmoothingEnabled = prevSmoothing;
  return true;
}
