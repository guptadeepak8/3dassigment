import type { ProductSchema } from '../../core/schema/types';
import { getActiveSections } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import type { PricingQuote } from '../../services/contracts';
import { loadCachedImage } from '../compositor/renderSection2D';
import { renderSingleSectionCanvas } from '../compositor/uvAtlasCompositor';

export interface Snapshot3DInput {
  label: string;
  dataUrl: string;
}

export interface GenerateProductionPdfOptions {
  schema: ProductSchema;
  state: ConfiguratorState;
  quote: PricingQuote;
  snapshots3D: Snapshot3DInput[];
  sectionThumbnails: Record<string, string>;
  filename?: string;
  autoDownload?: boolean;
}

export interface GenerateProductionPdfResult {
  blob: Blob;
  filename: string;
  download: () => void;
}

export function buildProductionPdfFilename(
  schema: ProductSchema,
  quote: PricingQuote
): string {
  const safeSku = schema.baseSku.replace(/[^a-zA-Z0-9_-]/g, '-');
  const safeQuote = quote.quoteId.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `${safeSku}-${safeQuote}-spec.pdf`;
}

export function resolveShopifyOrderMeta(
  schema: ProductSchema,
  state: ConfiguratorState
): {
  sku: string;
  shopifyVariantId: string;
  variantSummary: string[];
} {
  let shopifyVariantId = schema.defaultShopifyVariantId;
  const skuParts = [schema.baseSku];
  const variantSummary: string[] = [];

  for (const group of schema.variantGroups) {
    const selected = state.selectedVariants[group.id] ?? group.defaultValue;
    const selectedIds = Array.isArray(selected) ? selected : [selected];

    for (const optionId of selectedIds) {
      const option = group.options.find((opt) => opt.id === optionId);
      if (!option) continue;
      if (
        option.shopifyVariantId &&
        shopifyVariantId === schema.defaultShopifyVariantId
      ) {
        shopifyVariantId = option.shopifyVariantId;
      }
      if (option.skuSuffix) {
        skuParts.push(option.skuSuffix);
      }
      if (option.id !== 'none') {
        variantSummary.push(`${group.label}: ${option.label}`);
      }
    }
  }

  return {
    sku: skuParts.join('-'),
    shopifyVariantId,
    variantSummary,
  };
}

export async function renderAllSectionThumbnails(
  schema: ProductSchema,
  state: ConfiguratorState
): Promise<Record<string, string>> {
  if (typeof document === 'undefined') {
    return {};
  }

  const imageCache = new Map<string, HTMLImageElement>();
  const urls = new Set<string>();
  const activeSections = getActiveSections(schema, state);

  for (const section of activeSections) {
    const secState = state.sections[section.id];
    if (!secState) continue;
    for (const layer of secState.imageLayers) {
      if (layer.dataUrl) {
        urls.add(layer.dataUrl);
      }
    }
  }

  if (urls.size > 0) {
    await Promise.all(
      Array.from(urls).map((url) => loadCachedImage(url, imageCache))
    );
  }

  const thumbnails: Record<string, string> = {};
  for (const section of activeSections) {
    const canvas = renderSingleSectionCanvas(schema, state, section, {
      imageCache,
      showTriangleGuide: false,
      selectedLayerId: null,
    });
    try {
      thumbnails[section.id] = canvas.toDataURL('image/png');
    } catch {
    }
  }

  return thumbnails;
}

function formatUsd(amount: number): string {
  const abs = Math.abs(amount).toFixed(2);
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  if (typeof URL.createObjectURL !== 'function') return;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL?.(objectUrl);
  }, 1500);
}

