import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from 'lucide-react';
import type { TodayZones } from '../../../domain/types';
import { hiddenWidgets, putWidget, removeWidget, shiftWidget, WIDGETS, ZONE_IDS, ZONE_LABELS, type WidgetId, type ZoneId } from '../../../services/widgets/layout';
import { cn } from '../../../ui/cn';
import { Sheet } from '../../../ui/Sheet';
import { WidgetLevelContext } from './WidgetLevel';

interface Props {
  zones: TodayZones;
  edit: boolean;
  onChange: (zones: TodayZones) => void;
  render: (id: WidgetId) => ReactNode;
  /** Steht immer ganz unten in der linken Spalte (Schnelleingabe am Rechner). */
  sideFooter?: ReactNode;
}

/** Bereiche am Rechner; am Handy untereinander: Mitte, Rechts, Links, Unten. */
const ZONE_CLASS: Record<ZoneId, string> = {
  left: 'order-3 lg:order-1 lg:border-r lg:border-line lg:pr-6',
  middle: 'order-1 lg:order-2',
  right: 'order-2 lg:order-3',
  bottom: 'order-4 lg:col-span-3 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:items-start lg:gap-10 lg:border-t lg:border-line lg:pt-5',
};
/** Feine Trennlinie zwischen zwei sichtbaren Bausteinen (leere zählen nicht). */
const DIVIDERS = '[&>:not(:empty)~:not(:empty)]:border-t [&>:not(:empty)~:not(:empty)]:border-line [&>:not(:empty)~:not(:empty)]:pt-5';
const TOOL = 'flex h-7 min-w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-white/10 disabled:opacity-30';

export function ZoneLayout({ zones, edit, onChange, render, sideFooter }: Props) {
  const [picker, setPicker] = useState<ZoneId | null>(null);
  const hidden = hiddenWidgets(zones);
  // Am Handy bleiben nur das Wichtigste (Mitte, Rechts ohne Ziele) sichtbar – der Rest hinter „Mehr vom Tag“.
  const [more, setMore] = useState(false);
  const collapsed = !more && !edit;

  return (
    <div className="today-open flex flex-col gap-6 lg:grid lg:flex-1 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.4fr)_minmax(20rem,1.3fr)] lg:grid-rows-[1fr_auto] lg:items-start lg:gap-x-8 lg:gap-y-5">
      {ZONE_IDS.map((zone) => (
        <div key={zone} className={cn('flex min-w-0 flex-col gap-5', ZONE_CLASS[zone], zone !== 'bottom' ? DIVIDERS : 'max-lg:[&>:not(:empty)~:not(:empty)]:border-t max-lg:[&>:not(:empty)~:not(:empty)]:border-line max-lg:[&>:not(:empty)~:not(:empty)]:pt-5', 'lg:self-stretch', collapsed && (zone === 'left' || zone === 'bottom') && 'max-lg:hidden')}>
          {zones[zone].map((id, i) => {
            const widget = id as WidgetId;
            return (
              <div key={id} data-widget-id={id} className={cn('min-w-0', !edit && 'empty:hidden', collapsed && id === 'goals' && 'max-lg:hidden')}>
                {edit && (
                  <div className="mb-2 flex flex-wrap items-center gap-1 rounded-xl border border-dashed border-accent-soft/50 px-2 py-1 text-xs">
                    <span className="mr-auto font-medium">{WIDGETS[widget].title}</span>
                    <button type="button" className={TOOL} aria-label="Nach oben" disabled={i === 0} onClick={() => onChange(shiftWidget(zones, id, -1))}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className={TOOL} aria-label="Nach unten" disabled={i === zones[zone].length - 1} onClick={() => onChange(shiftWidget(zones, id, 1))}>
                      <ArrowDown size={14} />
                    </button>
                    <select
                      aria-label="Bereich"
                      value={zone}
                      onChange={(e) => onChange(putWidget(zones, widget, e.target.value as ZoneId))}
                      className="h-7 rounded-lg border border-line bg-surface px-1 text-xs text-ink"
                    >
                      {ZONE_IDS.map((z) => (
                        <option key={z} value={z}>
                          {ZONE_LABELS[z]}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={cn(TOOL, 'text-red-300')} aria-label="Entfernen" onClick={() => onChange(removeWidget(zones, id))}>
                      <X size={14} />
                    </button>
                  </div>
                )}
                <WidgetLevelContext.Provider value={2}>{render(widget)}</WidgetLevelContext.Provider>
              </div>
            );
          })}
          {edit && (
            <button
              type="button"
              onClick={() => setPicker(zone)}
              disabled={hidden.length === 0}
              className="flex h-10 items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm text-accent-soft disabled:opacity-40"
            >
              <Plus size={14} /> {ZONE_LABELS[zone]} hinzufügen
            </button>
          )}
          {zone === 'left' && sideFooter}
        </div>
      ))}

      {!edit && (
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="order-5 flex h-10 items-center justify-center gap-1.5 text-sm font-medium text-accent-soft lg:hidden">
          {more ? 'Weniger' : 'Mehr vom Tag'}
          <ChevronDown size={16} className={cn('transition-transform', more && 'rotate-180')} />
        </button>
      )}

      <Sheet open={picker !== null} onClose={() => setPicker(null)} title="Hinzufügen" subtitle={picker ? `Bereich: ${ZONE_LABELS[picker]}` : undefined}>
        <div className="space-y-2">
          {hidden.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onChange(putWidget(zones, id, picker!));
                setPicker(null);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left hover:border-line-strong"
            >
              <Plus size={16} className="shrink-0 text-accent-soft" />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{WIDGETS[id].title}</span>
                <span className="block text-xs text-ink-muted">{WIDGETS[id].description}</span>
              </span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
