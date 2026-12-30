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
    <div className="cfg-variants">
      {schema.variantGroups.map((group) => {
        const current = state.selectedVariants[group.id] ?? group.defaultValue;

        if (group.selectionType === 'multi') {
          const selectedSet = new Set(Array.isArray(current) ? current : []);
          return (
            <fieldset key={group.id} className="cfg-variant-group">
              <legend className="cfg-variant-group__legend">{group.label}</legend>
              {group.helperText ? (
                <p className="cfg-variant-group__helper">{group.helperText}</p>
              ) : null}

              <div className="cfg-option-list">
                {group.options.map((option) => {
                  const checked = selectedSet.has(option.id);
                  return (
                    <label
                      key={option.id}
                      className={[
                        'cfg-option-card',
                        'cfg-option-card--check',
                        checked ? 'cfg-option-card--selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <input
                        type="checkbox"
                        className="cfg-option-card__checkbox"
                        checked={checked}
                        onChange={() => onToggleMultiVariant(group.id, option.id)}
                      />
                      <span className="cfg-option-card__body">
                        <span className="cfg-option-card__title-row">
                          <span className="cfg-option-card__title">
                            {option.label}
                          </span>
                          <span className="cfg-option-card__delta tabular-nums">
                            {formatOptionDelta(option.priceDelta)}
                          </span>
                        </span>
                        {option.description ? (
                          <span className="cfg-option-card__desc">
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
          <fieldset key={group.id} className="cfg-variant-group">
            <legend className="cfg-variant-group__legend">{group.label}</legend>
            {group.helperText ? (
              <p className="cfg-variant-group__helper">{group.helperText}</p>
            ) : null}

            <div
              className="cfg-option-list"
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
                      'cfg-option-card',
                      isSelected ? 'cfg-option-card--selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => onSelectSingleVariant(group.id, option.id)}
                  >
                    <span className="cfg-option-card__radio" aria-hidden="true">
                      {isSelected ? <Icon name="check" size={14} /> : null}
                    </span>

                    {option.swatchColor ? (
                      <span
                        className="cfg-option-card__swatch"
                        style={{ backgroundColor: option.swatchColor }}
                        aria-hidden="true"
                      />
                    ) : null}

                    <span className="cfg-option-card__body">
                      <span className="cfg-option-card__title-row">
                        <span className="cfg-option-card__title">
                          {option.label}
                          {option.badge ? (
                            <Badge variant="primary" className="cfg-inline-badge">
                              {option.badge}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="cfg-option-card__delta tabular-nums">
                          {formatOptionDelta(option.priceDelta)}
                        </span>
                      </span>
                      {option.description ? (
                        <span className="cfg-option-card__desc">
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
      <div className="cfg-variant-group">
        <div className="cfg-quantity-row">
          <FormField
            label="Order Quantity"
            htmlFor={quantityInputId}
            helperText={tierHint ? `Volume discounts: ${tierHint}` : undefined}
          >
            <div className="cfg-quantity-stepper">
              <Button
                variant="secondary"
                size="sm"
                icon="minus"
                aria-label="Decrease quantity"
                onClick={() =>
                  onChangeQuantity(Math.max(1, state.quantity - 1))
                }
              >
                <span className="sr-only">Decrease</span>
              </Button>
              <input
                id={quantityInputId}
                type="number"
                min={1}
                max={999}
                className="cfg-quantity-input tabular-nums"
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
      </div>

      {/* Customer Production Note */}
      <div className="cfg-variant-group">
        <FormField
          label="Production & Artwork Note"
          optional
          helperText="Add Pantone/color matching requests, event deadline, or printing instructions."
        >
          <textarea
            value={state.customerNote}
            placeholder="Example: Please match royal blue closely to PMS 286C."
            onChange={(e) => onChangeCustomerNote(e.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
