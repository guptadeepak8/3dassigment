import { useId } from 'react';
import type { ProductSchema } from '../../core/schema/types';
import type { ConfiguratorState } from '../../core/state/types';
import { FormField } from '../../shared/patterns/FormField';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';

export interface VariantSelectorProps {
  schema: ProductSchema;
  state: ConfiguratorState;
  onSelectSingleVariant: (groupId: string, optionId: string) => void;
  onToggleMultiVariant: (groupId: string, optionId: string) => void;
  onChangeQuantity: (quantity: number) => void;
  onChangeCustomerNote: (note: string) => void;
}

function formatOptionDelta(delta: number): string {
  if (delta === 0) return 'Included';
  return delta > 0 ? `+$${delta}` : `-$${Math.abs(delta)}`;
}

export function VariantSelector({
  schema,
  state,
  onSelectSingleVariant,
  onToggleMultiVariant,
  onChangeQuantity,
  onChangeCustomerNote,
}: VariantSelectorProps) {
  const quantityInputId = useId();
  const tierHint = schema.quantityTiers
    .filter((t) => t.discountRate > 0)
    .map((t) => t.label)
    .join(' · ');

  return (
    <div className="flex flex-col gap-3">
      {schema.variantGroups.map((group) => {
        const current = state.selectedVariants[group.id] ?? group.defaultValue;

        if (group.selectionType === 'multi') {
          const selectedSet = new Set(Array.isArray(current) ? current : []);
          return (
            <fieldset
              key={group.id}
              className="flex flex-col gap-2 rounded-xl border border-[#343A4A] bg-[#292E3B] p-3"
            >
              <legend className="text-xs font-bold text-slate-100">
                {group.label}
              </legend>
              {group.helperText ? (
                <p className="text-[11px] leading-snug text-slate-400">
                  {group.helperText}
                </p>
              ) : null}

              <div className="flex flex-col gap-1.5">
                {group.options.map((option) => {
                  const checked = selectedSet.has(option.id);
                  return (
                    <label
                      key={option.id}
                      className={[
                        'flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-all',
                        checked
                          ? 'border-blue-500 bg-blue-500/15 ring-1 ring-blue-500/30'
                          : 'border-[#3A4153] bg-[#222631] hover:border-[#4D566C] hover:bg-[#2C3140]',
                      ].join(' ')}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-slate-500 accent-blue-500"
                        checked={checked}
                        onChange={() => onToggleMultiVariant(group.id, option.id)}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-100">
                          <span>{option.label}</span>
                          <span className="shrink-0 font-semibold text-slate-300 tabular-nums">
                            {formatOptionDelta(option.priceDelta)}
                          </span>
                        </span>
                        {option.description ? (
                          <span className="text-[11px] text-slate-400">
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        }

        const selectedId = typeof current === 'string' ? current : '';

        return (
          <fieldset
            key={group.id}
            className="flex flex-col gap-2 rounded-xl border border-[#343A4A] bg-[#292E3B] p-3"
          >
            <legend className="text-xs font-bold text-slate-100">
              {group.label}
            </legend>
            {group.helperText ? (
              <p className="text-[11px] leading-snug text-slate-400">
                {group.helperText}
              </p>
            ) : null}

            <div
              className="flex flex-col gap-1.5"
              role="radiogroup"
              aria-label={group.label}
            >
              {group.options.map((option) => {
                const isSelected = selectedId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={[
                      'flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all',
                      isSelected
                        ? 'border-blue-500 bg-blue-500/15 ring-1 ring-blue-500/30'
                        : 'border-[#3A4153] bg-[#222631] hover:border-[#4D566C] hover:bg-[#2C3140]',
                    ].join(' ')}
                    onClick={() => onSelectSingleVariant(group.id, option.id)}
                  >
                    <span
                      className={[
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                        isSelected
                          ? 'border-blue-500 bg-blue-600 text-white'
                          : 'border-slate-500 bg-[#1E222B]',
                      ].join(' ')}
                      aria-hidden="true"
                    >
                      {isSelected ? <Icon name="check" size={11} /> : null}
                    </span>

                    {option.swatchColor ? (
                      <span
                        className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-white/25"
                        style={{ backgroundColor: option.swatchColor }}
                        aria-hidden="true"
                      />
                    ) : null}

                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-100">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span>{option.label}</span>
                          {option.badge ? (
                            <Badge variant="primary">{option.badge}</Badge>
                          ) : null}
                        </span>
                        <span className="shrink-0 font-semibold text-slate-300 tabular-nums">
                          {formatOptionDelta(option.priceDelta)}
                        </span>
                      </span>
                      {option.description ? (
                        <span className="text-[11px] text-slate-400">
                          {option.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      {/* Quantity Selector */}
      <div className="rounded-xl border border-[#343A4A] bg-[#292E3B] p-3">
        <FormField
          label="Order Quantity"
          htmlFor={quantityInputId}
          helperText={tierHint ? `Volume discounts: ${tierHint}` : undefined}
        >
          <div className="inline-flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              icon="minus"
              aria-label="Decrease quantity"
              onClick={() => onChangeQuantity(Math.max(1, state.quantity - 1))}
            >
              <span className="sr-only">Decrease</span>
            </Button>
            <input
              id={quantityInputId}
              type="number"
              min={1}
              max={999}
              className="h-9 w-20 rounded-lg border border-[#3E4557] bg-[#1E222B] text-center text-sm font-bold text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
              value={state.quantity}
              onChange={(e) => {
                const parsed = Math.round(Number(e.target.value));
                onChangeQuantity(
                  Number.isFinite(parsed)
                    ? Math.min(999, Math.max(1, parsed))
                    : 1
                );
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              icon="plus"
              aria-label="Increase quantity"
              onClick={() =>
                onChangeQuantity(Math.min(999, state.quantity + 1))
              }
            >
              <span className="sr-only">Increase</span>
            </Button>
          </div>
        </FormField>
      </div>

      {/* Customer Production Note */}
      <div className="rounded-xl border border-[#343A4A] bg-[#292E3B] p-3">
        <FormField
          label="Production & Artwork Note"
          optional
          helperText="Add Pantone/color matching requests, event deadline, or printing instructions."
        >
          <textarea
            rows={3}
            className="w-full rounded-lg border border-[#3E4557] bg-[#1E222B] p-2.5 text-xs text-slate-100 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
            value={state.customerNote}
            placeholder="Example: Please match royal blue closely to PMS 286C."
            onChange={(e) => onChangeCustomerNote(e.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
