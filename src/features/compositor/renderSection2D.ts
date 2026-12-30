import type { SectionSchema } from '../../core/schema/types';
import type { ImageLayer, SectionCustomization, TextLayer } from '../../core/state/types';

export interface RenderSectionOptions {
  imageCache?: Map<string, HTMLImageElement>;
  showTriangleGuide?: boolean;
  selectedLayerId?: string | null;
}

export function computeImageDrawDimensions(
  layer: Pick<ImageLayer, 'naturalWidth' | 'naturalHeight' | 'scale'>,
  canvasWidth: number,
  canvasHeight: number
): { width: number; height: number } {
  const natW = Math.max(1, layer.naturalWidth);
  const natH = Math.max(1, layer.naturalHeight);
  const fitRatio = Math.min((canvasWidth * 0.85) / natW, (canvasHeight * 0.85) / natH);
  return {
    width: Math.max(8, natW * fitRatio * layer.scale),
    height: Math.max(8, natH * fitRatio * layer.scale),
  };
}

export function estimateTextLayerDimensions(
  layer: Pick<TextLayer, 'text' | 'fontSizePx' | 'uppercase'>,
  ctx?: CanvasRenderingContext2D | null
): { width: number; height: number; lines: string[] } {
  const rawText = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const lines = (rawText || ' ').split('\n');
  const lineHeight = layer.fontSizePx * 1.15;

  let maxWidth = 0;
  for (const line of lines) {
    if (ctx && typeof ctx.measureText === 'function') {
      const measured = ctx.measureText(line).width;
      maxWidth = Math.max(maxWidth, measured);
    } else {
      maxWidth = Math.max(maxWidth, line.length * layer.fontSizePx * 0.62);
    }
  }

  return {
    width: Math.max(layer.fontSizePx * 0.8, maxWidth),
    height: Math.max(lineHeight, lines.length * lineHeight),
    lines,
  };
}

export function loadCachedImage(
  dataUrl: string,
  cache: Map<string, HTMLImageElement>
): Promise<HTMLImageElement | null> {
  if (!dataUrl || dataUrl === '[omitted-for-compact-payload]') {
    return Promise.resolve(null);
  }

  const existing = cache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }

  if (typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      cache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function preloadImagesForCustomization(
  customization: SectionCustomization,
  cache: Map<string, HTMLImageElement>
): Promise<void> {
  await Promise.all(
    customization.imageLayers.map((layer) => loadCachedImage(layer.dataUrl, cache))
  );
}

export function renderSectionToCanvas(
  canvas: HTMLCanvasElement,
  section: SectionSchema,
  customization: SectionCustomization,
  size: { width: number; height: number },
  options: RenderSectionOptions = {}
): void {
  const { width, height } = size;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { imageCache, showTriangleGuide = false, selectedLayerId = null } = options;

  // 1. Background fill
  ctx.save();
  ctx.fillStyle = customization.backgroundColor || section.defaultBackground;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Image layers
  for (const layer of customization.imageLayers) {
    const dims = computeImageDrawDimensions(layer, width, height);
    const cx = layer.x * width;
    const cy = layer.y * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotationDeg * Math.PI) / 180);
    ctx.globalAlpha = Math.min(1, Math.max(0.1, layer.opacity));

    const imgEl = imageCache?.get(layer.dataUrl);
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      ctx.drawImage(imgEl, -dims.width / 2, -dims.height / 2, dims.width, dims.height);
    } else {
      // Placeholder frame while decoding or in headless environments
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fillRect(-dims.width / 2, -dims.height / 2, dims.width, dims.height);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-dims.width / 2, -dims.height / 2, dims.width, dims.height);
    }

    if (selectedLayerId === layer.id) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-dims.width / 2 - 4, -dims.height / 2 - 4, dims.width + 8, dims.height + 8);
    }
    ctx.restore();
  }

  // 3. Text layers
  for (const layer of customization.textLayers) {
    const cx = layer.x * width;
    const cy = layer.y * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotationDeg * Math.PI) / 180);
    ctx.font = `700 ${layer.fontSizePx}px ${layer.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = layer.color;

    const metrics = estimateTextLayerDimensions(layer, ctx);
    const lineHeight = layer.fontSizePx * 1.15;
    const startY = -((metrics.lines.length - 1) * lineHeight) / 2;

    metrics.lines.forEach((line, idx) => {
      ctx.fillText(line, 0, startY + idx * lineHeight);
    });

    if (selectedLayerId === layer.id) {
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(
        -metrics.width / 2 - 10,
        -metrics.height / 2 - 8,
        metrics.width + 20,
        metrics.height + 16
      );
    }
    ctx.restore();
  }

  // 4. Optional triangular roof non-printable corner mask & safe-zone guide
  if (showTriangleGuide && section.shape === 'triangle-roof') {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';

    // Top-left non-printable corner
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.5, 0);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Top-right non-printable corner
    ctx.beginPath();
    ctx.moveTo(width * 0.5, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Triangle cut border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(width * 0.5, 2);
    ctx.lineTo(2, height - 2);
    ctx.lineTo(width - 2, height - 2);
    ctx.closePath();
    ctx.stroke();

    // Inner safe zone guide
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.12);
    ctx.lineTo(width * 0.1, height * 0.92);
    ctx.lineTo(width * 0.9, height * 0.92);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }
}
