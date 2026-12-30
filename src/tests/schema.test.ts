import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRODUCT_ID,
  getProductSchemaById,
  listProductSchemas,
} from '../core/schema/registry';
import {
  createInitialState,
  getActiveSections,
  getSectionCanvasSize,
  parseConfiguratorState,
  serializeConfiguratorState,
} from '../core/state/serialization';

describe('Product schemas and state serialization', () => {
  it('loads canopy-tent-10x10 and table-throw-6ft schemas from registry', () => {
    const schemas = listProductSchemas();
    expect(schemas.map((s) => s.id)).toEqual(
      expect.arrayContaining(['canopy-tent-10x10', 'table-throw-6ft'])
    );

    const tent = getProductSchemaById('canopy-tent-10x10');
    expect(tent.id).toBe(DEFAULT_PRODUCT_ID);
    expect(tent.previewModel.type).toBe('glb');
    expect(tent.sections).toHaveLength(11);

    const table = getProductSchemaById('table-throw-6ft');
    expect(table.previewModel.type).toBe('procedural-table');
    expect(table.sections).toHaveLength(5);

    // Unknown product ID falls back cleanly to default schema
    expect(getProductSchemaById('non-existent-product').id).toBe('canopy-tent-10x10');
  });

  it('dynamically shows and hides conditional wall sections for canopy-tent-10x10', () => {
    const tent = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(tent);

    const initialIds = getActiveSections(tent, state).map((s) => s.id);
    expect(initialIds).toHaveLength(8);
    expect(initialIds).not.toContain('back-wall');
    expect(initialIds).not.toContain('left-wall');
    expect(initialIds).not.toContain('right-wall');

    state.selectedVariants.backWall = 'full-single';
    state.selectedVariants.leftWall = 'half';
    state.selectedVariants.rightWall = 'full';

    const withWalls = getActiveSections(tent, state).map((s) => s.id);
    expect(withWalls).toHaveLength(11);
    expect(withWalls).toEqual(
      expect.arrayContaining(['back-wall', 'left-wall', 'right-wall'])
    );
  });

  it('dynamically hides back-panel on table-throw-6ft when open-back is selected', () => {
    const table = getProductSchemaById('table-throw-6ft');
    const state = createInitialState(table);

    expect(getActiveSections(table, state).map((s) => s.id)).toContain('back-panel');

    state.selectedVariants.backStyle = 'open-back';
    const openBackIds = getActiveSections(table, state).map((s) => s.id);
    expect(openBackIds).not.toContain('back-panel');
    expect(openBackIds).toHaveLength(4);
  });

  it('switches left-wall and right-wall canvas height between half and full variants', () => {
    const tent = getProductSchemaById('canopy-tent-10x10');
    const leftWall = tent.sections.find((s) => s.id === 'left-wall')!;
    const rightWall = tent.sections.find((s) => s.id === 'right-wall')!;

    expect(
      getSectionCanvasSize(leftWall, { leftWall: 'half', rightWall: 'full' })
    ).toEqual({ width: 1024, height: 286 });

    expect(
      getSectionCanvasSize(leftWall, { leftWall: 'full', rightWall: 'half' })
    ).toEqual({ width: 1024, height: 530 });

    expect(
      getSectionCanvasSize(rightWall, { leftWall: 'full', rightWall: 'half' })
    ).toEqual({ width: 1024, height: 286 });

    expect(
      getSectionCanvasSize(rightWall, { leftWall: 'half', rightWall: 'full' })
    ).toEqual({ width: 1024, height: 530 });
  });

  it('strips base64 image dataUrls when omitImageDataUrls is true while retaining metadata', () => {
    const tent = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(tent);
    state.sections['front-roof'].imageLayers.push({
      id: 'img-1',
      fileName: 'acme-outdoor-logo.svg',
      dataUrl: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjwvc3ZnPg==',
      naturalWidth: 600,
      naturalHeight: 240,
      x: 0.5,
      y: 0.6,
      scale: 0.55,
      rotationDeg: 15,
      opacity: 0.9,
    });

    const compactJson = serializeConfiguratorState(state, { omitImageDataUrls: true });
    expect(compactJson).not.toContain('PHN2ZyB4bWxucz0');
    expect(compactJson).toContain('[omitted-for-compact-payload]');

    const parsed = parseConfiguratorState(compactJson, tent);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const layer = parsed.state.sections['front-roof'].imageLayers[0];
      expect(layer.fileName).toBe('acme-outdoor-logo.svg');
      expect(layer.naturalWidth).toBe(600);
      expect(layer.naturalHeight).toBe(240);
      expect(layer.scale).toBe(0.55);
      expect(layer.rotationDeg).toBe(15);
      expect(layer.opacity).toBe(0.9);
      expect(layer.dataUrl).toBe('[omitted-for-compact-payload]');
    }
  });

  it('safely handles valid JSON, unknown product IDs, and malformed JSON in parseConfiguratorState', () => {
    const tent = getProductSchemaById('canopy-tent-10x10');
    const validState = createInitialState(tent);
    validState.quantity = 3;
    validState.customerNote = 'Match royal blue PMS 286C';
    const validJson = serializeConfiguratorState(validState);

    const okResult = parseConfiguratorState(validJson, tent);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.state.quantity).toBe(3);
      expect(okResult.state.customerNote).toBe('Match royal blue PMS 286C');
    }

    const wrongProduct = parseConfiguratorState(
      JSON.stringify({ ...validState, productId: 'unknown-product-99' }),
      tent
    );
    expect(wrongProduct.ok).toBe(false);
    if (!wrongProduct.ok) {
      expect(wrongProduct.error).toContain('unknown-product-99');
    }

    const malformed = parseConfiguratorState('{not-valid-json', tent);
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.error).toMatch(/malformed/i);
    }
  });

  it('deduplicates duplicate option IDs in multi-select variant groups during parseConfiguratorState', () => {
    const tent = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(tent);
    state.selectedVariants.accessories = ['carry-bag', 'carry-bag', 'sandbags', 'carry-bag'];

    const parsed = parseConfiguratorState(serializeConfiguratorState(state), tent);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.selectedVariants.accessories).toEqual([
        'carry-bag',
        'sandbags',
      ]);
    }
  });
});
