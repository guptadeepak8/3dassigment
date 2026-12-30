import type { ProductSchema, SectionSchema } from '../../core/schema/types';
import { getSectionCanvasSize } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import { renderSectionToCanvas } from './renderSection2D';

export interface ComposeAtlasOptions {
  targetCanvas?: HTMLCanvasElement;
  imageCache?: Map<string, HTMLImageElement>;
}

function getSectionBackground(
  schema: ProductSchema,
  state: ConfiguratorState,
  sectionId: string
): string {
  const secState = state.sections[sectionId];
  if (secState?.backgroundColor) return secState.backgroundColor;
  const secSchema = schema.sections.find((s) => s.id === sectionId);
  return secSchema?.defaultBackground ?? '#FFFFFF';
}

function fillQuadrantWedges(
  ctx: CanvasRenderingContext2D,
  atlasSize: number,
  schema: ProductSchema,
  state: ConfiguratorState
): void {
  const half = atlasSize * 0.5;

  const frontColor = getSectionBackground(schema, state, 'front-roof');
  const backColor = getSectionBackground(schema, state, 'back-roof');
  const leftColor = getSectionBackground(schema, state, 'left-roof');
  const rightColor = getSectionBackground(schema, state, 'right-roof');

  // Top wedge (back-roof: -Z)
  ctx.fillStyle = backColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(atlasSize, 0);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // Bottom wedge (front-roof: +Z)
  ctx.fillStyle = frontColor;
  ctx.beginPath();
  ctx.moveTo(0, atlasSize);
  ctx.lineTo(atlasSize, atlasSize);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // Left wedge (left-roof: -X)
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, atlasSize);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // Right wedge (right-roof: +X)
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(atlasSize, 0);
  ctx.lineTo(atlasSize, atlasSize);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();
}

export function renderSingleSectionCanvas(
  _schema: ProductSchema,
  state: ConfiguratorState,
  section: SectionSchema,
  options: {
    targetCanvas?: HTMLCanvasElement;
    imageCache?: Map<string, HTMLImageElement>;
    showTriangleGuide?: boolean;
    selectedLayerId?: string | null;
  } = {}
): HTMLCanvasElement {
  const canvas = options.targetCanvas ?? document.createElement('canvas');
  const size = getSectionCanvasSize(section, state.selectedVariants);
  const customization = state.sections[section.id] ?? {
    sectionId: section.id,
    backgroundColor: section.defaultBackground,
    textLayers: [],
    imageLayers: [],
  };

  renderSectionToCanvas(canvas, section, customization, size, {
    imageCache: options.imageCache,
    showTriangleGuide: options.showTriangleGuide,
    selectedLayerId: options.selectedLayerId,
  });

  return canvas;
}

export function composeUvAtlas(
  schema: ProductSchema,
  state: ConfiguratorState,
  options: ComposeAtlasOptions = {}
): HTMLCanvasElement {
  const atlasSize =
    schema.previewModel.type === 'glb' ? schema.previewModel.atlasSize : 2048;

  const atlasCanvas = options.targetCanvas ?? document.createElement('canvas');
  if (atlasCanvas.width !== atlasSize) atlasCanvas.width = atlasSize;
  if (atlasCanvas.height !== atlasSize) atlasCanvas.height = atlasSize;

  const ctx = atlasCanvas.getContext('2d');
  if (!ctx) return atlasCanvas;

  // Base fill
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, atlasSize, atlasSize);

  // Step 1: Fill quadrant seam-bleed wedges before drawing clipped roof triangles
  fillQuadrantWedges(ctx, atlasSize, schema, state);

  const scratchCanvas = document.createElement('canvas');

  // Step 2: Composite each UV-mapped section into its exact atlas placement
  for (const section of schema.sections) {
    const uv = section.uvPlacement;
    if (!uv) continue;

    renderSingleSectionCanvas(schema, state, section, {
      targetCanvas: scratchCanvas,
      imageCache: options.imageCache,
      showTriangleGuide: false,
      selectedLayerId: null,
    });

    const dx = uv.uMin * atlasSize;
    const dy = uv.vMin * atlasSize;
    const dw = (uv.uMax - uv.uMin) * atlasSize;
    const dh = (uv.vMax - uv.vMin) * atlasSize;

    const cx = dx + dw / 2;
    const cy = dy + dh / 2;

    const isQuarterTurn =
      Math.abs(Math.abs(uv.rotationRad) - Math.PI / 2) < 0.01;
    const targetW = isQuarterTurn ? dh : dw;
    const targetH = isQuarterTurn ? dw : dh;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(uv.rotationRad);

    if (section.shape === 'triangle-roof') {
      // Clip to exact roof triangle (0.5*W, 0) -> (0, H) -> (W, H) in centered section space
      ctx.beginPath();
      ctx.moveTo(0, -targetH / 2);
      ctx.lineTo(-targetW / 2, targetH / 2);
      ctx.lineTo(targetW / 2, targetH / 2);
      ctx.closePath();
      ctx.clip();
    }

    ctx.drawImage(scratchCanvas, -targetW / 2, -targetH / 2, targetW, targetH);
    ctx.restore();
  }

  return atlasCanvas;
}
