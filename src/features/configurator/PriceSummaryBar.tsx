import { useRef, useState, type ChangeEvent } from 'react';
import type { DesignDraftRecord, PricingQuote } from '../../services/contracts';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';

export interface PriceSummaryBarProps {
  quote: PricingQuote | null;
  isQuoteLoading: boolean;
  quoteError: string | null;
  onRetryQuote: () => void;
  onSaveDesign: () => Promise<void> | void;
  onLoadDraft: (draftId: string) => Promise<void> | void;
  savedDrafts: DesignDraftRecord[];
  isSavingDraft?: boolean;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => { ok: boolean; error?: string };
  onDownloadPdf: () => Promise<void> | void;
  isExportingPdf?: boolean;
  onAddToCart: () => Promise<void> | void;
  isSubmittingCart?: boolean;
}

function formatMoney(amount: number): string {
  const abs = Math.abs(amount).toFixed(2);
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export function PriceSummaryBar({
  quote,
  isQuoteLoading,
  quoteError,
  onRetryQuote,
  onSaveDesign,
  onLoadDraft,
  savedDrafts,
  isSavingDraft = false,
  onExportJson,
  onImportJson,
  onDownloadPdf,
  isExportingPdf = false,
  onAddToCart,
  isSubmittingCart = false,
}: PriceSummaryBarProps) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [draftMenuOpen, setDraftMenuOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const handleJsonFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    try {
      const text = await file.text();
      const res = onImportJson(text);
      if (!res.ok) {
        setImportError(
          `${res.error ?? 'That JSON file is not a valid configurator design.'} Make sure you select a file exported from this product.`
        );
      }
    } catch {
      setImportError(
        `We couldn't read "${file.name}". Please choose a valid .json design file.`
      );
    }
  };

  return (
    <aside className="cfg-summary-card" aria-label="Price quote and actions">
      {/* Quote Header */}
      <div className="cfg-summary-card__top">
        <div>
          <span className="cfg-summary-card__eyebrow">Estimated Total</span>
          {isQuoteLoading && !quote ? (
            <div
              className="cfg-skeleton cfg-skeleton--price"
              aria-label="Calculating quote"
            />
          ) : (
            <div className="cfg-summary-card__price-row">
              <strong
                className={[
                  'cfg-summary-card__total',
                  'tabular-nums',
                  isQuoteLoading ? 'cfg-summary-card__total--updating' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-testid="quote-total-price"
              >
                {quote ? formatMoney(quote.totalPrice) : '—'}
              </strong>
              {quote ? (
                <span className="cfg-summary-card__unit tabular-nums">
                  ({formatMoney(quote.unitPrice)} each × {quote.quantity})
                </span>
              ) : null}
            </div>
          )}
        </div>

        {quote ? (
          <div className="cfg-summary-card__badges">
            <Badge variant="info" icon="info">
              {quote.estimatedProductionDays}-Day Production
            </Badge>
            <Badge variant="neutral">
              {quote.customizedSectionCount} Customized Section
              {quote.customizedSectionCount === 1 ? '' : 's'}
            </Badge>
          </div>
        ) : null}
      </div>

      {/* Loading Shimmer Bar while updating */}
      {isQuoteLoading ? (
        <div className="cfg-quote-shimmer" aria-live="polite">
          <span className="cfg-quote-shimmer__bar" />
          <span className="sr-only">Updating price quote...</span>
        </div>
      ) : null}

      {/* Quote Error State */}
      {quoteError ? (
        <div className="cfg-inline-error" role="alert">
          <Icon name="alert" size={18} />
          <div className="cfg-inline-error__content">
            <p>{quoteError}</p>
            <Button
              variant="secondary"
              size="sm"
              icon="refresh"
              onClick={onRetryQuote}
            >
              Try again
            </Button>
          </div>
        </div>
      ) : null}

      {/* Collapsible Itemized Breakdown */}
      {quote ? (
        <div className="cfg-breakdown">
          <button
            type="button"
            className="cfg-breakdown__toggle"
            aria-expanded={breakdownOpen}
            onClick={() => setBreakdownOpen((prev) => !prev)}
          >
            <span>
              {breakdownOpen ? 'Hide price breakdown' : 'View price breakdown'} (
              {quote.lineItems.length} items)
            </span>
            <Icon
              name="chevron-down"
              size={16}
              style={{
                transform: breakdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 150ms ease',
              }}
            />
          </button>

          {breakdownOpen ? (
            <ul className="cfg-breakdown__list">
              {quote.lineItems.map((item) => (
                <li key={item.code} className="cfg-breakdown__item">
                  <span>{item.label}</span>
                  <span className="tabular-nums">
                    {formatMoney(item.totalAmount)}
                  </span>
                </li>
              ))}
              {quote.discountAmount > 0 ? (
                <li className="cfg-breakdown__item cfg-breakdown__item--discount">
                  <span>Total Volume Savings</span>
                  <span className="tabular-nums">
                    -{formatMoney(quote.discountAmount)}
                  </span>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Primary & Export Actions */}
      <div className="cfg-summary-card__primary-actions">
        <Button
          variant="primary"
          size="lg"
          icon="cart"
          fullWidth
          loading={isSubmittingCart}
          disabled={!quote || isQuoteLoading}
          onClick={() => void onAddToCart()}
        >
          Add to Cart
        </Button>

        <Button
          variant="secondary"
          size="md"
          icon="download"
          fullWidth
          loading={isExportingPdf}
          disabled={!quote}
          onClick={() => void onDownloadPdf()}
        >
          Download PDF Spec
        </Button>
      </div>

      {/* CRM Save / Load & JSON Export / Import */}
      <div className="cfg-summary-card__secondary-actions">
        <Button
          variant="secondary"
          size="sm"
          icon="save"
          loading={isSavingDraft}
          disabled={!quote}
          onClick={() => void onSaveDesign()}
        >
          Save Design
        </Button>

        <Button
          variant="secondary"
          size="sm"
          icon="folder"
          aria-expanded={draftMenuOpen}
          onClick={() => {
            if (savedDrafts.length === 1) {
              void onLoadDraft(savedDrafts[0].draftId);
            } else {
              setDraftMenuOpen((prev) => !prev);
            }
          }}
        >
          Load Saved Design
          {savedDrafts.length > 0 ? ` (${savedDrafts.length})` : ''}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          icon="download"
          onClick={onExportJson}
        >
          Export JSON
        </Button>

        <input
          ref={jsonInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import saved design JSON file"
          onChange={(e) => void handleJsonFileUpload(e)}
        />
        <Button
          variant="ghost"
          size="sm"
          icon="upload"
          onClick={() => jsonInputRef.current?.click()}
        >
          Import JSON
        </Button>
      </div>

      {draftMenuOpen ? (
        <div className="cfg-draft-drawer">
          {savedDrafts.length === 0 ? (
            <p className="pattern-field__helper">
              No saved designs yet. Click <strong>Save Design</strong> first to
              store a snapshot you can reopen anytime.
            </p>
          ) : (
            <ul className="cfg-draft-list">
              {savedDrafts.map((draft) => (
                <li key={draft.draftId} className="cfg-draft-list__item">
                  <div className="cfg-draft-list__meta">
                    <strong>{draft.draftId}</strong>
                    <span>
                      Saved {new Date(draft.savedAt).toLocaleString()}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void onLoadDraft(draft.draftId);
                      setDraftMenuOpen(false);
                    }}
                  >
                    Load
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {importError ? (
        <div className="cfg-inline-error" role="alert">
          <Icon name="alert" size={16} />
          <span>{importError}</span>
        </div>
      ) : null}
    </aside>
  );
}
