import type { SectionCustomization } from '../../core/state/types';
import {
  computeImageDrawDimensions,
  estimateTextLayerDimensions,
} from './renderSection2D';

export interface HitTestResult {
  kind: 'text' | 'image';
  layerId: string;
}

export function clampNormalizedPoint(
  x: number,
  y: number,
  margin = 0.02
): { x: number; y: number } {
  return {
    x: Math.min(1 - margin, Math.max(margin, x)),
    y: Math.min(1 - margin, Math.max(margin, y)),
  };
}

function isPointInRotatedRect(
  px: number,
  py: number,
  cx: number,
  cy: number,
  width: number,
  height: number,
  rotationDeg: number
): boolean {
  const dx = px - cx;
  const dy = py - cy;
  const rad = (-rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const pad = 10;
  return (
    Math.abs(localX) <= width / 2 + pad && Math.abs(localY) <= height / 2 + pad
  );
}

export function hitTestSectionLayers(
  customization: SectionCustomization,
  canvasWidth: number,
  canvasHeight: number,
  normX: number,
  normY: number,
  ctx?: CanvasRenderingContext2D | null
): HitTestResult | null {
  const px = normX * canvasWidth;
  const py = normY * canvasHeight;

  for (let i = customization.textLayers.length - 1; i >= 0; i -= 1) {
    const layer = customization.textLayers[i];
    if (ctx) {
      ctx.save();
      ctx.font = `700 ${layer.fontSizePx}px ${layer.fontFamily}`;
    }
    const dims = estimateTextLayerDimensions(layer, ctx);
    if (ctx) {
      ctx.restore();
    }
    const cx = layer.x * canvasWidth;
    const cy = layer.y * canvasHeight;
    if (
      isPointInRotatedRect(
        px,
        py,
        cx,
        cy,
        dims.width,
        dims.height,
        layer.rotationDeg
      )
    ) {
      return { kind: 'text', layerId: layer.id };
    }
  }

  for (let i = customization.imageLayers.length - 1; i >= 0; i -= 1) {
    const layer = customization.imageLayers[i];
    const dims = computeImageDrawDimensions(layer, canvasWidth, canvasHeight);
    const cx = layer.x * canvasWidth;
    const cy = layer.y * canvasHeight;
    if (
      isPointInRotatedRect(
        px,
        py,
        cx,
        cy,
        dims.width,
        dims.height,
        layer.rotationDeg
      )
    ) {
      return { kind: 'image', layerId: layer.id };
    }
  }

  return null;
}
