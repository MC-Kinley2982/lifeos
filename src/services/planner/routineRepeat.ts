import { addDays, diffDays, getWeekday, startOfWeek } from '../../domain/time';
import type { DateKey, Routine, Weekday } from '../../domain/types';

/**
 * Routinen mit Wochen-Intervall (reine Logik).
 * Eine Routine findet an ihren Wochentagen statt – bei `everyWeeks` > 1 aber nur in jeder n-ten Woche,
 * gezählt ab der Woche von `anchorDate`. Wochen beginnen laut Einstellung (`weekStartsOn`).
 * Ohne Intervall oder ohne Ankerdatum bleibt die Routine wöchentlich (alte Daten).
 */

export const MAX_ROUTINE_WEEKS = 52;

/** Gültiges Intervall (1 = jede Woche). */
export function routineInterval(routine: Pick<Routine, 'everyWeeks' | 'anchorDate'>): number {
  const n = Math.round(Number(routine.everyWeeks));
  if (!Number.isFinite(n) || n < 2 || !routine.anchorDate) return 1;
  return Math.min(n, MAX_ROUTINE_WEEKS);
}

/** Liegt `date` in einer Woche, in der die Routine dran ist? (Wochentag wird nicht geprüft.) */
export function isRoutineWeek(routine: Pick<Routine, 'everyWeeks' | 'anchorDate'>, date: DateKey, weekStartsOn: Weekday = 0): boolean {
  const every = routineInterval(routine);
  if (every === 1 || !routine.anchorDate) return true;
  const weeks = Math.round(diffDays(startOfWeek(routine.anchorDate, weekStartsOn), startOfWeek(date, weekStartsOn)) / 7);
  return ((weeks % every) + every) % every === 0;
}

/** Findet die Routine an diesem Tag statt (Wochentag + Wochen-Intervall; ohne Aktiv-/Gültigkeitsprüfung)? */
export function routineOccursOn(routine: Pick<Routine, 'weekdays' | 'everyWeeks' | 'anchorDate'>, date: DateKey, weekStartsOn: Weekday = 0): boolean {
  return routine.weekdays.includes(getWeekday(date)) && isRoutineWeek(routine, date, weekStartsOn);
}

/** Die nächsten Termine ab `from` (einschließlich). */
export function nextRoutineDates(routine: Pick<Routine, 'weekdays' | 'everyWeeks' | 'anchorDate'>, from: DateKey, count: number, weekStartsOn: Weekday = 0): DateKey[] {
  const out: DateKey[] = [];
  if (routine.weekdays.length === 0) return out;
  const limit = (routineInterval(routine) + 1) * 7 * Math.max(1, count);
  for (let i = 0, d = from; i <= limit && out.length < count; i++, d = addDays(d, 1)) {
    if (routineOccursOn(routine, d, weekStartsOn)) out.push(d);
  }
  return out;
}

/** Kurztext für Listen: "jede Woche", "alle 2 Wochen". */
export function routineIntervalLabel(routine: Pick<Routine, 'everyWeeks' | 'anchorDate'>): string {
  const n = routineInterval(routine);
  return n === 1 ? 'jede Woche' : n === 2 ? 'jede 2. Woche' : `alle ${n} Wochen`;
}
