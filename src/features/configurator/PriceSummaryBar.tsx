import { useEffect, useRef, useState, type ChangeEvent } from 'react';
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
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [draftMenuOpen, setDraftMenuOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!summaryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSummaryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [summaryOpen]);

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
    <div
      className="relative flex items-center gap-2"
      aria-label="Price quote and actions"
    >
      {/* Compact Corner Price Tag Pill */}
      <button
        type="button"
        className={[
          'group inline-flex min-h-10 items-center gap-2 rounded-xl border bg-[#2A2F3C] px-3 py-1.5 text-left transition-all',
          summaryOpen
            ? 'border-blue-500 ring-2 ring-blue-500/30'
            : 'border-[#3C4355] hover:border-[#525B72] hover:bg-[#313746]',
        ].join(' ')}
        aria-expanded={summaryOpen}
        aria-controls="corner-price-summary-drawer"
        onClick={() => setSummaryOpen((prev) => !prev)}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-500/15 text-blue-400">
          <Icon name="tag" size={14} />
        </span>

        <span className="flex flex-col leading-tight">
          <span className="flex items-center gap-1.5">
            <strong
              className={[
                'text-sm font-extrabold text-slate-100 tabular-nums',
                isQuoteLoading ? 'opacity-60' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-testid="quote-total-price"
            >
              {quote ? formatMoney(quote.totalPrice) : '—'}
            </strong>
            {quote ? (
              <span className="hidden rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 sm:inline">
                {quote.estimatedProductionDays}-Day Production
              </span>
            ) : null}
          </span>
          <span className="text-[10px] font-medium text-slate-400">
            {summaryOpen ? 'Hide price summary' : 'View price summary'}
          </span>
        </span>

        <Icon
          name="chevron-down"
          size={14}
          className={[
            'ml-0.5 text-slate-400 transition-transform duration-150',
            summaryOpen ? 'rotate-180 text-blue-400' : '',
          ].join(' ')}
        />
      </button>

      <Button
        variant="primary"
        size="md"
        icon="cart"
        loading={isSubmittingCart}
        disabled={!quote || isQuoteLoading}
        onClick={() => void onAddToCart()}
      >
        Add to Cart
      </Button>

      {/* On-Demand Soft-Dark Price Summary Drawer */}
      {summaryOpen ? (
        <aside
          id="corner-price-summary-drawer"
          aria-label="Price summary drawer"
          className="studio-scroll absolute top-full right-0 z-50 mt-2 flex max-h-[calc(100vh-5.5rem)] w-[min(92vw,370px)] flex-col gap-3 overflow-y-auto rounded-2xl border border-[#3E4557] bg-[#242833] p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#343A4A] pb-3">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Order Price Summary
              </span>
              {isQuoteLoading && !quote ? (
                <div
                  className="mt-1.5 h-7 w-28 animate-pulse rounded-md bg-[#343A4A]"
                  aria-label="Calculating quote"
                />
              ) : (
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <strong className="text-2xl font-extrabold text-slate-100 tabular-nums">
                    {quote ? formatMoney(quote.totalPrice) : '—'}
                  </strong>
                  {quote ? (
                    <span className="text-xs font-medium text-slate-400 tabular-nums">
                      ({formatMoney(quote.unitPrice)} each × {quote.quantity})
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#323847] hover:text-white"
              aria-label="Close price summary"
              onClick={() => setSummaryOpen(false)}
            >
              <Icon name="x" size={16} />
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

          {isQuoteLoading ? (
            <div
              className="relative h-1 w-full overflow-hidden rounded-full bg-[#323847]"
              aria-live="polite"
            >
              <span className="animate-shimmer-bar absolute inset-y-0 left-0 w-1/3 rounded-full bg-blue-500" />
              <span className="sr-only">Updating price quote...</span>
            </div>
          ) : null}

          {quoteError ? (
            <div
              className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/15 p-3 text-xs text-red-200"
              role="alert"
            >
              <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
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

          {/* Itemized Breakdown */}
          {quote ? (
            <div className="rounded-xl border border-[#343A4A] bg-[#1E222B] p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-200">
                <span>Itemized Breakdown</span>
                <span className="font-medium text-slate-400">
                  {quote.lineItems.length} items
                </span>
              </div>
              <ul className="flex flex-col gap-1.5 text-xs">
                {quote.lineItems.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-start justify-between gap-2 text-slate-300"
                  >
                    <span>{item.label}</span>
                    <span className="shrink-0 font-semibold text-slate-100 tabular-nums">
                      {formatMoney(item.totalAmount)}
                    </span>
                  </li>
                ))}
                {quote.discountAmount > 0 ? (
                  <li className="mt-1 flex items-center justify-between gap-2 border-t border-[#343A4A] pt-1.5 font-semibold text-emerald-300">
                    <span>Total Volume Savings</span>
                    <span className="tabular-nums">
                      -{formatMoney(quote.discountAmount)}
                    </span>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {/* Checkout & PDF Actions */}
          <div className="flex flex-col gap-2">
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

          {/* CRM Drafts & JSON Backup */}
          <div className="grid grid-cols-2 gap-1.5 border-t border-[#343A4A] pt-3">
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
            <div className="rounded-xl border border-[#343A4A] bg-[#1E222B] p-2.5">
              {savedDrafts.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No saved designs yet. Click <strong>Save Design</strong> first
                  to store a snapshot.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {savedDrafts.map((draft) => (
                    <li
                      key={draft.draftId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#343A4A] bg-[#242833] p-2 text-xs"
                    >
                      <div className="flex min-w-0 flex-col">
                        <strong className="truncate text-slate-100">
                          {draft.draftId}
                        </strong>
                        <span className="text-[11px] text-slate-400">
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
              className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/15 p-2.5 text-xs text-red-200"
              role="alert"
            >
              <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
              <span>{importError}</span>
            </div>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}
