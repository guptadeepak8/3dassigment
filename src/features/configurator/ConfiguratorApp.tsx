import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { loadSampleArtworkAsDataUrl, SAMPLE_ARTWORKS } from '../../core/assets/samples';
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
import { Icon } from '../../shared/ui/Icon';
import { Toast, type ToastMessage } from '../../shared/ui/Toast';
import type { HitTestResult } from '../compositor/hitTest2D';
import { SectionCanvas2D } from '../editor2d/SectionCanvas2D';
import {
  createDefaultTextLayer,
  SectionControls,
} from '../editor2d/SectionControls';
import { SectionSelector } from '../editor2d/SectionSelector';
import '../editor2d/editor2d.css';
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
import './configurator.css';
import { useIframeBridge } from './useIframeBridge';

type WorkspaceTab = 'customize' | 'options' | 'save';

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

  return (
    <div
      className={[
        'cfg-shell',
        isEmbed ? 'cfg-shell--embed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div ref={contentRef} className="cfg-content">
        {/* Product Header */}
        <header className="cfg-header">
          <div className="cfg-header__info">
            <div className="cfg-header__badges">
              <Badge variant="success" icon="check">
                {schema.warrantyBadge}
              </Badge>
              <Badge variant="primary" icon="info">
                {schema.productionBadge}
              </Badge>
              <Badge variant="neutral">No Setup Fees</Badge>
            </div>
            <h1 className="cfg-header__title">{schema.name}</h1>
            <p className="cfg-header__tagline">{schema.tagline}</p>
          </div>

          {allowProductSwitch && schemas.length > 1 ? (
            <div className="cfg-switcher">
              <span className="cfg-switcher__label">
                Switch Product Schema
              </span>
              <div
                className="cfg-switcher__pills"
                role="group"
                aria-label="Product switcher"
              >
                {schemas.map((item) => (
                  <Button
                    key={item.id}
                    variant={item.id === productId ? 'primary' : 'secondary'}
                    size="sm"
                    aria-pressed={item.id === productId}
                    onClick={() => handleSwitchProduct(item.id)}
                  >
                    {item.id === 'canopy-tent-10x10'
                      ? 'Canopy Tent 10x10'
                      : '6ft Table Throw'}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </header>

        {/* Main Two-Column / Responsive Workspace */}
        <main className="cfg-layout">
          {/* 3D Interactive Stage */}
          <section
            className="cfg-stage-area cfg-stage-card"
            aria-label="3D live product preview"
          >
            <div className="cfg-stage-card__bar">
              <h2 className="cfg-stage-card__title">
                <Icon name="camera" size={16} />
                <span>Live 3D Preview</span>
              </h2>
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

            <div className="cfg-viewport-frame">
              {!isModelReady && !webglError ? (
                <div className="cfg-viewport-skeleton" role="status">
                  <span>Loading 3D product preview...</span>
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
              />
            </div>

            {webglError ? (
              <div className="cfg-inline-error" role="alert">
                <Icon name="alert" size={18} />
                <div className="cfg-inline-error__content">
                  <p>{webglError}</p>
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
            ) : null}

            <div
              className="cfg-camera-presets"
              role="group"
              aria-label="3D camera angles"
            >
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="cfg-preset-pill"
                  onClick={() =>
                    viewportRef.current?.setCameraPreset(preset.id)
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <p className="cfg-stage-hint">
              Drag to rotate in 3D, use camera pills to jump angles, or tap any
              face on the model to edit that section.
            </p>
          </section>

          {/* Right Customizer Tabs */}
          <section
            className="cfg-workspace-area"
            aria-label="Product customization steps"
          >
            <div className="cfg-tabs" role="tablist" aria-label="Configurator steps">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'customize'}
                className={[
                  'cfg-tab-btn',
                  activeTab === 'customize' ? 'cfg-tab-btn--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setActiveTab('customize')}
              >
                1. Customize Sections
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'options'}
                className={[
                  'cfg-tab-btn',
                  activeTab === 'options' ? 'cfg-tab-btn--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setActiveTab('options')}
              >
                2. Options & Accessories
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'save'}
                className={[
                  'cfg-tab-btn',
                  activeTab === 'save' ? 'cfg-tab-btn--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setActiveTab('save')}
              >
                3. Save & Export
              </button>
            </div>

            <div className="cfg-tab-panel" role="tabpanel">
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
                <div className="cfg-save-tab">
                  <div className="cfg-save-card">
                    <h3 className="cfg-save-card__title">
                      Save & Resume Designs
                    </h3>
                    <p className="pattern-field__helper">
                      Store snapshots locally or download a portable JSON
                      configuration file to share with teammates.
                    </p>
                    <div className="cfg-summary-card__secondary-actions">
                      <Button
                        variant="primary"
                        size="sm"
                        icon="save"
                        loading={isSavingDraft}
                        disabled={!quote}
                        onClick={() => void handleSaveDesign()}
                      >
                        Save Current Snapshot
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
                  </div>

                  <div className="cfg-save-card">
                    <FormField
                      label="Paste Configuration JSON"
                      helperText="Paste a previously exported JSON configuration to restore it immediately."
                      error={jsonPasteError}
                    >
                      <textarea
                        className="cfg-json-textarea"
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

          {/* Price Quote & Checkout Actions */}
          <div className="cfg-summary-area">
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
