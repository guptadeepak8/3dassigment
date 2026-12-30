import type { ProductSchema, SectionSchema } from '../../core/schema/types';
import { getActiveSections } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';

export interface SectionSelectorProps {
  schema: ProductSchema;
  state: ConfiguratorState;
  selectedSectionId: string;
  onSelectSection: (sectionId: string) => void;
}

const GROUP_ORDER: Array<SectionSchema['group']> = ['Roof', 'Valance', 'Walls', 'Panels'];

export function SectionSelector({
  schema,
  state,
  selectedSectionId,
  onSelectSection,
}: SectionSelectorProps) {
  const activeSections = getActiveSections(schema, state);

  const grouped = new Map<SectionSchema['group'], SectionSchema[]>();
  for (const section of activeSections) {
    const list = grouped.get(section.group) ?? [];
    list.push(section);
    grouped.set(section.group, list);
  }

  return (
    <div className="editor2d-selector" role="region" aria-label="Product sections">
      {GROUP_ORDER.map((groupName) => {
        const items = grouped.get(groupName);
        if (!items || items.length === 0) return null;

        return (
          <div key={groupName} className="editor2d-selector__group">
            <span className="editor2d-selector__group-title">{groupName}</span>
            <div className="editor2d-selector__list" role="group" aria-label={`${groupName} sections`}>
              {items.map((section) => {
                const customization = state.sections[section.id];
                const bg = customization?.backgroundColor ?? section.defaultBackground;
                const layerCount =
                  (customization?.textLayers.length ?? 0) +
                  (customization?.imageLayers.length ?? 0);
                const hasCustomColor =
                  bg.toUpperCase() !== section.defaultBackground.toUpperCase();
                const isCustomized = layerCount > 0 || hasCustomColor;
                const isActive = section.id === selectedSectionId;

                return (
                  <button
                    key={section.id}
                    type="button"
                    className={[
                      'editor2d-selector__pill',
                      isActive ? 'editor2d-selector__pill--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={isActive}
                    onClick={() => onSelectSection(section.id)}
                  >
                    <span
                      className="editor2d-selector__swatch"
                      style={{ backgroundColor: bg }}
                      aria-hidden="true"
                    />
                    <span>{section.label}</span>
                    {isCustomized ? (
                      <span
                        className="editor2d-selector__custom-dot"
                        title={
                          layerCount > 0
                            ? `${layerCount} custom layer${layerCount > 1 ? 's' : ''}`
                            : 'Custom color applied'
                        }
                      >
                        {layerCount > 0 ? layerCount : '✓'}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
