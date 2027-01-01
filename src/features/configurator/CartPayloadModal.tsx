import { useEffect, useMemo, useState } from 'react';
import type { ProductSchema } from '../../core/schema/types';
import type { ConfiguratorState } from '../../core/state/types';
import type {
  PricingQuote,
  ShopifyAddToCartPayload,
} from '../../services/contracts';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import type { ThreeViewportSnapshot } from '../preview3d/ThreeViewport';

export interface CartItemRecord {
  id: string;
  schema: ProductSchema;
  state: ConfiguratorState;
  quote: PricingQuote;
  snapshots3D: ThreeViewportSnapshot[];
  payload: ShopifyAddToCartPayload;
  cartItemKey: string | null;
  addedAt: string;
}

export interface CartPayloadModalProps {
  open: boolean;
  items: CartItemRecord[];
  onRemoveItem: (itemId: string) => void;
  onDownloadItemPdf: (entry: CartItemRecord) => Promise<void> | void;
  exportingItemId: string | null;
  onClose: () => void;
}

function summarizeSelectedOptions(
  schema: ProductSchema,
  state: ConfiguratorState
): string[] {
  const specs: string[] = [];
  for (const group of schema.variantGroups) {
    const raw = state.selectedVariants[group.id] ?? group.defaultValue;
    if (group.selectionType === 'single' && typeof raw === 'string') {
      const opt = group.options.find((o) => o.id === raw);
      if (opt && opt.id !== 'none') {
        specs.push(`${group.label}: ${opt.label}`);
      }
    } else if (Array.isArray(raw) && raw.length > 0) {
      const labels = raw
        .map((id) => group.options.find((o) => o.id === id)?.label)
        .filter((l): l is string => Boolean(l));
      if (labels.length > 0) {
        specs.push(`${group.label}: ${labels.join(', ')}`);
      }
    }
  }
  return specs;
}

