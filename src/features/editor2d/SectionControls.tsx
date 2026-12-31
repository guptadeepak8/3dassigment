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
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
}

const FONT_OPTIONS = [
  { label: 'Modern Sans', value: 'Inter, Arial, sans-serif' },
  { label: 'Bold Display', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Classic Serif', value: 'Georgia, serif' },
  { label: 'Geometric', value: '"Trebuchet MS", sans-serif' },
  { label: 'Mono', value: '"Courier New", monospace' },
];

const INPUT_CLS =
  'w-full rounded-lg border border-black/[0.08] bg-[#F7F7FA] px-2.5 py-1.5 text-xs font-medium text-[#1B1B1F] transition focus:border-[#6965DB] focus:bg-white focus:outline-none';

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
    color: isLightBg ? '#1B1B1F' : '#FFFFFF',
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
      color: isLightHex(customization.backgroundColor) ? '#1B1B1F' : '#FFFFFF',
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
      setUploadError(validation.error ?? 'Unsupported image file.');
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
      setUploadError(
        err instanceof Error ? err.message : 'Could not decode image.'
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
      setUploadError(
        err instanceof Error ? err.message : 'Could not load sample.'
      );
    } finally {
      setLoadingSampleId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2" aria-label="Section color">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-medium text-[#5B5B66]">
            Background
          </h3>
          <span className="font-mono text-[10px] text-[#868696] tabular-nums">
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
                  'flex h-6 w-6 items-center justify-center rounded-md border transition-transform hover:scale-105',
                  isSelected
                    ? 'border-[#6965DB] ring-2 ring-[#6965DB]/30'
                    : 'border-black/15',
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
                    size={12}
                    style={{
                      color: isLightHex(preset.hex) ? '#1B1B1F' : '#FFFFFF',
                    }}
                  />
                ) : null}
              </button>
            );
          })}

          <span className="mx-0.5 h-5 w-px bg-black/10" aria-hidden="true" />

          <label
            className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-black/15"
            style={{ backgroundColor: customization.backgroundColor }}
            title="Custom color"
          >
            <input
              type="color"
              aria-label="Custom Hex Color"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              value={customization.backgroundColor}
              onChange={(e) => onChangeBackground(e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-label="Logo and artwork layers">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-medium text-[#5B5B66]">
            Logos ({customization.imageLayers.length})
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
              Upload
            </Button>
          </div>
        </div>

        {uploadError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700"
            role="alert"
          >
            <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-1.5">
          {SAMPLE_ARTWORKS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="group flex flex-col items-center gap-1 rounded-lg bg-[#F3F3F7] p-1.5 text-center transition hover:bg-[#E7E6FA] disabled:opacity-50"
              disabled={loadingSampleId === sample.id}
              onClick={() => void handleLoadSample(sample)}
            >
              <div className="flex h-9 w-full items-center justify-center overflow-hidden rounded-md bg-white p-1">
                <img
                  src={sample.url}
                  alt=""
                  loading="lazy"
                  className="max-h-full max-w-full object-contain transition-transform group-hover:scale-105"
                />
              </div>
              <span className="line-clamp-1 text-[10px] font-medium text-[#3A3A44]">
                {loadingSampleId === sample.id ? 'Loading...' : sample.label}
              </span>
            </button>
          ))}
        </div>

        {customization.imageLayers.length > 0 ? (
          <div className="flex flex-col gap-2.5 pt-1">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Select artwork layer">
              {customization.imageLayers.map((layer, index) => {
                const isSelected = activeImageLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-[#E0DFFF] text-[#4338CA]'
                        : 'bg-[#F3F3F7] text-[#3A3A44] hover:bg-[#E8E8F2]',
                    ].join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'image', layerId: layer.id })
                    }
                  >
                    Art {index + 1}
                  </button>
                );
              })}
            </div>

            {activeImageLayer ? (
              <div className="flex flex-col gap-2.5">
                <FormField label="Scale">
                  <div className="flex flex-col gap-1">
                    <input
                      type="range"
                      min={0.1}
                      max={2.0}
                      step={0.05}
                      className="ex-range w-full"
                      value={activeImageLayer.scale}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          scale: Number(e.target.value),
                        })
                      }
                    />
                    <div className="flex justify-between text-[10px] text-[#868696] tabular-nums">
                      <span>10%</span>
                      <span>{Math.round(activeImageLayer.scale * 100)}%</span>
                    </div>
                  </div>
                </FormField>

                <FormField label="Opacity">
                  <div className="flex flex-col gap-1">
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      className="ex-range w-full"
                      value={activeImageLayer.opacity}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          opacity: Number(e.target.value),
                        })
                      }
                    />
                    <div className="flex justify-between text-[10px] text-[#868696] tabular-nums">
                      <span>0</span>
                      <span>{Math.round(activeImageLayer.opacity * 100)}</span>
                    </div>
                  </div>
                </FormField>

                <div className="grid grid-cols-3 gap-1.5">
                  <FormField label="X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      aria-label="Horizontal X%"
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

                  <FormField label="Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      aria-label="Vertical Y%"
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

                  <FormField label="Rot°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      aria-label="Rotation°"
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
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-2" aria-label="Text layers">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-medium text-[#5B5B66]">
            Text ({customization.textLayers.length})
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
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Select text layer">
              {customization.textLayers.map((layer, index) => {
                const isSelected = activeTextLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-[#E0DFFF] text-[#4338CA]'
                        : 'bg-[#F3F3F7] text-[#3A3A44] hover:bg-[#E8E8F2]',
                    ].join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'text', layerId: layer.id })
                    }
                  >
                    Text {index + 1}
                  </button>
                );
              })}
            </div>

            {activeTextLayer ? (
              <div className="flex flex-col gap-2.5">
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

                <div className="grid grid-cols-2 gap-1.5">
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
                    <FormField label="Color" className="shrink-0">
                      <input
                        type="color"
                        aria-label="Text Color"
                        className="h-8 w-9 cursor-pointer rounded-lg border border-black/10 bg-[#F7F7FA] p-0.5"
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
                      Caps
                    </Button>
                  </div>
                </div>

                <FormField label="Font Size">
                  <div className="flex flex-col gap-1">
                    <input
                      type="range"
                      min={18}
                      max={160}
                      step={2}
                      className="ex-range w-full"
                      value={activeTextLayer.fontSizePx}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          fontSizePx: Number(e.target.value),
                        })
                      }
                    />
                    <div className="flex justify-between text-[10px] text-[#868696] tabular-nums">
                      <span>18px</span>
                      <span>{activeTextLayer.fontSizePx}px</span>
                    </div>
                  </div>
                </FormField>

                <div className="grid grid-cols-3 gap-1.5">
                  <FormField label="X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      aria-label="Horizontal X%"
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

                  <FormField label="Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      aria-label="Vertical Y%"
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

                  <FormField label="Rot°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      aria-label="Rotation°"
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
                    Delete Text
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
