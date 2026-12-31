import { useRef, useState, type ChangeEvent } from 'react';
import {
  downscaleImageFile,
  loadSampleArtworkAsDataUrl,
  SAMPLE_ARTWORKS,
  validateImageUploadFile,
  type SampleArtworkItem,
} from '../../core/assets/samples';
import type { ProductSchema, SectionSchema } from '../../core/schema/types';
import type {
  ImageLayer,
  SectionCustomization,
  TextLayer,
} from '../../core/state/types';
import { FormField } from '../../shared/patterns/FormField';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import type { HitTestResult } from '../compositor/hitTest2D';

export interface SectionControlsProps {
  schema: ProductSchema;
  section: SectionSchema;
  customization: SectionCustomization;
  selectedLayer: HitTestResult | null;
  onSelectLayer: (layer: HitTestResult | null) => void;
  onChangeBackground: (hex: string) => void;
  onAddTextLayer: (layer: TextLayer) => void;
  onUpdateTextLayer: (layerId: string, patch: Partial<TextLayer>) => void;
  onRemoveTextLayer: (layerId: string) => void;
  onAddImageLayer: (layer: ImageLayer) => void;
  onUpdateImageLayer: (layerId: string, patch: Partial<ImageLayer>) => void;
  onRemoveImageLayer: (layerId: string) => void;
  onClearSection: () => void;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
}

