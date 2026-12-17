import type { TodayWidgetPlacement } from '../../domain/types';

/** Alle Widgets der Heute-Seite. Neue Bereiche: hier eintragen und in TodayPage rendern. */
export const WIDGET_IDS = ['briefing', 'now', 'todos', 'vocab', 'training', 'goals', 'tasks', 'school', 'strip', 'stats', 'timeline', 'free'] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export interface WidgetMeta {
  title: string;
  description: string;
  /** Standardbreite in Spalten (von 6). */
  span: number;
  /** Nur für den heutigen Tag sinnvoll. */
  todayOnly?: boolean;
}

export const WIDGETS: Record<WidgetId, WidgetMeta> = {
  briefing: { title: 'Tagesüberblick', description: 'Kurzer Vorschlag für den Tag und Planen-Knopf', span: 6, todayOnly: true },
  now: { title: 'Jetzt', description: 'Was gerade läuft und was als Nächstes kommt', span: 4, todayOnly: true },
  todos: { title: 'To-dos', description: 'Kleine Liste mit Abhaken und „Neues To-do“', span: 3 },
  vocab: { title: 'Vokabeln', description: 'Fällige Karten, Lernen und Alle lernen', span: 3, todayOnly: true },
  training: { title: 'Training', description: 'Ampel vom Garmin-Check-in oder „Check-in machen“', span: 3, todayOnly: true },
  goals: { title: 'Ziele', description: 'Ringe mit dem Fortschritt deiner Ziele', span: 2 },
  tasks: { title: 'Aufgaben', description: 'Aufgaben des Tages mit Fortschritt', span: 3 },
  school: { title: 'Schule', description: 'Fächer, Hausaufgaben und nahe Tests', span: 3 },
  strip: { title: 'Tagesleiste', description: 'Der Tag als Leiste von früh bis spät', span: 6 },
  stats: { title: 'Tageszahlen', description: 'Freie Zeit, Energie und Tageszustand', span: 6 },
  timeline: { title: 'Zeitleiste', description: 'Alle Termine und Blöcke des Tages', span: 4 },
  free: { title: 'Freie Zeit', description: 'Freie Zeit und „Mehr Freizeit“', span: 2 },
};

export const MIN_SPAN = 2;
export const MAX_SPAN = 6;
export const HEIGHT_STEP = 20;
const MAX_HEIGHT = 1200;

/** Standard-Anordnung: gute Reihenfolge am Handy (von oben nach unten) und sechs Spalten am Desktop. */
export function defaultLayout(): TodayWidgetPlacement[] {
  const order: WidgetId[] = ['briefing', 'now', 'training', 'todos', 'vocab', 'goals', 'tasks', 'school', 'strip', 'stats', 'timeline', 'free'];
  return order.map((id) => ({ id, span: id === 'goals' ? 2 : WIDGETS[id].span }));
}

const isWidgetId = (id: string): id is WidgetId => (WIDGET_IDS as readonly string[]).includes(id);

export const clampSpan = (span: number) => Math.min(MAX_SPAN, Math.max(MIN_SPAN, Math.round(Number.isFinite(span) ? span : MIN_SPAN)));

/** Gespeicherte Anordnung prüfen: Unbekanntes und Doppeltes entfernen, Größen begrenzen. Ohne Angabe = Standard. */
export function normalizeLayout(raw: unknown): TodayWidgetPlacement[] {
  if (!Array.isArray(raw)) return defaultLayout();
  const seen = new Set<string>();
  const out: TodayWidgetPlacement[] = [];
  for (const p of raw as Array<Partial<TodayWidgetPlacement> | null>) {
    if (!p || typeof p.id !== 'string' || !isWidgetId(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    const height = typeof p.height === 'number' && p.height > 0 ? Math.min(MAX_HEIGHT, Math.round(p.height / HEIGHT_STEP) * HEIGHT_STEP) : undefined;
    out.push({ id: p.id, span: clampSpan(typeof p.span === 'number' ? p.span : WIDGETS[p.id].span), ...(height ? { height } : {}) });
  }
  return out;
}

/** Detailstufe aus der Breite: 1 = nur das Wichtigste (2 Spalten), 2 = normal (3–4), 3 = ausführlich (5–6). */
export type WidgetLevel = 1 | 2 | 3;
export function levelForSpan(span: number): WidgetLevel {
  return span <= 2 ? 1 : span <= 4 ? 2 : 3;
}

/** Feste Größen zum Antippen: Klein / Mittel / Groß. */
export const SIZE_PRESETS = [
  { label: 'Klein', span: 2 },
  { label: 'Mittel', span: 4 },
  { label: 'Groß', span: 6 },
] as const;

export function resizeWidget(layout: TodayWidgetPlacement[], id: string, span: number, height?: number): TodayWidgetPlacement[] {
  return layout.map((p) => {
    if (p.id !== id) return p;
    const { height: _old, ...rest } = p;
    return { ...rest, span: clampSpan(span), ...(height && height > 0 ? { height: Math.min(MAX_HEIGHT, Math.round(height / HEIGHT_STEP) * HEIGHT_STEP) } : {}) };
  });
}

/** `id` an die Stelle von `target` setzen (davor, wenn es vorher weiter hinten stand, sonst danach – wie beim Ziehen in Listen). */
export function moveWidget(layout: TodayWidgetPlacement[], id: string, target: string): TodayWidgetPlacement[] {
  const from = layout.findIndex((p) => p.id === id);
  const to = layout.findIndex((p) => p.id === target);
  if (from < 0 || to < 0 || from === to) return layout;
  const next = [...layout];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function removeWidget(layout: TodayWidgetPlacement[], id: string): TodayWidgetPlacement[] {
  return layout.filter((p) => p.id !== id);
}

export function addWidget(layout: TodayWidgetPlacement[], id: WidgetId): TodayWidgetPlacement[] {
  if (layout.some((p) => p.id === id)) return layout;
  return [...layout, { id, span: WIDGETS[id].span }];
}

/**
 * Ein neues Widget in eine vorhandene (selbst angepasste) Anordnung einfügen – direkt hinter `after`
 * (erstes davon, das vorhanden ist), sonst ganz vorne. Ist es schon da, bleibt alles, wie es ist.
 */
export function insertWidget(layout: TodayWidgetPlacement[], id: WidgetId, after: WidgetId[]): TodayWidgetPlacement[] {
  if (layout.some((p) => p.id === id)) return layout;
  const anchor = after.map((a) => layout.findIndex((p) => p.id === a)).find((i) => i >= 0) ?? -1;
  const next = [...layout];
  next.splice(anchor + 1, 0, { id, span: WIDGETS[id].span });
  return next;
}

/** Widgets, die gerade nicht auf der Seite sind. */
export function hiddenWidgets(layout: TodayWidgetPlacement[]): WidgetId[] {
  return WIDGET_IDS.filter((id) => !layout.some((p) => p.id === id));
}
