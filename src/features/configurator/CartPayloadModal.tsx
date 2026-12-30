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
      className="cfg-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cfg-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-modal-title"
      >
        <div className="cfg-modal__header">
          <div className="cfg-modal__title-group">
            <Badge variant="success" icon="check">
              Ready for Checkout
            </Badge>
            <h2 id="cart-modal-title" className="cfg-modal__title">
              {schema.name} Added to Cart
            </h2>
          </div>
          <button
            type="button"
            className="cfg-modal__close"
            onClick={onClose}
            aria-label="Close confirmation dialog"
          >
            ×
          </button>
        </div>

        <div className="cfg-modal__body">
          <p className="cfg-modal__subtitle">
            Your custom artwork configuration, pricing quote, and production proof
            details have been packaged for order fulfillment.
          </p>

          <dl className="cfg-summary-grid">
            <div className="cfg-summary-grid__row">
              <dt>SKU</dt>
              <dd className="tabular-nums">{props?._sku}</dd>
            </div>
            <div className="cfg-summary-grid__row">
              <dt>Quantity</dt>
              <dd className="tabular-nums">{item?.quantity}</dd>
            </div>
            <div className="cfg-summary-grid__row">
              <dt>Unit Price</dt>
              <dd className="tabular-nums">${props?._calculated_unit_price}</dd>
            </div>
            <div className="cfg-summary-grid__row">
              <dt>Order Total</dt>
              <dd className="tabular-nums">
                <strong>${props?._calculated_total_price} USD</strong>
              </dd>
            </div>
            <div className="cfg-summary-grid__row">
              <dt>Production Time</dt>
              <dd>
                {props?._production_days} business day
                {props?._production_days === '1' ? '' : 's'}
              </dd>
            </div>
            <div className="cfg-summary-grid__row">
              <dt>Customized Sections</dt>
              <dd>{props?._customized_sections}</dd>
            </div>
            {cartItemKey ? (
              <div className="cfg-summary-grid__row">
                <dt>Cart Reference</dt>
                <dd className="cfg-mono-text">{cartItemKey}</dd>
              </div>
            ) : null}
          </dl>

          <details className="cfg-payload-details">
            <summary className="cfg-payload-details__summary">
              <Icon name="chevron-down" size={16} />
              <span>View integration details (JSON)</span>
            </summary>
            <div className="cfg-payload-details__content">
              <div className="cfg-payload-details__toolbar">
                <span className="pattern-field__helper">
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
              <pre className="cfg-payload-pre">
                <code>{formattedJson}</code>
              </pre>
            </div>
          </details>
        </div>

        <div className="cfg-modal__footer">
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
