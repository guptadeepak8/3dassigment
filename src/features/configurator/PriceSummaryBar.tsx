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
}: PriceSummaryBarProps) {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [draftMenuOpen, setDraftMenuOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!summaryOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSummaryOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setSummaryOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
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
          'group inline-flex h-9 items-center gap-2 rounded-md border bg-[#F7F5EF] px-2.5 text-left transition-colors',
          summaryOpen
            ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/25'
            : 'border-[#DDD9CE] hover:border-[#CBC6B8] hover:bg-[#EFECE4]',
        ].join(' ')}
        aria-expanded={summaryOpen}
        aria-controls="corner-price-summary-drawer"
        onClick={() => setSummaryOpen((prev) => !prev)}
      >
        <Icon name="tag" size={14} className="text-blue-700" />

        <span className="flex items-center gap-1.5">
          <strong
            className="text-sm font-bold text-stone-900 tabular-nums"
            data-testid="quote-total-price"
          >
            {quote ? formatMoney(quote.totalPrice) : 'â€”'}
          </strong>
          {quote ? (
            <span className="hidden rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 sm:inline">
              {quote.estimatedProductionDays}-Day
            </span>
          ) : null}
        </span>

        <Icon
          name="chevron-down"
          size={14}
          className={[
            'ml-0.5 text-stone-500 transition-transform duration-150',
            summaryOpen ? 'rotate-180 text-blue-700' : '',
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

      {summaryOpen ? (
        <aside
          id="corner-price-summary-drawer"
          aria-label="Price summary drawer"
          className="studio-scroll absolute top-full right-0 z-50 mt-2 flex max-h-[calc(100vh-5rem)] w-[min(92vw,360px)] flex-col gap-3 overflow-y-auto rounded-lg border border-[#DDD9CE] bg-[#FDFCFA] p-4 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#E5E2DA] pb-3">
            <div>
              <span className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
                Order Price Summary
              </span>
              {isQuoteLoading && !quote ? (
                <div
                  className="mt-1.5 h-7 w-28 animate-pulse rounded-md bg-[#EAE7DE]"
                  aria-label="Calculating quote"
                />
              ) : (
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <strong className="text-2xl font-extrabold text-stone-900 tabular-nums">
                    {quote ? formatMoney(quote.totalPrice) : 'â€”'}
                  </strong>
                  {quote ? (
                    <span className="text-xs font-medium text-stone-500 tabular-nums">
                      ({formatMoney(quote.unitPrice)} Ã— {quote.quantity})
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-400 transition hover:bg-[#EFECE4] hover:text-stone-800"
              aria-label="Close price summary"
              onClick={() => setSummaryOpen(false)}
            >
              <Icon name="x" size={15} />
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
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
              role="alert"
            >
              <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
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
            <div className="rounded-md border border-[#E5E2DA] bg-[#F7F5EF] p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-stone-700">
                <span>Breakdown</span>
                <span className="font-normal text-stone-500">
                  {quote.lineItems.length} items
                </span>
              </div>
              <ul className="flex flex-col gap-1.5 text-xs">
                {quote.lineItems.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-start justify-between gap-2 text-stone-600"
                  >
                    <span>{item.label}</span>
                    <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
                      {formatMoney(item.totalAmount)}
                    </span>
                  </li>
                ))}
                {quote.discountAmount > 0 ? (
                  <li className="mt-1 flex items-center justify-between gap-2 border-t border-[#E5E2DA] pt-1.5 font-semibold text-emerald-700">
                    <span>Volume Savings</span>
                    <span className="tabular-nums">
                      -{formatMoney(quote.discountAmount)}
                    </span>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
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

          <div className="grid grid-cols-2 gap-1.5 border-t border-[#E5E2DA] pt-3">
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
            <div className="rounded-md border border-[#E5E2DA] bg-[#F7F5EF] p-2.5">
              {savedDrafts.length === 0 ? (
                <p className="text-xs text-stone-500">No saved designs yet.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {savedDrafts.map((draft) => (
                    <li
                      key={draft.draftId}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#E5E2DA] bg-white p-2 text-xs"
                    >
                      <div className="flex min-w-0 flex-col">
                        <strong className="truncate text-stone-900">
                          {draft.draftId}
                        </strong>
                        <span className="text-[11px] text-stone-500">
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
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700"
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
