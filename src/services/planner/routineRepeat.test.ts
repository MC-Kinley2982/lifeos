import { describe, expect, it } from 'vitest';
import { createExampleData, defaultIntegrationSettings } from '../../domain/defaults';
import { routineSource } from '../../domain/sources';
import { addDays, weekDays } from '../../domain/time';
import type { DateKey, Routine, Weekday } from '../../domain/types';
import { buildDesiredEvents } from '../google/sync';
import { normalizeData } from '../../store/persistence';
import { computeGoalProgress } from './goals';
import { isRoutineWeek, nextRoutineDates, routineInterval, routineIntervalLabel, routineOccursOn } from './routineRepeat';
import { buildDaySchedule } from './schedule';
import type { PlannerData } from './types';

// Festes „heute“: Mittwoch, 30.09.2026 – das Beispiel „Schach-AG“ läuft mittwochs 16:30–18:00 (90 min).
const WED: DateKey = '2026-09-30';
const WED_NEXT: DateKey = '2026-10-07';
const WED_2: DateKey = '2026-10-14';

const base = (extra: Partial<Routine>): Pick<Routine, 'weekdays' | 'everyWeeks' | 'anchorDate'> => ({ weekdays: [2], ...extra });

describe('Routinen: Wochen-Intervall (reine Logik)', () => {
  it('ohne Intervall oder ohne Ankerdatum bleibt die Routine wöchentlich', () => {
    expect(routineInterval({})).toBe(1);
    expect(routineInterval({ everyWeeks: 2 })).toBe(1); // kein Anker → wöchentlich
    expect(routineInterval({ everyWeeks: 1, anchorDate: WED })).toBe(1);
    for (const d of [WED, WED_NEXT, WED_2]) expect(routineOccursOn(base({}), d)).toBe(true);
  });

  it('alle 2 Wochen: Anker-Woche ja, Zwischenwoche nein, danach wieder ja', () => {
    const r = base({ everyWeeks: 2, anchorDate: WED });
    expect(routineOccursOn(r, WED)).toBe(true);
    expect(routineOccursOn(r, WED_NEXT)).toBe(false);
    expect(routineOccursOn(r, WED_2)).toBe(true);
    expect(routineOccursOn(r, '2026-10-21')).toBe(false);
    // Auch vor dem Anker gilt der Rhythmus rückwärts
    expect(routineOccursOn(r, '2026-09-23')).toBe(false);
    expect(routineOccursOn(r, '2026-09-16')).toBe(true);
  });

  it('der Wochentag muss weiterhin passen (Do in einer Anker-Woche ist nicht dran)', () => {
    const r = base({ everyWeeks: 2, anchorDate: WED });
    expect(routineOccursOn(r, '2026-10-01')).toBe(false); // Donnerstag
  });

  it('alle 3 und frei wählbare N Wochen', () => {
    const r3 = base({ everyWeeks: 3, anchorDate: WED });
    expect([WED, '2026-10-07', '2026-10-14', '2026-10-21'].map((d) => routineOccursOn(r3, d))).toEqual([true, false, false, true]);
    const r5 = base({ everyWeeks: 5, anchorDate: WED });
    expect(routineOccursOn(r5, addDays(WED, 35))).toBe(true);
    expect(routineOccursOn(r5, addDays(WED, 28))).toBe(false);
  });

  it('Jahreswechsel: Rhythmus läuft über Silvester weiter', () => {
    const r = base({ everyWeeks: 2, anchorDate: '2026-12-23' });
    expect(routineOccursOn(r, '2026-12-23')).toBe(true);
    expect(routineOccursOn(r, '2026-12-30')).toBe(false);
    expect(routineOccursOn(r, '2027-01-06')).toBe(true);
    expect(routineOccursOn(r, '2027-01-13')).toBe(false);
    expect(nextRoutineDates(r, '2026-12-24', 3)).toEqual(['2027-01-06', '2027-01-20', '2027-02-03']);
  });

  it('Anker in der Vergangenheit (Vorjahr) rechnet richtig', () => {
    const r = base({ everyWeeks: 2, anchorDate: '2025-12-31' }); // Mittwoch
    // 2026-12-30 liegt 52 Wochen später → gerade → dran
    expect(routineOccursOn(r, '2026-12-30')).toBe(true);
    expect(routineOccursOn(r, '2027-01-06')).toBe(false);
  });

  it('Wochenbeginn laut Einstellung entscheidet, was „dieselbe Woche“ ist', () => {
    // Sa + So, Anker Samstag 03.10.2026, alle 2 Wochen
    const weekend: Weekday[] = [5, 6];
    const r = { weekdays: weekend, everyWeeks: 2, anchorDate: '2026-10-03' as DateKey };
    // Woche beginnt Montag: Sa 03.10. und So 04.10. gehören zusammen
    expect(routineOccursOn(r, '2026-10-03', 0)).toBe(true);
    expect(routineOccursOn(r, '2026-10-04', 0)).toBe(true);
    // Woche beginnt Sonntag: der Sonntag 04.10. beginnt schon die nächste (freie) Woche
    expect(routineOccursOn(r, '2026-10-03', 6)).toBe(true);
    expect(routineOccursOn(r, '2026-10-04', 6)).toBe(false);
    expect(isRoutineWeek(r, '2026-10-17', 0)).toBe(true);
  });

  it('nächste Termine und Beschriftung', () => {
    const r = base({ everyWeeks: 2, anchorDate: WED });
    expect(nextRoutineDates(r, WED, 3)).toEqual([WED, WED_2, '2026-10-28']);
    expect(nextRoutineDates(base({ weekdays: [] }), WED, 3)).toEqual([]);
    expect(routineIntervalLabel({})).toBe('jede Woche');
    expect(routineIntervalLabel(r)).toBe('jede 2. Woche');
    expect(routineIntervalLabel({ everyWeeks: 4, anchorDate: WED })).toBe('alle 4 Wochen');
  });
});

