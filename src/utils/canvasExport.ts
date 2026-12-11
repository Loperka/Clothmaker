import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ReferenceItem,
  StudioLayer,
} from '../types';
import { extractOutfitPalette } from './studioLogic';

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImageCached(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imageCache.delete(src);
      reject(err);
    };
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

/**
 * Renders a single garment layer using offscreen canvas `source-in` tinting on `fillSrc`
 * and always overlays `lineSrc` crisp black lineart/shading on top.
 */
export async function renderLayerToOffscreen(
  layer: StudioLayer
): Promise<HTMLCanvasElement> {
  const w = Math.max(1, Math.round(layer.width));
  const h = Math.max(1, Math.round(layer.height));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const [fillImg, lineImg] = await Promise.all([
    layer.fillSrc ? loadImageCached(layer.fillSrc).catch(() => null) : Promise.resolve(null),
    layer.lineSrc ? loadImageCached(layer.lineSrc).catch(() => null) : Promise.resolve(null),
  ]);

  if (fillImg) {
    if (layer.isBase) {
      ctx.drawImage(fillImg, 0, 0, w, h);
    } else {
      // Exact source-in recoloring mechanic on fillSrc only
      const tintCanvas = document.createElement('canvas');
      tintCanvas.width = w;
      tintCanvas.height = h;
      const tintCtx = tintCanvas.getContext('2d');
      if (tintCtx) {
        tintCtx.drawImage(fillImg, 0, 0, w, h);
        tintCtx.globalCompositeOperation = 'source-in';
        tintCtx.fillStyle = layer.color;
        tintCtx.fillRect(0, 0, w, h);
        tintCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(tintCanvas, 0, 0, w, h);
      }
    }
  }

  if (lineImg) {
    ctx.drawImage(lineImg, 0, 0, w, h);
  }

  return canvas;
}

/**
 * Composites the full 2000x3000 character outfit onto a target canvas.
 */
