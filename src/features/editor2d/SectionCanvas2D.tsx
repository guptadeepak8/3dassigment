import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { SectionSchema } from '../../core/schema/types';
import type { SectionCustomization } from '../../core/state/types';
import { EmptyState } from '../../shared/patterns/EmptyState';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import {
  clampNormalizedPoint,
  hitTestSectionLayers,
  type HitTestResult,
} from '../compositor/hitTest2D';
import {
  loadCachedImage,
  renderSectionToCanvas,
} from '../compositor/renderSection2D';

export interface SectionCanvas2DProps {
  section: SectionSchema;
  customization: SectionCustomization;
  canvasSize: { width: number; height: number };
  selectedLayerId: string | null;
  onSelectLayer: (hit: HitTestResult | null) => void;
  onUpdateLayerPosition: (
    kind: 'text' | 'image',
    layerId: string,
    x: number,
    y: number
  ) => void;
  onQuickAddLogo?: () => void;
  onQuickAddText?: () => void;
  onQuickLoadSample?: () => void;
  loadingSample?: boolean;
}

interface DragState {
  kind: 'text' | 'image';
  layerId: string;
  offsetX: number;
  offsetY: number;
}

export function SectionCanvas2D({
  section,
  customization,
  canvasSize,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayerPosition,
  onQuickAddLogo,
  onQuickAddText,
  onQuickLoadSample,
  loadingSample = false,
}: SectionCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imageVersion, setImageVersion] = useState(0);

  // Preload any new image layer dataUrls so the 2D canvas updates as soon as decoded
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
      if (active) {
        setImageVersion((v) => v + 1);
      }
    });

    return () => {
      active = false;
    };
  }, [customization.imageLayers]);

  // Synchronize 2D canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    renderSectionToCanvas(canvas, section, customization, canvasSize, {
      imageCache: imageCacheRef.current,
      showTriangleGuide: section.shape === 'triangle-roof',
      selectedLayerId,
    });
  }, [section, customization, canvasSize, selectedLayerId, imageVersion]);

  const getNormalizedCoords = (
    event: ReactPointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const coords = getNormalizedCoords(event);
    if (!canvas || !coords) return;

    const ctx = canvas.getContext('2d');
    const hit = hitTestSectionLayers(
      customization,
      canvasSize.width,
      canvasSize.height,
      coords.x,
      coords.y,
      ctx
    );

    if (!hit) {
      onSelectLayer(null);
      return;
    }

    onSelectLayer(hit);
    const layer =
      hit.kind === 'text'
        ? customization.textLayers.find((l) => l.id === hit.layerId)
        : customization.imageLayers.find((l) => l.id === hit.layerId);

    if (!layer) return;

    dragRef.current = {
      kind: hit.kind,
      layerId: hit.layerId,
      offsetX: coords.x - layer.x,
      offsetY: coords.y - layer.y,
    };
    setIsDragging(true);
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic test events without pointer capture support
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const coords = getNormalizedCoords(event);
    if (!coords) return;

    const clamped = clampNormalizedPoint(
      coords.x - drag.offsetX,
      coords.y - drag.offsetY
    );
    onUpdateLayerPosition(drag.kind, drag.layerId, clamped.x, clamped.y);
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      canvasRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events
    }
  };

  const isEmpty =
    customization.textLayers.length === 0 &&
    customization.imageLayers.length === 0;

  return (
    <div className="editor2d-canvas-card">
      <div className="editor2d-canvas-header">
        <span className="editor2d-canvas-title">
          2D Print Canvas — {section.label}
        </span>
        <span className="editor2d-canvas-dims tabular-nums">
          {canvasSize.width} × {canvasSize.height} px · Drag layers to position
        </span>
      </div>

      <div className="editor2d-canvas-stage">
        <canvas
          ref={canvasRef}
          width={canvasSize.width}
          height={canvasSize.height}
          className={[
            'editor2d-canvas-element',
            isDragging ? 'editor2d-canvas-element--dragging' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-label={`${section.label} 2D artwork editor`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />

        {isEmpty ? (
          <div className="editor2d-canvas-empty-overlay">
            <EmptyState
              className="editor2d-canvas-empty-card"
              icon="layers"
              title={`No text or artwork on ${section.label} yet`}
              description="Add your company logo, headline text, or try a ready-made sample badge."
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
        <div className="editor2d-canvas-guide">
          <Icon name="info" size={16} />
          <span>
            Shaded corners wrap along roof seams. Keep logos and headlines inside
            the dashed blue triangle safe zone.
          </span>
        </div>
      ) : null}
    </div>
  );
}