function setup(patch: Partial<Routine>): { data: PlannerData; chess: Routine } {
  const ex = createExampleData(WED, 'Test');
  const chess = ex.routines.find((r) => r.name === 'Schach-AG')!;
  Object.assign(chess, { goalId: 'g_chess', ...patch });
  const ts = '2026-09-01T00:00:00.000Z';
  const data: PlannerData = {
    settings: ex.settings,
    routines: ex.routines,
    events: ex.events,
    tasks: [],
    goals: [
      { id: 'g_chess', title: 'Schach', categoryId: chess.categoryId, color: '#fff', period: 'week', target: { minutes: 180 }, log: [], createdAt: ts, updatedAt: ts } as unknown as PlannerData['goals'][number],
    ],
    dailyStates: {},
    vacations: [],
    specialDays: [],
    subjects: ex.subjects,
    timetable: ex.timetable,
    homework: [],
    exams: ex.exams,
  };
  return { data, chess };
}

const hasChess = (data: PlannerData, date: DateKey) => buildDaySchedule(data, date).blocks.some((b) => b.title === 'Schach-AG');

describe('Routinen mit Intervall: Tagesplan, Ziele, Google', () => {
  it('Tagesplan: in der freien Woche taucht die Routine nicht auf', () => {
    const { data } = setup({ everyWeeks: 2, anchorDate: WED });
    expect(hasChess(data, WED)).toBe(true);
    expect(hasChess(data, WED_NEXT)).toBe(false);
    expect(hasChess(data, WED_2)).toBe(true);
  });

  it('bestehende Routine ohne Intervall bleibt wöchentlich', () => {
    const { data } = setup({});
    expect([WED, WED_NEXT, WED_2].every((d) => hasChess(data, d))).toBe(true);
  });

  it('freie Zeit: in der freien Woche ist die Routinen-Zeit nicht blockiert', () => {
    const { data } = setup({ everyWeeks: 2, anchorDate: WED });
    const free = (date: DateKey) => buildDaySchedule(data, date).freeSlots.some((s) => s.start <= 16 * 60 + 30 && s.end >= 18 * 60);
    expect(free(WED)).toBe(false);
    expect(free(WED_NEXT)).toBe(true);
  });

  it('Ziel-Fortschritt: nur die Anker-Wochen zählen', () => {
    const { data } = setup({ everyWeeks: 2, anchorDate: WED });
    const now = (d: DateKey) => new Date(`${d}T20:00:00`);
    expect(computeGoalProgress(data, weekDays(WED, 0), now(WED))['g_chess'].doneMin).toBe(90);
    // Folgewoche (5.–11.10.): keine Einheit
    const next = computeGoalProgress(data, weekDays(WED_NEXT, 0), now('2026-10-11'))['g_chess'];
    expect(next.doneMin).toBe(0);
    expect(next.plannedMin).toBe(0);
    // Woche danach: wieder 90 min
    expect(computeGoalProgress(data, weekDays(WED_2, 0), now('2026-10-18'))['g_chess'].doneMin).toBe(90);
  });

  it('Google-Sync: nur Termine der aktiven Wochen werden übertragen', () => {
    const { data, chess } = setup({ everyWeeks: 2, anchorDate: WED });
    const google = defaultIntegrationSettings().googleCalendar;
    const sync = {
      ...data,
      todos: [],
      settings: { ...data.settings, integrations: { googleCalendar: { ...google, calendarId: 'x@example.com', calendarName: 'X', push: { ...google.push, routines: true } } } },
    };
    const range = { from: WED, to: addDays(WED, 28) };
    const keys = buildDesiredEvents(sync, sync.settings.integrations.googleCalendar, range, 'Europe/Berlin').map((d) => d.key);
    const prefix = `routine:${routineSource(chess.id)}:`;
    const dates = keys.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
    expect(dates).toEqual([WED, WED_2]);
  });
});

