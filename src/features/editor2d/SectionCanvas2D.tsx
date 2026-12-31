import type Konva from 'konva';
import { useEffect, useRef, useState } from 'react';
import {
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Stage,
  Text as KonvaText,
  Transformer,
} from 'react-konva';
import type { SectionSchema } from '../../core/schema/types';
import type {
  ImageLayer,
  SectionCustomization,
  TextLayer,
} from '../../core/state/types';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { clampNormalizedPoint, type HitTestResult } from '../compositor/hitTest2D';
import {
  computeImageDrawDimensions,
  loadCachedImage,
} from '../compositor/renderSection2D';

export interface SectionCanvas2DProps {
  section: SectionSchema;
  customization: SectionCustomization;
  canvasSize: { width: number; height: number };
  selectedLayerId: string | null;
  onSelectLayer: (hit: HitTestResult | null) => void;
  onUpdateLayerTransform: (
    kind: 'text' | 'image',
    layerId: string,
    patch: {
      x?: number;
      y?: number;
      rotationDeg?: number;
      scale?: number;
      fontSizePx?: number;
    }
  ) => void;
  onQuickAddLogo?: () => void;
  onQuickAddText?: () => void;
  onQuickLoadSample?: () => void;
  loadingSample?: boolean;
  className?: string;
}

