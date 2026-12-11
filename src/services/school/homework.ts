import type { HomeworkInput } from '../../domain/factories';
import { addDays, minutesSinceMidnight, MINUTES_PER_DAY, toDateKey, toMinutes } from '../../domain/time';
import type { DateKey, Homework, HomeworkDeadline, ID, SchoolBlock } from '../../domain/types';
import type { PlannerData } from '../planner/types';
import { nextLessonOf, subjectById } from './timetable';
import type { Moment } from './types';

export interface LearnedHomeworkTime {
  /** Gleitender Durchschnitt, auf 5 Minuten gerundet. */
  minutes: number;
  /** Aus so vielen erledigten Hausaufgaben. */
  samples: number;
}

/**
 * Gelernte Hausaufgabenzeit eines Fachs: Durchschnitt der tatsächlich gebrauchten Minuten der letzten
 * erledigten Hausaufgaben (Anzahl und Mindestmenge in den Schul-Einstellungen). Null, solange zu wenig Werte da sind.
 */
export function learnedHomeworkMinutes(data: PlannerData, subjectId: ID): LearnedHomeworkTime | null {
  const s = data.settings.school;
  if (!s.learnHomeworkTime) return null;
  const recent = data.homework
    .filter((h) => h.subjectId === subjectId && h.status === 'done' && !h.autoCompleted && (h.actualMinutes ?? 0) > 0)
    .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt))
    .slice(0, Math.max(1, s.homeworkLearnSamples));
  if (recent.length === 0 || recent.length < Math.max(1, s.homeworkLearnMinSamples)) return null;
  const avg = recent.reduce((sum, h) => sum + h.actualMinutes!, 0) / recent.length;
  return { minutes: Math.max(5, Math.round(avg / 5) * 5), samples: recent.length };
}

/** Standard-Dauer: gelernter Fach-Durchschnitt, sonst der Startwert des Fachs, sonst die allgemeine Ø-Hausaufgabenzeit. */
export function defaultHomeworkMinutes(data: PlannerData, subjectId: ID): number {
  return learnedHomeworkMinutes(data, subjectId)?.minutes ?? subjectById(data, subjectId)?.homeworkMinutes ?? data.settings.school.defaultHomeworkMinutes;
}

/**
 * Deadline = Beginn der nächsten Stunde dieses Fachs (an einem späteren Schultag).
 * Gibt es keine, gilt der Fallback aus den Einstellungen.
 */
export function computeHomeworkDeadline(data: PlannerData, subjectId: ID, assignedDate: DateKey): HomeworkDeadline {
  const next = nextLessonOf(data, subjectId, assignedDate);
  if (next) return { date: next.date, time: next.entry.start, source: 'nextLesson' };
  return { date: addDays(assignedDate, Math.max(1, data.settings.school.fallbackDeadlineDays)), source: 'fallback' };
}

/** Vorlage für eine neue Hausaufgabe inkl. automatischer Dauer und Deadline. */
export function createHomeworkInput(data: PlannerData, subjectId: ID, assignedDate: DateKey, patch: Partial<HomeworkInput> = {}): HomeworkInput {
  return {
    subjectId,
    title: '',
    estimatedMinutes: defaultHomeworkMinutes(data, subjectId),
    priority: data.settings.school.defaultHomeworkPriority,
    energy: 'medium',
    assignedDate,
    deadline: computeHomeworkDeadline(data, subjectId, assignedDate),
    status: 'todo',
    plannedBlocks: [],
    ...patch,
  };
}

export function deadlineMoment(deadline: HomeworkDeadline): Moment {
  return { date: deadline.date, minute: deadline.time ? toMinutes(deadline.time) : MINUTES_PER_DAY };
}

export function isBeforeMoment(a: Moment, b: Moment): boolean {
  return a.date < b.date || (a.date === b.date && a.minute < b.minute);
}

export function nowMoment(now: Date): Moment {
  return { date: toDateKey(now), minute: minutesSinceMidnight(now) };
}

export function blockStart(block: SchoolBlock): number {
  return toMinutes(block.start);
}

