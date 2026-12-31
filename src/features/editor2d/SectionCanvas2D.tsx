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
import { EmptyState } from '../../shared/patterns/EmptyState';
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
      stroke={isSelected ? '#3B82F6' : undefined}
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
  const [containerBox, setContainerBox] = useState({ width: 520, height: 340 });

  // Measure available workspace to scale the Konva Stage responsively
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setContainerBox({
          width: Math.max(200, Math.floor(rect.width - 24)),
          height: Math.max(180, Math.floor(rect.height - 24)),
        });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Preload image dataUrls for KonvaImage nodes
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

  // Attach Konva Transformer handles to the currently selected layer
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
        'flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#353A4A] bg-[#222631]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#323746] bg-[#262B37] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-blue-500" />
          <span className="text-xs font-bold text-slate-100">
            2D Print Canvas — {section.label}
          </span>
        </div>
        <span className="text-[11px] font-medium text-slate-400 tabular-nums">
          {canvasSize.width} × {canvasSize.height} px · Drag, resize & rotate
        </span>
      </div>

      {/* Canva-Style Interactive Konva Artboard */}
      <div
        ref={stageContainerRef}
        className="studio-dot-grid relative flex min-h-64 flex-1 items-center justify-center overflow-hidden p-3"
        aria-label={`${section.label} 2D artwork editor`}
      >
        <div className="overflow-hidden rounded-lg border border-slate-500/40 shadow-2xl">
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
              {/* Panel Fabric Background */}
              <Rect
                name="bg-rect"
                x={0}
                y={0}
                width={canvasSize.width}
                height={canvasSize.height}
                fill={customization.backgroundColor}
              />

              {/* Roof Triangular Safe-Zone Shaded Corners & Dashed Guide */}
              {section.shape === 'triangle-roof' ? (
                <>
                  <Line
                    points={[0, 0, canvasSize.width / 2, 0, 0, canvasSize.height]}
                    closed
                    fill="rgba(15, 23, 42, 0.24)"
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
                    fill="rgba(15, 23, 42, 0.24)"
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
                    stroke="#3B82F6"
                    strokeWidth={3}
                    dash={[12, 8]}
                    listening={false}
                  />
                </>
              ) : null}

              {/* Image Layers */}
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

              {/* Text Layers */}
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

              {/* Canva-Style Interactive Selection & Resize/Rotate Handles */}
              <Transformer
                ref={transformerRef}
                keepRatio
                rotateEnabled
                borderStroke="#3B82F6"
                borderStrokeWidth={2}
                anchorStroke="#3B82F6"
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
            <EmptyState
              className="pointer-events-auto max-w-sm"
              icon="layers"
              title={`No text or artwork on ${section.label} yet`}
              description="Upload a logo, add headline text, or pick a ready-made badge from the sidebar."
              actions={
                <>
                  {onQuickAddLogo ? (
                    <Button
                      variant="primary"
                      size="sm"
                      icon="upload"
                      onClick={onQuickAddLogo}
                    >
                      Add Logo
                    </Button>
                  ) : null}
                  {onQuickAddText ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="text"
                      onClick={onQuickAddText}
                    >
                      Add Text
                    </Button>
                  ) : null}
                  {onQuickLoadSample ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={loadingSample}
                      onClick={onQuickLoadSample}
                    >
                      Try Sample Logo
                    </Button>
                  ) : null}
                </>
              }
            />
          </div>
        ) : null}
      </div>

      {section.shape === 'triangle-roof' ? (
        <div className="flex items-center gap-2 border-t border-[#323746] bg-[#262B37] px-3 py-1.5 text-[11px] text-sky-200/90">
          <Icon name="info" size={14} className="shrink-0 text-sky-400" />
          <span>
            Shaded corners wrap along roof seams. Keep logos inside the dashed
            blue triangle safe zone.
          </span>
        </div>
      ) : null}
    </div>
  );
}