describe('Routinen mit Intervall: Speichern und Laden', () => {
  const ts = '2026-09-01T00:00:00.000Z';
  const raw = (extra: Record<string, unknown>) =>
    normalizeData({ routines: [{ id: 'r', name: 'Schach', categoryId: 'c', color: '#fff', weekdays: [2], start: '16:00', end: '17:00', priority: 'low', blocksFreeTime: true, enabled: true, travelBeforeMin: 0, travelAfterMin: 0, createdAt: ts, updatedAt: ts, ...extra }] as Routine[] }).routines[0];

  it('alte Routinen ohne Felder bleiben unverändert (wöchentlich)', () => {
    const r = raw({});
    expect(r.everyWeeks).toBeUndefined();
    expect(r.anchorDate).toBeUndefined();
  });

  it('gültiges Intervall bleibt, ungültiges fällt auf „jede Woche“ zurück', () => {
    expect(raw({ everyWeeks: 2, anchorDate: WED })).toMatchObject({ everyWeeks: 2, anchorDate: WED });
    expect(raw({ everyWeeks: 2 }).everyWeeks).toBeUndefined(); // kein Anker
    expect(raw({ everyWeeks: 1, anchorDate: WED }).everyWeeks).toBeUndefined();
    expect(raw({ everyWeeks: 'abc', anchorDate: WED }).anchorDate).toBeUndefined();
    expect(raw({ everyWeeks: 3, anchorDate: 'morgen' }).everyWeeks).toBeUndefined();
    expect(raw({ everyWeeks: 999, anchorDate: WED }).everyWeeks).toBe(52);
  });

  it('JSON-Roundtrip (Speichern/Sync) erhält das Intervall', () => {
    const r = raw({ everyWeeks: 3, anchorDate: WED });
    const again = normalizeData({ routines: [JSON.parse(JSON.stringify(r))] }).routines[0];
    expect(again).toMatchObject({ everyWeeks: 3, anchorDate: WED });
  });
});
