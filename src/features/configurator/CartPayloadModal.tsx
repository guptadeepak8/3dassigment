import { useEffect, useState } from 'react';
import type { ProductSchema } from '../../core/schema/types';
import type { ShopifyAddToCartPayload } from '../../services/contracts';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';

export interface CartPayloadModalProps {
  open: boolean;
  schema: ProductSchema;
  payload: ShopifyAddToCartPayload | null;
  cartItemKey: string | null;
  onClose: () => void;
  onDownloadPdf: () => void;
  isExportingPdf?: boolean;
}

export function CartPayloadModal({
  open,
  schema,
  payload,
  cartItemKey,
  onClose,
  onDownloadPdf,
  isExportingPdf = false,
}: CartPayloadModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !payload) return null;

  const item = payload.items[0];
  const props = item?.properties;
  const formattedJson = JSON.stringify(payload, null, 2);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard?.writeText(formattedJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <div>
              <Badge variant="success" icon="check">
                Ready for Checkout
              </Badge>
            </div>
            <h2 id="cart-modal-title" className="text-lg font-bold text-slate-900">
              {schema.name} Added to Cart
            </h2>
          </div>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            onClick={onClose}
            aria-label="Close confirmation dialog"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="studio-scroll flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <p className="text-sm text-slate-600">
            Your custom artwork configuration, pricing quote, and production
            proof details have been packaged for order fulfillment.
          </p>

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">SKU</dt>
              <dd className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                {props?._sku}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">Quantity</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                {item?.quantity}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">Unit Price</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                ${props?._calculated_unit_price}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">Order Total</dt>
              <dd className="font-bold text-blue-700 tabular-nums">
                <strong>${props?._calculated_total_price} USD</strong>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">Production Time</dt>
              <dd className="font-medium text-slate-900">
                {props?._production_days} business day
                {props?._production_days === '1' ? '' : 's'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
              <dt className="text-slate-500">Customized Sections</dt>
              <dd className="text-right font-medium text-slate-900">
                {props?._customized_sections}
              </dd>
            </div>
            {cartItemKey ? (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm">
                <dt className="text-slate-500">Cart Reference</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {cartItemKey}
                </dd>
              </div>
            ) : null}
          </dl>

          <details className="rounded-xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Icon name="chevron-down" size={15} />
              <span>View integration details (JSON)</span>
            </summary>
            <div className="flex flex-col gap-2 border-t border-slate-100 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Shopify `/cart/add.js` payload attached to order line item
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copied ? 'check' : 'copy'}
                  onClick={() => void handleCopyJson()}
                >
                  {copied ? 'Copied JSON' : 'Copy JSON'}
                </Button>
              </div>
              <pre className="studio-scroll max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                <code>{formattedJson}</code>
              </pre>
            </div>
          </details>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <Button
            variant="secondary"
            icon="download"
            loading={isExportingPdf}
            onClick={onDownloadPdf}
          >
            Download PDF Spec
          </Button>
          <Button variant="primary" onClick={onClose}>
            Continue Customizing
          </Button>
        </div>
      </div>
    </div>
  );
}
