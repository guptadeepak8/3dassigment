import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  loadSampleArtworkAsDataUrl,
  SAMPLE_ARTWORKS,
} from '../../core/assets/samples';
import {
  DEFAULT_PRODUCT_ID,
  getProductSchemaById,
  listProductSchemas,
} from '../../core/schema/registry';
import {
  createInitialState,
  getActiveSections,
  getSectionCanvasSize,
  parseConfiguratorState,
  serializeConfiguratorState,
} from '../../core/state/serialization';
import type {
  ConfiguratorState,
  ImageLayer,
  TextLayer,
} from '../../core/state/types';
import {
  ServiceProvider,
  useServices,
  type ServiceBundle,
} from '../../services/ServiceContext';
import type {
  DesignDraftRecord,
  PricingQuote,
  ShopifyAddToCartPayload,
} from '../../services/contracts';
import { FormField } from '../../shared/patterns/FormField';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { Toast, type ToastMessage } from '../../shared/ui/Toast';
import type { HitTestResult } from '../compositor/hitTest2D';
import { SectionCanvas2D } from '../editor2d/SectionCanvas2D';
import {
  createDefaultTextLayer,
  SectionControls,
} from '../editor2d/SectionControls';
import { SectionSelector } from '../editor2d/SectionSelector';
import {
  buildProductionPdfFilename,
  generateProductionPdf,
  renderAllSectionThumbnails,
} from '../export/pdfGenerator';
import {
  ThreeViewport,
  type ThreeViewportHandle,
} from '../preview3d/ThreeViewport';
import { CAMERA_PRESETS } from '../preview3d/cameraPresets';
import { CartPayloadModal } from './CartPayloadModal';
import { PriceSummaryBar } from './PriceSummaryBar';
import { VariantSelector } from './VariantSelector';
import { useIframeBridge } from './useIframeBridge';

type WorkspaceTab = 'customize' | 'options' | 'save';

const SIDE_RAIL_TABS: Array<{
  id: WorkspaceTab;
  shortLabel: string;
  accessibleLabel: string;
  panelTitle: string;
  icon: IconName;
}> = [
  {
    id: 'customize',
    shortLabel: 'Design',
    accessibleLabel: '1. Customize Sections',
    panelTitle: 'Design & Panels',
    icon: 'layers',
  },
  {
    id: 'options',
    shortLabel: 'Options',
    accessibleLabel: '2. Options & Accessories',
    panelTitle: 'Options & Accessories',
    icon: 'sliders',
  },
  {
    id: 'save',
    shortLabel: 'Save',
    accessibleLabel: '3. Save & Export',
    panelTitle: 'Save & Export',
    icon: 'save',
  },
];

export interface ConfiguratorAppProps {
  services?: Partial<ServiceBundle>;
  initialProductId?: string;
}

