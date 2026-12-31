import type { ProductSchema } from '../core/schema/types';
import type { ConfiguratorState } from '../core/state/types';

export interface PriceLineItem {
  code: string;
  label: string;
  category: 'base' | 'variant' | 'customization' | 'addon' | 'turnaround' | 'discount';
  unitAmount: number;
  quantity: number;
  totalAmount: number;
}

export interface PricingQuote {
  quoteId: string;
  currency: 'USD';
  unitPrice: number;
  quantity: number;
  subtotal: number;
  discountAmount: number;
  totalPrice: number;
  estimatedProductionDays: number;
  customizedSectionCount: number;
  lineItems: PriceLineItem[];
  calculatedAt: string;
}

export interface PricingService {
  calculateQuote(
    schema: ProductSchema,
    state: ConfiguratorState,
    signal?: AbortSignal
  ): Promise<PricingQuote>;
}

export interface DesignDraftRecord {
  draftId: string;
  productId: string;
  state: ConfiguratorState;
  quoteId: string;
  savedAt: string;
}

export interface CrmService {
  saveDraft(state: ConfiguratorState, quote: PricingQuote): Promise<DesignDraftRecord>;
  loadDraft(draftId: string): Promise<DesignDraftRecord | null>;
  listDrafts(): Promise<DesignDraftRecord[]>;
}

export interface ShopifyAddToCartPayload {
  items: Array<{
    id: string;
    quantity: number;
    properties: {
      _quote_id: string;
      _product_id: string;
      _sku: string;
      _calculated_unit_price: string;
      _calculated_total_price: string;
      _production_days: string;
      _customized_sections: string;
      _variant_summary: string;
      _production_pdf_filename: string;
      _config_json: string;
    };
  }>;
  note: string;
  customAttributes: Array<{ key: string; value: string }>;
}

export interface CommerceCartAdapter {
  buildAddToCartPayload(
    schema: ProductSchema,
    state: ConfiguratorState,
    quote: PricingQuote,
    pdfFilename: string
  ): ShopifyAddToCartPayload;
  submitAddToCart(
    payload: ShopifyAddToCartPayload
  ): Promise<{ ok: true; cartItemKey: string; payload: ShopifyAddToCartPayload }>;
}
