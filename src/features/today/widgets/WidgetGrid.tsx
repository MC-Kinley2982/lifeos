import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Check, GripVertical, LayoutGrid, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { TodayWidgetPlacement } from '../../../domain/types';
import {
  addWidget,
  clampSpan,
  defaultLayout,
  hiddenWidgets,
  HEIGHT_STEP,
  levelForSpan,
  moveWidget,
  removeWidget,
  resizeWidget,
  SIZE_PRESETS,
  WIDGETS,
  type WidgetId,
} from '../../../services/widgets/layout';
import { Button } from '../../../ui/Button';
import { cn } from '../../../ui/cn';
import { isEditable } from '../../../ui/interaction';
import { Sheet } from '../../../ui/Sheet';
import { WidgetLevelContext } from './WidgetLevel';

interface Props {
  layout: TodayWidgetPlacement[];
  onChange: (layout: TodayWidgetPlacement[]) => void;
  render: (id: WidgetId) => ReactNode;
  /** Feste Elemente über den Widgets (z. B. der Hinweis zum Tageszustand). */
  leading?: ReactNode;
}

const GAP = 16;
const LEVEL_NAMES = { 1: 'Kompakt', 2: 'Normal', 3: 'Ausführlich' } as const;

type Menu = { x: number; y: number; id: WidgetId | null };
type Drag = { id: WidgetId; startX: number; startY: number; dx: number; dy: number; over: WidgetId | null };
type Resize = { id: WidgetId; left: number; top: number; natural: number; span: number; height?: number };

const isDesktop = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

/**
 * Raster der Heute-Seite: Widgets lassen sich anordnen (Ziehen), in der Größe ändern (Ecke ziehen),
 * entfernen und hinzufügen – per „Anpassen“-Knopf oder Rechtsklick. Breite bestimmt die Detailstufe.
 */
