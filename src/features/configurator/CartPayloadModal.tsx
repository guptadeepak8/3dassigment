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
      if (event.key === 'Escape') onClose();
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
        className="ex-card flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white text-[#1B1B1F]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <div>
              <Badge variant="success" icon="check">
                Ready for Checkout
              </Badge>
            </div>
            <h2 id="cart-modal-title" className="text-base font-bold text-[#1B1B1F]">
              {schema.name} Added to Cart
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
          <dl className="divide-y divide-black/[0.06] rounded-xl bg-[#F7F7FA]">
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">SKU</dt>
              <dd className="font-mono font-semibold text-[#1B1B1F] tabular-nums">
                {props?._sku}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">Quantity</dt>
              <dd className="font-semibold text-[#1B1B1F] tabular-nums">
                {item?.quantity}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">Unit Price</dt>
              <dd className="font-semibold text-[#1B1B1F] tabular-nums">
                ${props?._calculated_unit_price}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">Order Total</dt>
              <dd className="font-bold text-[#4338CA] tabular-nums">
                <strong>${props?._calculated_total_price} USD</strong>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">Production Time</dt>
              <dd className="font-medium text-[#1B1B1F]">
                {props?._production_days} business day
                {props?._production_days === '1' ? '' : 's'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
              <dt className="text-[#5B5B66]">Customized Sections</dt>
              <dd className="text-right font-medium text-[#1B1B1F]">
                {props?._customized_sections}
              </dd>
            </div>
            {cartItemKey ? (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
                <dt className="text-[#5B5B66]">Cart Reference</dt>
                <dd className="font-mono text-[#5B5B66]">{cartItemKey}</dd>
              </div>
            ) : null}
          </dl>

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
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/[0.06] bg-[#FAF9F7] px-5 py-3">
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