export async function generateProductionPdf(
  options: GenerateProductionPdfOptions
): Promise<GenerateProductionPdfResult> {
  const {
    schema,
    state,
    quote,
    snapshots3D,
    sectionThumbnails,
    filename: customFilename,
    autoDownload = true,
  } = options;

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const orderMeta = resolveShopifyOrderMeta(schema, state);
  const activeSections = getActiveSections(schema, state);
  const resolvedFilename =
    customFilename ?? buildProductionPdfFilename(schema, quote);

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${schema.name} â€” Production Summary`, margin + 5, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `SKU: ${orderMeta.sku}  |  Shopify Variant: ${orderMeta.shopifyVariantId}`,
    margin + 5,
    y + 15.5
  );
  doc.text(
    `Quote ID: ${quote.quoteId}  |  Turnaround: ${quote.estimatedProductionDays} Business Day${
      quote.estimatedProductionDays === 1 ? '' : 's'
    }  |  Qty: ${quote.quantity}`,
    margin + 5,
    y + 20.5
  );
  y += 29;

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date(quote.calculatedAt).toLocaleString()}   |   Product Schema: ${schema.id}`,
    margin,
    y
  );
  y += 5;

  if (state.customerNote.trim()) {
    const noteLines = doc.splitTextToSize(
      `Customer Note: ${state.customerNote.trim()}`,
      contentWidth - 6
    ) as string[];
    const lineHeight = 4.5;
    let lineOffset = 0;

    while (lineOffset < noteLines.length) {
      ensureSpace(16);
      const availableHeight = pageHeight - margin - y - 6;
      const maxLinesHere = Math.max(1, Math.floor(availableHeight / lineHeight));
      const chunk = noteLines.slice(lineOffset, lineOffset + maxLinesHere);
      const boxHeight = Math.max(8, chunk.length * lineHeight + 4);

      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentWidth, boxHeight, 'F');
      doc.setTextColor(15, 23, 42);
      doc.text(chunk, margin + 3, y + 5);

      y += boxHeight + 4;
      lineOffset += chunk.length;

      if (lineOffset < noteLines.length) {
        doc.addPage();
        y = margin;
      }
    }
  } else {
    y += 2;
  }

  ensureSpace(58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('3D Visual Previews', margin, y);
  y += 4;

  if (snapshots3D.length > 0) {
    const cards = snapshots3D.slice(0, 2);
    const gap = 6;
    const cardW = cards.length === 1 ? contentWidth : (contentWidth - gap) / 2;
    const cardH = 46;

    cards.forEach((snap, idx) => {
      const cardX = margin + idx * (cardW + gap);
      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(248, 250, 252);
      doc.rect(cardX, y, cardW, cardH + 7, 'FD');

      let imageRendered = false;
      if (snap.dataUrl && snap.dataUrl.startsWith('data:image/')) {
        try {
          doc.addImage(snap.dataUrl, 'PNG', cardX + 2, y + 2, cardW - 4, cardH - 2);
          imageRendered = true;
        } catch {
          imageRendered = false;
        }
      }

      if (!imageRendered) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text('Preview image attached in browser export', cardX + 6, y + 22);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(snap.label, cardX + 3, y + cardH + 4.5);
    });

    y += cardH + 13;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, contentWidth, 14, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      '3D WebGL snapshots unavailable in this environment â€” refer to 2D section print proofs below.',
      margin + 4,
      y + 8.5
    );
    y += 19;
  }

  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Options & Pricing Breakdown', margin, y);
  y += 4;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Item / Option', margin + 3, y + 4.8);
  doc.text('Unit', margin + contentWidth - 46, y + 4.8, { align: 'right' });
  doc.text('Qty', margin + contentWidth - 28, y + 4.8, { align: 'right' });
  doc.text('Total', margin + contentWidth - 3, y + 4.8, { align: 'right' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  for (const item of quote.lineItems) {
    ensureSpace(7);
    doc.setTextColor(15, 23, 42);
    const labelText =
      item.label.length > 68 ? `${item.label.slice(0, 65)}...` : item.label;
    doc.text(labelText, margin + 3, y + 4);
    doc.text(formatUsd(item.unitAmount), margin + contentWidth - 46, y + 4, {
      align: 'right',
    });
    doc.text(String(item.quantity), margin + contentWidth - 28, y + 4, {
      align: 'right',
    });
    doc.text(formatUsd(item.totalAmount), margin + contentWidth - 3, y + 4, {
      align: 'right',
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6, margin + contentWidth, y + 6);
    y += 6.5;
  }

  ensureSpace(14);
  if (quote.discountAmount > 0) {
    doc.setTextColor(22, 101, 52);
    doc.text(
      `Volume Discount Applied: ${formatUsd(-quote.discountAmount)}`,
      margin + contentWidth - 3,
      y + 4,
      { align: 'right' }
    );
    y += 6;
  }

  doc.setFillColor(219, 234, 254);
  doc.rect(margin, y, contentWidth, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 64, 175);
  doc.text('Total Quote Price', margin + 3, y + 6);
  doc.text(
    `${formatUsd(quote.totalPrice)} ${quote.currency}`,
    margin + contentWidth - 3,
    y + 6,
    { align: 'right' }
  );
  y += 15;

  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Per-Section Print Specifications (${activeSections.length} Active Sections)`,
    margin,
    y
  );
  y += 5;

  for (const section of activeSections) {
    const secState = state.sections[section.id] ?? {
      sectionId: section.id,
      backgroundColor: section.defaultBackground,
      textLayers: [],
      imageLayers: [],
    };
    const isCustomColor =
      secState.backgroundColor.toUpperCase() !==
      section.defaultBackground.toUpperCase();
    const layerCount =
      secState.textLayers.length + secState.imageLayers.length;
    const isCustomized = isCustomColor || layerCount > 0;

    const specLines: string[] = [
      `Background Hex: ${secState.backgroundColor.toUpperCase()} (${
        isCustomized ? 'Customized' : 'Default'
      })`,
    ];

    secState.textLayers.forEach((layer, idx) => {
      const displayText = layer.uppercase ? layer.text.toUpperCase() : layer.text;
      specLines.push(
        `Text #${idx + 1}: "${displayText}" | Font: ${layer.fontFamily} | Size: ${layer.fontSizePx}px | Color: ${layer.color.toUpperCase()} | Pos: ${Math.round(
          layer.x * 100
        )}%, ${Math.round(layer.y * 100)}% | Rot: ${Math.round(layer.rotationDeg)}deg`
      );
    });

    secState.imageLayers.forEach((layer, idx) => {
      specLines.push(
        `Image #${idx + 1}: ${layer.fileName} (${layer.naturalWidth}x${layer.naturalHeight}px) | Scale: ${Math.round(
          layer.scale * 100
        )}% | Opacity: ${Math.round(layer.opacity * 100)}% | Pos: ${Math.round(
          layer.x * 100
        )}%, ${Math.round(layer.y * 100)}% | Rot: ${Math.round(layer.rotationDeg)}deg`
      );
    });

    if (layerCount === 0) {
      specLines.push('Artwork Layers: None (solid fabric color only)');
    }

    const wrappedSpecs: string[] = [];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    for (const line of specLines) {
      const split = doc.splitTextToSize(line, contentWidth - 48) as string[];
      wrappedSpecs.push(...split);
    }

    const blockHeight = Math.max(28, 12 + wrappedSpecs.length * 4.2);
    ensureSpace(blockHeight + 4);

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y, contentWidth, blockHeight, 'FD');

    const thumbX = margin + 3;
    const thumbY = y + 3;
    const thumbW = 36;
    const thumbH = Math.min(22, blockHeight - 6);
    const thumbUrl = sectionThumbnails[section.id];

    doc.setDrawColor(226, 232, 240);
    doc.rect(thumbX, thumbY, thumbW, thumbH);
    let thumbDrawn = false;
    if (thumbUrl && thumbUrl.startsWith('data:image/')) {
      try {
        doc.addImage(thumbUrl, 'PNG', thumbX + 0.5, thumbY + 0.5, thumbW - 1, thumbH - 1);
        thumbDrawn = true;
      } catch {
        thumbDrawn = false;
      }
    }
    if (!thumbDrawn) {
      doc.setFillColor(241, 245, 249);
      doc.rect(thumbX + 0.5, thumbY + 0.5, thumbW - 1, thumbH - 1, 'F');
    }

    const textX = margin + 43;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${section.label} (${section.group})`, textX, y + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    wrappedSpecs.forEach((line, idx) => {
      doc.text(line, textX, y + 12 + idx * 4.2);
    });

    y += blockHeight + 3.5;
  }

  const blob = doc.output('blob');
  const download = () => triggerBlobDownload(blob, resolvedFilename);

  if (autoDownload) {
    download();
  }

  return {
    blob,
    filename: resolvedFilename,
    download,
  };
}
