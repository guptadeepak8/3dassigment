import type { ProductSchema } from '../../core/schema/types';
import { getActiveSections } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import type { PriceLineItem, PricingQuote, PricingService } from '../contracts';

export interface MockPricingServiceOptions {
  delayMs?: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Quote calculation aborted', 'AbortError'));
    }
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Quote calculation aborted', 'AbortError'));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Quote calculation aborted', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockPricingService implements PricingService {
  private readonly delayMs: number;

  constructor(options: MockPricingServiceOptions = {}) {
    if (options.delayMs !== undefined) {
      this.delayMs = options.delayMs;
    } else {
      const isTestMode =
        typeof import.meta !== 'undefined' &&
        (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test';
      this.delayMs = isTestMode ? 0 : 45;
    }
  }

  async calculateQuote(
    schema: ProductSchema,
    state: ConfiguratorState,
    signal?: AbortSignal
  ): Promise<PricingQuote> {
    await sleepWithAbort(this.delayMs, signal);

    const quantity = Number.isFinite(state.quantity)
      ? Math.min(999, Math.max(1, Math.round(state.quantity)))
      : 1;
    const lineItems: PriceLineItem[] = [];

    lineItems.push({
      code: schema.baseSku,
      label: schema.name,
      category: 'base',
      unitAmount: schema.basePrice,
      quantity,
      totalAmount: roundCurrency(schema.basePrice * quantity),
    });

    for (const group of schema.variantGroups) {
      const selected = state.selectedVariants[group.id] ?? group.defaultValue;
      const selectedIds = Array.from(
        new Set(Array.isArray(selected) ? selected : [selected])
      );

      for (const optionId of selectedIds) {
        const option = group.options.find((opt) => opt.id === optionId);
        if (!option || option.priceDelta === 0) continue;

        const category: PriceLineItem['category'] =
          group.id === 'turnaround'
            ? 'turnaround'
            : group.selectionType === 'multi'
              ? 'addon'
              : 'variant';

        lineItems.push({
          code: `${group.id.toUpperCase()}-${option.skuSuffix}`,
          label: `${group.label}: ${option.label}`,
          category,
          unitAmount: option.priceDelta,
          quantity,
          totalAmount: roundCurrency(option.priceDelta * quantity),
        });
      }
    }

    const activeSections = getActiveSections(schema, state);
    let customizedSectionCount = 0;

    for (const section of activeSections) {
      const sectionState = state.sections[section.id];
      if (!sectionState) continue;

      const hasNonDefaultBg =
        sectionState.backgroundColor.toUpperCase() !== section.defaultBackground.toUpperCase();
      const hasGraphics =
        sectionState.textLayers.length > 0 || sectionState.imageLayers.length > 0;

      if (hasNonDefaultBg || hasGraphics) {
        customizedSectionCount += 1;
      }

      const rule = section.pricingRule;
      if (!rule) continue;

      const isBgExempt =
        rule.feeExemptValues?.some(
          (val) => val.toUpperCase() === sectionState.backgroundColor.toUpperCase()
        ) ?? false;

      if (hasNonDefaultBg && rule.fullBleedColorFee > 0 && !isBgExempt) {
        lineItems.push({
          code: `COLOR-${section.id.toUpperCase()}`,
          label: `${section.label} â€” Full-Bleed Color (${sectionState.backgroundColor})`,
          category: 'customization',
          unitAmount: rule.fullBleedColorFee,
          quantity,
          totalAmount: roundCurrency(rule.fullBleedColorFee * quantity),
        });
      }

      if (hasGraphics && rule.customGraphicFee > 0) {
        const layerCount = sectionState.textLayers.length + sectionState.imageLayers.length;
        lineItems.push({
          code: `ART-${section.id.toUpperCase()}`,
          label: `${section.label} â€” Custom Artwork (${layerCount} layer${layerCount > 1 ? 's' : ''})`,
          category: 'customization',
          unitAmount: rule.customGraphicFee,
          quantity,
          totalAmount: roundCurrency(rule.customGraphicFee * quantity),
        });
      }
    }

    const unitPrice = Math.max(
      0,
      roundCurrency(lineItems.reduce((sum, item) => sum + item.unitAmount, 0))
    );
    const subtotal = roundCurrency(unitPrice * quantity);

    const sortedTiers = [...schema.quantityTiers].sort((a, b) => b.minQty - a.minQty);
    const matchedTier = sortedTiers.find((tier) => quantity >= tier.minQty);
    const discountRate = matchedTier?.discountRate ?? 0;
    const discountAmount = roundCurrency(subtotal * discountRate);

    if (discountAmount > 0 && matchedTier) {
      lineItems.push({
        code: `DISC-QTY-${matchedTier.minQty}`,
        label: `Volume Discount (${matchedTier.label})`,
        category: 'discount',
        unitAmount: -roundCurrency(discountAmount / quantity),
        quantity,
        totalAmount: -discountAmount,
      });
    }

    const totalPrice = Math.max(0, roundCurrency(subtotal - discountAmount));
    const turnaroundVal = state.selectedVariants.turnaround;
    const estimatedProductionDays = turnaroundVal === 'rush' ? 1 : 2;
    const quoteSuffix = Math.random().toString(36).slice(2, 7).toUpperCase();

    return {
      quoteId: `Q-${Date.now().toString(36).toUpperCase()}-${quoteSuffix}`,
      currency: schema.currency,
      unitPrice,
      quantity,
      subtotal,
      discountAmount,
      totalPrice,
      estimatedProductionDays,
      customizedSectionCount,
      lineItems,
      calculatedAt: new Date().toISOString(),
    };
  }
}
