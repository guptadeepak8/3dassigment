import type { ProductSchema, SectionSchema } from '../schema/types';
import type { ConfiguratorState, ImageLayer, SectionCustomization, TextLayer } from './types';

export function createInitialState(schema: ProductSchema): ConfiguratorState {
  const selectedVariants: Record<string, string | string[]> = {};
  for (const group of schema.variantGroups) {
    selectedVariants[group.id] = Array.isArray(group.defaultValue)
      ? Array.from(new Set(group.defaultValue))
      : group.defaultValue;
  }

  const sections: Record<string, SectionCustomization> = {};
  for (const section of schema.sections) {
    sections[section.id] = {
      sectionId: section.id,
      backgroundColor: section.defaultBackground,
      textLayers: [],
      imageLayers: [],
    };
  }

  return {
    schemaVersion: 1,
    productId: schema.id,
    quantity: 1,
    selectedVariants,
    sections,
    customerNote: '',
    updatedAt: new Date().toISOString(),
  };
}

export function isSectionActive(
  section: SectionSchema,
  selectedVariants: Record<string, string | string[]>
): boolean {
  if (!section.activeWhen) {
    return true;
  }

  const value = selectedVariants[section.activeWhen.variantGroupId];
  const scalarValue = Array.isArray(value) ? value[0] : value;

  if (section.activeWhen.notEquals !== undefined && scalarValue === section.activeWhen.notEquals) {
    return false;
  }

  if (section.activeWhen.in !== undefined) {
    return scalarValue !== undefined && section.activeWhen.in.includes(scalarValue);
  }

  return true;
}

export function getActiveSections(
  schema: ProductSchema,
  state: ConfiguratorState
): SectionSchema[] {
  return schema.sections.filter((section) => isSectionActive(section, state.selectedVariants));
}

export function getSectionCanvasSize(
  section: SectionSchema,
  selectedVariants: Record<string, string | string[]>
): { width: number; height: number } {
  if (!section.dynamicHeightByVariant) {
    return { width: section.canvasWidth, height: section.canvasHeight };
  }

  const variantValue = selectedVariants[section.dynamicHeightByVariant.variantGroupId];
  const key = Array.isArray(variantValue) ? variantValue[0] : variantValue;
  const dynamicHeight =
    key !== undefined ? section.dynamicHeightByVariant.heights[key] : undefined;

  return {
    width: section.canvasWidth,
    height: dynamicHeight ?? section.canvasHeight,
  };
}

export interface SerializeOptions {
  omitImageDataUrls?: boolean;
  pretty?: boolean;
}

export function serializeConfiguratorState(
  state: ConfiguratorState,
  options: SerializeOptions = {}
): string {
  const { omitImageDataUrls = false, pretty = false } = options;

  if (!omitImageDataUrls) {
    return JSON.stringify(state, null, pretty ? 2 : undefined);
  }

  const compactSections: Record<string, SectionCustomization> = {};
  for (const [sectionId, sec] of Object.entries(state.sections)) {
    compactSections[sectionId] = {
      sectionId: sec.sectionId,
      backgroundColor: sec.backgroundColor,
      textLayers: sec.textLayers,
      imageLayers: sec.imageLayers.map((img) => ({
        ...img,
        dataUrl: img.dataUrl ? '[omitted-for-compact-payload]' : '',
      })),
    };
  }

  const compactState: ConfiguratorState = {
    ...state,
    sections: compactSections,
  };

  return JSON.stringify(compactState, null, pretty ? 2 : undefined);
}

function clamp(num: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, num));
}

function sanitizeTextLayer(raw: unknown): TextLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.text !== 'string') return null;

  return {
    id: obj.id,
    text: obj.text,
    fontFamily: typeof obj.fontFamily === 'string' ? obj.fontFamily : 'Arial, sans-serif',
    fontSizePx:
      typeof obj.fontSizePx === 'number' && Number.isFinite(obj.fontSizePx)
        ? clamp(obj.fontSizePx, 12, 220)
        : 48,
    color: typeof obj.color === 'string' ? obj.color : '#0F172A',
    uppercase: Boolean(obj.uppercase),
    x: typeof obj.x === 'number' && Number.isFinite(obj.x) ? clamp(obj.x, 0, 1) : 0.5,
    y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? clamp(obj.y, 0, 1) : 0.5,
    rotationDeg:
      typeof obj.rotationDeg === 'number' && Number.isFinite(obj.rotationDeg)
        ? clamp(obj.rotationDeg, -180, 180)
        : 0,
  };
}

