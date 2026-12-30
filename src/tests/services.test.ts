import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProductSchemaById } from '../core/schema/registry';
import { createInitialState } from '../core/state/serialization';
import { MockCrmService } from '../services/mock/mockCrmService';
import { MockPricingService } from '../services/mock/mockPricingService';
import { ShopifyCartAdapter } from '../services/shopify/shopifyCartAdapter';

describe('Decoupled pricing, CRM, and Shopify services', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('calculates base, variant deltas, multi-select accessories, section fees, rush days, and quantity tiers', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const pricing = new MockPricingService({ delayMs: 0 });
    const state = createInitialState(schema);

    // Baseline quote
    const baseQuote = await pricing.calculateQuote(schema, state);
    expect(baseQuote.unitPrice).toBe(649);
    expect(baseQuote.totalPrice).toBe(649);
    expect(baseQuote.estimatedProductionDays).toBe(2);
    expect(baseQuote.customizedSectionCount).toBe(0);

    // Apply variants, accessories, section customizations, rush turnaround, and 2+ tier
    state.selectedVariants.frameFinish = 'black'; // +45
    state.selectedVariants.backWall = 'full-single'; // +185
    state.selectedVariants.accessories = ['carry-bag', 'sandbags']; // +65 + 55 = +120
    state.selectedVariants.turnaround = 'rush'; // +95, 1 day

    state.sections['front-roof'].backgroundColor = '#DC2626'; // +15 fullBleedColorFee
    state.sections['front-roof'].textLayers.push({
      id: 'txt-1',
      text: 'ACME',
      fontFamily: 'Inter, Arial, sans-serif',
      fontSizePx: 68,
      color: '#FFFFFF',
      uppercase: true,
      x: 0.5,
      y: 0.65,
      rotationDeg: 0,
    }); // +25 customGraphicFee

    state.sections['front-valance'].textLayers.push({
      id: 'txt-2',
      text: 'BASECAMP',
      fontFamily: 'Inter, Arial, sans-serif',
      fontSizePx: 52,
      color: '#FFFFFF',
      uppercase: true,
      x: 0.5,
      y: 0.5,
      rotationDeg: 0,
    }); // +15 customGraphicFee

    state.quantity = 2; // 8% volume discount

    const quote2 = await pricing.calculateQuote(schema, state);
    expect(quote2.unitPrice).toBe(1149);
    expect(quote2.subtotal).toBe(2298);
    expect(quote2.discountAmount).toBe(183.84);
    expect(quote2.totalPrice).toBe(2114.16);
    expect(quote2.estimatedProductionDays).toBe(1);
    expect(quote2.customizedSectionCount).toBe(2);
    expect(quote2.lineItems.some((item) => item.category === 'addon')).toBe(true);
    expect(quote2.lineItems.some((item) => item.category === 'discount')).toBe(true);

    // 5+ tier -> 15% volume discount
    state.quantity = 5;
    const quote5 = await pricing.calculateQuote(schema, state);
    expect(quote5.subtotal).toBe(5745);
    expect(quote5.discountAmount).toBe(861.75);
    expect(quote5.totalPrice).toBe(4883.25);
  });

  it('saves and loads drafts in MockCrmService and falls back to memory on QuotaExceededError or SecurityError', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const pricing = new MockPricingService({ delayMs: 0 });
    const crm = new MockCrmService();

    const state = createInitialState(schema);
    state.sections['front-valance'].backgroundColor = '#DC2626';
    const quote = await pricing.calculateQuote(schema, state);

    const saved = await crm.saveDraft(state, quote);
    expect(saved.draftId).toMatch(/^DRF-/);
    const loaded = await crm.loadDraft(saved.draftId);
    expect(loaded?.state.sections['front-valance'].backgroundColor).toBe('#DC2626');

    // Simulate QuotaExceededError on localStorage.setItem
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw quotaError;
      });

    state.customerNote = 'Saved in memory fallback';
    const fallbackCrm = new MockCrmService();
    const memSaved = await fallbackCrm.saveDraft(state, quote);
    const memLoaded = await fallbackCrm.loadDraft(memSaved.draftId);
    expect(memLoaded?.state.customerNote).toBe('Saved in memory fallback');
    setItemSpy.mockRestore();

    // Simulate SecurityError on localStorage.getItem & setItem (sandboxed iframe)
    const secError = new DOMException('Access denied', 'SecurityError');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw secError;
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw secError;
    });

    const sandboxCrm = new MockCrmService();
    const sandboxSaved = await sandboxCrm.saveDraft(state, quote);
    const drafts = await sandboxCrm.listDrafts();
    expect(drafts.map((d) => d.draftId)).toContain(sandboxSaved.draftId);
  });

  it('builds structured Shopify add-to-cart payload and resolves submitAddToCart cleanly', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const pricing = new MockPricingService({ delayMs: 0 });
    const adapter = new ShopifyCartAdapter();

    const state = createInitialState(schema);
    state.quantity = 2;
    state.selectedVariants.packageType = 'canopy-only';
    state.selectedVariants.turnaround = 'rush';
    state.customerNote = 'Rush for trade show';
    state.sections['front-roof'].imageLayers.push({
      id: 'img-1',
      fileName: 'acme-outdoor-logo.svg',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      naturalWidth: 600,
      naturalHeight: 240,
      x: 0.5,
      y: 0.6,
      scale: 0.55,
      rotationDeg: 0,
      opacity: 1,
    });

    const quote = await pricing.calculateQuote(schema, state);
    const pdfFilename = `MVP-CANOPY-10X10-${quote.quoteId}-spec.pdf`;
    const payload = adapter.buildAddToCartPayload(schema, state, quote, pdfFilename);

    expect(payload.items).toHaveLength(1);
    const item = payload.items[0];
    expect(item.id).toBe('44901234560002');
    expect(item.quantity).toBe(2);
    expect(item.properties._quote_id).toBe(quote.quoteId);
    expect(item.properties._sku).toContain('MVP-CANOPY-10X10-TOP');
    expect(item.properties._calculated_total_price).toBe(quote.totalPrice.toFixed(2));
    expect(item.properties._production_pdf_filename).toBe(pdfFilename);
    expect(item.properties._config_json).toContain('[omitted-for-compact-payload]');
    expect(item.properties._config_json).not.toContain('PHN2Zz48L3N2Zz4=');

    expect(payload.note).toBe('Rush for trade show');
    expect(payload.customAttributes).toEqual(
      expect.arrayContaining([
        { key: 'configurator_schema', value: 'canopy-tent-10x10' },
        { key: 'quote_id', value: quote.quoteId },
        { key: 'production_pdf', value: pdfFilename },
      ])
    );

    const submitResult = await adapter.submitAddToCart(payload);
    expect(submitResult.ok).toBe(true);
    expect(submitResult.cartItemKey).toContain('44901234560002:');
    expect(submitResult.payload).toBe(payload);
  });

  it('deduplicates duplicate multi-select accessories in pricing line items and Shopify SKU', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const pricing = new MockPricingService({ delayMs: 0 });
    const adapter = new ShopifyCartAdapter();

    const state = createInitialState(schema);
    state.selectedVariants.accessories = ['carry-bag', 'carry-bag', 'sandbags', 'carry-bag'];

    const quote = await pricing.calculateQuote(schema, state);
    // 649 + 65 (carry-bag once) + 55 (sandbags once) = 769
    expect(quote.unitPrice).toBe(769);
    expect(quote.totalPrice).toBe(769);

    const codes = quote.lineItems.map((item) => item.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.filter((c) => c === 'ACCESSORIES-BAG')).toHaveLength(1);

    const payload = adapter.buildAddToCartPayload(schema, state, quote, 'spec.pdf');
    const skuParts = payload.items[0].properties._sku.split('-');
    expect(skuParts.filter((part) => part === 'BAG')).toHaveLength(1);
    expect(skuParts.filter((part) => part === 'SND')).toHaveLength(1);
  });

  it('safely normalizes Infinity and oversized quantities in pricing and Shopify payloads', async () => {
    const schema = getProductSchemaById('canopy-tent-10x10');
    const pricing = new MockPricingService({ delayMs: 0 });
    const adapter = new ShopifyCartAdapter();

    const infState = createInitialState(schema);
    infState.quantity = Number.POSITIVE_INFINITY;
    const infQuote = await pricing.calculateQuote(schema, infState);
    expect(infQuote.quantity).toBe(1);
    expect(Number.isFinite(infQuote.totalPrice)).toBe(true);
    expect(infQuote.totalPrice).toBe(649);

    const infPayload = adapter.buildAddToCartPayload(
      schema,
      infState,
      { ...infQuote, quantity: Number.POSITIVE_INFINITY },
      'spec.pdf'
    );
    expect(infPayload.items[0].quantity).toBe(1);

    const largeState = createInitialState(schema);
    largeState.quantity = 5000;
    const largeQuote = await pricing.calculateQuote(schema, largeState);
    expect(largeQuote.quantity).toBe(999);
    expect(Number.isFinite(largeQuote.totalPrice)).toBe(true);

    const largePayload = adapter.buildAddToCartPayload(
      schema,
      largeState,
      { ...largeQuote, quantity: 5000 },
      'spec.pdf'
    );
    expect(largePayload.items[0].quantity).toBe(999);
  });
});
