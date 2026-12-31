import { createStore } from 'zustand/vanilla';
import { getProductSchemaById } from '../schema/registry';
import {
  createInitialState,
  getActiveSections,
} from './serialization';
import type {
  ConfiguratorState,
  ImageLayer,
  TextLayer,
} from './types';

export interface SelectedLayerRef {
  kind: 'text' | 'image';
  layerId: string;
}

export interface ConfiguratorStoreState {
  productId: string;
  config: ConfiguratorState;
  history: ConfiguratorState[];
  selectedSectionId: string;
  selectedLayer: SelectedLayerRef | null;

  switchProduct: (nextProductId: string) => void;
  selectSection: (sectionId: string) => void;
  selectLayer: (layer: SelectedLayerRef | null) => void;
  replaceConfig: (nextConfig: ConfiguratorState, nextProductId?: string) => void;
  undo: () => boolean;

  setSectionBackground: (sectionId: string, hex: string) => void;
  addTextLayer: (sectionId: string, layer: TextLayer) => void;
  updateTextLayer: (sectionId: string, layerId: string, patch: Partial<TextLayer>) => void;
  removeTextLayer: (sectionId: string, layerId: string) => void;

  addImageLayer: (sectionId: string, layer: ImageLayer) => void;
  updateImageLayer: (sectionId: string, layerId: string, patch: Partial<ImageLayer>) => void;
  removeImageLayer: (sectionId: string, layerId: string) => void;

  updateLayerTransform: (
    sectionId: string,
    kind: 'text' | 'image',
    layerId: string,
    patch: { x?: number; y?: number; rotationDeg?: number; scale?: number; fontSizePx?: number }
  ) => void;

  clearSection: (sectionId: string) => ConfiguratorState;
  resetDesign: () => ConfiguratorState;

  selectSingleVariant: (groupId: string, optionId: string) => void;
  toggleMultiVariant: (groupId: string, optionId: string) => void;
  setQuantity: (quantity: number) => void;
  setCustomerNote: (note: string) => void;
}

const MAX_HISTORY = 25;

function cloneConfig(config: ConfiguratorState): ConfiguratorState {
  return JSON.parse(JSON.stringify(config)) as ConfiguratorState;
}