export async function renderOutfitComposition(
  layers: StudioLayer[],
  options: {
    silhouetteMode?: boolean;
    flipView?: boolean;
    onlyBase?: boolean;
    background?: string | null;
  } = {}
): Promise<HTMLCanvasElement> {
  const out = document.createElement('canvas');
  out.width = CANVAS_WIDTH;
  out.height = CANVAS_HEIGHT;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = CANVAS_WIDTH;
  workCanvas.height = CANVAS_HEIGHT;
  const workCtx = workCanvas.getContext('2d');
  if (!workCtx) return out;

  // Render bottom-to-top (end of array = Base Mannequin, index 0 = top layer)
  const ordered = [...layers].reverse();

  for (const layer of ordered) {
    if (!layer.visible) continue;
    if (options.onlyBase && !layer.isBase) continue;

    const layerCanvas = await renderLayerToOffscreen(layer);
    const scaleFactor = layer.scale / 100;
    const drawW = layer.width * scaleFactor;
    const drawH = layer.height * scaleFactor;
    const cx = layer.x + drawW / 2;
    const cy = layer.y + drawH / 2;

    workCtx.save();
    workCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    workCtx.translate(cx, cy);
    workCtx.rotate((layer.rotation * Math.PI) / 180);
    workCtx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    workCtx.drawImage(layerCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
    workCtx.restore();
  }

  if (options.silhouetteMode) {
    workCtx.globalCompositeOperation = 'source-in';
    workCtx.fillStyle = '#141418';
    workCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    workCtx.globalCompositeOperation = 'source-over';
  }

  ctx.save();
  if (options.flipView) {
    ctx.translate(CANVAS_WIDTH, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(workCanvas, 0, 0);
  ctx.restore();

  return out;
}

/**
 * Generates a high-resolution Moodboard PNG:
 * - Left: Character outfit render on clean studio backdrop
 * - Bottom-left: Extracted outfit color palette with HEX labels
 * - Right: Grid of real fabric/construction photo references
 */
export async function renderMoodboardCanvas(
  layers: StudioLayer[],
  references: ReferenceItem[],
  projectName: string
): Promise<HTMLCanvasElement> {
  const width = 2400;
  const height = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Studio dark card backdrop
  ctx.fillStyle = '#18181C';
  ctx.fillRect(0, 0, width, height);

  // Subtle header
  ctx.fillStyle = '#F1F2F6';
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Clothmaker v1.0.4 — ${projectName}`, 72, 82);

  ctx.fillStyle = '#8F93A2';
  ctx.font = '400 22px "JetBrains Mono", monospace';
  ctx.fillText('OUTFIT MOODBOARD · 2000×3000 BASE', 72, 118);

  // Left card: Character Outfit
  const charCardX = 72;
  const charCardY = 156;
  const charCardW = 860;
  const charCardH = 1160;
  ctx.fillStyle = '#F2F4F8';
  roundRect(ctx, charCardX, charCardY, charCardW, charCardH, 20);
  ctx.fill();

  const outfitCanvas = await renderOutfitComposition(layers, {
    silhouetteMode: false,
    flipView: false,
  });

  // Fit 2000x3000 inside charCard with generous padding
  const scale = Math.min((charCardW - 60) / CANVAS_WIDTH, (charCardH - 60) / CANVAS_HEIGHT);
  const drawW = CANVAS_WIDTH * scale;
  const drawH = CANVAS_HEIGHT * scale;
  ctx.drawImage(
    outfitCanvas,
    charCardX + (charCardW - drawW) / 2,
    charCardY + (charCardH - drawH) / 2,
    drawW,
    drawH
  );

  // Bottom-left: Outfit Color Palette
  const paletteY = 1354;
  ctx.fillStyle = '#9A9DAA';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ПАЛИТРА ОБРАЗА', charCardX, paletteY);

  const palette = extractOutfitPalette(layers);
  const swatchW = 108;
  const swatchH = 92;
  const gap = 16;

  palette.forEach((hex, idx) => {
    const sx = charCardX + idx * (swatchW + gap);
    const sy = paletteY + 22;
    ctx.fillStyle = hex;
    roundRect(ctx, sx, sy, swatchW, swatchH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#D7DAE3';
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillText(hex, sx + 8, sy + swatchH + 28);
  });

  // Right side: Reference Photography Grid
  const refAreaX = 984;
  const refAreaY = 156;
  const refAreaW = width - refAreaX - 72;
  const refAreaH = height - refAreaY - 72;

  ctx.fillStyle = '#1E1E24';
  roundRect(ctx, refAreaX, refAreaY, refAreaW, refAreaH, 20);
  ctx.fill();
  ctx.strokeStyle = '#30303A';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#E8EAF2';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('РЕФЕРЕНСЫ ТКАНЕЙ И КРОЯ', refAreaX + 36, refAreaY + 54);

  const visibleRefs = references.slice(0, 6);
  const cols = 2;
  const rows = 3;
  const pad = 36;
  const gridGap = 28;
  const gridTop = refAreaY + 86;
  const cellW = (refAreaW - pad * 2 - gridGap * (cols - 1)) / cols;
  const cellH = (refAreaH - (gridTop - refAreaY) - pad - gridGap * (rows - 1)) / rows;

  for (let i = 0; i < visibleRefs.length; i++) {
    const ref = visibleRefs[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = refAreaX + pad + col * (cellW + gridGap);
    const cy = gridTop + row * (cellH + gridGap);

    ctx.fillStyle = '#26262D';
    roundRect(ctx, cx, cy, cellW, cellH, 14);
    ctx.fill();

    const imgH = cellH - 86;
    try {
      const img = await loadImageCached(ref.imageSrc);
      ctx.save();
      roundRect(ctx, cx + 10, cy + 10, cellW - 20, imgH - 10, 10);
      ctx.clip();
      // Cover-fit image
      const imgScale = Math.max((cellW - 20) / img.width, (imgH - 10) / img.height);
      const iw = img.width * imgScale;
      const ih = img.height * imgScale;
      ctx.drawImage(
        img,
        cx + 10 + (cellW - 20 - iw) / 2,
        cy + 10 + (imgH - 10 - ih) / 2,
        iw,
        ih
      );
      ctx.restore();
    } catch {
      ctx.fillStyle = '#32323D';
      roundRect(ctx, cx + 10, cy + 10, cellW - 20, imgH - 10, 10);
      ctx.fill();
    }

    ctx.fillStyle = '#F1F2F6';
    ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(ref.title, cx + 16, cy + imgH + 30);

    ctx.fillStyle = '#9A9DAA';
    ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${ref.caption} · ${ref.material}`, cx + 16, cy + imgH + 58);
  }

  return canvas;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function triggerDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportCanvasAsPng(canvas: HTMLCanvasElement, filename: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Не удалось сформировать PNG');
  triggerDownloadBlob(blob, filename);
}
