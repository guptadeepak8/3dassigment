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
    <div className="editor2d-controls">
      {/* 1. Fabric Background Color */}
      <section className="editor2d-panel" aria-label="Section color">
        <div className="editor2d-panel__header">
          <h3 className="editor2d-panel__title">
            <Icon name="palette" size={16} />
            <span>Fabric Color — {section.label}</span>
          </h3>
        </div>

        <div className="editor2d-swatches" role="group" aria-label="Color presets">
          {schema.colorPresets.map((preset) => {
            const isSelected =
              customization.backgroundColor.toUpperCase() ===
              preset.hex.toUpperCase();
            return (
              <button
                key={preset.hex}
                type="button"
                className={[
                  'editor2d-swatch-btn',
                  isSelected ? 'editor2d-swatch-btn--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ backgroundColor: preset.hex }}
                aria-label={`${preset.name} (${preset.hex})`}
                aria-pressed={isSelected}
                title={preset.name}
                onClick={() => onChangeBackground(preset.hex)}
              >
                {isSelected ? (
                  <Icon
                    name="check"
                    size={16}
                    style={{
                      color: isLightHex(preset.hex) ? '#0F172A' : '#FFFFFF',
                    }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="editor2d-color-row">
          <FormField label="Custom Hex Color">
            <input
              type="color"
              className="editor2d-color-input"
              value={customization.backgroundColor}
              onChange={(e) => onChangeBackground(e.target.value)}
            />
          </FormField>
          <span className="editor2d-color-hex tabular-nums">
            {customization.backgroundColor.toUpperCase()}
          </span>
        </div>
      </section>

      {/* 2. Text Layers */}
      <section className="editor2d-panel" aria-label="Text layers">
        <div className="editor2d-panel__header">
          <h3 className="editor2d-panel__title">
            <Icon name="text" size={16} />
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
            <div className="editor2d-layer-pills" role="group" aria-label="Select text layer">
              {customization.textLayers.map((layer, index) => {
                const isSelected = activeTextLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'editor2d-layer-pill',
                      isSelected ? 'editor2d-layer-pill--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'text', layerId: layer.id })
                    }
                  >
                    <span>
                      Text {index + 1}:{' '}
                      {(layer.text || 'Untitled').slice(0, 14)}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeTextLayer ? (
              <div className="editor2d-layer-editor">
                <FormField label="Text Content">
                  <input
                    type="text"
                    value={activeTextLayer.text}
                    onChange={(e) =>
                      onUpdateTextLayer(activeTextLayer.id, {
                        text: e.target.value,
                      })
                    }
                  />
                </FormField>

                <div className="editor2d-grid-2">
                  <FormField label="Font Style">
                    <select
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

                  <div className="editor2d-color-row">
                    <FormField label="Text Color">
                      <input
                        type="color"
                        className="editor2d-color-input"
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
                      AA Uppercase
                    </Button>
                  </div>
                </div>

                <FormField label="Font Size">
                  <div className="editor2d-range-row">
                    <input
                      type="range"
                      min={18}
                      max={160}
                      step={2}
                      value={activeTextLayer.fontSizePx}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          fontSizePx: Number(e.target.value),
                        })
                      }
                    />
                    <span className="editor2d-range-val tabular-nums">
                      {activeTextLayer.fontSizePx} px
                    </span>
                  </div>
                </FormField>

                <div className="editor2d-grid-3">
                  <FormField label="Horizontal X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      value={Math.round(activeTextLayer.x * 100)}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          x: Math.min(98, Math.max(2, Number(e.target.value) || 50)) / 100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Vertical Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      value={Math.round(activeTextLayer.y * 100)}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, {
                          y: Math.min(98, Math.max(2, Number(e.target.value) || 50)) / 100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Rotation°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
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

                <div className="editor2d-footer-actions">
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

      {/* 3. Logo & Artwork Uploads */}
      <section className="editor2d-panel" aria-label="Logo and artwork layers">
        <div className="editor2d-panel__header">
          <h3 className="editor2d-panel__title">
            <Icon name="upload" size={16} />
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
          <div className="editor2d-error-alert" role="alert">
            <Icon name="alert" size={18} />
            <span>{uploadError}</span>
          </div>
        ) : null}

        <div>
          <p className="pattern-field__helper" style={{ marginBottom: '8px' }}>
            Or insert sample artwork with one click:
          </p>
          <div className="editor2d-samples-grid">
            {SAMPLE_ARTWORKS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="editor2d-sample-btn"
                disabled={loadingSampleId === sample.id}
                onClick={() => void handleLoadSample(sample)}
              >
                <span className="editor2d-sample-btn__title">
                  {loadingSampleId === sample.id ? 'Loading...' : sample.label}
                </span>
                <span className="editor2d-sample-btn__desc">
                  {sample.description}
                </span>
              </button>
            ))}
          </div>
        </div>

        {customization.imageLayers.length > 0 ? (
          <>
            <div className="editor2d-layer-pills" role="group" aria-label="Select artwork layer">
              {customization.imageLayers.map((layer, index) => {
                const isSelected = activeImageLayer?.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={[
                      'editor2d-layer-pill',
                      isSelected ? 'editor2d-layer-pill--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onSelectLayer({ kind: 'image', layerId: layer.id })
                    }
                  >
                    <span>
                      Art {index + 1}: {layer.fileName.slice(0, 16)}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeImageLayer ? (
              <div className="editor2d-layer-editor">
                <div className="editor2d-grid-2">
                  <FormField label="Scale">
                    <div className="editor2d-range-row">
                      <input
                        type="range"
                        min={0.1}
                        max={2.0}
                        step={0.05}
                        value={activeImageLayer.scale}
                        onChange={(e) =>
                          onUpdateImageLayer(activeImageLayer.id, {
                            scale: Number(e.target.value),
                          })
                        }
                      />
                      <span className="editor2d-range-val tabular-nums">
                        {Math.round(activeImageLayer.scale * 100)}%
                      </span>
                    </div>
                  </FormField>

                  <FormField label="Opacity">
                    <div className="editor2d-range-row">
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={activeImageLayer.opacity}
                        onChange={(e) =>
                          onUpdateImageLayer(activeImageLayer.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                      />
                      <span className="editor2d-range-val tabular-nums">
                        {Math.round(activeImageLayer.opacity * 100)}%
                      </span>
                    </div>
                  </FormField>
                </div>

                <div className="editor2d-grid-3">
                  <FormField label="Horizontal X%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      value={Math.round(activeImageLayer.x * 100)}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          x: Math.min(98, Math.max(2, Number(e.target.value) || 50)) / 100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Vertical Y%">
                    <input
                      type="number"
                      min={2}
                      max={98}
                      value={Math.round(activeImageLayer.y * 100)}
                      onChange={(e) =>
                        onUpdateImageLayer(activeImageLayer.id, {
                          y: Math.min(98, Math.max(2, Number(e.target.value) || 50)) / 100,
                        })
                      }
                    />
                  </FormField>

                  <FormField label="Rotation°">
                    <input
                      type="number"
                      min={-180}
                      max={180}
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

                <div className="editor2d-footer-actions">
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

      {/* 4. Clear Section */}
      <div className="editor2d-footer-actions">
        <span className="pattern-field__helper">
          Changes update the 3D preview and quote automatically.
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