export function WidgetGrid({ layout, onChange, render, leading }: Props) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [picker, setPicker] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [resize, setResize] = useState<Resize | null>(null);

  const shown = resize ? resizeWidget(layout, resize.id, resize.span, resize.height) : layout;
  const hidden = hiddenWidgets(layout);

  // Menü schließt bei Klick daneben, ESC oder Scrollen.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const onContextMenu = (e: React.MouseEvent) => {
    if (isEditable(e.target as Element)) return; // Eingabefelder behalten ihr normales Menü
    e.preventDefault();
    const id = (e.target as Element).closest<HTMLElement>('[data-widget-id]')?.dataset.widgetId as WidgetId | undefined;
    setMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 320), id: id ?? null });
  };

  // ── Verschieben ───────────────────────────────────────────
  const startDrag = (e: ReactPointerEvent<HTMLElement>, id: WidgetId) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-drag]')) return;
    // Maus: von überall ziehen. Touch: nur am Griff, damit man die Seite weiter scrollen kann.
    if (e.pointerType !== 'mouse' && !target.closest('[data-drag-handle]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, over: null });
  };
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    const over = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => (el as HTMLElement).closest<HTMLElement>('[data-widget-id]')?.dataset.widgetId as WidgetId | undefined)
      .find((id) => id && id !== drag.id);
    setDrag({ ...drag, dx: e.clientX - drag.startX, dy: e.clientY - drag.startY, over: over ?? null });
  };
  const endDrag = () => {
    if (drag?.over) onChange(moveWidget(layout, drag.id, drag.over));
    setDrag(null);
  };

  // ── Größe ändern ──────────────────────────────────────────
  const startResize = (e: ReactPointerEvent<HTMLElement>, id: WidgetId) => {
    e.stopPropagation();
    const item = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-widget-id]')!;
    const rect = item.getBoundingClientRect();
    const keep = item.style.minHeight;
    item.style.minHeight = '0';
    const natural = item.offsetHeight; // Höhe ohne feste Mindesthöhe
    item.style.minHeight = keep;
    e.currentTarget.setPointerCapture(e.pointerId);
    const current = layout.find((p) => p.id === id)!;
    setResize({ id, left: rect.left, top: rect.top, natural, span: current.span, height: current.height });
  };
  const moveResize = (e: ReactPointerEvent<HTMLElement>) => {
    if (!resize || !gridRef.current) return;
    const grid = gridRef.current.getBoundingClientRect();
    const colW = (grid.width - GAP * 5) / 6;
    const span = isDesktop() ? clampSpan((e.clientX - resize.left + GAP) / (colW + GAP)) : resize.span;
    const raw = e.clientY - resize.top;
    const height = raw > resize.natural + HEIGHT_STEP ? Math.round(raw / HEIGHT_STEP) * HEIGHT_STEP : undefined;
    setResize({ ...resize, span, height });
  };
  const endResize = () => {
    if (resize) onChange(resizeWidget(layout, resize.id, resize.span, resize.height));
    setResize(null);
  };

  const setSize = (id: WidgetId, span: number) => onChange(resizeWidget(layout, id, span, layout.find((p) => p.id === id)?.height));
  const remove = (id: WidgetId) => onChange(removeWidget(layout, id));
  const add = (id: WidgetId) => {
    onChange(addWidget(layout, id));
    setPicker(false);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        {edit && (
          <>
            <span className="mr-auto text-xs text-ink-muted">Ziehen zum Verschieben · Ecke unten rechts zum Vergrößern/Verkleinern · Rechtsklick für mehr</span>
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => onChange(defaultLayout())}>
              Standard
            </Button>
            <Button size="sm" variant="secondary" icon={Plus} onClick={() => setPicker(true)} disabled={hidden.length === 0}>
              Widget
            </Button>
          </>
        )}
        <Button size="sm" variant={edit ? 'primary' : 'ghost'} icon={edit ? Check : LayoutGrid} onClick={() => setEdit((v) => !v)}>
          {edit ? 'Fertig' : 'Anpassen'}
        </Button>
      </div>

      <div
        ref={gridRef}
        onContextMenu={onContextMenu}
        className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-flow-dense lg:grid-cols-6 lg:items-start"
        style={{ minHeight: 120 }}
      >
        {leading}
        {shown.map((p) => {
          const id = p.id as WidgetId;
          const level = levelForSpan(p.span);
          const dragging = drag?.id === id;
          const style = {
            '--span': p.span,
            minHeight: p.height,
            ...(dragging ? { transform: `translate(${drag.dx}px, ${drag.dy}px)`, zIndex: 40, opacity: 0.85 } : {}),
          } as CSSProperties;
          return (
            <div
              key={id}
              data-widget-id={id}
              style={style}
              className={cn(
                'relative grid min-w-0 lg:[grid-column:span_var(--span)] has-[>[data-widget-content]:empty]:hidden',
                !dragging && !resize && 'transition-[opacity]',
                edit && 'min-h-[104px]',
                edit && drag?.over === id && 'rounded-[22px] ring-2 ring-accent-soft',
              )}
            >
              <WidgetLevelContext.Provider value={level}>
                <div data-widget-content className={cn('grid min-w-0 empty:hidden', edit && 'pointer-events-none select-none')}>
                  {render(id)}
                </div>
              </WidgetLevelContext.Provider>
              {edit && (
                <div
                  className={cn(
                    'absolute inset-0 z-10 rounded-[22px] border-2 border-dashed border-accent-soft/50 bg-bg/20',
                    dragging ? 'cursor-grabbing' : 'cursor-grab',
                  )}
                  onPointerDown={(e) => startDrag(e, id)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={() => setDrag(null)}
                >
                  <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-xl bg-bg/90 px-2 py-1 text-xs font-medium text-ink shadow-lg">
                    <span data-drag-handle className="touch-none text-accent-soft" aria-label="Zum Verschieben ziehen">
                      <GripVertical size={16} />
                    </span>
                    {WIDGETS[id].title}
                    <span className="text-ink-faint">· {LEVEL_NAMES[level]}</span>
                  </div>
                  <div data-no-drag className="absolute bottom-2 left-2 flex items-center gap-1 rounded-xl bg-bg/90 p-1 shadow-lg sm:bottom-auto sm:left-auto sm:right-2 sm:top-2">
                    {SIZE_PRESETS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setSize(id, s.span)}
                        className={cn('h-7 rounded-lg px-2 text-[11px] font-medium', levelForSpan(p.span) === levelForSpan(s.span) ? 'bg-accent/25 text-accent-ink' : 'text-ink-muted hover:bg-white/10')}
                      >
                        {s.label}
                      </button>
                    ))}
                    <button type="button" aria-label="Entfernen" onClick={() => remove(id)} className="flex h-7 w-7 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/15">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div
                    data-no-drag
                    aria-label="Größe ändern"
                    onPointerDown={(e) => startResize(e, id)}
                    onPointerMove={moveResize}
                    onPointerUp={endResize}
                    onPointerCancel={() => setResize(null)}
                    className="absolute bottom-0 right-0 flex h-9 w-9 cursor-nwse-resize touch-none items-end justify-end rounded-br-[20px] p-1.5"
                  >
                    <span className="block h-4 w-4 rounded-br-lg border-b-[3px] border-r-[3px] border-accent-soft" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {menu && (
        <div
          role="menu"
          className="fixed z-[70] w-56 rounded-2xl border border-line-strong bg-surface-2 p-1.5 text-sm shadow-2xl"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {menu.id && (
            <>
              <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{WIDGETS[menu.id].title}</p>
              {SIZE_PRESETS.map((s) => {
                const current = layout.find((p) => p.id === menu.id);
                const active = current && levelForSpan(current.span) === levelForSpan(s.span);
                return (
                  <MenuItem key={s.label} onClick={() => { setSize(menu.id!, s.span); setMenu(null); }}>
                    <span className="w-4">{active ? <Check size={14} /> : null}</span> Größe: {s.label}
                  </MenuItem>
                );
              })}
              <MenuItem danger onClick={() => { remove(menu.id!); setMenu(null); }}>
                <Trash2 size={14} className="w-4" /> Entfernen
              </MenuItem>
              <div className="my-1 h-px bg-line" />
            </>
          )}
          <MenuItem disabled={hidden.length === 0} onClick={() => { setPicker(true); setMenu(null); }}>
            <Plus size={14} className="w-4" /> Neues Widget hinzufügen …
          </MenuItem>
          <MenuItem onClick={() => { setEdit((v) => !v); setMenu(null); }}>
            <LayoutGrid size={14} className="w-4" /> {edit ? 'Anordnen beenden' : 'Anordnen & Größe ändern'}
          </MenuItem>
          <MenuItem onClick={() => { onChange(defaultLayout()); setMenu(null); }}>
            <RotateCcw size={14} className="w-4" /> Standard-Anordnung
          </MenuItem>
        </div>
      )}

      <Sheet open={picker} onClose={() => setPicker(false)} title="Widget hinzufügen" subtitle="Was soll auf der Heute-Seite stehen?">
        {hidden.length === 0 ? (
          <p className="text-sm text-ink-muted">Alle Widgets sind schon auf der Seite.</p>
        ) : (
          <div className="space-y-2">
            {hidden.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => add(id)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong"
              >
                <Plus size={16} className="shrink-0 text-accent-soft" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{WIDGETS[id].title}</span>
                  <span className="block text-xs text-ink-muted">{WIDGETS[id].description}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function MenuItem({ children, onClick, danger, disabled }: { children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/8 disabled:opacity-40',
        danger ? 'text-red-300' : 'text-ink',
      )}
    >
      {children}
    </button>
  );
}
