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
    <div className="flex flex-col gap-4">
      {schema.variantGroups.map((group) => {
        const current = state.selectedVariants[group.id] ?? group.defaultValue;

        if (group.selectionType === 'multi') {
          const selectedSet = new Set(Array.isArray(current) ? current : []);
          return (
            <fieldset key={group.id} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
              <legend className="float-left mb-1 w-full text-[11px] font-medium text-[#5B5B66]">
                {group.label}
              </legend>

              <div className="flex flex-col gap-1">
                {group.options.map((option) => {
                  const checked = selectedSet.has(option.id);
                  return (
                    <label
                      key={option.id}
                      className={[
                        'flex cursor-pointer items-start gap-2 rounded-lg p-2 transition-colors',
                        checked
                          ? 'bg-[#E0DFFF] text-[#1B1B1F]'
                          : 'bg-[#F3F3F7] text-[#1B1B1F] hover:bg-[#E8E8F2]',
                      ].join(' ')}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-3.5 w-3.5 rounded-sm accent-[#6965DB]"
                        checked={checked}
                        onChange={() => onToggleMultiVariant(group.id, option.id)}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center justify-between gap-2 text-xs font-medium">
                          <span>{option.label}</span>
                          <span className="shrink-0 text-[11px] font-semibold text-[#5B5B66] tabular-nums">
                            {formatOptionDelta(option.priceDelta)}
                          </span>
                        </span>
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
          <fieldset key={group.id} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className="float-left mb-1 w-full text-[11px] font-medium text-[#5B5B66]">
              {group.label}
            </legend>

            <div
              className="flex flex-col gap-1"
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
                      'flex w-full items-start gap-2 rounded-lg p-2 text-left transition-colors',
                      isSelected
                        ? 'bg-[#E0DFFF] text-[#1B1B1F]'
                        : 'bg-[#F3F3F7] text-[#1B1B1F] hover:bg-[#E8E8F2]',
                    ].join(' ')}
                    onClick={() => onSelectSingleVariant(group.id, option.id)}
                  >
                    <span
                      className={[
                        'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border',
                        isSelected
                          ? 'border-[#6965DB] bg-[#6965DB] text-white'
                          : 'border-black/25 bg-white',
                      ].join(' ')}
                      aria-hidden="true"
                    >
                      {isSelected ? <Icon name="check" size={9} /> : null}
                    </span>

                    {option.swatchColor ? (
                      <span
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                        style={{ backgroundColor: option.swatchColor }}
                        aria-hidden="true"
                      />
                    ) : null}

                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center justify-between gap-2 text-xs font-medium">
                        <span className="flex flex-wrap items-center gap-1">
                          <span>{option.label}</span>
                          {option.badge ? (
                            <Badge variant="primary">{option.badge}</Badge>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[#5B5B66] tabular-nums">
                          {formatOptionDelta(option.priceDelta)}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <div>
        <FormField
          label="Order Quantity"
          htmlFor={quantityInputId}
          helperText={tierHint || undefined}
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
              className="h-8 w-16 rounded-lg border border-black/[0.08] bg-[#F7F7FA] text-center text-xs font-bold text-[#1B1B1F] tabular-nums focus:border-[#6965DB] focus:bg-white focus:outline-none"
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

      <div>
        <FormField label="Order Note" optional>
          <textarea
            rows={2}
            className="w-full rounded-lg border border-black/[0.08] bg-[#F7F7FA] p-2 text-xs text-[#1B1B1F] focus:border-[#6965DB] focus:bg-white focus:outline-none"
            value={state.customerNote}
            placeholder="Color or print notes..."
            onChange={(e) => onChangeCustomerNote(e.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
