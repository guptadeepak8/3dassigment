import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useStore } from 'zustand';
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
import { Badge } from '../../shared/ui/Badge';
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
import { CAMERA_PRESETS } from '../preview3d/cameraPresets';
import { CartPayloadModal } from './CartPayloadModal';
import { PriceSummaryBar } from './PriceSummaryBar';
import { VariantSelector } from './VariantSelector';
import { useIframeBridge } from './useIframeBridge';

type WorkspaceTab = 'customize' | 'options' | 'save';
type StageViewMode = 'split' | '3d' | '2d';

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

  // Scoped Zustand store per ConfiguratorWorkspace instance
  const storeRef = useRef<ReturnType<typeof createConfiguratorStore> | null>(
    null
  );
  if (!storeRef.current) {
    storeRef.current = createConfiguratorStore(initialProductId);
  }
  const store = storeRef.current;

  const productId = useStore(store, (s) => s.productId);
  const state = useStore(store, (s) => s.config);
  const selectedSectionId = useStore(store, (s) => s.selectedSectionId);
  const selectedLayer = useStore(store, (s) => s.selectedLayer);

  const schema = useMemo(() => getProductSchemaById(productId), [productId]);
  const activeSections = useMemo(
    () => getActiveSections(schema, state),
    [schema, state]
  );

  // Studio UI layout state (Canva docked sidebar + stage mode)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('customize');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stageMode, setStageMode] = useState<StageViewMode>('split');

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
        message: 'Design updated from host page.',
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
    store.getState().switchProduct(nextProductId);
    setWebglError(null);
    setIsModelReady(false);
    setActiveTab('customize');
    setSidebarOpen(true);
  };

  const handleSelectSectionFrom3D = useCallback(
    (sectionId: string) => {
      store.getState().selectSection(sectionId);
      setActiveTab('customize');
      setSidebarOpen(true);
    },
    [store]
  );

  const handleQuickAddText = () => {
    const newLayer = createDefaultTextLayer(currentSection);
    store.getState().addTextLayer(currentSection.id, newLayer);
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
        message:
          'Could not load sample artwork. Please try uploading your own logo.',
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
      message: `Reset all ${schema.name} customizations.`,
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
    store.getState().replaceConfig(draft.state, draft.productId);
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
    if (!parsed.ok) return { ok: false, error: parsed.error };
    store.getState().replaceConfig(parsed.state, productId);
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
        'flex w-full flex-col bg-[#1C1F26] text-slate-100',
        isEmbed
          ? 'min-h-[760px] lg:h-[820px] lg:overflow-hidden'
          : 'min-h-screen lg:h-screen lg:overflow-hidden',
      ].join(' ')}
    >
      {/* Top Canva-Style Studio Bar (Zero overlap with workspace below) */}
      <header className="z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#323746] bg-[#222631] px-3 py-2 lg:px-4">
        {/* Left: Product Name & Schema Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-100 sm:text-base">
              {schema.name}
            </h1>
            <Badge variant="success" icon="check" className="hidden md:inline-flex">
              {schema.warrantyBadge}
            </Badge>
          </div>

          {allowProductSwitch && schemas.length > 1 ? (
            <div
              className="flex items-center gap-1 rounded-xl border border-[#383F50] bg-[#1B1E27] p-0.5"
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
                        ? 'bg-[#2E3444] text-blue-300 shadow-2xs'
                        : 'text-slate-400 hover:text-slate-100',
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

        {/* Center: View Mode Switcher (Split 2D+3D | 3D View | 2D Focus) */}
        <div
          className="hidden items-center gap-1 rounded-xl border border-[#383F50] bg-[#1B1E27] p-0.5 md:flex"
          role="group"
          aria-label="Studio view mode"
        >
          {(
            [
              { id: 'split', label: 'Split 2D + 3D', icon: 'columns' },
              { id: '3d', label: '3D View', icon: 'box' },
              { id: '2d', label: '2D Focus', icon: 'square' },
            ] as const
          ).map((mode) => {
            const active = stageMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
                  active
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-400 hover:text-slate-100',
                ].join(' ')}
                onClick={() => setStageMode(mode.id)}
              >
                <Icon name={mode.icon} size={13} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Corner Price Tag Pill + Add to Cart */}
        <div className="ml-auto md:ml-0">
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

      {/* Main Docked Canva-Style Studio Body (Zero Overlap!) */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* 1. Slim Docked Vertical Tool Rail */}
        <nav
          aria-label="Configurator steps"
          role="tablist"
          className="flex shrink-0 items-center justify-between gap-1 border-b border-[#323746] bg-[#1E222B] p-1.5 lg:w-[74px] lg:flex-col lg:justify-start lg:border-r lg:border-b-0 lg:py-3"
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
                      ? 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/35'
                      : 'text-slate-400 hover:bg-[#282D39] hover:text-slate-100',
                  ].join(' ')}
                  onClick={() => handleSelectSideTab(tab.id)}
                >
                  <Icon name={tab.icon} size={18} />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden h-px w-9 bg-[#323746] lg:my-2 lg:block" />

          <button
            type="button"
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-slate-400 transition hover:bg-[#282D39] hover:text-slate-100 lg:w-full"
            aria-label={sidebarOpen ? 'Collapse side panel' : 'Expand side panel'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <Icon name="panel-left" size={17} />
            <span>{sidebarOpen ? 'Hide' : 'Open'}</span>
          </button>
        </nav>

        {/* 2. Docked Collapsible Inspector Sidebar (Never overlaps 2D/3D stage!) */}
        {sidebarOpen ? (
          <aside
            role="tabpanel"
            aria-label={activeTabMeta.panelTitle}
            className="flex w-full shrink-0 flex-col border-b border-[#323746] bg-[#242833] lg:h-full lg:w-[340px] lg:border-r lg:border-b-0 xl:w-[370px]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#323746] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                  <Icon name={activeTabMeta.icon} size={15} />
                </span>
                <div>
                  <h2 className="text-xs font-extrabold tracking-tight text-slate-100">
                    {activeTabMeta.panelTitle}
                  </h2>
                  <p className="text-[11px] text-slate-400">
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#323847] hover:text-white"
                aria-label="Hide side panel"
                onClick={() => setSidebarOpen(false)}
              >
                <Icon name="x" size={15} />
              </button>
            </div>

            <div className="studio-scroll flex flex-1 flex-col gap-3 overflow-y-auto p-3">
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
                    onClearSection={handleClearSection}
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
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2.5 rounded-xl border border-[#343A4A] bg-[#292E3B] p-3">
                    <h3 className="text-xs font-bold text-slate-100">
                      Save & Resume Designs
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400">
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
                      <div className="mt-1 border-t border-[#383F50] pt-2.5">
                        <span className="mb-1.5 block text-[11px] font-bold text-slate-400 uppercase">
                          Saved Drafts ({savedDrafts.length})
                        </span>
                        <ul className="flex flex-col gap-1.5">
                          {savedDrafts.map((draft) => (
                            <li
                              key={draft.draftId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#383F50] bg-[#1E222B] px-2.5 py-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-col">
                                <strong className="truncate text-slate-100">
                                  {draft.draftId}
                                </strong>
                                <span className="text-[11px] text-slate-400">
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

                  <div className="flex flex-col gap-2.5 rounded-xl border border-[#343A4A] bg-[#292E3B] p-3">
                    <FormField
                      label="Paste Configuration JSON"
                      helperText="Paste a previously exported JSON configuration to restore it immediately."
                      error={jsonPasteError}
                    >
                      <textarea
                        rows={5}
                        className="w-full rounded-lg border border-[#3E4557] bg-[#1E222B] p-2.5 font-mono text-[11px] text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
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
          </aside>
        ) : null}

        {/* 3. Dedicated Unobstructed Center Studio Workspace (2D Konva + 3D Live Preview) */}
        <main
          aria-label="Product studio workspace"
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#1C1F26] p-3 lg:overflow-hidden"
        >
          <div
            className={[
              'grid min-h-0 flex-1 gap-3',
              stageMode === 'split'
                ? 'grid-cols-1 xl:grid-cols-2'
                : 'grid-cols-1',
            ].join(' ')}
          >
            {/* Interactive 2D Konva Canvas Pane */}
            {stageMode === 'split' || stageMode === '2d' ? (
              <SectionCanvas2D
                section={currentSection}
                customization={currentCustomization}
                canvasSize={currentCanvasSize}
                selectedLayerId={selectedLayer?.layerId ?? null}
                onSelectLayer={(hit) => store.getState().selectLayer(hit)}
                onUpdateLayerTransform={(kind, layerId, patch) =>
                  store
                    .getState()
                    .updateLayerTransform(currentSection.id, kind, layerId, patch)
                }
                onQuickAddLogo={() => controlsFileInputRef.current?.click()}
                onQuickAddText={handleQuickAddText}
                onQuickLoadSample={() => void handleQuickLoadSample()}
                loadingSample={loadingQuickSample}
              />
            ) : null}

            {/* Live 3D Interactive Stage Pane */}
            {stageMode === 'split' || stageMode === '3d' ? (
              <section
                aria-label="3D live product preview"
                className="flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-[#353A4A] bg-[#1E222B] lg:min-h-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#323746] bg-[#262B37] px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <Icon name="camera" size={15} className="text-blue-400" />
                    <span className="text-xs font-bold text-slate-100">
                      Live 3D Preview
                    </span>
                    <span className="hidden rounded-md bg-[#1E222B] px-2 py-0.5 text-[11px] font-medium text-slate-300 sm:inline">
                      Tap any panel to edit
                    </span>
                  </div>

                  <Button
                    variant={orbitLocked ? 'primary' : 'secondary'}
                    size="sm"
                    icon={orbitLocked ? 'lock' : 'unlock'}
                    aria-pressed={orbitLocked}
                    onClick={() => setOrbitLocked((locked) => !locked)}
                  >
                    {orbitLocked ? 'Unlock 3D Orbit' : 'Lock 3D Orbit'}
                  </Button>
                </div>

                <div className="relative min-h-[300px] flex-1">
                  {!isModelReady && !webglError ? (
                    <div
                      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                      role="status"
                    >
                      <span className="rounded-xl border border-[#3E4557] bg-[#242833]/90 px-4 py-2 text-xs font-semibold text-slate-300 shadow-lg">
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
                      className="absolute inset-x-4 bottom-4 z-20 flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-[#331E22]/95 p-3 text-xs text-red-100 shadow-lg"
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
                </div>

                {/* Docked Bottom Camera Presets Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#323746] bg-[#262B37] px-3 py-2">
                  <div
                    className="flex flex-wrap items-center gap-1"
                    role="group"
                    aria-label="3D camera angles"
                  >
                    {CAMERA_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="min-h-8 rounded-lg border border-transparent bg-[#1E222B] px-2.5 py-1 text-xs font-semibold text-slate-300 transition hover:border-[#4B5368] hover:bg-[#2F3544] hover:text-white"
                        onClick={() =>
                          viewportRef.current?.setCameraPreset(preset.id)
                        }
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                    Active: <strong className="text-slate-200">{currentSection.label}</strong>
                  </span>
                </div>
              </section>
            ) : null}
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
