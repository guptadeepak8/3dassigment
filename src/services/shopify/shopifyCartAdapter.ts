import type { ProductSchema } from '../../core/schema/types';
import { getActiveSections, serializeConfiguratorState } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import type {
  CommerceCartAdapter,
  PricingQuote,
  ShopifyAddToCartPayload,
} from '../contracts';

export class ShopifyCartAdapter implements CommerceCartAdapter {
  buildAddToCartPayload(
    schema: ProductSchema,
    state: ConfiguratorState,
    quote: PricingQuote,
    pdfFilename: string
  ): ShopifyAddToCartPayload {
    let resolvedVariantId = schema.defaultShopifyVariantId;
    const skuParts: string[] = [schema.baseSku];
    const variantSummaryParts: string[] = [];

    for (const group of schema.variantGroups) {
      const selected = state.selectedVariants[group.id] ?? group.defaultValue;
      const selectedIds = Array.from(
        new Set(Array.isArray(selected) ? selected : [selected])
      );

      for (const optionId of selectedIds) {
        const option = group.options.find((opt) => opt.id === optionId);
        if (!option) continue;

        if (option.shopifyVariantId && resolvedVariantId === schema.defaultShopifyVariantId) {
          resolvedVariantId = option.shopifyVariantId;
        }
        if (option.skuSuffix) {
          skuParts.push(option.skuSuffix);
        }
        if (option.id !== 'none') {
          variantSummaryParts.push(`${group.label}: ${option.label}`);
        }
      }
    }

    const activeSections = getActiveSections(schema, state);
    const customizedLabels = activeSections
      .filter((section) => {
        const secState = state.sections[section.id];
        if (!secState) return false;
        return (
          secState.backgroundColor.toUpperCase() !== section.defaultBackground.toUpperCase() ||
          secState.textLayers.length > 0 ||
          secState.imageLayers.length > 0
        );
      })
      .map((s) => s.label);

    const compactConfigJson = serializeConfiguratorState(state, {
      omitImageDataUrls: true,
    });

    const sku = skuParts.join('-');
    const variantSummary = variantSummaryParts.join(' | ');
    const customizedSummary =
      customizedLabels.length > 0 ? customizedLabels.join(', ') : 'Standard Colors Only';

    const rawQty = Number.isFinite(quote.quantity) ? quote.quantity : state.quantity;
    const normalizedQuantity = Number.isFinite(rawQty)
      ? Math.min(999, Math.max(1, Math.round(rawQty)))
      : 1;

    return {
      items: [
        {
          id: resolvedVariantId,
          quantity: normalizedQuantity,
          properties: {
            _quote_id: quote.quoteId,
            _product_id: schema.id,
            _sku: sku,
            _calculated_unit_price: quote.unitPrice.toFixed(2),
            _calculated_total_price: quote.totalPrice.toFixed(2),
            _production_days: String(quote.estimatedProductionDays),
            _customized_sections: customizedSummary,
            _variant_summary: variantSummary,
            _production_pdf_filename: pdfFilename,
            _config_json: compactConfigJson,
          },
        },
      ],
      note: state.customerNote.trim(),
      customAttributes: [
        { key: 'configurator_schema', value: schema.id },
        { key: 'quote_id', value: quote.quoteId },
        { key: 'production_pdf', value: pdfFilename },
      ],
    };
  }

  async submitAddToCart(
    payload: ShopifyAddToCartPayload
  ): Promise<{ ok: true; cartItemKey: string; payload: ShopifyAddToCartPayload }> {
    const primaryItem = payload.items[0];
    const cartItemKey = `${primaryItem?.id ?? 'item'}:${Date.now().toString(36)}`;
    return {
      ok: true,
      cartItemKey,
      payload,
    };
  }
}
