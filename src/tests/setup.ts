import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Valid 1x1 PNG data URL so jsPDF addImage and canvas consumers decode cleanly
export const DETERMINISTIC_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export interface RecordedDrawCall {
  method: string;
  args: unknown[];
}

export interface MockCanvas2DContext extends Record<string, unknown> {
  __calls: RecordedDrawCall[];
  canvas: HTMLCanvasElement;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  globalAlpha: number;
  imageSmoothingEnabled: boolean;
  imageSmoothingQuality: ImageSmoothingQuality;
}

const contextStore = new WeakMap<HTMLCanvasElement, MockCanvas2DContext>();

export function getMockContextCalls(canvas: HTMLCanvasElement): RecordedDrawCall[] {
  return contextStore.get(canvas)?.__calls ?? [];
}

function createMock2DContext(canvas: HTMLCanvasElement): MockCanvas2DContext {
  const calls: RecordedDrawCall[] = [];
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
    };

  return {
    __calls: calls,
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillRect: record('fillRect'),
    clearRect: record('clearRect'),
    strokeRect: record('strokeRect'),
    save: record('save'),
    restore: record('restore'),
    beginPath: record('beginPath'),
    moveTo: record('moveTo'),
    lineTo: record('lineTo'),
    closePath: record('closePath'),
    clip: record('clip'),
    translate: record('translate'),
    rotate: record('rotate'),
    scale: record('scale'),
    drawImage: record('drawImage'),
    fillText: record('fillText'),
    strokeText: record('strokeText'),
    measureText: (text: string) => {
      calls.push({ method: 'measureText', args: [text] });
      return { width: String(text).length * 10 };
    },
    setLineDash: record('setLineDash'),
    getLineDash: () => [],
    stroke: record('stroke'),
    fill: record('fill'),
    arc: record('arc'),
    rect: record('rect'),
    setTransform: record('setTransform'),
    transform: record('transform'),
    resetTransform: record('resetTransform'),
    quadraticCurveTo: record('quadraticCurveTo'),
    bezierCurveTo: record('bezierCurveTo'),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => null,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    shadowBlur: 0,
    shadowColor: 'rgba(0,0,0,0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    globalCompositeOperation: 'source-over',
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
      width: w,
      height: h,
    }),
    putImageData: record('putImageData'),
  };
}

if (typeof HTMLCanvasElement !== 'undefined') {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: function getContext(this: HTMLCanvasElement, contextId: string) {
      if (contextId === '2d') {
        let existing = contextStore.get(this);
        if (!existing) {
          existing = createMock2DContext(this);
          contextStore.set(this, existing);
        }
        return existing as unknown as CanvasRenderingContext2D;
      }
      // Return null for webgl/webgl2 in jsdom so ThreeViewport triggers its clean fallback
      return null;
    },
  });

  Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
    configurable: true,
    writable: true,
    value: function toDataURL(type = 'image/png') {
      if (type === 'image/jpeg') {
        return 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
      }
      return DETERMINISTIC_PNG_DATA_URL;
    },
  });
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverPolyfill {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverPolyfill as unknown as typeof ResizeObserver;
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

if (typeof URL !== 'undefined') {
  if (typeof URL.createObjectURL !== 'function') {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:mock-object-url'),
    });
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  }
}

if (typeof window !== 'undefined' && typeof window.Image !== 'undefined') {
  const OriginalImage = window.Image;
  const MockImage = function (width?: number, height?: number) {
    const img = new OriginalImage(width, height);
    let currentSrc = '';
    let isLoaded = false;

    Object.defineProperties(img, {
      src: {
        configurable: true,
        get: () => currentSrc,
        set: (value: string) => {
          currentSrc = String(value);
          if (currentSrc.startsWith('data:image/')) {
            isLoaded = true;
            queueMicrotask(() => {
              img.dispatchEvent(new Event('load'));
            });
          } else {
            img.setAttribute('src', currentSrc);
          }
        },
      },
      complete: {
        configurable: true,
        get: () => isLoaded,
      },
      naturalWidth: {
        configurable: true,
        get: () => (isLoaded ? (width ?? 600) : 0),
      },
      naturalHeight: {
        configurable: true,
        get: () => (isLoaded ? (height ?? 240) : 0),
      },
    });

    return img;
  } as unknown as typeof Image;

  globalThis.Image = MockImage;
  window.Image = MockImage;
}
