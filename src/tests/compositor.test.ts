import { describe, expect, it } from 'vitest';
import {
  MAX_UPLOAD_BYTES,
  SAMPLE_ARTWORKS,
  validateImageUploadFile,
} from '../core/assets/samples';
import { getProductSchemaById } from '../core/schema/registry';
import {
  createInitialState,
  getActiveSections,
} from '../core/state/serialization';
import {
  clampNormalizedPoint,
  hitTestSectionLayers,
} from '../features/compositor/hitTest2D';
import { renderSectionToCanvas } from '../features/compositor/renderSection2D';
import {
  composeUvAtlas,
  renderSingleSectionCanvas,
} from '../features/compositor/uvAtlasCompositor';
import { getMockContextCalls } from './setup';

describe('Artwork validation, 2D compositor, UV atlas, and hit-testing', () => {
  it('exposes the three sample SVG artworks and validates uploaded file types and sizes', () => {
    expect(SAMPLE_ARTWORKS.map((s) => s.fileName)).toEqual([
      'acme-outdoor-logo.svg',
      'summit-badge.svg',
      'trail-stripe.svg',
    ]);

    const validTypes: Array<[string, string]> = [
      ['logo.png', 'image/png'],
      ['badge.svg', 'image/svg+xml'],
      ['photo.jpg', 'image/jpeg'],
      ['banner.webp', 'image/webp'],
    ];
    for (const [name, type] of validTypes) {
      const file = new File(['abc'], name, { type });
      expect(validateImageUploadFile(file)).toEqual({ ok: true });
    }

    const badFile = new File(['hello'], 'notes.pdf', { type: 'application/pdf' });
    const badResult = validateImageUploadFile(badFile);
    expect(badResult.ok).toBe(false);
    if (!badResult.ok) {
      expect(badResult.error).toMatch(/unsupported file type/i);
    }

    const oversized = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: MAX_UPLOAD_BYTES + 1024 });
    const sizeResult = validateImageUploadFile(oversized);
    expect(sizeResult.ok).toBe(false);
    if (!sizeResult.ok) {
      expect(sizeResult.error).toMatch(/too large/i);
    }
  });

  it('renderSectionToCanvas draws background, image layers, text layers, and roof triangle guides', () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const frontRoof = schema.sections.find((s) => s.id === 'front-roof')!;
    const canvas = document.createElement('canvas');

    const imgEl = new Image();
    Object.defineProperty(imgEl, 'complete', { value: true });
    Object.defineProperty(imgEl, 'naturalWidth', { value: 600 });
    Object.defineProperty(imgEl, 'naturalHeight', { value: 240 });

    const dataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
    const imageCache = new Map<string, HTMLImageElement>([[dataUrl, imgEl]]);

    renderSectionToCanvas(
      canvas,
      frontRoof,
      {
        sectionId: 'front-roof',
        backgroundColor: '#1D4ED8',
        textLayers: [
          {
            id: 'txt-1',
            text: 'Acme Outdoor',
            fontFamily: 'Inter, Arial, sans-serif',
            fontSizePx: 68,
            color: '#FFFFFF',
            uppercase: true,
            x: 0.5,
            y: 0.65,
            rotationDeg: 0,
          },
        ],
        imageLayers: [
          {
            id: 'img-1',
            fileName: 'acme-outdoor-logo.svg',
            dataUrl,
            naturalWidth: 600,
            naturalHeight: 240,
            x: 0.5,
            y: 0.45,
            scale: 0.55,
            rotationDeg: 0,
            opacity: 1,
          },
        ],
      },
      { width: 1000, height: 650 },
      { imageCache, showTriangleGuide: true, selectedLayerId: 'txt-1' }
    );

    expect(canvas.width).toBe(1000);
    expect(canvas.height).toBe(650);

    const calls = getMockContextCalls(canvas);
    expect(calls.some((c) => c.method === 'fillRect' && c.args[2] === 1000 && c.args[3] === 650)).toBe(true);
    expect(calls.some((c) => c.method === 'drawImage' && c.args[0] === imgEl)).toBe(true);
    expect(calls.some((c) => c.method === 'fillText' && c.args[0] === 'ACME OUTDOOR')).toBe(true);
    // Triangle guide draws corner masks (fill) and dashed guides (stroke)
    expect(calls.filter((c) => c.method === 'fill').length).toBeGreaterThanOrEqual(2);
    expect(calls.filter((c) => c.method === 'stroke').length).toBeGreaterThanOrEqual(2);
  });

  it('composeUvAtlas composites all 8 roof/valance sections into 2048x2048 with triangular clip() and renders active wall canvases', () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(schema);
    state.selectedVariants.backWall = 'full-double';
    state.selectedVariants.leftWall = 'half';
    state.selectedVariants.rightWall = 'full';

    const atlasCanvas = composeUvAtlas(schema, state);
    expect(atlasCanvas.width).toBe(2048);
    expect(atlasCanvas.height).toBe(2048);

    const calls = getMockContextCalls(atlasCanvas);
    // 4 triangle-roof sections each invoke clip() once
    const clipCalls = calls.filter((c) => c.method === 'clip');
    expect(clipCalls).toHaveLength(4);

    // All 8 UV-mapped sections (4 roofs + 4 valances) are drawn into the atlas
    const drawImageCalls = calls.filter((c) => c.method === 'drawImage');
    expect(drawImageCalls).toHaveLength(8);

    // Active wall sections render at their variant-driven dimensions
    const activeWalls = getActiveSections(schema, state).filter(
      (s) => s.group === 'Walls'
    );
    expect(activeWalls.map((w) => w.id)).toEqual([
      'back-wall',
      'left-wall',
      'right-wall',
    ]);

    const wallCanvases = activeWalls.map((wall) =>
      renderSingleSectionCanvas(schema, state, wall)
    );
    expect(wallCanvases[0]).toHaveProperty('width', 1024);
    expect(wallCanvases[0]).toHaveProperty('height', 530);
    expect(wallCanvases[1]).toHaveProperty('height', 286); // half left wall
    expect(wallCanvases[2]).toHaveProperty('height', 530); // full right wall
  });

  it('clamps normalized coordinates and hit-tests text layers above image layers', () => {
    expect(clampNormalizedPoint(-0.5, 1.4)).toEqual({ x: 0.02, y: 0.98 });
    expect(clampNormalizedPoint(0.42, 0.65)).toEqual({ x: 0.42, y: 0.65 });

    const customization = {
      sectionId: 'front-roof',
      backgroundColor: '#FFFFFF',
      imageLayers: [
        {
          id: 'img-bottom',
          fileName: 'logo.svg',
          dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
          naturalWidth: 400,
          naturalHeight: 400,
          x: 0.5,
          y: 0.5,
          scale: 0.8,
          rotationDeg: 0,
          opacity: 1,
        },
      ],
      textLayers: [
        {
          id: 'txt-top',
          text: 'SUMMIT',
          fontFamily: 'Inter, Arial, sans-serif',
          fontSizePx: 60,
          color: '#0F172A',
          uppercase: true,
          x: 0.5,
          y: 0.5,
          rotationDeg: 0,
        },
      ],
    };

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Center overlaps both; top-most text layer wins
    expect(hitTestSectionLayers(customization, 1000, 650, 0.5, 0.5, ctx)).toEqual({
      kind: 'text',
      layerId: 'txt-top',
    });

    // Edge outside text width but inside larger scaled image hits image layer
    expect(hitTestSectionLayers(customization, 1000, 650, 0.35, 0.5, ctx)).toEqual({
      kind: 'image',
      layerId: 'img-bottom',
    });

    // Far corner misses both
    expect(hitTestSectionLayers(customization, 1000, 650, 0.05, 0.05, ctx)).toBeNull();
  });
});
