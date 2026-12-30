import { describe, expect, it } from 'vitest';
import { getProductSchemaById } from '../core/schema/registry';
import { createInitialState } from '../core/state/serialization';
import {
  buildProductionPdfFilename,
  generateProductionPdf,
  renderAllSectionThumbnails,
  resolveShopifyOrderMeta,
} from '../features/export/pdfGenerator';
import { MockPricingService } from '../services/mock/mockPricingService';
import { DETERMINISTIC_PNG_DATA_URL } from './setup';

describe('PDF production summary export', () => {
  it('builds deterministic PDF filenames and resolves Shopify SKU and variant metadata', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(schema);
    state.selectedVariants.packageType = 'canopy-only';
    state.selectedVariants.frameFinish = 'black';
    state.selectedVariants.turnaround = 'rush';

    const pricing = new MockPricingService({ delayMs: 0 });
    const quote = await pricing.calculateQuote(schema, state);

    const filename = buildProductionPdfFilename(schema, quote);
    expect(filename).toBe(`MVP-CANOPY-10X10-${quote.quoteId}-spec.pdf`);

    const meta = resolveShopifyOrderMeta(schema, state);
    expect(meta.shopifyVariantId).toBe('44901234560002');
    expect(meta.sku).toContain('MVP-CANOPY-10X10-TOP-BLK');
    expect(meta.sku).toContain('RSH');
    expect(meta.variantSummary.length).toBeGreaterThanOrEqual(3);
  });

  it('generates a valid PDF Blob with 3D snapshots and custom section artwork', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(schema);
    state.customerNote = 'Deliver before Friday expo setup';
    state.selectedVariants.backWall = 'full-single';
    state.sections['front-roof'].backgroundColor = '#1D4ED8';
    state.sections['front-roof'].textLayers.push({
      id: 'txt-pdf-1',
      text: 'SUMMIT EXPO',
      fontFamily: 'Inter, Arial, sans-serif',
      fontSizePx: 68,
      color: '#FFFFFF',
      uppercase: true,
      x: 0.5,
      y: 0.65,
      rotationDeg: 0,
    });
    state.sections['front-roof'].imageLayers.push({
      id: 'img-pdf-1',
      fileName: 'acme-outdoor-logo.svg',
      dataUrl: DETERMINISTIC_PNG_DATA_URL,
      naturalWidth: 600,
      naturalHeight: 240,
      x: 0.5,
      y: 0.45,
      scale: 0.55,
      rotationDeg: 0,
      opacity: 1,
    });

    const pricing = new MockPricingService({ delayMs: 0 });
    const quote = await pricing.calculateQuote(schema, state);
    const sectionThumbnails = await renderAllSectionThumbnails(schema, state);

    const result = await generateProductionPdf({
      schema,
      state,
      quote,
      snapshots3D: [
        { label: 'Front 3/4 View', dataUrl: DETERMINISTIC_PNG_DATA_URL },
        { label: 'Back 3/4 View', dataUrl: DETERMINISTIC_PNG_DATA_URL },
      ],
      sectionThumbnails,
      autoDownload: false,
    });

    expect(result.filename).toBe(buildProductionPdfFilename(schema, quote));
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.blob.type).toBe('application/pdf');
    expect(result.blob.size).toBeGreaterThan(1000);
  });

  it('falls back cleanly when 3D snapshots are empty (WebGL unavailable)', async () => {
    const schema = getProductSchemaById('table-throw-6ft');
    const state = createInitialState(schema);
    state.sections['front-panel'].textLayers.push({
      id: 'txt-table-1',
      text: 'ACME BOOTH',
      fontFamily: 'Inter, Arial, sans-serif',
      fontSizePx: 52,
      color: '#FFFFFF',
      uppercase: true,
      x: 0.5,
      y: 0.5,
      rotationDeg: 0,
    });

    const pricing = new MockPricingService({ delayMs: 0 });
    const quote = await pricing.calculateQuote(schema, state);
    const sectionThumbnails = await renderAllSectionThumbnails(schema, state);

    const result = await generateProductionPdf({
      schema,
      state,
      quote,
      snapshots3D: [],
      sectionThumbnails,
      autoDownload: false,
    });

    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.blob.type).toBe('application/pdf');
    expect(result.blob.size).toBeGreaterThan(1000);
  });

  it('paginates very long customer notes (>2500 characters) cleanly into a valid multi-page PDF Blob', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const state = createInitialState(schema);
    state.customerNote = Array.from(
      { length: 65 },
      (_, idx) => `Requirement #${idx + 1}: Match Pantone PMS 286C across roof, valance, and wall panels with crisp edge alignment.`
    ).join(' ');
    expect(state.customerNote.length).toBeGreaterThan(2500);

    const pricing = new MockPricingService({ delayMs: 0 });
    const quote = await pricing.calculateQuote(schema, state);
    const sectionThumbnails = await renderAllSectionThumbnails(schema, state);

    const result = await generateProductionPdf({
      schema,
      state,
      quote,
      snapshots3D: [],
      sectionThumbnails,
      autoDownload: false,
    });

    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.blob.type).toBe('application/pdf');
    expect(result.blob.size).toBeGreaterThan(2000);
  });
});
