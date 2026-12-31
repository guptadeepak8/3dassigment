export interface SampleArtworkItem {
  id: string;
  label: string;
  description: string;
  fileName: string;
  url: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultScale: number;
  recommendedFor: 'roof' | 'valance' | 'wall';
}

export interface DecodedArtworkResult {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  fileName: string;
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

export const SAMPLE_ARTWORKS: SampleArtworkItem[] = [
  {
    id: 'acme-outdoor-logo',
    label: 'Acme Outdoor Logo',
    description: 'Clean horizontal lockup for roofs, walls, and table fronts',
    fileName: 'acme-outdoor-logo.svg',
    url: '/samples/acme-outdoor-logo.svg',
    defaultWidth: 600,
    defaultHeight: 240,
    defaultScale: 0.55,
    recommendedFor: 'roof',
  },
  {
    id: 'summit-badge',
    label: 'Summit Expedition Crest',
    description: 'Bold circular emblem ideal for canopy peaks and side walls',
    fileName: 'summit-badge.svg',
    url: '/samples/summit-badge.svg',
    defaultWidth: 400,
    defaultHeight: 400,
    defaultScale: 0.45,
    recommendedFor: 'wall',
  },
  {
    id: 'trail-stripe',
    label: 'Basecamp Valance Banner',
    description: 'Wide high-contrast banner built for tent valances',
    fileName: 'trail-stripe.svg',
    url: '/samples/trail-stripe.svg',
    defaultWidth: 800,
    defaultHeight: 160,
    defaultScale: 0.72,
    recommendedFor: 'valance',
  },
];

export function validateImageUploadFile(file: File): { ok: true } | { ok: false; error: string } {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const hasSupportedExt = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext);
  const hasSupportedMime = SUPPORTED_IMAGE_MIME_TYPES.has(file.type);

  if (!hasSupportedMime && !hasSupportedExt) {
    return {
      ok: false,
      error: `Unsupported file type (${file.type || ext || 'unknown'}). Please upload a PNG, JPG, WebP, or SVG file.`,
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `File is too large (${sizeMb} MB). Please choose an artwork file under 10 MB.`,
    };
  }

  return { ok: true };
}

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function parseSvgDimensions(svgText: string, fallbackWidth = 512, fallbackHeight = 512): { width: number; height: number } {
  const widthMatch = svgText.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)(?:px)?["']/i);
  const heightMatch = svgText.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)(?:px)?["']/i);
  if (widthMatch && heightMatch) {
    const w = Math.max(1, Math.round(Number(widthMatch[1])));
    const h = Math.max(1, Math.round(Number(heightMatch[1])));
    return { width: w, height: h };
  }

  const viewBoxMatch = svgText.match(/\bviewBox\s*=\s*["'][\d.\s-]+?([\d.]+)\s+([\d.]+)["']/i);
  if (viewBoxMatch) {
    const w = Math.max(1, Math.round(Number(viewBoxMatch[1])));
    const h = Math.max(1, Math.round(Number(viewBoxMatch[2])));
    return { width: w, height: h };
  }

  return { width: fallbackWidth, height: fallbackHeight };
}

export function svgTextToDataUrl(svgText: string): string {
  return `data:image/svg+xml;base64,${utf8ToBase64(svgText)}`;
}

export async function loadSampleArtworkAsDataUrl(sample: SampleArtworkItem): Promise<DecodedArtworkResult> {
  const response = await fetch(sample.url);
  if (!response.ok) {
    throw new Error(`Could not load sample artwork "${sample.label}" (HTTP ${response.status}).`);
  }

  const svgText = await response.text();
  const dims = parseSvgDimensions(svgText, sample.defaultWidth, sample.defaultHeight);
  return {
    dataUrl: svgTextToDataUrl(svgText),
    naturalWidth: dims.width,
    naturalHeight: dims.height,
    fileName: sample.fileName,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file as data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the uploaded file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded image file.'));
    img.src = src;
  });
}

export async function downscaleImageFile(
  file: File,
  maxEdge = 1024
): Promise<DecodedArtworkResult> {
  const validation = validateImageUploadFile(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  if (isSvg) {
    const svgText = await file.text();
    const dims = parseSvgDimensions(svgText);
    return {
      dataUrl: svgTextToDataUrl(svgText),
      naturalWidth: dims.width,
      naturalHeight: dims.height,
      fileName: file.name,
    };
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  if (typeof document === 'undefined') {
    return {
      dataUrl: rawDataUrl,
      naturalWidth: maxEdge,
      naturalHeight: maxEdge,
      fileName: file.name,
    };
  }

  const img = await loadImageElement(rawDataUrl);
  const srcWidth = Math.max(1, img.naturalWidth || img.width || maxEdge);
  const srcHeight = Math.max(1, img.naturalHeight || img.height || maxEdge);
  const longest = Math.max(srcWidth, srcHeight);

  if (longest <= maxEdge) {
    return {
      dataUrl: rawDataUrl,
      naturalWidth: srcWidth,
      naturalHeight: srcHeight,
      fileName: file.name,
    };
  }

  const ratio = maxEdge / longest;
  const targetWidth = Math.max(1, Math.round(srcWidth * ratio));
  const targetHeight = Math.max(1, Math.round(srcHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: rawDataUrl,
      naturalWidth: srcWidth,
      naturalHeight: srcHeight,
      fileName: file.name,
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const scaledDataUrl =
    outputMime === 'image/jpeg'
      ? canvas.toDataURL('image/jpeg', 0.88)
      : canvas.toDataURL('image/png');

  return {
    dataUrl: scaledDataUrl,
    naturalWidth: targetWidth,
    naturalHeight: targetHeight,
    fileName: file.name,
  };
}
