import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useStore } from 'zustand';
import {
  downscaleImageFile,
  loadSampleArtworkAsDataUrl,
  SAMPLE_ARTWORKS,
  validateImageUploadFile,
} from '../../core/assets/samples';
import {
  DEFAULT_PRODUCT_ID,
  getProductSchemaById,
  listProductSchemas,
} from '../../core/schema/registry';
import {
  getActiveSections,
  getSectionCanvasSize,
  parseConfiguratorState,
  serializeConfiguratorState,
} from '../../core/state/serialization';
import type { ConfiguratorState, ImageLayer } from '../../core/state/types';
import { createConfiguratorStore } from '../../core/state/useConfiguratorStore';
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
import { Button } from '../../shared/ui/Button';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { Toast, type ToastMessage } from '../../shared/ui/Toast';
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
import { CAMERA_PRESETS, type CameraPresetId } from '../preview3d/cameraPresets';
import { CartPayloadModal } from './CartPayloadModal';
import { PriceSummaryBar } from './PriceSummaryBar';
import { VariantSelector } from './VariantSelector';
import { useIframeBridge } from './useIframeBridge';

type WorkspaceTab = 'canvas2d' | 'customize' | 'options' | 'save';

const SIDE_RAIL_TABS: Array<{
  id: WorkspaceTab;
  shortLabel: string;
  accessibleLabel: string;
  panelTitle: string;
  icon: IconName;
}> = [
  {
    id: 'canvas2d',
    shortLabel: '2D Edit',
    accessibleLabel: '2D Canvas Editor',
    panelTitle: '2D Editor',
    icon: 'square',
  },
  {
    id: 'customize',
    shortLabel: 'Style',
    accessibleLabel: '1. Customize Sections',
    panelTitle: 'Colors, Logos & Text',
    icon: 'palette',
  },
  {
    id: 'options',
    shortLabel: 'Accessories',
    accessibleLabel: '2. Options & Accessories',
    panelTitle: 'Accessories',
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

  const storeRef = useRef<ReturnType<typeof createConfiguratorStore> | null>(
    null
  );
  if (!storeRef.current) {
    storeRef.current = createConfiguratorStore(initialProductId);
  }
  const store = storeRef.current;

  const productId = useStore(store, (s) => s.productId);
  const state = useStore(store, (s) => s.config);
  const canUndo = useStore(store, (s) => s.history.length > 0);
  const selectedSectionId = useStore(store, (s) => s.selectedSectionId);
  const selectedLayer = useStore(store, (s) => s.selectedLayer);

  const schema = useMemo(() => getProductSchemaById(productId), [productId]);
  const activeSections = useMemo(
    () => getActiveSections(schema, state),
    [schema, state]
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('canvas2d');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('front-3q');

  const viewportRef = useRef<ThreeViewportHandle | null>(null);
  const [viewportKey, setViewportKey] = useState(0);
  const [isModelReady, setIsModelReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [orbitLocked, setOrbitLocked] = useState(false);

  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteRetryTick, setQuoteRetryTick] = useState(0);

  const [savedDrafts, setSavedDrafts] = useState<DesignDraftRecord[]>([]);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSubmittingCart, setIsSubmittingCart] = useState(false);

  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [cartPayload, setCartPayload] =
    useState<ShopifyAddToCartPayload | null>(null);
  const [cartItemKey, setCartItemKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);
  const controlsFileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingQuickSample, setLoadingQuickSample] = useState(false);
  const [jsonPasteValue, setJsonPasteValue] = useState('');
  const [jsonPasteError, setJsonPasteError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleApplyInboundState = useCallback(
    (nextState: ConfiguratorState) => {
      store.getState().replaceConfig(nextState);
      setToast({
        id: `inbound-${Date.now()}`,
        message: 'Design updated.',
        tone: 'info',
      });
    },
    [store]
  );

  const { isEmbed, allowProductSwitch, emitAddToCart } = useIframeBridge({
    schema,
    state,
    contentRef,
    onApplyInboundState: handleApplyInboundState,
  });

  useEffect(() => {
    let active = true;
    void crmService.listDrafts().then((drafts) => {
      if (active) setSavedDrafts(drafts);
    });
    return () => {
      active = false;
    };
  }, [crmService]);

  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const pricingKey = useMemo(() => {
    const sectionsKey = activeSections.map((sec) => {
      const s = state.sections[sec.id];
      return `${sec.id}:${s?.backgroundColor ?? sec.defaultBackground}:${s?.textLayers.length ?? 0}:${s?.imageLayers.length ?? 0}`;
    });
    return JSON.stringify({
      p: schema.id,
      q: state.quantity,
      v: state.selectedVariants,
      s: sectionsKey,
    });
  }, [schema.id, state.quantity, state.selectedVariants, activeSections, state.sections]);

  useEffect(() => {
    const controller = new AbortController();
    setIsQuoteLoading(true);
    setQuoteError(null);

    void pricingService
      .calculateQuote(schema, latestStateRef.current, controller.signal)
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
        setQuoteError('Could not update price. Tap retry.');
      });

    return () => {
      controller.abort();
    };
  }, [pricingService, schema, pricingKey, quoteRetryTick]);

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
    store.getState().switchProduct(nextProductId);
    setWebglError(null);
    setIsModelReady(false);
    setActivePreset('front-3q');
    setActiveTab('canvas2d');
    setSidebarOpen(true);
  };

  const handleSelectSectionFrom3D = useCallback(
    (sectionId: string) => {
      store.getState().selectSection(sectionId);
      setSidebarOpen(true);
    },
    [store]
  );

  const handleQuickAddText = () => {
    const newLayer = createDefaultTextLayer(currentSection);
    store.getState().addTextLayer(currentSection.id, newLayer);
  };

  const handleQuickUploadFile = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      setToast({
        id: `upload-err-${Date.now()}`,
        message: validation.error ?? 'Unsupported image file.',
        tone: 'danger',
      });
      return;
    }

    try {
      const decoded = await downscaleImageFile(file, 1024);
      const layer: ImageLayer = {
        id: `img-${Date.now().toString(36)}`,
        fileName: decoded.fileName,
        dataUrl: decoded.dataUrl,
        naturalWidth: decoded.naturalWidth,
        naturalHeight: decoded.naturalHeight,
        x: 0.5,
        y: currentSection.shape === 'triangle-roof' ? 0.62 : 0.5,
        scale: 0.55,
        rotationDeg: 0,
        opacity: 1,
      };
      store.getState().addImageLayer(currentSection.id, layer);
    } catch {
      setToast({
        id: `upload-decode-${Date.now()}`,
        message: `Could not read "${file.name}".`,
        tone: 'danger',
      });
    }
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
      store.getState().addImageLayer(currentSection.id, layer);
    } catch {
      setToast({
        id: `sample-err-${Date.now()}`,
        message: 'Could not load sample logo.',
        tone: 'danger',
      });
    } finally {
      setLoadingQuickSample(false);
    }
  };

  const handleClearSection = () => {
    const snapshot = store.getState().clearSection(currentSection.id);
    setToast({
      id: `clear-${Date.now()}`,
      message: `Cleared ${currentSection.label}.`,
      tone: 'info',
      undoLabel: 'Undo',
      durationMs: 7000,
      onUndo: () => store.getState().replaceConfig(snapshot, productId),
    });
  };

  const handleResetEntireDesign = () => {
    const snapshot = store.getState().resetDesign();
    setToast({
      id: `reset-${Date.now()}`,
      message: `Reset ${schema.name}.`,
      tone: 'warning',
      undoLabel: 'Undo',
      durationMs: 7500,
      onUndo: () => store.getState().replaceConfig(snapshot, productId),
    });
  };

  const handleSaveDesign = async () => {
    if (!quote) return;
    setIsSavingDraft(true);
    try {
      const saved = await crmService.saveDraft(state, quote);
      const drafts = await crmService.listDrafts();
      setSavedDrafts(drafts);
      setToast({
        id: `save-${Date.now()}`,
        message: `Saved (${saved.draftId}).`,
        tone: 'success',
      });
    } catch {
      setToast({
        id: `save-err-${Date.now()}`,
        message: 'Save failed. Export JSON instead.',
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
        message: 'Draft not found.',
        tone: 'warning',
      });
      return;
    }
    store.getState().replaceConfig(draft.state, draft.productId);
    setToast({
      id: `load-${Date.now()}`,
      message: `Loaded ${draft.draftId}.`,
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
    if (!parsed.ok) return { ok: false, error: parsed.error };
    store.getState().replaceConfig(parsed.state, productId);
    setToast({
      id: `json-imp-${Date.now()}`,
      message: 'Imported JSON.',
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
        message: `Downloaded ${result.filename}.`,
        tone: 'success',
      });
    } catch {
      setToast({
        id: `pdf-err-${Date.now()}`,
        message: 'PDF export failed.',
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
        message: 'Add to cart failed.',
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

  const hasCustomContent =
    currentCustomization.textLayers.length > 0 ||
    currentCustomization.imageLayers.length > 0 ||
    currentCustomization.backgroundColor.toUpperCase() !==
      currentSection.defaultBackground.toUpperCase();

  return (
    <div
      ref={contentRef}
      className={[
        'flex w-full flex-col bg-[#F6F5F0] text-stone-900',
        isEmbed
          ? 'h-full min-h-[600px] overflow-hidden'
          : 'min-h-dvh sm:h-dvh sm:max-h-dvh sm:overflow-hidden',
      ].join(' ')}
    >
      <input
        ref={quickUploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        className="sr-only"
        aria-label="Quick upload logo"
        onChange={(e) => void handleQuickUploadFile(e)}
      />

      <header className="z-30 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[#E5E2DA] bg-[#FDFCFA] px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-sm font-bold tracking-tight text-stone-900 sm:text-base">
            {schema.name}
          </h1>

          {allowProductSwitch && schemas.length > 1 ? (
            <div
              className="flex items-center gap-0.5 rounded-md border border-[#E5E2DA] bg-[#F2F0EA] p-0.5"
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
                      'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-[#FDFCFA] text-blue-700 shadow-2xs'
                        : 'text-stone-600 hover:text-stone-900',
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

        <div className="ml-auto sm:ml-0">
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

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
        <nav
          aria-label="Configurator steps"
          role="tablist"
          className="flex shrink-0 items-center justify-between gap-1 border-b border-[#E5E2DA] bg-[#F2F0EA] p-1.5 sm:w-[68px] sm:flex-col sm:justify-start sm:border-r sm:border-b-0 sm:py-2"
        >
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
                  'relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px] font-medium transition-colors sm:w-full sm:flex-none',
                  isSelected
                    ? 'bg-[#FDFCFA] text-blue-700 shadow-2xs ring-1 ring-[#E5E2DA]'
                    : 'text-stone-600 hover:bg-[#EAE7DE] hover:text-stone-900',
                ].join(' ')}
                onClick={() => handleSelectSideTab(tab.id)}
              >
                {isSelected ? (
                  <span
                    className="hidden sm:block sm:absolute sm:top-2 sm:bottom-2 sm:left-0 sm:w-0.5 sm:rounded-full sm:bg-blue-700"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon name={tab.icon} size={17} />
                <span className="leading-none">{tab.shortLabel}</span>
              </button>
            );
          })}

          {!sidebarOpen ? (
            <>
              <div className="hidden h-px w-8 bg-[#DFDCD2] sm:my-1.5 sm:block" />
              <button
                type="button"
                className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-medium text-blue-700 transition-colors hover:bg-[#EAE7DE] sm:w-full"
                aria-label="Expand side panel"
                aria-expanded={false}
                onClick={() => setSidebarOpen(true)}
              >
                <Icon name="panel-left" size={17} />
                <span className="leading-none">Open</span>
              </button>
            </>
          ) : null}
        </nav>

        {sidebarOpen ? (
          <aside
            role="tabpanel"
            aria-label={activeTabMeta.panelTitle}
            className="flex max-h-[48dvh] min-h-0 w-full shrink-0 flex-col overflow-hidden border-b border-[#E5E2DA] bg-[#FDFCFA] sm:h-full sm:max-h-none sm:w-[320px] sm:border-r sm:border-b-0 md:w-[350px] lg:w-[370px] xl:w-[400px]"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E5E2DA] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Icon name={activeTabMeta.icon} size={15} className="shrink-0 text-blue-700" />
                <h2 className="truncate text-xs font-bold text-stone-900">
                  {activeTabMeta.panelTitle}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {canUndo ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="undo"
                    aria-label="Undo last change"
                    onClick={() => store.getState().undo()}
                  >
                    Undo
                  </Button>
                ) : null}

                {(activeTab === 'canvas2d' || activeTab === 'customize') &&
                hasCustomContent ? (
                  <Button
                    variant="danger"
                    size="sm"
                    icon="trash"
                    aria-label={`Clear ${currentSection.label}`}
                    onClick={handleClearSection}
                  >
                    Clear
                  </Button>
                ) : null}

                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition-colors hover:bg-[#EFECE4] hover:text-stone-900"
                  aria-label="Collapse side panel"
                  aria-expanded={true}
                  title="Collapse sidebar"
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon name="panel-left" size={15} />
                </button>
              </div>
            </div>

            <div className="studio-scroll min-h-0 flex-1 overflow-y-auto">
              {activeTab === 'canvas2d' ? (
                <>
                  <SectionSelector
                    schema={schema}
                    state={state}
                    selectedSectionId={currentSection.id}
                    onSelectSection={(id) => store.getState().selectSection(id)}
                  />

                  <SectionCanvas2D
                    section={currentSection}
                    customization={currentCustomization}
                    canvasSize={currentCanvasSize}
                    selectedLayerId={selectedLayer?.layerId ?? null}
                    onSelectLayer={(hit) => store.getState().selectLayer(hit)}
                    onUpdateLayerTransform={(kind, layerId, patch) =>
                      store
                        .getState()
                        .updateLayerTransform(
                          currentSection.id,
                          kind,
                          layerId,
                          patch
                        )
                    }
                    onQuickAddLogo={() => quickUploadInputRef.current?.click()}
                    onQuickAddText={handleQuickAddText}
                    onQuickLoadSample={() => void handleQuickLoadSample()}
                    loadingSample={loadingQuickSample}
                  />

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E5E2DA] px-3.5 py-3">
                    <Button
                      variant="primary"
                      size="sm"
                      icon="upload"
                      onClick={() => quickUploadInputRef.current?.click()}
                    >
                      Upload Logo
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="text"
                      onClick={handleQuickAddText}
                    >
                      Add Text
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="palette"
                      onClick={() => setActiveTab('customize')}
                    >
                      Colors & Samples
                    </Button>
                  </div>
                </>
              ) : null}

              {activeTab === 'customize' ? (
                <>
                  <SectionSelector
                    schema={schema}
                    state={state}
                    selectedSectionId={currentSection.id}
                    onSelectSection={(id) => store.getState().selectSection(id)}
                  />

                  <SectionControls
                    schema={schema}
                    section={currentSection}
                    customization={currentCustomization}
                    selectedLayer={selectedLayer}
                    onSelectLayer={(layer) =>
                      store.getState().selectLayer(layer)
                    }
                    onChangeBackground={(hex) =>
                      store
                        .getState()
                        .setSectionBackground(currentSection.id, hex)
                    }
                    onAddTextLayer={(layer) =>
                      store.getState().addTextLayer(currentSection.id, layer)
                    }
                    onUpdateTextLayer={(id, patch) =>
                      store
                        .getState()
                        .updateTextLayer(currentSection.id, id, patch)
                    }
                    onRemoveTextLayer={(id) =>
                      store.getState().removeTextLayer(currentSection.id, id)
                    }
                    onAddImageLayer={(layer) =>
                      store.getState().addImageLayer(currentSection.id, layer)
                    }
                    onUpdateImageLayer={(id, patch) =>
                      store
                        .getState()
                        .updateImageLayer(currentSection.id, id, patch)
                    }
                    onRemoveImageLayer={(id) =>
                      store.getState().removeImageLayer(currentSection.id, id)
                    }
                    fileInputRef={controlsFileInputRef}
                  />
                </>
              ) : null}

              {activeTab === 'options' ? (
                <VariantSelector
                  schema={schema}
                  state={state}
                  onSelectSingleVariant={(groupId, optionId) =>
                    store.getState().selectSingleVariant(groupId, optionId)
                  }
                  onToggleMultiVariant={(groupId, optionId) =>
                    store.getState().toggleMultiVariant(groupId, optionId)
                  }
                  onChangeQuantity={(qty) => store.getState().setQuantity(qty)}
                  onChangeCustomerNote={(note) =>
                    store.getState().setCustomerNote(note)
                  }
                />
              ) : null}

              {activeTab === 'save' ? (
                <div className="divide-y divide-[#E5E2DA]">
                  <div className="flex flex-col gap-2.5 px-3.5 py-3">
                    <h3 className="text-xs font-semibold text-stone-800">
                      Drafts & Export
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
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
                        PDF Spec
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="download"
                        onClick={handleExportJson}
                      >
                        JSON
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon="trash"
                        onClick={handleResetEntireDesign}
                      >
                        Reset All
                      </Button>
                    </div>

                    {savedDrafts.length > 0 ? (
                      <div className="mt-1 border-t border-[#E5E2DA] pt-2.5">
                        <span className="mb-1.5 block text-[10px] font-bold text-stone-500 uppercase">
                          Saved ({savedDrafts.length})
                        </span>
                        <ul className="flex flex-col gap-1.5">
                          {savedDrafts.map((draft) => (
                            <li
                              key={draft.draftId}
                              className="flex items-center justify-between gap-2 rounded-md border border-[#E5E2DA] bg-[#F7F5EF] px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex min-w-0 flex-col">
                                <strong className="truncate text-stone-900">
                                  {draft.draftId}
                                </strong>
                                <span className="text-[11px] text-stone-500">
                                  {new Date(draft.savedAt).toLocaleString()}
                                </span>
                              </div>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  void handleLoadDraft(draft.draftId)
                                }
                              >
                                Load
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2.5 px-3.5 py-3">
                    <FormField label="Import JSON" error={jsonPasteError}>
                      <textarea
                        rows={4}
                        className="w-full rounded-md border border-[#DDD9CE] bg-white p-2 font-mono text-[11px] text-stone-900 focus:border-blue-600 focus:outline-none"
                        value={jsonPasteValue}
                        placeholder='{"schemaVersion":1,...}'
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
                            setJsonPasteError('Paste JSON first.');
                            return;
                          }
                          const res = handleImportJson(jsonPasteValue);
                          if (!res.ok) {
                            setJsonPasteError(res.error ?? 'Invalid JSON.');
                          } else {
                            setJsonPasteValue('');
                            setJsonPasteError(null);
                          }
                        }}
                      >
                        Apply JSON
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}

        <main
          aria-label="3D live product preview"
          className="relative flex min-h-[340px] min-w-0 flex-1 flex-col overflow-hidden bg-[#EFECE6] sm:min-h-0"
        >
          <div className="relative min-h-0 flex-1">
            {!isModelReady && !webglError ? (
              <div
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                role="status"
              >
                <span className="rounded-md border border-[#DDD9CE] bg-[#FDFCFA] px-3 py-1.5 text-xs font-medium text-stone-600 shadow-xs">
                  Loading 3D...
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
                className="absolute inset-x-4 bottom-16 z-20 mx-auto flex max-w-md items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 shadow-sm"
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
                      Retry 3D
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DA] bg-[#FDFCFA] px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="border-r border-[#E5E2DA] pr-2.5 text-xs font-semibold text-stone-800">
                {currentSection.label}
              </span>
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="3D camera angles"
              >
                {CAMERA_PRESETS.map((preset) => {
                  const isActive = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isActive}
                      className={[
                        'h-7 rounded-md px-2 text-xs font-medium transition-colors',
                        isActive
                          ? 'bg-blue-50 text-blue-800 ring-1 ring-blue-200'
                          : 'text-stone-600 hover:bg-[#EFECE4] hover:text-stone-900',
                      ].join(' ')}
                      onClick={() => {
                        setActivePreset(preset.id);
                        viewportRef.current?.setCameraPreset(preset.id);
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              variant={orbitLocked ? 'primary' : 'ghost'}
              size="sm"
              icon={orbitLocked ? 'lock' : 'unlock'}
              aria-pressed={orbitLocked}
              onClick={() => setOrbitLocked((locked) => !locked)}
            >
              {orbitLocked ? 'Unlock' : 'Lock Orbit'}
            </Button>
          </div>
        </main>
      </div>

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