function pushHistory(
  history: ConfiguratorState[],
  current: ConfiguratorState
): ConfiguratorState[] {
  const next = [...history, cloneConfig(current)];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

function withTimestamp(config: ConfiguratorState): ConfiguratorState {
  return { ...config, updatedAt: new Date().toISOString() };
}

function ensureSection(
  config: ConfiguratorState,
  productId: string,
  sectionId: string
) {
  const existing = config.sections[sectionId];
  if (existing) return existing;
  const schema = getProductSchemaById(productId);
  const sectionSchema = schema.sections.find((s) => s.id === sectionId);
  return {
    sectionId,
    backgroundColor: sectionSchema?.defaultBackground ?? '#FFFFFF',
    textLayers: [],
    imageLayers: [],
  };
}

export function createConfiguratorStore(initialProductId: string) {
  const initialSchema = getProductSchemaById(initialProductId);
  const initialConfig = createInitialState(initialSchema);
  const initialActive = getActiveSections(initialSchema, initialConfig);

  return createStore<ConfiguratorStoreState>((set, get) => ({
    productId: initialSchema.id,
    config: initialConfig,
    history: [],
    selectedSectionId: initialActive[0]?.id ?? initialSchema.sections[0].id,
    selectedLayer: null,

    switchProduct: (nextProductId) => {
      if (nextProductId === get().productId) return;
      const nextSchema = getProductSchemaById(nextProductId);
      const nextConfig = createInitialState(nextSchema);
      const active = getActiveSections(nextSchema, nextConfig);
      set({
        productId: nextSchema.id,
        config: nextConfig,
        history: [],
        selectedSectionId: active[0]?.id ?? nextSchema.sections[0].id,
        selectedLayer: null,
      });
    },

    selectSection: (sectionId) => {
      set({ selectedSectionId: sectionId, selectedLayer: null });
    },

    selectLayer: (layer) => {
      set({ selectedLayer: layer });
    },

    replaceConfig: (nextConfig, nextProductId) => {
      const targetProductId = nextProductId ?? nextConfig.productId ?? get().productId;
      const schema = getProductSchemaById(targetProductId);
      const active = getActiveSections(schema, nextConfig);
      const currentSelected = get().selectedSectionId;
      const validSectionId = active.some((s) => s.id === currentSelected)
        ? currentSelected
        : (active[0]?.id ?? schema.sections[0].id);

      set({
        productId: schema.id,
        config: nextConfig,
        selectedSectionId: validSectionId,
        selectedLayer: null,
      });
    },

    undo: () => {
      const { history, productId, selectedSectionId } = get();
      if (history.length === 0) return false;
      const previous = history[history.length - 1];
      const schema = getProductSchemaById(previous.productId || productId);
      const active = getActiveSections(schema, previous);
      const validSection = active.some((s) => s.id === selectedSectionId)
        ? selectedSectionId
        : (active[0]?.id ?? schema.sections[0].id);

      set({
        productId: schema.id,
        config: previous,
        history: history.slice(0, -1),
        selectedSectionId: validSection,
        selectedLayer: null,
      });
      return true;
    },

    setSectionBackground: (sectionId, hex) => {
      set((s) => {
        const sec = ensureSection(s.config, s.productId, sectionId);
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: { ...sec, backgroundColor: hex },
            },
          }),
        };
      });
    },

    addTextLayer: (sectionId, layer) => {
      set((s) => {
        const sec = ensureSection(s.config, s.productId, sectionId);
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: { ...sec, textLayers: [...sec.textLayers, layer] },
            },
          }),
          selectedLayer: { kind: 'text', layerId: layer.id },
        };
      });
    },

    updateTextLayer: (sectionId, layerId, patch) => {
      set((s) => {
        const sec = s.config.sections[sectionId];
        if (!sec) return s;
        return {
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: {
                ...sec,
                textLayers: sec.textLayers.map((l) =>
                  l.id === layerId ? { ...l, ...patch } : l
                ),
              },
            },
          }),
        };
      });
    },

    removeTextLayer: (sectionId, layerId) => {
      set((s) => {
        const sec = s.config.sections[sectionId];
        if (!sec) return s;
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: {
                ...sec,
                textLayers: sec.textLayers.filter((l) => l.id !== layerId),
              },
            },
          }),
          selectedLayer:
            s.selectedLayer?.layerId === layerId ? null : s.selectedLayer,
        };
      });
    },

    addImageLayer: (sectionId, layer) => {
      set((s) => {
        const sec = ensureSection(s.config, s.productId, sectionId);
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: { ...sec, imageLayers: [...sec.imageLayers, layer] },
            },
          }),
          selectedLayer: { kind: 'image', layerId: layer.id },
        };
      });
    },

    updateImageLayer: (sectionId, layerId, patch) => {
      set((s) => {
        const sec = s.config.sections[sectionId];
        if (!sec) return s;
        return {
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: {
                ...sec,
                imageLayers: sec.imageLayers.map((l) =>
                  l.id === layerId ? { ...l, ...patch } : l
                ),
              },
            },
          }),
        };
      });
    },

    removeImageLayer: (sectionId, layerId) => {
      set((s) => {
        const sec = s.config.sections[sectionId];
        if (!sec) return s;
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            sections: {
              ...s.config.sections,
              [sectionId]: {
                ...sec,
                imageLayers: sec.imageLayers.filter((l) => l.id !== layerId),
              },
            },
          }),
          selectedLayer:
            s.selectedLayer?.layerId === layerId ? null : s.selectedLayer,
        };
      });
    },

    updateLayerTransform: (sectionId, kind, layerId, patch) => {
      if (kind === 'text') {
        const textPatch: Partial<TextLayer> = {};
        if (patch.x !== undefined) textPatch.x = patch.x;
        if (patch.y !== undefined) textPatch.y = patch.y;
        if (patch.rotationDeg !== undefined) textPatch.rotationDeg = patch.rotationDeg;
        if (patch.fontSizePx !== undefined) textPatch.fontSizePx = patch.fontSizePx;
        get().updateTextLayer(sectionId, layerId, textPatch);
      } else {
        const imgPatch: Partial<ImageLayer> = {};
        if (patch.x !== undefined) imgPatch.x = patch.x;
        if (patch.y !== undefined) imgPatch.y = patch.y;
        if (patch.rotationDeg !== undefined) imgPatch.rotationDeg = patch.rotationDeg;
        if (patch.scale !== undefined) imgPatch.scale = patch.scale;
        get().updateImageLayer(sectionId, layerId, imgPatch);
      }
    },

    clearSection: (sectionId) => {
      const snapshot = cloneConfig(get().config);
      const schema = getProductSchemaById(get().productId);
      const secSchema = schema.sections.find((sec) => sec.id === sectionId);
      set((s) => ({
        history: pushHistory(s.history, s.config),
        config: withTimestamp({
          ...s.config,
          sections: {
            ...s.config.sections,
            [sectionId]: {
              sectionId,
              backgroundColor: secSchema?.defaultBackground ?? '#FFFFFF',
              textLayers: [],
              imageLayers: [],
            },
          },
        }),
        selectedLayer: null,
      }));
      return snapshot;
    },

    resetDesign: () => {
      const snapshot = cloneConfig(get().config);
      const schema = getProductSchemaById(get().productId);
      set((s) => ({
        history: pushHistory(s.history, s.config),
        config: createInitialState(schema),
        selectedLayer: null,
      }));
      return snapshot;
    },

    selectSingleVariant: (groupId, optionId) => {
      set((s) => {
        const nextConfig = withTimestamp({
          ...s.config,
          selectedVariants: {
            ...s.config.selectedVariants,
            [groupId]: optionId,
          },
        });
        const schema = getProductSchemaById(s.productId);
        const active = getActiveSections(schema, nextConfig);
        const validSection = active.some((sec) => sec.id === s.selectedSectionId)
          ? s.selectedSectionId
          : (active[0]?.id ?? schema.sections[0].id);

        return {
          history: pushHistory(s.history, s.config),
          config: nextConfig,
          selectedSectionId: validSection,
          selectedLayer: validSection === s.selectedSectionId ? s.selectedLayer : null,
        };
      });
    },

    toggleMultiVariant: (groupId, optionId) => {
      set((s) => {
        const current = s.config.selectedVariants[groupId];
        const list = Array.isArray(current) ? current : [];
        const nextList = list.includes(optionId)
          ? list.filter((id) => id !== optionId)
          : [...list, optionId];
        return {
          history: pushHistory(s.history, s.config),
          config: withTimestamp({
            ...s.config,
            selectedVariants: {
              ...s.config.selectedVariants,
              [groupId]: nextList,
            },
          }),
        };
      });
    },

    setQuantity: (quantity) => {
      set((s) => ({
        config: withTimestamp({ ...s.config, quantity }),
      }));
    },

    setCustomerNote: (customerNote) => {
      set((s) => ({
        config: withTimestamp({ ...s.config, customerNote }),
      }));
    },
  }));
}