function sanitizeImageLayer(raw: unknown): ImageLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.fileName !== 'string') return null;
  const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl : '';

  return {
    id: obj.id,
    fileName: obj.fileName,
    dataUrl,
    naturalWidth:
      typeof obj.naturalWidth === 'number' && obj.naturalWidth > 0 ? obj.naturalWidth : 400,
    naturalHeight:
      typeof obj.naturalHeight === 'number' && obj.naturalHeight > 0 ? obj.naturalHeight : 400,
    x: typeof obj.x === 'number' && Number.isFinite(obj.x) ? clamp(obj.x, 0, 1) : 0.5,
    y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? clamp(obj.y, 0, 1) : 0.5,
    scale:
      typeof obj.scale === 'number' && Number.isFinite(obj.scale)
        ? clamp(obj.scale, 0.1, 2.0)
        : 0.5,
    rotationDeg:
      typeof obj.rotationDeg === 'number' && Number.isFinite(obj.rotationDeg)
        ? clamp(obj.rotationDeg, -180, 180)
        : 0,
    opacity:
      typeof obj.opacity === 'number' && Number.isFinite(obj.opacity)
        ? clamp(obj.opacity, 0.1, 1.0)
        : 1.0,
  };
}

export function parseConfiguratorState(
  json: string,
  schema: ProductSchema
): { ok: true; state: ConfiguratorState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Configuration JSON is malformed and could not be parsed.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Configuration JSON must be an object.' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported configuration schemaVersion (expected 1).' };
  }

  if (typeof record.productId !== 'string' || record.productId !== schema.id) {
    return {
      ok: false,
      error: `Configuration belongs to product "${String(record.productId ?? 'unknown')}", not "${schema.id}".`,
    };
  }

  const baseState = createInitialState(schema);

  const quantity =
    typeof record.quantity === 'number' && Number.isFinite(record.quantity)
      ? clamp(Math.round(record.quantity), 1, 999)
      : baseState.quantity;

  const rawVariants =
    record.selectedVariants && typeof record.selectedVariants === 'object'
      ? (record.selectedVariants as Record<string, unknown>)
      : {};

  for (const group of schema.variantGroups) {
    const incoming = rawVariants[group.id];
    const validOptionIds = new Set(group.options.map((opt) => opt.id));
    if (group.selectionType === 'multi') {
      if (Array.isArray(incoming)) {
        baseState.selectedVariants[group.id] = Array.from(
          new Set(
            incoming.filter(
              (val): val is string => typeof val === 'string' && validOptionIds.has(val)
            )
          )
        );
      }
    } else if (typeof incoming === 'string' && validOptionIds.has(incoming)) {
      baseState.selectedVariants[group.id] = incoming;
    }
  }

  const rawSections =
    record.sections && typeof record.sections === 'object'
      ? (record.sections as Record<string, unknown>)
      : {};

  for (const section of schema.sections) {
    const incomingSec = rawSections[section.id];
    if (!incomingSec || typeof incomingSec !== 'object') continue;
    const secObj = incomingSec as Record<string, unknown>;

    const backgroundColor =
      typeof secObj.backgroundColor === 'string' && secObj.backgroundColor.trim().length > 0
        ? secObj.backgroundColor.trim()
        : section.defaultBackground;

    const textLayers = Array.isArray(secObj.textLayers)
      ? secObj.textLayers.map(sanitizeTextLayer).filter((x): x is TextLayer => x !== null)
      : [];

    const imageLayers = Array.isArray(secObj.imageLayers)
      ? secObj.imageLayers.map(sanitizeImageLayer).filter((x): x is ImageLayer => x !== null)
      : [];

    baseState.sections[section.id] = {
      sectionId: section.id,
      backgroundColor,
      textLayers,
      imageLayers,
    };
  }

  baseState.quantity = quantity;
  baseState.customerNote = typeof record.customerNote === 'string' ? record.customerNote : '';
  baseState.updatedAt =
    typeof record.updatedAt === 'string' ? record.updatedAt : new Date().toISOString();

  return { ok: true, state: baseState };
}