export function CartPayloadModal({
  open,
  items,
  onRemoveItem,
  onDownloadItemPdf,
  exportingItemId,
  onClose,
}: CartPayloadModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const combinedPayload = useMemo<ShopifyAddToCartPayload | null>(() => {
    if (items.length === 0) return null;
    if (items.length === 1) return items[0].payload;
    const latest = items[items.length - 1].payload;
    return {
      items: items.flatMap((entry) => entry.payload.items),
      note: latest.note,
      customAttributes: latest.customAttributes,
    };
  }, [items]);

  const cartSubtotal = useMemo(
    () => items.reduce((sum, entry) => sum + entry.quote.totalPrice, 0),
    [items]
  );

  if (!open) return null;

  const formattedJson = combinedPayload
    ? JSON.stringify(combinedPayload, null, 2)
    : '';

  const handleCopyJson = async () => {
    if (!formattedJson) return;
    try {
      await navigator.clipboard?.writeText(formattedJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1B1F]/30 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ex-card flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white text-[#1B1B1F]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              {items.length > 0 ? (
                <Badge variant="success" icon="check">
                  Ready for Checkout
                </Badge>
              ) : (
                <Badge variant="neutral">Cart</Badge>
              )}
              <span className="text-xs font-medium text-[#868696] tabular-nums">
                {items.length} product{items.length === 1 ? '' : 's'}
              </span>
            </div>
            <h2
              id="cart-modal-title"
              className="text-base font-bold text-[#1B1B1F]"
            >
              {items.length > 0 ? 'Your Cart' : 'Your Cart is Empty'}
            </h2>
          </div>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#868696] transition hover:bg-[#F3F3F7] hover:text-[#1B1B1F]"
            onClick={onClose}
            aria-label="Close confirmation dialog"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="studio-scroll flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="rounded-xl bg-[#F7F7FA] px-4 py-8 text-center text-xs text-[#5B5B66]">
              Customize a product and click <strong>Add to Cart</strong> to add
              it here.
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-3">
                {items.map((entry, idx) => {
                  const lineItem = entry.payload.items[0];
                  const props = lineItem?.properties;
                  const specs = summarizeSelectedOptions(
                    entry.schema,
                    entry.state
                  );
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-2.5 rounded-xl border border-black/[0.08] bg-[#FAF9F7] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-[#E0DFFF] px-1.5 text-[10px] font-bold text-[#4338CA] tabular-nums">
                              #{idx + 1}
                            </span>
                            <h3 className="truncate text-sm font-bold text-[#1B1B1F]">
                              {entry.schema.name}
                            </h3>
                          </div>
                          <p className="text-[11px] leading-relaxed text-[#5B5B66]">
                            {entry.schema.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <strong className="text-sm font-bold text-[#4338CA] tabular-nums">
                            ${props?._calculated_total_price} USD
                          </strong>
                          <button
                            type="button"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#868696] transition hover:bg-red-50 hover:text-red-600"
                            aria-label={`Remove ${entry.schema.name} from cart`}
                            onClick={() => onRemoveItem(entry.id)}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-white px-3 py-2 text-[11px]">
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#868696]">SKU</dt>
                          <dd className="truncate font-mono font-semibold text-[#1B1B1F]">
                            {props?._sku}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#868696]">Qty / Unit</dt>
                          <dd className="font-semibold text-[#1B1B1F] tabular-nums">
                            {lineItem?.quantity} × $
                            {props?._calculated_unit_price}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#868696]">Production</dt>
                          <dd className="font-medium text-[#1B1B1F]">
                            {props?._production_days} business day
                            {props?._production_days === '1' ? '' : 's'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#868696]">Customized</dt>
                          <dd className="truncate font-medium text-[#1B1B1F]">
                            {props?._customized_sections}
                          </dd>
                        </div>
                      </dl>

                      {specs.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {specs.map((spec) => (
                            <span
                              key={spec}
                              className="rounded-md bg-white px-2 py-0.5 text-[10px] text-[#5B5B66] ring-1 ring-black/[0.06]"
                            >
                              {spec}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {entry.state.customerNote.trim() ? (
                        <p className="text-[11px] text-[#5B5B66]">
                          <strong className="text-[#1B1B1F]">Note:</strong>{' '}
                          {entry.state.customerNote}
                        </p>
                      ) : null}

                      <div className="flex items-center justify-between gap-2 border-t border-black/[0.06] pt-2">
                        <span className="truncate font-mono text-[10px] text-[#868696]">
                          {entry.cartItemKey ?? ''}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon="download"
                          loading={exportingItemId === entry.id}
                          onClick={() => void onDownloadItemPdf(entry)}
                        >
                          Download PDF Spec
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <details className="rounded-xl border border-black/[0.08] bg-white">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-[#3A3A44] hover:bg-[#F7F7FA]">
                  <Icon name="chevron-down" size={14} />
                  <span>View integration details (JSON)</span>
                </summary>
                <div className="flex flex-col gap-2 border-t border-black/[0.06] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#868696]">
                      Shopify /cart/add.js payload
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={copied ? 'check' : 'copy'}
                      onClick={() => void handleCopyJson()}
                    >
                      {copied ? 'Copied' : 'Copy JSON'}
                    </Button>
                  </div>
                  <pre className="studio-scroll max-h-52 overflow-auto rounded-lg bg-[#1B1B1F] p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                    <code>{formattedJson}</code>
                  </pre>
                </div>
              </details>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] bg-[#FAF9F7] px-5 py-3">
          {items.length > 0 ? (
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-[#5B5B66]">Cart Total</span>
              <strong className="text-sm font-bold text-[#1B1B1F] tabular-nums">
                ${cartSubtotal.toFixed(2)} USD
              </strong>
            </div>
          ) : (
            <span />
          )}
          <Button variant="primary" onClick={onClose}>
            Continue Customizing
          </Button>
        </div>
      </div>
    </div>
  );
}
