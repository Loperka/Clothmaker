import React, { useEffect, useRef } from 'react';
import { loadImageCached } from '../utils/canvasExport';

interface GarmentThumbProps {
  fillSrc: string;
  lineSrc: string;
  color: string;
  isBase?: boolean;
  size?: number;
  className?: string;
}

export const GarmentThumb: React.FC<GarmentThumbProps> = ({
  fillSrc,
  lineSrc,
  color,
  isBase = false,
  size = 96,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxSize = Math.round(size * dpr);
      if (canvas.width !== pxSize || canvas.height !== pxSize) {
        canvas.width = pxSize;
        canvas.height = pxSize;
      }

      ctx.clearRect(0, 0, pxSize, pxSize);

      try {
        const [fillImg, lineImg] = await Promise.all([
          fillSrc ? loadImageCached(fillSrc).catch(() => null) : Promise.resolve(null),
          lineSrc ? loadImageCached(lineSrc).catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const refImg = fillImg || lineImg;
        if (!refImg || !refImg.naturalWidth || !refImg.naturalHeight) return;

        const pad = Math.round(pxSize * 0.1);
        const avail = pxSize - pad * 2;
        const scale = Math.min(avail / refImg.naturalWidth, avail / refImg.naturalHeight);
        const dw = refImg.naturalWidth * scale;
        const dh = refImg.naturalHeight * scale;
        const dx = (pxSize - dw) / 2;
        const dy = (pxSize - dh) / 2;

        if (fillImg) {
          if (isBase) {
            ctx.drawImage(fillImg, dx, dy, dw, dh);
          } else {
            const off = document.createElement('canvas');
            off.width = pxSize;
            off.height = pxSize;
            const octx = off.getContext('2d');
            if (octx) {
              octx.drawImage(fillImg, dx, dy, dw, dh);
              octx.globalCompositeOperation = 'source-in';
              octx.fillStyle = color;
              octx.fillRect(0, 0, pxSize, pxSize);
              octx.globalCompositeOperation = 'source-over';
              ctx.drawImage(off, 0, 0);
            }
          }
        }

        if (lineImg) {
          ctx.drawImage(lineImg, dx, dy, dw, dh);
        }
      } catch {
        // Resilient silent fallback
      }
    }

    draw();
    return () => {
      cancelled = true;
    };
  }, [fillSrc, lineSrc, color, isBase, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block shrink-0 pointer-events-none select-none ${className}`}
      aria-hidden="true"
    />
  );
};