function KonvaImageItem({
  layer,
  canvasSize,
  image,
  isSelected,
  onSelect,
  onTransformChange,
  registerNode,
}: {
  layer: ImageLayer;
  canvasSize: { width: number; height: number };
  image: HTMLImageElement | null;
  isSelected: boolean;
  onSelect: () => void;
  onTransformChange: (patch: {
    x?: number;
    y?: number;
    rotationDeg?: number;
    scale?: number;
  }) => void;
  registerNode: (id: string, node: Konva.Node | null) => void;
}) {
  const { width, height } = computeImageDrawDimensions(
    layer,
    canvasSize.width,
    canvasSize.height
  );

  if (!image) return null;

  return (
    <KonvaImage
      ref={(node) => registerNode(layer.id, node)}
      image={image}
      x={layer.x * canvasSize.width}
      y={layer.y * canvasSize.height}
      width={width}
      height={height}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={layer.rotationDeg}
      opacity={layer.opacity}
      draggable
      stroke={isSelected ? '#1D4ED8' : undefined}
      strokeWidth={isSelected ? 2 : 0}
      onClick={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onDragMove={(e) => {
        const clamped = clampNormalizedPoint(
          e.target.x() / canvasSize.width,
          e.target.y() / canvasSize.height
        );
        onTransformChange({ x: clamped.x, y: clamped.y });
      }}
      onDragEnd={(e) => {
        const clamped = clampNormalizedPoint(
          e.target.x() / canvasSize.width,
          e.target.y() / canvasSize.height
        );
        onTransformChange({ x: clamped.x, y: clamped.y });
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const avgScale = (Math.abs(node.scaleX()) + Math.abs(node.scaleY())) / 2;
        node.scaleX(1);
        node.scaleY(1);
        const clamped = clampNormalizedPoint(
          node.x() / canvasSize.width,
          node.y() / canvasSize.height
        );
        const nextScale = Number(
          Math.min(2.0, Math.max(0.1, layer.scale * avgScale)).toFixed(2)
        );
        onTransformChange({
          x: clamped.x,
          y: clamped.y,
          scale: nextScale,
          rotationDeg: Math.round(node.rotation()),
        });
      }}
    />
  );
}

function KonvaTextItem({
  layer,
  canvasSize,
  onSelect,
  onTransformChange,
  registerNode,
}: {
  layer: TextLayer;
  canvasSize: { width: number; height: number };
  onSelect: () => void;
  onTransformChange: (patch: {
    x?: number;
    y?: number;
    rotationDeg?: number;
    fontSizePx?: number;
  }) => void;
  registerNode: (id: string, node: Konva.Node | null) => void;
}) {
  const textRef = useRef<Konva.Text | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const displayText = layer.uppercase ? layer.text.toUpperCase() : layer.text;

  useEffect(() => {
    const node = textRef.current;
    if (!node) return;
    setBox({ width: node.width(), height: node.height() });
  }, [displayText, layer.fontFamily, layer.fontSizePx]);

  return (
    <KonvaText
      ref={(node) => {
        textRef.current = node;
        registerNode(layer.id, node);
      }}
      text={displayText || ' '}
      fontFamily={layer.fontFamily}
      fontSize={layer.fontSizePx}
      fontStyle="bold"
      fill={layer.color}
      align="center"
      x={layer.x * canvasSize.width}
      y={layer.y * canvasSize.height}
      offsetX={box.width / 2}
      offsetY={box.height / 2}
      rotation={layer.rotationDeg}
      draggable
      onClick={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onDragMove={(e) => {
        const clamped = clampNormalizedPoint(
          e.target.x() / canvasSize.width,
          e.target.y() / canvasSize.height
        );
        onTransformChange({ x: clamped.x, y: clamped.y });
      }}
      onDragEnd={(e) => {
        const clamped = clampNormalizedPoint(
          e.target.x() / canvasSize.width,
          e.target.y() / canvasSize.height
        );
        onTransformChange({ x: clamped.x, y: clamped.y });
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const avgScale = (Math.abs(node.scaleX()) + Math.abs(node.scaleY())) / 2;
        node.scaleX(1);
        node.scaleY(1);
        const clamped = clampNormalizedPoint(
          node.x() / canvasSize.width,
          node.y() / canvasSize.height
        );
        const nextFontSize = Math.min(
          160,
          Math.max(18, Math.round(layer.fontSizePx * avgScale))
        );
        onTransformChange({
          x: clamped.x,
          y: clamped.y,
          fontSizePx: nextFontSize,
          rotationDeg: Math.round(node.rotation()),
        });
      }}
    />
  );
}

export function SectionCanvas2D({
  section,
  customization,
  canvasSize,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayerTransform,
  onQuickAddLogo,
  onQuickAddText,
  onQuickLoadSample,
  loadingSample = false,
  className = '',
}: SectionCanvas2DProps) {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const nodeMapRef = useRef<Map<string, Konva.Node>>(new Map());
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [imageVersion, setImageVersion] = useState(0);
  const [containerBox, setContainerBox] = useState({ width: 340, height: 220 });

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setContainerBox({
          width: Math.max(180, Math.floor(rect.width - 16)),
          height: Math.max(150, Math.floor(rect.height - 16)),
        });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const urls = customization.imageLayers
      .map((l) => l.dataUrl)
      .filter((u) => Boolean(u) && u !== '[omitted-for-compact-payload]');

    if (urls.length === 0) return;

    const missing = urls.filter((url) => {
      const cached = imageCacheRef.current.get(url);
      return !cached || !cached.complete || cached.naturalWidth === 0;
    });

    if (missing.length === 0) return;

    void Promise.all(
      missing.map((url) => loadCachedImage(url, imageCacheRef.current))
    ).then(() => {
      if (active) setImageVersion((v) => v + 1);
    });

    return () => {
      active = false;
    };
  }, [customization.imageLayers]);

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;

    if (!selectedLayerId) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    const node = nodeMapRef.current.get(selectedLayerId);
    if (node) {
      transformer.nodes([node]);
      transformer.getLayer()?.batchDraw();
    } else {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
    }
  }, [selectedLayerId, customization.imageLayers, customization.textLayers, imageVersion]);

  const registerNode = (id: string, node: Konva.Node | null) => {
    if (node) {
      nodeMapRef.current.set(id, node);
    } else {
      nodeMapRef.current.delete(id);
    }
  };

  const scale = Math.min(
    containerBox.width / canvasSize.width,
    containerBox.height / canvasSize.height
  );
  const stageWidth = Math.max(120, Math.round(canvasSize.width * scale));
  const stageHeight = Math.max(90, Math.round(canvasSize.height * scale));

  const isEmpty =
    customization.textLayers.length === 0 &&
    customization.imageLayers.length === 0;

  return (
    <div
      className={[
        'flex shrink-0 flex-col border-t border-[#E5E2DA] bg-[#F4F2EC]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E2DA] bg-[#FDFCFA] px-3.5 py-2">
        <span className="text-xs font-semibold text-stone-800">
          {section.label}
        </span>
        <span className="text-[11px] text-stone-500 tabular-nums">
          {canvasSize.width} Ã— {canvasSize.height}
        </span>
      </div>

      <div
        ref={stageContainerRef}
        className="studio-dot-grid relative flex h-64 items-center justify-center overflow-hidden p-2.5"
        aria-label={`${section.label} 2D artwork editor`}
      >
        <div className="overflow-hidden rounded-sm border border-[#D4CFC4] shadow-sm">
          <Stage
            width={stageWidth}
            height={stageHeight}
            scaleX={scale}
            scaleY={scale}
            onMouseDown={(e) => {
              if (e.target === e.target.getStage() || e.target.name() === 'bg-rect') {
                onSelectLayer(null);
              }
            }}
            onTouchStart={(e) => {
              if (e.target === e.target.getStage() || e.target.name() === 'bg-rect') {
                onSelectLayer(null);
              }
            }}
          >
            <Layer>
              <Rect
                name="bg-rect"
                x={0}
                y={0}
                width={canvasSize.width}
                height={canvasSize.height}
                fill={customization.backgroundColor}
              />

              {section.shape === 'triangle-roof' ? (
                <>
                  <Line
                    points={[0, 0, canvasSize.width / 2, 0, 0, canvasSize.height]}
                    closed
                    fill="rgba(28, 25, 23, 0.14)"
                    listening={false}
                  />
                  <Line
                    points={[
                      canvasSize.width / 2,
                      0,
                      canvasSize.width,
                      0,
                      canvasSize.width,
                      canvasSize.height,
                    ]}
                    closed
                    fill="rgba(28, 25, 23, 0.14)"
                    listening={false}
                  />
                  <Line
                    points={[
                      canvasSize.width / 2,
                      4,
                      canvasSize.width - 4,
                      canvasSize.height - 4,
                      4,
                      canvasSize.height - 4,
                    ]}
                    closed
                    stroke="#1D4ED8"
                    strokeWidth={3}
                    dash={[12, 8]}
                    listening={false}
                  />
                </>
              ) : null}

              {customization.imageLayers.map((layer) => (
                <KonvaImageItem
                  key={`${layer.id}-${imageVersion}`}
                  layer={layer}
                  canvasSize={canvasSize}
                  image={imageCacheRef.current.get(layer.dataUrl) ?? null}
                  isSelected={selectedLayerId === layer.id}
                  onSelect={() =>
                    onSelectLayer({ kind: 'image', layerId: layer.id })
                  }
                  onTransformChange={(patch) =>
                    onUpdateLayerTransform('image', layer.id, patch)
                  }
                  registerNode={registerNode}
                />
              ))}

              {customization.textLayers.map((layer) => (
                <KonvaTextItem
                  key={layer.id}
                  layer={layer}
                  canvasSize={canvasSize}
                  onSelect={() =>
                    onSelectLayer({ kind: 'text', layerId: layer.id })
                  }
                  onTransformChange={(patch) =>
                    onUpdateLayerTransform('text', layer.id, patch)
                  }
                  registerNode={registerNode}
                />
              ))}

              <Transformer
                ref={transformerRef}
                keepRatio
                rotateEnabled
                borderStroke="#1D4ED8"
                borderStrokeWidth={2}
                anchorStroke="#1D4ED8"
                anchorFill="#FFFFFF"
                anchorSize={10}
                anchorCornerRadius={3}
                enabledAnchors={[
                  'top-left',
                  'top-right',
                  'bottom-left',
                  'bottom-right',
                ]}
              />
            </Layer>
          </Stage>
        </div>

        {isEmpty ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-md border border-[#DFDCD2] bg-[#FDFCFA]/95 p-2 shadow-sm">
              {onQuickAddLogo ? (
                <Button
                  variant="primary"
                  size="sm"
                  icon="upload"
                  onClick={onQuickAddLogo}
                >
                  Logo
                </Button>
              ) : null}
              {onQuickAddText ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon="text"
                  onClick={onQuickAddText}
                >
                  Text
                </Button>
              ) : null}
              {onQuickLoadSample ? (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={loadingSample}
                  onClick={onQuickLoadSample}
                >
                  Sample
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {section.shape === 'triangle-roof' ? (
        <div className="flex items-center gap-1.5 border-t border-[#E5E2DA] bg-[#FDFCFA] px-3 py-1.5 text-[11px] text-stone-500">
          <Icon name="info" size={13} className="shrink-0 text-blue-700" />
          <span>Safe print area inside dashed triangle</span>
        </div>
      ) : null}
    </div>
  );
}