const FONT_OPTIONS = [
  { label: 'Modern Sans (Inter / Arial)', value: 'Inter, Arial, sans-serif' },
  { label: 'Bold Display (Impact)', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Classic Serif (Georgia)', value: 'Georgia, serif' },
  { label: 'Clean Geometric (Trebuchet)', value: '"Trebuchet MS", sans-serif' },
  { label: 'Technical Mono (Courier)', value: '"Courier New", monospace' },
];

const INPUT_CLS =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 shadow-2xs transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

export function createDefaultTextLayer(section: SectionSchema): TextLayer {
  const isLightBg = isLightHex(section.defaultBackground);
  return {
    id: `txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    text: 'YOUR BRAND',
    fontFamily: 'Inter, Arial, sans-serif',
    fontSizePx: section.shape === 'triangle-roof' ? 68 : 52,
    color: isLightBg ? '#0F172A' : '#FFFFFF',
    uppercase: true,
    x: 0.5,
    y: section.shape === 'triangle-roof' ? 0.65 : 0.5,
    rotationDeg: 0,
  };
}

export function SectionControls({
  schema,
  section,
  customization,
  selectedLayer,
  onSelectLayer,
  onChangeBackground,
  onAddTextLayer,
  onUpdateTextLayer,
  onRemoveTextLayer,
  onAddImageLayer,
  onUpdateImageLayer,
  onRemoveImageLayer,
  onClearSection,
  fileInputRef: externalFileInputRef,
}: SectionControlsProps) {
  const internalFileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = externalFileInputRef ?? internalFileInputRef;

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);

  const activeTextLayer =
    customization.textLayers.find(
      (l) => selectedLayer?.kind === 'text' && l.id === selectedLayer.layerId
    ) ??
    customization.textLayers[0] ??
    null;

  const activeImageLayer =
    customization.imageLayers.find(
      (l) => selectedLayer?.kind === 'image' && l.id === selectedLayer.layerId
    ) ??
    customization.imageLayers[0] ??
    null;

  const handleAddText = () => {
    const newLayer: TextLayer = {
      ...createDefaultTextLayer(section),
      color: isLightHex(customization.backgroundColor) ? '#0F172A' : '#FFFFFF',
    };
    onAddTextLayer(newLayer);
    onSelectLayer({ kind: 'text', layerId: newLayer.id });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    const validation = validateImageUploadFile(file);
    if (!validation.ok) {
      setUploadError(
        `${validation.error} Try converting the artwork to PNG, JPG, WebP, or SVG under 10 MB.`
      );
      return;
    }

    setIsUploading(true);
    try {
      const decoded = await downscaleImageFile(file, 1024);
      const newLayer: ImageLayer = {
        id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        fileName: decoded.fileName,
        dataUrl: decoded.dataUrl,
        naturalWidth: decoded.naturalWidth,
        naturalHeight: decoded.naturalHeight,
        x: 0.5,
        y: section.shape === 'triangle-roof' ? 0.62 : 0.5,
        scale: 0.55,
        rotationDeg: 0,
        opacity: 1,
      };
      onAddImageLayer(newLayer);
      onSelectLayer({ kind: 'image', layerId: newLayer.id });
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : 'The image file could not be decoded.';
      setUploadError(
        `We couldn't add "${file.name}". ${reason} Please pick another PNG, JPG, WebP, or SVG file.`
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = async (sample: SampleArtworkItem) => {
    setUploadError(null);
    setLoadingSampleId(sample.id);
    try {
      const decoded = await loadSampleArtworkAsDataUrl(sample);
      const newLayer: ImageLayer = {
        id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        fileName: decoded.fileName,
        dataUrl: decoded.dataUrl,
        naturalWidth: decoded.naturalWidth,
        naturalHeight: decoded.naturalHeight,
        x: 0.5,
        y: section.shape === 'triangle-roof' ? 0.62 : 0.5,
        scale: sample.defaultScale,
        rotationDeg: 0,
        opacity: 1,
      };
      onAddImageLayer(newLayer);
      onSelectLayer({ kind: 'image', layerId: newLayer.id });
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : 'Sample asset failed to load.';
      setUploadError(
        `We couldn't load "${sample.label}". ${reason} Check your connection and try again.`
      );
    } finally {
      setLoadingSampleId(null);
    }
  };

  const hasCustomContent =
    customization.textLayers.length > 0 ||
    customization.imageLayers.length > 0 ||
    customization.backgroundColor.toUpperCase() !==
      section.defaultBackground.toUpperCase();

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Fabric Background Color */}
      <section
        className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3"
        aria-label="Section color"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Icon name="palette" size={15} className="text-blue-700" />
            <span>Fabric Color — {section.label}</span>
          </h3>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
            {customization.backgroundColor.toUpperCase()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Color presets">
          {schema.colorPresets.map((preset) => {
            const isSelected =
              customization.backgroundColor.toUpperCase() ===
              preset.hex.toUpperCase();
            return (
              <button
                key={preset.hex}
                type="button"
                className={[
                  'flex h-8 w-8 items-center justify-center rounded-lg border transition-transform duration-100 hover:scale-105',
                  isSelected
                    ? 'border-blue-700 ring-2 ring-blue-600/35'
                    : 'border-slate-900/15',
                ].join(' ')}
                style={{ backgroundColor: preset.hex }}
                aria-label={`${preset.name} (${preset.hex})`}
                aria-pressed={isSelected}
                title={preset.name}
                onClick={() => onChangeBackground(preset.hex)}
              >
                {isSelected ? (
                  <Icon
                    name="check"
                    size={15}
                    style={{
                      color: isLightHex(preset.hex) ? '#0F172A' : '#FFFFFF',
                    }}
                  />
                ) : null}
              </button>
            );
          })}

          <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
            <span>Custom</span>
            <input
              type="color"
              aria-label="Custom Hex Color"
              className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              value={customization.backgroundColor}
              onChange={(e) => onChangeBackground(e.target.value)}
            />
          </label>
        </div>
      </section>

      {/* 2. Logo & Artwork Uploads (Visual Thumbnail Cards) */}
      <section
        className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3"
        aria-label="Logo and artwork layers"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Icon name="image" size={15} className="text-blue-700" />
            <span>Logos & Artwork ({customization.imageLayers.length})</span>
          </h3>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
              className="sr-only"
              aria-label={`Upload artwork image for ${section.label}`}
              onChange={(e) => void handleFileChange(e)}
            />
            <Button
              variant="secondary"
              size="sm"
              icon="upload"
              loading={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload Image
            </Button>
          </div>
        </div>

        {uploadError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700"
            role="alert"
          >
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        ) : null}

        {/* Visual Sample Gallery */}
        <div>
          <p className="mb-1.5 text-[11px] font-medium text-slate-500">
            Click a sample logo to place it on this panel:
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {SAMPLE_ARTWORKS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="group flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2 text-center transition hover:border-blue-500 hover:bg-blue-50/50 disabled:opacity-50"
                disabled={loadingSampleId === sample.id}
                onClick={() => void handleLoadSample(sample)}
              >
                <div className="flex h-11 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200/70 bg-white p-1.5">
                  <img
                    src={sample.url}
                    alt=""
                    loading="lazy"
                    className="max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-105"
                  />
                </div>
                <span className="line-clamp-1 text-[11px] font-semibold text-slate-800">
                  {loadingSampleId === sample.id ? 'Loading...' : sample.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {customization.imageLayers.length > 0 ? (
          <>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Select artwork layer"
            >
              {customization.imageLayers.map((layer, index) => {
                const isSelected = activeImageLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'rounded-lg border px-2.5 py-1 text-xs font-semibold transition',
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
                    ].join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'image', layerId: layer.id })
                    }
                  >
                    Art {index + 1}: {layer.fileName.slice(0, 14)}
                  </button>
                );
              })}
            </div>

            {activeImageLayer ? (
              <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <FormField label="Scale">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0.1}
                        max={2.0}
                        step={0.05}
                        className="w-full accent-blue-700"
                        value={activeImageLayer.scale}
                        onChange={(e) =>
                          onUpdateImageLayer(activeImageLayer.id, {
                            scale: Number(e.target.value),
                          })
                        }
                      />
                      <span className="w-10 text-right text-[11px] font-semibold text-slate-700 tabular-nums">
                        {Math.round(activeImageLayer.scale * 100)}%
                      </span>
                    </div>
                  </FormField>

                  <FormField label="Opacity">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        className="w-full accent-blue-700"
                        value={activeImageLayer.opacity}
                        onChange={(e) =>
                          onUpdateImageLayer(activeImageLayer.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                      />
                      <span className="w-10 text-right text-[11px] font-semibold text-slate-700 tabular-nums">
                        {Math.round(activeImageLayer.opacity * 100)}%
                      </span>
                    </div>
                  </FormField>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <FormField label="Horizontal X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeImageLayer.x * 100)}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          x:
                            Math.min(98, Math.max(2, Number(e.target.value) || 50)) /
                            100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Vertical Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeImageLayer.y * 100)}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          y:
                            Math.min(98, Math.max(2, Number(e.target.value) || 50)) /
                            100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Rotation°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeImageLayer.rotationDeg)}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          rotationDeg: Math.min(
                            180,
                            Math.max(-180, Number(e.target.value) || 0)
                          ),
                        })
                      }
                    />
                  </FormField>
                </div>

                <div className="flex justify-end">
                  <Button
                    variant="danger"
                    size="sm"
                    icon="trash"
                    onClick={() => onRemoveImageLayer(activeImageLayer.id)}
                  >
                    Delete Artwork
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {/* 3. Text Layers */}
      <section
        className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3"
        aria-label="Text layers"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Icon name="text" size={15} className="text-blue-700" />
            <span>Text Layers ({customization.textLayers.length})</span>
          </h3>
          <Button
            variant="secondary"
            size="sm"
            icon="plus"
            onClick={handleAddText}
          >
            Add Text
          </Button>
        </div>

        {customization.textLayers.length > 0 ? (
          <>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Select text layer"
            >
              {customization.textLayers.map((layer, index) => {
                const isSelected = activeTextLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'rounded-lg border px-2.5 py-1 text-xs font-semibold transition',
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
                    ].join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'text', layerId: layer.id })
                    }
                  >
                    Text {index + 1}: {(layer.text || 'Untitled').slice(0, 14)}
                  </button>
                );
              })}
            </div>

            {activeTextLayer ? (
              <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                <FormField label="Text Content">
                  <input
                    type="text"
                    className={INPUT_CLS}
                    value={activeTextLayer.text}
                    onChange={(e) =>
                      onUpdateTextLayer(activeTextLayer.id, {
                        text: e.target.value,
                      })
                    }
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-2">
                  <FormField label="Font Style">
                    <select
                      className={INPUT_CLS}
                      value={activeTextLayer.fontFamily}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          fontFamily: e.target.value,
                        })
                      }
                    >
                      {FONT_OPTIONS.map((font) => (
                        <option key={font.value} value={font.value}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <div className="flex items-end gap-1.5">
                    <FormField label="Text Color" className="shrink-0">
                      <input
                        type="color"
                        className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                        value={activeTextLayer.color}
                        onChange={(e) =>
                          onUpdateTextLayer(activeTextLayer.id, {
                            color: e.target.value,
                          })
                        }
                      />
                    </FormField>
                    <Button
                      variant={activeTextLayer.uppercase ? 'primary' : 'secondary'}
                      size="sm"
                      aria-pressed={activeTextLayer.uppercase}
                      onClick={() =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          uppercase: !activeTextLayer.uppercase,
                        })
                      }
                    >
                      AA
                    </Button>
                  </div>
                </div>

                <FormField label="Font Size">
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={18}
                      max={160}
                      step={2}
                      className="w-full accent-blue-700"
                      value={activeTextLayer.fontSizePx}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          fontSizePx: Number(e.target.value),
                        })
                      }
                    />
                    <span className="w-12 text-right text-[11px] font-semibold text-slate-700 tabular-nums">
                      {activeTextLayer.fontSizePx} px
                    </span>
                  </div>
                </FormField>

                <div className="grid grid-cols-3 gap-2">
                  <FormField label="Horizontal X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeTextLayer.x * 100)}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          x:
                            Math.min(98, Math.max(2, Number(e.target.value) || 50)) /
                            100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Vertical Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeTextLayer.y * 100)}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          y:
                            Math.min(98, Math.max(2, Number(e.target.value) || 50)) /
                            100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Rotation°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      className={`${INPUT_CLS} tabular-nums`}
                      value={Math.round(activeTextLayer.rotationDeg)}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          rotationDeg: Math.min(
                            180,
                            Math.max(-180, Number(e.target.value) || 0)
                          ),
                        })
                      }
                    />
                  </FormField>
                </div>

                <div className="flex justify-end">
                  <Button
                    variant="danger"
                    size="sm"
                    icon="trash"
                    onClick={() => onRemoveTextLayer(activeTextLayer.id)}
                  >
                    Delete Text Layer
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {/* 4. Clear Section Footer */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] text-slate-500">
          Updates 3D preview & quote live.
        </span>
        {hasCustomContent ? (
          <Button
            variant="ghost"
            size="sm"
            icon="trash"
            onClick={onClearSection}
          >
            Clear {section.label}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
