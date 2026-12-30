import apronForegroundUrl from '../../assets/sprites/table2-apron-foreground.png';
import playfieldBackdropUrl from '../../assets/sprites/table2-playfield-backdrop.png';

export const TABLE2_OVERLAY_ASSETS = {
  width: 720,
  height: 1760,
  backdropUrl: playfieldBackdropUrl,
  apronUrl: apronForegroundUrl,
} as const;

interface OverlayEntry {
  url: string;
  image: HTMLImageElement | null;
  ready: boolean;
  requested: boolean;
}

const backdropEntry: OverlayEntry = {
  url: playfieldBackdropUrl,
  image: null,
  ready: false,
  requested: false,
};

const apronEntry: OverlayEntry = {
  url: apronForegroundUrl,
  image: null,
  ready: false,
  requested: false,
};

function ensureOverlayLoaded(entry: OverlayEntry): HTMLImageElement | null {
  if (typeof Image === 'undefined') {
    return null;
  }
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

function drawOverlayImage(
  ctx: CanvasRenderingContext2D,
  entry: OverlayEntry,
  width: number,
  height: number,
  alpha = 1,
): boolean {
  const img = ensureOverlayLoaded(entry);
  if (!img) {
    return false;
  }
  const prevSmoothing = ctx.imageSmoothingEnabled;
  const prevAlpha = ctx.globalAlpha;
  ctx.imageSmoothingEnabled = false;
  if (alpha !== 1) {
    ctx.globalAlpha = prevAlpha * alpha;
  }
  ctx.drawImage(img, 0, 0, width, height);
  ctx.globalAlpha = prevAlpha;
  ctx.imageSmoothingEnabled = prevSmoothing;
  return true;
}

export function preloadTable2Overlays(): void {
  ensureOverlayLoaded(backdropEntry);
  ensureOverlayLoaded(apronEntry);
}

export function drawTable2BackdropOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha = 1,
): boolean {
  return drawOverlayImage(ctx, backdropEntry, width, height, alpha);
}

export function drawTable2ApronOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha = 1,
): boolean {
  return drawOverlayImage(ctx, apronEntry, width, height, alpha);
}
