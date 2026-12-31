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
    <div
      className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5"
      role="region"
      aria-label="Product sections"
    >
      {GROUP_ORDER.map((groupName) => {
        const items = grouped.get(groupName);
        if (!items || items.length === 0) return null;

        return (
          <div key={groupName} className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              {groupName}
            </span>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={`${groupName} sections`}
            >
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
                      'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-150',
                      isActive
                        ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-2xs ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                    ].join(' ')}
                    aria-pressed={isActive}
                    onClick={() => onSelectSection(section.id)}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-slate-900/20"
                      style={{ backgroundColor: bg }}
                      aria-hidden="true"
                    />
                    <span>{section.label}</span>
                    {isCustomized ? (
                      <span
                        className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-700 px-1 text-[10px] font-bold text-white"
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
