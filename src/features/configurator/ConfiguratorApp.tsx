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
} from '../../services/contracts';
import { FormField } from '../../shared/patterns/FormField';
import { Button } from '../../shared/ui/Button';
import { Icon, type IconName } from '../../shared/ui/Icon';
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
import { CartPayloadModal, type CartItemRecord } from './CartPayloadModal';
import { PriceSummaryBar } from './PriceSummaryBar';
import { VariantSelector } from './VariantSelector';
import { useIframeBridge } from './useIframeBridge';

type WorkspaceTab = 'canvas2d' | 'customize' | 'options' | 'save';

const TOP_TOOLBAR_TABS: Array<{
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

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('customize');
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

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItemRecord[]>([]);
  const [cartBumpTick, setCartBumpTick] = useState(0);
  const [exportingCartItemId, setExportingCartItemId] = useState<string | null>(
    null
  );
  const [quickError, setQuickError] = useState<string | null>(null);

  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);
  const controlsFileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingQuickSample, setLoadingQuickSample] = useState(false);
  const [jsonPasteValue, setJsonPasteValue] = useState('');
  const [jsonPasteError, setJsonPasteError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleApplyInboundState = useCallback(
    (nextState: ConfiguratorState) => {
      store.getState().replaceConfig(nextState);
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
    TOP_TOOLBAR_TABS.find((t) => t.id === activeTab) ?? TOP_TOOLBAR_TABS[0];

  const handleSwitchProduct = (nextProductId: string) => {
    if (nextProductId === productId) return;
    store.getState().switchProduct(nextProductId);
    setWebglError(null);
    setIsModelReady(false);
    setActivePreset('front-3q');
    setActiveTab('customize');
    setSidebarOpen(true);
  };

  const handleSelectSectionFrom3D = useCallback(
    (sectionId: string) => {
      store.getState().selectSection(sectionId);
      setSidebarOpen(true);
    },
    [store]
  );

  const handleWebglError = useCallback((msg: string) => {
    setWebglError(msg);
  }, []);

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

    setQuickError(null);
    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      setQuickError(validation.error ?? 'Unsupported image file.');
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
      setQuickError(`Could not read "${file.name}".`);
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

    setQuickError(null);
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
      setQuickError('Could not load sample logo.');
    } finally {
      setLoadingQuickSample(false);
    }
  };

  const handleClearSection = () => {
    store.getState().clearSection(currentSection.id);
  };

  const handleResetEntireDesign = () => {
    store.getState().resetDesign();
  };

  const handleSaveDesign = async () => {
    if (!quote) return;
    setIsSavingDraft(true);
    try {
      await crmService.saveDraft(state, quote);
      const drafts = await crmService.listDrafts();
      setSavedDrafts(drafts);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleLoadDraft = async (draftId: string) => {
    const draft = await crmService.loadDraft(draftId);
    if (!draft) return;
    store.getState().replaceConfig(draft.state, draft.productId);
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
  };

  const handleImportJson = (
    jsonText: string
  ): { ok: boolean; error?: string } => {
    const parsed = parseConfiguratorState(jsonText, schema);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    store.getState().replaceConfig(parsed.state, productId);
    return { ok: true };
  };

  const handleDownloadPdf = async () => {
    if (!quote) return;
    setIsExportingPdf(true);
    try {
      const snapshots3D =
        viewportRef.current?.captureSnapshots(['front-3q', 'rear-3q']) ?? [];
      const sectionThumbnails = await renderAllSectionThumbnails(schema, state);
      await generateProductionPdf({
        schema,
        state,
        quote,
        snapshots3D,
        sectionThumbnails,
        autoDownload: true,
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
      const snapshots3D =
        viewportRef.current?.captureSnapshots(['front-3q', 'rear-3q']) ?? [];
      const clonedState = JSON.parse(
        JSON.stringify(state)
      ) as ConfiguratorState;
      const entryId = `cart-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const entry: CartItemRecord = {
        id: entryId,
        schema,
        state: clonedState,
        quote,
        snapshots3D,
        payload: result.payload,
        cartItemKey: result.cartItemKey,
        addedAt: new Date().toISOString(),
      };
      setCartItems((prev) => [...prev, entry]);
      setCartBumpTick((t) => t + 1);
      setSummaryOpen(false);
      emitAddToCart(result.payload);
    } finally {
      setIsSubmittingCart(false);
    }
  };

  const handleDownloadCartItemPdf = async (entry: CartItemRecord) => {
    setExportingCartItemId(entry.id);
    try {
      const sectionThumbnails = await renderAllSectionThumbnails(
        entry.schema,
        entry.state
      );
      await generateProductionPdf({
        schema: entry.schema,
        state: entry.state,
        quote: entry.quote,
        snapshots3D: entry.snapshots3D,
        sectionThumbnails,
        autoDownload: true,
      });
    } finally {
      setExportingCartItemId(null);
    }
  };

  const handleRemoveCartItem = (itemId: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleSelectTab = (tabId: WorkspaceTab) => {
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
        'relative flex w-full flex-col bg-[#FAF9F7] text-[#1B1B1F]',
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

      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <div className="z-20 flex shrink-0 flex-col gap-2.5 px-3 pt-16 pb-3 sm:h-full sm:flex-row sm:items-start sm:pt-[68px] sm:pr-0 sm:pb-4 sm:pl-4">
          <nav
            aria-label="Configurator steps"
            role="tablist"
            className="ex-card flex shrink-0 items-center justify-between gap-1 rounded-xl p-1.5 sm:w-[70px] sm:flex-col sm:justify-start"
          >
            {TOP_TOOLBAR_TABS.map((tab) => {
              const isSelected = activeTab === tab.id && sidebarOpen;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-label={tab.accessibleLabel}
                  className={[
                    'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors sm:w-full sm:flex-none',
                    isSelected
                      ? 'bg-[#E0DFFF] text-[#4338CA]'
                      : 'text-[#5B5B66] hover:bg-[#F3F3F7] hover:text-[#1B1B1F]',
                  ].join(' ')}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  <Icon name={tab.icon} size={17} />
                  <span className="leading-none">{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {sidebarOpen ? (
            <aside
              role="tabpanel"
              aria-label={activeTabMeta.panelTitle}
              className="ex-card studio-scroll flex max-h-[50dvh] w-full flex-col gap-3.5 overflow-y-auto rounded-xl p-4 sm:max-h-full sm:w-[350px] lg:w-[370px]"
            >
              {canUndo ||
              ((activeTab === 'canvas2d' || activeTab === 'customize') &&
                hasCustomContent) ? (
                <div className="flex items-center justify-end gap-1.5 border-b border-black/[0.06] pb-2.5">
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
                </div>
              ) : null}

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

                  {quickError ? (
                    <div
                      className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700"
                      role="alert"
                    >
                      <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
                      <span>{quickError}</span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1.5">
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
                      Style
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
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-[11px] font-medium text-[#5B5B66]">
                      Drafts & Export
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant="primary"
                        size="sm"
                        icon="save"
                        loading={isSavingDraft}
                        disabled={!quote}
                        onClick={() => void handleSaveDesign()}
                      >
                        Save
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
                        Reset
                      </Button>
                    </div>

                    {savedDrafts.length > 0 ? (
                      <ul className="mt-1 flex flex-col gap-1.5">
                        {savedDrafts.map((draft) => (
                          <li
                            key={draft.draftId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#F3F3F7] px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex min-w-0 flex-col">
                              <strong className="truncate text-[#1B1B1F]">
                                {draft.draftId}
                              </strong>
                              <span className="text-[10px] text-[#868696]">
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
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2">
                    <FormField label="Import JSON" error={jsonPasteError}>
                      <textarea
                        rows={4}
                        className="w-full rounded-lg border border-black/[0.08] bg-[#F7F7FA] p-2 font-mono text-[11px] text-[#1B1B1F] focus:border-[#6965DB] focus:bg-white focus:outline-none"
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
            </aside>
          ) : null}
        </div>

        <main
          aria-label="3D live product preview"
          className="relative h-[420px] min-w-0 flex-1 sm:h-full"
        >
          {!isModelReady && !webglError ? (
            <div
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
              role="status"
            >
              <span className="ex-card rounded-lg px-3 py-1.5 text-xs font-medium text-[#5B5B66]">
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
            onWebglError={handleWebglError}
            className="h-full w-full"
          />

          {webglError ? (
            <div
              className="absolute inset-x-4 bottom-16 z-20 mx-auto flex max-w-md items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 shadow-sm"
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
        </main>
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            className={[
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
              sidebarOpen
                ? 'bg-[#E0DFFF] text-[#4338CA]'
                : 'bg-[#ECECF4] text-[#1B1B1F] hover:bg-[#E1E0F0]',
            ].join(' ')}
            aria-label={sidebarOpen ? 'Collapse side panel' : 'Expand side panel'}
            aria-expanded={sidebarOpen}
            title="Toggle panel"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <Icon name="panel-left" size={17} />
          </button>

          <h1 className="sr-only">{schema.name}</h1>

          {allowProductSwitch && schemas.length > 1 ? (
            <div
              className="ex-card flex items-center gap-0.5 rounded-xl p-1"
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
                      'h-8 rounded-lg px-2.5 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-[#E0DFFF] text-[#4338CA]'
                        : 'text-[#5B5B66] hover:bg-[#F3F3F7] hover:text-[#1B1B1F]',
                    ].join(' ')}
                    onClick={() => handleSwitchProduct(item.id)}
                  >
                    {item.shortLabel ?? item.name}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto ml-auto sm:ml-0">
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
            cartCount={cartItems.length}
            cartBumpTick={cartBumpTick}
            onOpenCart={() => {
              setSummaryOpen(false);
              setCartModalOpen(true);
            }}
            summaryOpen={summaryOpen}
            onSummaryOpenChange={setSummaryOpen}
          />
        </div>
      </header>

      <div className="pointer-events-none z-20 flex justify-center px-3 pb-3 sm:absolute sm:right-4 sm:bottom-4 sm:px-0 sm:pb-0">
        <div className="ex-card pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl p-1">
          <div
            className="flex flex-wrap items-center gap-0.5"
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
                    'h-7 rounded-lg px-2 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-[#E0DFFF] text-[#4338CA]'
                      : 'text-[#5B5B66] hover:bg-[#F3F3F7] hover:text-[#1B1B1F]',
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

          <span className="mx-0.5 h-4 w-px bg-black/[0.08]" aria-hidden="true" />

          <Button
            variant={orbitLocked ? 'primary' : 'ghost'}
            size="sm"
            icon={orbitLocked ? 'lock' : 'unlock'}
            aria-pressed={orbitLocked}
            onClick={() => setOrbitLocked((locked) => !locked)}
          >
            {orbitLocked ? 'Unlock' : 'Lock'}
          </Button>
        </div>
      </div>
      <CartPayloadModal
        open={cartModalOpen}
        items={cartItems}
        onRemoveItem={handleRemoveCartItem}
        onDownloadItemPdf={handleDownloadCartItemPdf}
        exportingItemId={exportingCartItemId}
        onClose={() => setCartModalOpen(false)}
      />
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
