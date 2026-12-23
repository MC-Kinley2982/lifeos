import type { TodayZones } from '../../domain/types';

/**
 * Heute-Seite ohne Kästen: vier Bereiche (links, Mitte, rechts, unten), in jedem stehen Bausteine
 * untereinander (unten nebeneinander). Neue Bausteine: hier eintragen und in TodayPage rendern.
 */
export const WIDGET_IDS = ['day', 'now', 'todos', 'training', 'vocab', 'goals', 'stats', 'school', 'strip', 'tasks', 'briefing', 'timeline', 'free'] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export const ZONE_IDS = ['left', 'middle', 'right', 'bottom'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];
export const ZONE_LABELS: Record<ZoneId, string> = { left: 'Links', middle: 'Mitte', right: 'Rechts', bottom: 'Unten' };

export const WIDGETS: Record<WidgetId, { title: string; description: string }> = {
  day: { title: 'Dein Tag (Liste)', description: 'Der Tag untereinander, mit Strich für jetzt' },
  now: { title: 'Jetzt', description: 'Was gerade läuft und was als Nächstes kommt' },
  todos: { title: 'To-dos', description: 'Die obersten To-dos mit Abhaken und Eingabefeld' },
  training: { title: 'Training', description: 'Ampel vom Garmin-Check-in oder „Check-in machen“' },
  vocab: { title: 'Vokabeln', description: 'Fällige Karten, Lernen und Alle lernen' },
  goals: { title: 'Ziele', description: 'Ringe mit dem Fortschritt deiner Ziele' },
  stats: { title: 'Zustand · Energie · Frei', description: 'Die drei Tageszahlen' },
  school: { title: 'Schule', description: 'Fächer, Hausaufgaben und nahe Tests' },
  strip: { title: 'Zeitleiste quer', description: 'Der Tag als Leiste von früh bis spät' },
  tasks: { title: 'Aufgaben', description: 'Aufgaben des Tages mit Fortschritt' },
  briefing: { title: 'Tagesüberblick', description: 'Kurzer Vorschlag für den Tag und Planen-Knopf' },
  timeline: { title: 'Zeitleiste ausführlich', description: 'Alle Termine und Blöcke zum Bearbeiten' },
  free: { title: 'Freie Zeit', description: 'Freie Zeit und „Mehr Freizeit“' },
};

export function defaultZones(): TodayZones {
  return { left: ['day'], middle: ['now', 'todos'], right: ['training', 'vocab', 'goals'], bottom: ['stats', 'school'] };
}

const isWidgetId = (id: unknown): id is WidgetId => (WIDGET_IDS as readonly unknown[]).includes(id);

/** Gespeicherte Anordnung prüfen: Unbekanntes und Doppeltes entfernen. Ohne Angabe = Standard. */
export function normalizeZones(raw: unknown): TodayZones {
  if (!raw || typeof raw !== 'object') return defaultZones();
  const seen = new Set<string>();
  const out: TodayZones = { left: [], middle: [], right: [], bottom: [] };
  for (const zone of ZONE_IDS) {
    const list = (raw as Partial<Record<ZoneId, unknown>>)[zone];
    if (!Array.isArray(list)) continue;
    for (const id of list) {
      if (!isWidgetId(id) || seen.has(id)) continue;
      seen.add(id);
      out[zone].push(id);
    }
  }
  return out;
}

export function removeWidget(zones: TodayZones, id: string): TodayZones {
  const out = { ...zones };
  for (const zone of ZONE_IDS) out[zone] = zones[zone].filter((x) => x !== id);
  return out;
}

/** Ans Ende eines Bereichs setzen (neu oder aus einem anderen Bereich). */
export function putWidget(zones: TodayZones, id: WidgetId, zone: ZoneId): TodayZones {
  const out = removeWidget(zones, id);
  out[zone] = [...out[zone], id];
  return out;
}

/** Innerhalb des Bereichs um einen Platz verschieben (-1 = früher, 1 = später). */
export function shiftWidget(zones: TodayZones, id: string, dir: -1 | 1): TodayZones {
  const zone = ZONE_IDS.find((z) => zones[z].includes(id));
  if (!zone) return zones;
  const list = [...zones[zone]];
  const i = list.indexOf(id);
  const j = i + dir;
  if (j < 0 || j >= list.length) return zones;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...zones, [zone]: list };
}

export function hiddenWidgets(zones: TodayZones): WidgetId[] {
  return WIDGET_IDS.filter((id) => !ZONE_IDS.some((z) => zones[z].includes(id)));
}

/** Detailstufe einer Karte: 1 = nur das Wichtigste, 2 = normal, 3 = ausführlich. */
export type WidgetLevel = 1 | 2 | 3;
