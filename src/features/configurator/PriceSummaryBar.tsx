import { memo, useEffect, useRef, useState, type ChangeEvent } from 'react';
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
  cartCount: number;
  cartBumpTick: number;
  onOpenCart: () => void;
  summaryOpen: boolean;
  onSummaryOpenChange: (open: boolean) => void;
}

function formatMoney(amount: number): string {
  const abs = Math.abs(amount).toFixed(2);
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export const PriceSummaryBar = memo(function PriceSummaryBar({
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
  cartCount,
  cartBumpTick,
  onOpenCart,
  summaryOpen,
  onSummaryOpenChange,
}: PriceSummaryBarProps) {
  const [draftMenuOpen, setDraftMenuOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [justBumped, setJustBumped] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (cartBumpTick === 0) return;
    setJustBumped(true);
    const timer = window.setTimeout(() => setJustBumped(false), 380);
    return () => window.clearTimeout(timer);
  }, [cartBumpTick]);

  useEffect(() => {
    if (!summaryOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onSummaryOpenChange(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        onSummaryOpenChange(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [summaryOpen, onSummaryOpenChange]);

  const handleJsonFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    try {
      const text = await file.text();
      const res = onImportJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'Invalid configurator JSON file.');
      }
    } catch {
      setImportError(`Could not read "${file.name}".`);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className="relative flex items-center gap-2"
      aria-label="Price quote and actions"
    >
      <button
        type="button"
        className={[
          'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-left transition-colors',
          summaryOpen
            ? 'border-[#6965DB] bg-[#E0DFFF] text-[#4338CA]'
            : 'border-[#DDD9FF] bg-[#F1F0FF] text-[#4338CA] hover:bg-[#E6E4FF]',
        ].join(' ')}
        aria-expanded={summaryOpen}
        aria-controls="corner-price-summary-drawer"
        onClick={() => onSummaryOpenChange(!summaryOpen)}
      >
        <Icon name="tag" size={14} className="text-[#5B57D1]" />

        <span className="flex items-center gap-1.5">
          <strong
            className="text-xs font-bold text-[#1B1B1F] tabular-nums sm:text-sm"
            data-testid="quote-total-price"
          >
            {quote ? formatMoney(quote.totalPrice) : '—'}
          </strong>
          {quote ? (
            <span className="hidden text-[11px] font-medium text-[#5B57D1] sm:inline">
              · {quote.estimatedProductionDays}d
            </span>
          ) : null}
        </span>

        <Icon
          name="chevron-down"
          size={13}
          className={[
            'text-[#5B57D1] transition-transform duration-150',
            summaryOpen ? 'rotate-180' : '',
          ].join(' ')}
        />
      </button>

      <Button
        variant="primary"
        size="md"
        icon="cart"
        loading={isSubmittingCart}
        disabled={!quote}
        onClick={() => void onAddToCart()}
      >
        Add to Cart
      </Button>

      <button
        type="button"
        className={[
          'relative inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all duration-200',
          justBumped ? 'scale-110 ring-2 ring-[#6965DB]/40' : 'scale-100',
          cartCount > 0
            ? 'border-[#6965DB]/30 bg-[#E0DFFF] text-[#4338CA] hover:bg-[#D5D3FF]'
            : 'border-black/[0.08] bg-white text-[#5B5B66] hover:bg-[#F3F3F7] hover:text-[#1B1B1F]',
        ].join(' ')}
        aria-label={`View cart (${cartCount} item${cartCount === 1 ? '' : 's'})`}
        onClick={onOpenCart}
      >
        <Icon name="cart" size={15} />
        <span
          className={[
            'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums',
            cartCount > 0
              ? 'bg-[#6965DB] text-white'
              : 'bg-[#ECECF4] text-[#5B5B66]',
          ].join(' ')}
          data-testid="cart-count"
        >
          {cartCount}
        </span>
      </button>

      {summaryOpen ? (
        <aside
          id="corner-price-summary-drawer"
          aria-label="Price summary drawer"
          className="ex-card studio-scroll absolute top-full right-0 z-50 mt-2 flex max-h-[calc(100dvh-5.5rem)] w-[min(92vw,350px)] flex-col gap-3 overflow-y-auto rounded-xl p-4"
        >
          <div className="flex items-start justify-between gap-2 border-b border-black/[0.06] pb-3">
            <div>
              <span className="text-[10px] font-semibold tracking-wider text-[#868696] uppercase">
                Price Summary
              </span>
              {isQuoteLoading && !quote ? (
                <div
                  className="mt-1 h-7 w-24 animate-pulse rounded-md bg-[#F3F3F7]"
                  aria-label="Calculating quote"
                />
              ) : (
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <strong className="text-xl font-bold text-[#1B1B1F] tabular-nums">
                    {quote ? formatMoney(quote.totalPrice) : '—'}
                  </strong>
                  {quote ? (
                    <span className="text-xs text-[#868696] tabular-nums">
                      ({formatMoney(quote.unitPrice)} × {quote.quantity})
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#868696] transition hover:bg-[#F3F3F7] hover:text-[#1B1B1F]"
              aria-label="Close price summary"
              onClick={() => onSummaryOpenChange(false)}
            >
              <Icon name="x" size={14} />
            </button>
          </div>

          {quote ? (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="info" icon="info">
                {quote.estimatedProductionDays}-Day Production
              </Badge>
              <Badge variant="neutral">
                {quote.customizedSectionCount} Customized Section
                {quote.customizedSectionCount === 1 ? '' : 's'}
              </Badge>
            </div>
          ) : null}

          {quoteError ? (
            <div
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
              role="alert"
            >
              <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
              <div className="flex flex-col gap-2">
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

          {quote ? (
            <div className="rounded-lg bg-[#F7F7FA] p-2.5">
              <ul className="flex flex-col gap-1.5 text-xs">
                {quote.lineItems.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-start justify-between gap-2 text-[#5B5B66]"
                  >
                    <span>{item.label}</span>
                    <span className="shrink-0 font-semibold text-[#1B1B1F] tabular-nums">
                      {formatMoney(item.totalAmount)}
                    </span>
                  </li>
                ))}
                {quote.discountAmount > 0 ? (
                  <li className="mt-1 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-1.5 font-semibold text-emerald-700">
                    <span>Volume Savings</span>
                    <span className="tabular-nums">
                      -{formatMoney(quote.discountAmount)}
                    </span>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Button
              variant="primary"
              size="lg"
              icon="cart"
              fullWidth
              loading={isSubmittingCart}
              disabled={!quote}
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

          <div className="grid grid-cols-2 gap-1.5 border-t border-black/[0.06] pt-2.5">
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
              Load Saved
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
            <div className="rounded-lg bg-[#F7F7FA] p-2">
              {savedDrafts.length === 0 ? (
                <p className="text-xs text-[#868696]">No saved designs yet.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {savedDrafts.map((draft) => (
                    <li
                      key={draft.draftId}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs shadow-2xs"
                    >
                      <div className="flex min-w-0 flex-col">
                        <strong className="truncate text-[#1B1B1F]">
                          {draft.draftId}
                        </strong>
                        <span className="text-[10px] text-[#868696]">
                          {new Date(draft.savedAt).toLocaleString()}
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
            <div
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700"
              role="alert"
            >
              <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
              <span>{importError}</span>
            </div>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
});
