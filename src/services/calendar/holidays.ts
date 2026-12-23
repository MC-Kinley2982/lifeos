import { STATE_IDS } from '../../domain/defaults';
import { addDays } from '../../domain/time';
import type { CalendarEvent, DateKey, DayStateDefinition, Vacation } from '../../domain/types';

/**
 * Ferien aus dem Google Kalender: Ganztägige Einträge wie „Weihnachtsferien 2026 Baden-Württemberg“
 * sind keine Termine, sondern ein Zeitraum – daraus wird automatisch ein Ferien-Zeitraum.
 */

const HOLIDAY_RE = /ferien(?![a-zäöüß])/i;
const REGION_RE =
  /\s*[(,–-]?\s*(Baden-Württemberg|Bayern|Berlin|Brandenburg|Bremen|Hamburg|Hessen|Mecklenburg-Vorpommern|Niedersachsen|Nordrhein-Westfalen|Rheinland-Pfalz|Saarland|Sachsen-Anhalt|Sachsen|Schleswig-Holstein|Thüringen)\)?\s*$/i;

/** Zwischen zwei Funden derselben Ferien darf höchstens ein Wochenende + Feiertage liegen. */
const MERGE_GAP_DAYS = 5;

export function isHolidayEvent(e: Pick<CalendarEvent, 'source' | 'allDay' | 'title'>): boolean {
  return e.source === 'google' && e.allDay && HOLIDAY_RE.test(e.title);
}

/** „Weihnachtsferien 2026 Baden-Württemberg“ → „Weihnachtsferien 2026“. */
export function holidayName(title: string): string {
  return title.replace(REGION_RE, '').trim() || title.trim();
}

/** Art der Ferien ohne Jahreszahl – nächstes Jahr gelten dieselben Einstellungen. */
export function holidayKind(name: string): string {
  return name.toLowerCase().replace(/\d{4}(\s*\/\s*\d{2,4})?/g, '').replace(/\s+/g, ' ').trim();
}

interface Run {
  name: string;
  start: DateKey;
  end: DateKey;
}

function runsOf(events: CalendarEvent[]): Run[] {
  const sorted = events.map((e) => ({ name: holidayName(e.title), date: e.date })).sort((a, b) => a.name.localeCompare(b.name) || a.date.localeCompare(b.date));
  const runs: Run[] = [];
  for (const { name, date } of sorted) {
    const last = runs[runs.length - 1];
    if (last && last.name === name && date <= addDays(last.end, MERGE_GAP_DAYS)) {
      if (date > last.end) last.end = date;
    } else runs.push({ name, start: date, end: date });
  }
  return runs;
}

/**
 * Ferien-Zeiträume mit den gefundenen Google-Einträgen abgleichen. Eigene Einstellungen je Zeitraum bleiben erhalten.
 * `range` = gelesener Zeitraum (from ≤ Datum < to); ohne ihn wird nur ergänzt, nie gekürzt.
 */
export function mergeHolidays(vacations: Vacation[], events: CalendarEvent[], dayStates: DayStateDefinition[], range?: { from: DateKey; to: DateKey }): Vacation[] {
  if (!dayStates.some((s) => s.id === STATE_IDS.holidays)) return vacations;
  const out = [...vacations];
  const matched = new Set<string>();

  for (const run of runsOf(events.filter(isHolidayEvent))) {
    const i = out.findIndex(
      (v) => v.source === 'google' && v.name === run.name && addDays(v.endDate, MERGE_GAP_DAYS) >= run.start && addDays(v.startDate, -MERGE_GAP_DAYS) <= run.end,
    );
    if (i >= 0) {
      const v = out[i];
      // Außerhalb des gelesenen Zeitraums weiß Google nichts Neues → dort gilt der gemerkte Stand.
      const cutStart = !range || run.start <= range.from;
      const cutEnd = !range || run.end >= addDays(range.to, -1);
      const startDate = cutStart && v.startDate < run.start ? v.startDate : run.start;
      const endDate = cutEnd && v.endDate > run.end ? v.endDate : run.end;
      if (startDate !== v.startDate || endDate !== v.endDate) out[i] = { ...v, startDate, endDate };
      matched.add(v.id);
    } else {
      const same = [...out].reverse().find((v) => holidayKind(v.name) === holidayKind(run.name));
      const id = `gvac_${holidayKind(run.name).replace(/[^a-zäöüß0-9]+/g, '-')}_${run.start}`;
      out.push({
        id,
        name: run.name,
        startDate: run.start,
        endDate: run.end,
        stateId: same?.stateId ?? STATE_IDS.holidays,
        source: 'google',
        ...(same?.sourceRules ? { sourceRules: { ...same.sourceRules } } : {}),
      });
      matched.add(id);
    }
  }

  // Aus Google gelöschte, komplett in der Zukunft liegende Ferien wieder entfernen.
  const next = range ? out.filter((v) => v.source !== 'google' || matched.has(v.id) || !(v.startDate > range.from && v.endDate < addDays(range.to, -1))) : out;
  return next.length === vacations.length && next.every((v, i) => v === vacations[i]) ? vacations : next;
}