function ConfiguratorWorkspace({
  initialProductId = DEFAULT_PRODUCT_ID,
}: {
  initialProductId?: string;
}) {
  const { pricingService, crmService, cartAdapter } = useServices();
  const schemas = useMemo(() => listProductSchemas(), []);

  const [productId, setProductId] = useState<string>(() =>
    getProductSchemaById(initialProductId).id
  );
  const schema = useMemo(() => getProductSchemaById(productId), [productId]);

  const [state, setState] = useState<ConfiguratorState>(() =>
    createInitialState(getProductSchemaById(initialProductId))
  );

  const activeSections = useMemo(
    () => getActiveSections(schema, state),
    [schema, state]
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    () => activeSections[0]?.id ?? schema.sections[0].id
  );
  const [selectedLayer, setSelectedLayer] = useState<HitTestResult | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('customize');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // 3D Viewport state
  const viewportRef = useRef<ThreeViewportHandle | null>(null);
  const [viewportKey, setViewportKey] = useState(0);
  const [isModelReady, setIsModelReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [orbitLocked, setOrbitLocked] = useState(false);

  // Pricing & CRM state
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteRetryTick, setQuoteRetryTick] = useState(0);

  const [savedDrafts, setSavedDrafts] = useState<DesignDraftRecord[]>([]);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSubmittingCart, setIsSubmittingCart] = useState(false);

  // Modal & Toast state
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [cartPayload, setCartPayload] =
    useState<ShopifyAddToCartPayload | null>(null);
  const [cartItemKey, setCartItemKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Quick-add file input ref & sample loading
  const controlsFileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingQuickSample, setLoadingQuickSample] = useState(false);

  // JSON paste import box on Save & Export tab
  const [jsonPasteValue, setJsonPasteValue] = useState('');
  const [jsonPasteError, setJsonPasteError] = useState<string | null>(null);

  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleApplyInboundState = useCallback(
    (nextState: ConfiguratorState) => {
      setState(nextState);
      setSelectedLayer(null);
      setToast({
        id: `inbound-${Date.now()}`,
        message: 'Design updated from host page.',
        tone: 'info',
      });
    },
    []
  );

  const { isEmbed, allowProductSwitch, emitAddToCart } = useIframeBridge({
    schema,
    state,
    contentRef,
    onApplyInboundState: handleApplyInboundState,
  });

  // Keep selectedSectionId valid when conditional walls/panels toggle off
  useEffect(() => {
    const isStillActive = activeSections.some(
      (s) => s.id === selectedSectionId
    );
    if (!isStillActive && activeSections[0]) {
      setSelectedSectionId(activeSections[0].id);
      setSelectedLayer(null);
    }
  }, [activeSections, selectedSectionId]);

  // Load saved drafts on mount
  useEffect(() => {
    let active = true;
    void crmService.listDrafts().then((drafts) => {
      if (active) {
        setSavedDrafts(drafts);
      }
    });
    return () => {
      active = false;
    };
  }, [crmService]);

  // Recalculate quote via PricingService whenever state or schema changes
  useEffect(() => {
    const controller = new AbortController();
    setIsQuoteLoading(true);
    setQuoteError(null);

    void pricingService
      .calculateQuote(schema, state, controller.signal)
      .then((nextQuote) => {
        if (!controller.signal.aborted) {
          setQuote(nextQuote);
          setIsQuoteLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsQuoteLoading(false);
        setQuoteError(
          'We could not calculate the latest price quote right now. Your artwork is safe — tap Try again to refresh pricing.'
        );
      });

    return () => {
      controller.abort();
    };
  }, [pricingService, schema, state, quoteRetryTick]);

  const currentSection = useMemo(
    () =>
      activeSections.find((s) => s.id === selectedSectionId) ??
      activeSections[0] ??
      schema.sections[0],
    [activeSections, selectedSectionId, schema.sections]
  );

  const currentCustomization = useMemo(
    () =>
      state.sections[currentSection.id] ?? {
        sectionId: currentSection.id,
        backgroundColor: currentSection.defaultBackground,
        textLayers: [],
        imageLayers: [],
      },
    [state.sections, currentSection]
  );

  const currentCanvasSize = useMemo(
    () => getSectionCanvasSize(currentSection, state.selectedVariants),
    [currentSection, state.selectedVariants]
  );

  const activeTabMeta =
    SIDE_RAIL_TABS.find((t) => t.id === activeTab) ?? SIDE_RAIL_TABS[0];

  const handleSwitchProduct = (nextProductId: string) => {
    if (nextProductId === productId) return;
    const nextSchema = getProductSchemaById(nextProductId);
    const nextState = createInitialState(nextSchema);
    setProductId(nextSchema.id);
    setState(nextState);
    setSelectedSectionId(nextSchema.sections[0].id);
    setSelectedLayer(null);
    setWebglError(null);
    setIsModelReady(false);
    setActiveTab('customize');
    setSidebarOpen(true);
  };

  const updateStateWithTimestamp = useCallback(
    (updater: (prev: ConfiguratorState) => ConfiguratorState) => {
      setState((prev) => ({
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  const handleSelectSectionFrom3D = useCallback((sectionId: string) => {
    setSelectedSectionId(sectionId);
    setSelectedLayer(null);
    setActiveTab('customize');
    setSidebarOpen(true);
  }, []);

  const handleChangeBackground = (hex: string) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id] ?? {
        sectionId: currentSection.id,
        backgroundColor: currentSection.defaultBackground,
        textLayers: [],
        imageLayers: [],
      };
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            backgroundColor: hex,
          },
        },
      };
    });
  };

  const handleAddTextLayer = (layer: TextLayer) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id] ?? {
        sectionId: currentSection.id,
        backgroundColor: currentSection.defaultBackground,
        textLayers: [],
        imageLayers: [],
      };
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            textLayers: [...sec.textLayers, layer],
          },
        },
      };
    });
  };

  const handleUpdateTextLayer = (
    layerId: string,
    patch: Partial<TextLayer>
  ) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id];
      if (!sec) return prev;
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            textLayers: sec.textLayers.map((l) =>
              l.id === layerId ? { ...l, ...patch } : l
            ),
          },
        },
      };
    });
  };

  const handleRemoveTextLayer = (layerId: string) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id];
      if (!sec) return prev;
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            textLayers: sec.textLayers.filter((l) => l.id !== layerId),
          },
        },
      };
    });
    setSelectedLayer((curr) => (curr?.layerId === layerId ? null : curr));
  };

  const handleAddImageLayer = (layer: ImageLayer) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id] ?? {
        sectionId: currentSection.id,
        backgroundColor: currentSection.defaultBackground,
        textLayers: [],
        imageLayers: [],
      };
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            imageLayers: [...sec.imageLayers, layer],
          },
        },
      };
    });
  };

  const handleUpdateImageLayer = (
    layerId: string,
    patch: Partial<ImageLayer>
  ) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id];
      if (!sec) return prev;
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            imageLayers: sec.imageLayers.map((l) =>
              l.id === layerId ? { ...l, ...patch } : l
            ),
          },
        },
      };
    });
  };

  const handleRemoveImageLayer = (layerId: string) => {
    updateStateWithTimestamp((prev) => {
      const sec = prev.sections[currentSection.id];
      if (!sec) return prev;
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [currentSection.id]: {
            ...sec,
            imageLayers: sec.imageLayers.filter((l) => l.id !== layerId),
          },
        },
      };
    });
    setSelectedLayer((curr) => (curr?.layerId === layerId ? null : curr));
  };

  const handleUpdateLayerPosition = (
    kind: 'text' | 'image',
    layerId: string,
    x: number,
    y: number
  ) => {
    if (kind === 'text') {
      handleUpdateTextLayer(layerId, { x, y });
    } else {
      handleUpdateImageLayer(layerId, { x, y });
    }
  };

  const handleQuickAddText = () => {
    const newLayer = createDefaultTextLayer(currentSection);
    handleAddTextLayer(newLayer);
    setSelectedLayer({ kind: 'text', layerId: newLayer.id });
  };

  const handleQuickLoadSample = async () => {
    const preferred =
      SAMPLE_ARTWORKS.find((s) =>
        currentSection.group === 'Valance'
          ? s.recommendedFor === 'valance'
          : currentSection.group === 'Walls'
            ? s.recommendedFor === 'wall'
            : s.recommendedFor === 'roof'
      ) ?? SAMPLE_ARTWORKS[0];

    setLoadingQuickSample(true);
    try {
      const decoded = await loadSampleArtworkAsDataUrl(preferred);
      const layer: ImageLayer = {
        id: `img-${Date.now().toString(36)}`,
        fileName: decoded.fileName,
        dataUrl: decoded.dataUrl,
        naturalWidth: decoded.naturalWidth,
        naturalHeight: decoded.naturalHeight,
        x: 0.5,
        y: currentSection.shape === 'triangle-roof' ? 0.62 : 0.5,
        scale: preferred.defaultScale,
        rotationDeg: 0,
        opacity: 1,
      };
      handleAddImageLayer(layer);
      setSelectedLayer({ kind: 'image', layerId: layer.id });
    } catch {
      setToast({
        id: `sample-err-${Date.now()}`,
        message: 'Could not load sample artwork. Please try uploading your own logo.',
        tone: 'danger',
      });
    } finally {
      setLoadingQuickSample(false);
    }
  };

  const handleClearSection = () => {
    const snapshot: ConfiguratorState = JSON.parse(
      JSON.stringify(state)
    ) as ConfiguratorState;

    updateStateWithTimestamp((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        [currentSection.id]: {
          sectionId: currentSection.id,
          backgroundColor: currentSection.defaultBackground,
          textLayers: [],
          imageLayers: [],
        },
      },
    }));
    setSelectedLayer(null);

    setToast({
      id: `clear-${Date.now()}`,
      message: `Cleared ${currentSection.label}.`,
      tone: 'info',
      undoLabel: 'Undo',
      durationMs: 7000,
      onUndo: () => {
        setState(snapshot);
      },
    });
  };

  const handleResetEntireDesign = () => {
    const snapshot: ConfiguratorState = JSON.parse(
      JSON.stringify(state)
    ) as ConfiguratorState;
    setState(createInitialState(schema));
    setSelectedLayer(null);
    setToast({
      id: `reset-${Date.now()}`,
      message: `Reset all ${schema.name} customizations.`,
      tone: 'warning',
      undoLabel: 'Undo',
      durationMs: 7500,
      onUndo: () => {
        setState(snapshot);
      },
    });
  };

  // Variant Handlers
  const handleSelectSingleVariant = (groupId: string, optionId: string) => {
    updateStateWithTimestamp((prev) => ({
      ...prev,
      selectedVariants: {
        ...prev.selectedVariants,
        [groupId]: optionId,
      },
    }));
  };

  const handleToggleMultiVariant = (groupId: string, optionId: string) => {
    updateStateWithTimestamp((prev) => {
      const current = prev.selectedVariants[groupId];
      const list = Array.isArray(current) ? current : [];
      const exists = list.includes(optionId);
      const nextList = exists
        ? list.filter((id) => id !== optionId)
        : [...list, optionId];
      return {
        ...prev,
        selectedVariants: {
          ...prev.selectedVariants,
          [groupId]: nextList,
        },
      };
    });
  };

  // CRM & Export Actions
  const handleSaveDesign = async () => {
    if (!quote) return;
    setIsSavingDraft(true);
    try {
      const saved = await crmService.saveDraft(state, quote);
      const drafts = await crmService.listDrafts();
      setSavedDrafts(drafts);
      setToast({
        id: `save-${Date.now()}`,
        message: `Design saved (${saved.draftId}).`,
        tone: 'success',
      });
    } catch {
      setToast({
        id: `save-err-${Date.now()}`,
        message: 'Could not save design right now. Please export JSON as backup.',
        tone: 'danger',
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleLoadDraft = async (draftId: string) => {
    const draft = await crmService.loadDraft(draftId);
    if (!draft) {
      setToast({
        id: `load-missing-${Date.now()}`,
        message: 'That saved draft could not be found.',
        tone: 'warning',
      });
      return;
    }

    if (draft.productId !== productId) {
      setProductId(draft.productId);
    }
    setState(draft.state);
    setSelectedLayer(null);
    setToast({
      id: `load-${Date.now()}`,
      message: `Loaded saved design (${draft.draftId}).`,
      tone: 'success',
    });
  };

  const handleExportJson = () => {
    const json = serializeConfiguratorState(state, { pretty: true });
    const blob = new Blob([json], { type: 'application/json' });
    const filename = `${schema.baseSku.toLowerCase()}-design.json`;
    if (typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setToast({
      id: `json-exp-${Date.now()}`,
      message: `Exported ${filename}.`,
      tone: 'success',
    });
  };

  const handleImportJson = (
    jsonText: string
  ): { ok: boolean; error?: string } => {
    const parsed = parseConfiguratorState(jsonText, schema);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    setState(parsed.state);
    setSelectedLayer(null);
    setToast({
      id: `json-imp-${Date.now()}`,
      message: 'Imported configuration JSON.',
      tone: 'success',
    });
    return { ok: true };
  };

  const handleDownloadPdf = async () => {
    if (!quote) return;
    setIsExportingPdf(true);
    try {
      const snapshots3D =
        viewportRef.current?.captureSnapshots(['front-3q', 'rear-3q']) ?? [];
      const sectionThumbnails = await renderAllSectionThumbnails(schema, state);
      const result = await generateProductionPdf({
        schema,
        state,
        quote,
        snapshots3D,
        sectionThumbnails,
        autoDownload: true,
      });
      setToast({
        id: `pdf-${Date.now()}`,
        message: `Downloaded production spec (${result.filename}).`,
        tone: 'success',
      });
    } catch {
      setToast({
        id: `pdf-err-${Date.now()}`,
        message:
          'We could not generate the PDF summary right now. Please try again.',
        tone: 'danger',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleAddToCart = async () => {
    if (!quote) return;
    setIsSubmittingCart(true);
    try {
      const pdfFilename = buildProductionPdfFilename(schema, quote);
      const payload = cartAdapter.buildAddToCartPayload(
        schema,
        state,
        quote,
        pdfFilename
      );
      const result = await cartAdapter.submitAddToCart(payload);
      setCartPayload(result.payload);
      setCartItemKey(result.cartItemKey);
      setCartModalOpen(true);
      emitAddToCart(result.payload);
    } catch {
      setToast({
        id: `cart-err-${Date.now()}`,
        message: 'Could not add this item to cart. Please try again.',
        tone: 'danger',
      });
    } finally {
      setIsSubmittingCart(false);
    }
  };

  const handleSelectSideTab = (tabId: WorkspaceTab) => {
    if (activeTab === tabId && sidebarOpen) {
      setSidebarOpen(false);
    } else {
      setActiveTab(tabId);
      setSidebarOpen(true);
    }
  };

  return (
    <div
      ref={contentRef}
      className={[
        'studio-dot-grid relative flex w-full flex-col text-slate-900',
        isEmbed
          ? 'min-h-[720px] lg:h-[760px] lg:overflow-hidden'
          : 'min-h-screen lg:h-screen lg:overflow-hidden',
      ].join(' ')}
    >
      {/* Full-Bleed 3D Interactive Canvas Stage (Excalidraw-style spatial canvas) */}
      <section
        aria-label="3D live product preview"
        className={[
          'relative h-[400px] w-full shrink-0 transition-[padding] duration-200 sm:h-[460px] lg:absolute lg:inset-0 lg:h-full',
          sidebarOpen ? 'lg:pl-[475px] xl:pl-[510px]' : 'lg:pl-[92px]',
        ].join(' ')}
      >
        {!isModelReady && !webglError ? (
          <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            role="status"
          >
            <span className="rounded-xl border border-slate-200 bg-white/90 px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur-sm">
              Loading 3D product preview...
            </span>
          </div>
        ) : null}

        <ThreeViewport
          key={`${schema.id}-${viewportKey}`}
          ref={viewportRef}
          schema={schema}
          state={state}
          selectedSectionId={currentSection.id}
          onSelectSection={handleSelectSectionFrom3D}
          orbitLocked={orbitLocked}
          onModelReadyChange={setIsModelReady}
          onWebglError={(msg) => setWebglError(msg)}
          className="h-full w-full"
        />

        {webglError ? (
          <div
            className="absolute bottom-20 left-1/2 z-20 flex max-w-md -translate-x-1/2 items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/95 p-3 text-xs text-red-800 shadow-lg backdrop-blur-sm"
            role="alert"
          >
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            <div className="flex flex-col gap-2">
              <p>{webglError}</p>
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="refresh"
                  onClick={() => {
                    setWebglError(null);
                    setIsModelReady(false);
                    setViewportKey((k) => k + 1);
                  }}
                >
                  Retry 3D View
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Bottom-Center Floating Camera & Orbit Dock */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center lg:left-auto lg:right-4 lg:inset-x-auto">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur-md">
            <span className="hidden items-center gap-1.5 border-r border-slate-200 pr-2.5 text-xs font-semibold text-slate-700 xl:inline-flex">
              <Icon name="camera" size={14} className="text-blue-700" />
              <span>{currentSection.label}</span>
            </span>

            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="3D camera angles"
            >
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="min-h-8 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  onClick={() =>
                    viewportRef.current?.setCameraPreset(preset.id)
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-slate-200" aria-hidden="true" />

            <Button
              variant={orbitLocked ? 'primary' : 'ghost'}
              size="sm"
              icon={orbitLocked ? 'lock' : 'unlock'}
              aria-pressed={orbitLocked}
              onClick={() => setOrbitLocked((locked) => !locked)}
            >
              {orbitLocked ? 'Unlock 3D Orbit' : 'Lock 3D Orbit'}
            </Button>
          </div>
        </div>
      </section>

      {/* Top Floating Header Bar (Left: Product Title & Switcher | Right: Corner Price Tag Pill) */}
      <header className="pointer-events-none relative z-30 flex flex-wrap items-start justify-between gap-2.5 p-3 lg:p-4">
        {/* Top-Left Floating Brand & Schema Switcher Pill */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2 shadow-md backdrop-blur-md">
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                {schema.name}
              </h1>
              <Badge variant="success" icon="check">
                {schema.warrantyBadge}
              </Badge>
            </div>
            <p className="hidden text-[11px] text-slate-500 sm:block">
              Tap any panel on the 3D model or pick from the side tab to customize
            </p>
          </div>

          {allowProductSwitch && schemas.length > 1 ? (
            <div
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
              role="group"
              aria-label="Product switcher"
            >
              {schemas.map((item) => {
                const isSelected = item.id === productId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={[
                      'rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
                      isSelected
                        ? 'bg-white text-blue-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900',
                    ].join(' ')}
                    onClick={() => handleSwitchProduct(item.id)}
                  >
                    {item.id === 'canopy-tent-10x10'
                      ? 'Canopy Tent 10x10'
                      : '6ft Table Throw'}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Top-Right Floating Corner Price Tag Pill + Expandable Summary Drawer */}
        <div className="pointer-events-auto ml-auto">
          <PriceSummaryBar
            quote={quote}
            isQuoteLoading={isQuoteLoading}
            quoteError={quoteError}
            onRetryQuote={() => setQuoteRetryTick((t) => t + 1)}
            onSaveDesign={handleSaveDesign}
            onLoadDraft={handleLoadDraft}
            savedDrafts={savedDrafts}
            isSavingDraft={isSavingDraft}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onDownloadPdf={handleDownloadPdf}
            isExportingPdf={isExportingPdf}
            onAddToCart={handleAddToCart}
            isSubmittingCart={isSubmittingCart}
          />
        </div>
      </header>

      {/* Left Excalidraw-Style Vertical Side Tab Rail + Collapsible Floating Studio Drawer */}
      <main
        aria-label="Product customization steps"
        className="pointer-events-none relative z-20 flex flex-1 flex-col gap-2.5 px-3 pb-4 lg:flex-row lg:items-start lg:overflow-hidden lg:px-4 lg:pb-4"
      >
        {/* Side Tab Rail (Horizontal bar on mobile, slim vertical dock on desktop) */}
        <nav
          aria-label="Configurator steps"
          role="tablist"
          className="pointer-events-auto flex shrink-0 items-center justify-between gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-md backdrop-blur-md lg:w-[74px] lg:flex-col lg:justify-start"
        >
          <div className="flex flex-1 items-center gap-1 lg:w-full lg:flex-col">
            {SIDE_RAIL_TABS.map((tab) => {
              const isSelected = activeTab === tab.id && sidebarOpen;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-label={tab.accessibleLabel}
                  className={[
                    'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all lg:w-full lg:flex-none',
                    isSelected
                      ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-600/25'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  ].join(' ')}
                  onClick={() => handleSelectSideTab(tab.id)}
                >
                  <Icon name={tab.icon} size={18} />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden h-px w-10 bg-slate-200 lg:my-1 lg:block" />

          <button
            type="button"
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 lg:w-full"
            aria-label={sidebarOpen ? 'Collapse side panel' : 'Expand side panel'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <Icon name="panel-left" size={17} />
            <span>{sidebarOpen ? 'Hide' : 'Open'}</span>
          </button>
        </nav>

        {/* Collapsible Floating Studio Inspector Drawer */}
        {sidebarOpen ? (
          <section
            role="tabpanel"
            aria-label={activeTabMeta.panelTitle}
            className="pointer-events-auto flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl backdrop-blur-md lg:max-h-full lg:w-[390px] xl:w-[420px]"
          >
            {/* Compact Panel Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <Icon name={activeTabMeta.icon} size={15} />
                </span>
                <div>
                  <h2 className="text-xs font-extrabold tracking-tight text-slate-900">
                    {activeTabMeta.panelTitle}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {activeTab === 'customize'
                      ? `Editing ${currentSection.label}`
                      : activeTab === 'options'
                        ? 'Hardware, walls, accessories & qty'
                        : 'Drafts, JSON backup & PDF spec'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Hide side panel"
                onClick={() => setSidebarOpen(false)}
              >
                <Icon name="x" size={15} />
              </button>
            </div>

            {/* Scrollable Panel Body */}
            <div className="studio-scroll flex flex-1 flex-col gap-3 overflow-y-auto p-3">
              {activeTab === 'customize' ? (
                <>
                  <SectionSelector
                    schema={schema}
                    state={state}
                    selectedSectionId={currentSection.id}
                    onSelectSection={(id) => {
                      setSelectedSectionId(id);
                      setSelectedLayer(null);
                    }}
                  />

                  <SectionCanvas2D
                    section={currentSection}
                    customization={currentCustomization}
                    canvasSize={currentCanvasSize}
                    selectedLayerId={selectedLayer?.layerId ?? null}
                    onSelectLayer={setSelectedLayer}
                    onUpdateLayerPosition={handleUpdateLayerPosition}
                    onQuickAddLogo={() =>
                      controlsFileInputRef.current?.click()
                    }
                    onQuickAddText={handleQuickAddText}
                    onQuickLoadSample={() => void handleQuickLoadSample()}
                    loadingSample={loadingQuickSample}
                  />

                  <SectionControls
                    schema={schema}
                    section={currentSection}
                    customization={currentCustomization}
                    selectedLayer={selectedLayer}
                    onSelectLayer={setSelectedLayer}
                    onChangeBackground={handleChangeBackground}
                    onAddTextLayer={handleAddTextLayer}
                    onUpdateTextLayer={handleUpdateTextLayer}
                    onRemoveTextLayer={handleRemoveTextLayer}
                    onAddImageLayer={handleAddImageLayer}
                    onUpdateImageLayer={handleUpdateImageLayer}
                    onRemoveImageLayer={handleRemoveImageLayer}
                    onClearSection={handleClearSection}
                    fileInputRef={controlsFileInputRef}
                  />
                </>
              ) : null}

              {activeTab === 'options' ? (
                <VariantSelector
                  schema={schema}
                  state={state}
                  onSelectSingleVariant={handleSelectSingleVariant}
                  onToggleMultiVariant={handleToggleMultiVariant}
                  onChangeQuantity={(qty) =>
                    updateStateWithTimestamp((prev) => ({
                      ...prev,
                      quantity: qty,
                    }))
                  }
                  onChangeCustomerNote={(note) =>
                    updateStateWithTimestamp((prev) => ({
                      ...prev,
                      customerNote: note,
                    }))
                  }
                />
              ) : null}

              {activeTab === 'save' ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3">
                    <h3 className="text-xs font-bold text-slate-900">
                      Save & Resume Designs
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-500">
                      Save drafts locally, export your production PDF spec, or
                      download a portable JSON configuration file.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        icon="save"
                        loading={isSavingDraft}
                        disabled={!quote}
                        onClick={() => void handleSaveDesign()}
                      >
                        Save Design
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="download"
                        loading={isExportingPdf}
                        disabled={!quote}
                        onClick={() => void handleDownloadPdf()}
                      >
                        Download PDF Spec
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="download"
                        onClick={handleExportJson}
                      >
                        Download JSON
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon="trash"
                        onClick={handleResetEntireDesign}
                      >
                        Reset All Sections
                      </Button>
                    </div>

                    {savedDrafts.length > 0 ? (
                      <div className="mt-1 border-t border-slate-100 pt-2.5">
                        <span className="mb-1.5 block text-[11px] font-bold text-slate-600 uppercase">
                          Saved Drafts ({savedDrafts.length})
                        </span>
                        <ul className="flex flex-col gap-1.5">
                          {savedDrafts.map((draft) => (
                            <li
                              key={draft.draftId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-col">
                                <strong className="truncate text-slate-900">
                                  {draft.draftId}
                                </strong>
                                <span className="text-[11px] text-slate-500">
                                  {new Date(draft.savedAt).toLocaleString()}
                                </span>
                              </div>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void handleLoadDraft(draft.draftId)}
                              >
                                Load
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3">
                    <FormField
                      label="Paste Configuration JSON"
                      helperText="Paste a previously exported JSON configuration to restore it immediately."
                      error={jsonPasteError}
                    >
                      <textarea
                        rows={5}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        value={jsonPasteValue}
                        placeholder='{"schemaVersion":1,"productId":"canopy-tent-10x10",...}'
                        onChange={(e) => {
                          setJsonPasteValue(e.target.value);
                          setJsonPasteError(null);
                        }}
                      />
                    </FormField>
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="upload"
                        onClick={() => {
                          if (!jsonPasteValue.trim()) {
                            setJsonPasteError(
                              'Please paste a JSON configuration before applying.'
                            );
                            return;
                          }
                          const res = handleImportJson(jsonPasteValue);
                          if (!res.ok) {
                            setJsonPasteError(
                              res.error ?? 'Invalid configuration JSON.'
                            );
                          } else {
                            setJsonPasteValue('');
                            setJsonPasteError(null);
                          }
                        }}
                      >
                        Apply Pasted JSON
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
      </main>

      <CartPayloadModal
        open={cartModalOpen}
        schema={schema}
        payload={cartPayload}
        cartItemKey={cartItemKey}
        onClose={() => setCartModalOpen(false)}
        onDownloadPdf={() => void handleDownloadPdf()}
        isExportingPdf={isExportingPdf}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export function ConfiguratorApp({
  services,
  initialProductId = DEFAULT_PRODUCT_ID,
}: ConfiguratorAppProps) {
  return (
    <ServiceProvider services={services}>
      <ConfiguratorWorkspace initialProductId={initialProductId} />
    </ServiceProvider>
  );
}