export function blockEnd(block: SchoolBlock): number {
  return toMinutes(block.start) + block.durationMin;
}

/** Endet der Block erst nach "jetzt"? (Vergangene, nicht erledigte Blöcke gelten als verpasst.) */
export function isBlockUpcoming(block: SchoolBlock, now: Date): boolean {
  const m = nowMoment(now);
  if (block.date !== m.date) return block.date > m.date;
  return blockEnd(block) > m.minute;
}

export function doneMinutes(blocks: SchoolBlock[]): number {
  return blocks.filter((b) => b.done).reduce((sum, b) => sum + b.durationMin, 0);
}

export function upcomingMinutes(blocks: SchoolBlock[], now: Date): number {
  return blocks.filter((b) => !b.done && isBlockUpcoming(b, now)).reduce((sum, b) => sum + b.durationMin, 0);
}

/**
 * Deadline-Tag ist vorbei und die Hausaufgabe wurde nicht abgehakt: ab dem nächsten Tag gilt sie als erledigt
 * (sofern nicht ausgeschaltet und nicht von dir wieder geöffnet). Gilt auch schon, bevor die automatische
 * Markierung gespeichert ist – so planen und zählen alle Stellen gleich.
 */
export function isHomeworkExpired(hw: Homework, today: DateKey, autoComplete = true): boolean {
  return autoComplete && hw.status !== 'done' && !hw.keepOpen && hw.deadline.date < today;
}

/** Erledigt (abgehakt oder automatisch) – es wird nichts mehr dafür geplant. */
export function isHomeworkClosed(hw: Homework, today: DateKey, autoComplete = true): boolean {
  return hw.status === 'done' || isHomeworkExpired(hw, today, autoComplete);
}

/**
 * Hakt alle abgelaufenen Hausaufgaben automatisch ab. Gibt dieselbe Liste zurück, wenn nichts zu tun ist.
 * Setzt bewusst weder `actualMinutes` (zählt nicht als gelernte Zeit) noch etwas im Rückblick;
 * noch offene Blöcke ab heute werden freigegeben.
 */
export function autoCompleteHomework(list: Homework[], today: DateKey, now: Date): Homework[] {
  if (!list.some((h) => isHomeworkExpired(h, today))) return list;
  const ts = now.toISOString();
  return list.map((h) =>
    isHomeworkExpired(h, today)
      ? {
          ...h,
          status: 'done' as const,
          autoCompleted: true,
          completedAt: ts,
          plannedBlocks: h.plannedBlocks.filter((b) => b.done || b.date < today),
          updatedAt: ts,
        }
      : h,
  );
}

/** Noch nicht eingeplante Restzeit einer Hausaufgabe. */
export function homeworkRemainingMinutes(hw: Homework, now: Date): number {
  if (hw.status === 'done') return 0;
  return Math.max(0, hw.estimatedMinutes - doneMinutes(hw.plannedBlocks) - upcomingMinutes(hw.plannedBlocks, now));
}

/** Noch zu erledigende Zeit (unabhängig davon, ob schon eingeplant). */
export function homeworkOpenMinutes(hw: Homework): number {
  if (hw.status === 'done') return 0;
  return Math.max(0, hw.estimatedMinutes - doneMinutes(hw.plannedBlocks));
}

export function isHomeworkOverdue(hw: Homework, now: Date): boolean {
  return hw.status !== 'done' && isBeforeMoment(deadlineMoment(hw.deadline), nowMoment(now));
}

/** Offene Hausaufgaben, nach Deadline sortiert. */
export function openHomework(data: PlannerData, today?: DateKey): Homework[] {
  const auto = data.settings.school.autoCompleteHomework;
  return data.homework
    .filter((h) => h.status !== 'done' && !(today && isHomeworkExpired(h, today, auto)))
    .sort((a, b) => {
      const da = deadlineMoment(a.deadline);
      const db = deadlineMoment(b.deadline);
      return da.date.localeCompare(db.date) || da.minute - db.minute;
    });
}
