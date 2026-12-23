import { CATEGORY_IDS } from '../../domain/defaults';
import { toHHMM } from '../../domain/time';
import type { DaySchedule, ScheduleBlock, TrainingIntensity, TrainingKind, TrainingPlanDay, TrainingSettings, Weekday } from '../../domain/types';

/**
 * Sport aus dem Tagesplan holen ("Synchronisieren" auf der Training-Seite).
 *
 * Der Tagesplan berücksichtigt schon Ferien, Tageszustände (z. B. krank) und einzeln ausgelassene
 * Routinen – was dort nicht steht, findet heute nicht statt. Aus den Sport-Blöcken wird das
 * Training des Tages; die Intensität kommt aus dem passenden Eintrag im Wochenplan.
 */

const RUN_RE = /lauf|jogg|garmin|intervall|crescendo/;
const SPORT_RE = /fu(ß|ss)ball|spikeball|training|sport|basketball|volleyball|handball|tennis|schwimm|fitness/;
/** Wege und Pausen gehören zum Sport, sind aber selbst keiner. */
const SPORT_KINDS: ScheduleBlock['kind'][] = ['routine', 'event', 'task'];

/** Ein Tag ohne Training im Wochenplan. */
export const REST_DAY: Omit<TrainingPlanDay, 'weekday'> = { title: 'Ruhetag', intensity: 'rest', kind: 'sport' };

const ORDER: TrainingIntensity[] = ['rest', 'easy', 'medium', 'hard', 'long'];

export interface ScheduleTraining {
  title: string;
  intensity: TrainingIntensity;
  kind: TrainingKind;
  /** Gefundene Einträge, z. B. "Fußballtraining 17:00–19:00". */
  items: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/fussball/g, 'fußball');
const words = (s: string) => norm(s).split(/[^a-zäöüß]+/).filter((w) => w.length > 2);

export function isSportBlock(b: Pick<ScheduleBlock, 'kind' | 'title' | 'categoryId'>): boolean {
  if (!SPORT_KINDS.includes(b.kind)) return false;
  if (b.categoryId === CATEGORY_IDS.sport) return true;
  const t = norm(b.title);
  return RUN_RE.test(t) || SPORT_RE.test(t);
}

const circular = (a: Weekday, b: Weekday) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

/** Passender Wochenplan-Eintrag für einen Laufblock (z. B. verschobener Lauf). */
function runEntry(title: string, plan: TrainingPlanDay[], weekday: Weekday): Pick<TrainingPlanDay, 'intensity'> {
  const runs = plan.filter((d) => d.kind === 'run' && d.intensity !== 'rest');
  const t = norm(title);
  if (/lang/.test(t)) return runs.find((d) => d.intensity === 'long') ?? { intensity: 'long' };
  if (/intervall|tempo/.test(t)) return { intensity: 'hard' };
  if (/locker|crescendo|easy|ruhig/.test(t)) return runs.find((d) => d.intensity === 'medium' || d.intensity === 'easy') ?? { intensity: 'easy' };
  if (runs.length === 0) return { intensity: 'medium' };
  // Ohne Hinweis im Titel: der Lauf aus dem Wochenplan, der zeitlich am nächsten liegt (heute zuerst, bei
  // Gleichstand der vom Vortag – ein verschobener Lauf rutscht meist nach hinten).
  return [...runs].sort((a, b) => circular(a.weekday, weekday) - circular(b.weekday, weekday) || ((weekday - a.weekday + 7) % 7) - ((weekday - b.weekday + 7) % 7))[0];
}

/** Passender Wochenplan-Eintrag für anderen Sport – nach gemeinsamen Wörtern (Spikeball ↔ Spikeball 20–22). */
function sportEntry(title: string, plan: TrainingPlanDay[], weekday: Weekday): Pick<TrainingPlanDay, 'intensity'> {
  const own = words(title);
  let best: TrainingPlanDay | undefined;
  let bestScore = 0;
  for (const d of plan) {
    if (d.intensity === 'rest') continue;
    let score = 0;
    for (const w of words(d.title)) {
      for (const o of own) {
        if (w === o) score += 2;
        else if (w.includes(o) || o.includes(w)) score += 1;
      }
    }
    if (score > bestScore || (score === bestScore && score > 0 && d.weekday === weekday)) {
      best = d;
      bestScore = score;
    }
  }
  return best ?? { intensity: 'medium' };
}

/**
 * Neuer Wochenplan aus den Routinen (ohne Ferien, Krank-Tage und einmalige Termine – das ist die normale Woche).
 *
 * Stehen gar keine Läufe im Tagesplan (der Garmin-Coach-Plan ist dann nicht als Routine angelegt),
 * bleiben die Lauftage des alten Plans erhalten – sonst würde das Synchronisieren sie löschen.
 */
export function weekPlanFromSchedules(schedules: DaySchedule[], settings: TrainingSettings): { plan: TrainingPlanDay[]; keptRuns: boolean } {
  const found = schedules.map((s) => ({ weekday: s.weekday, training: trainingFromSchedule(s, settings) }));
  const runsPlanned = schedules.some((s) => s.blocks.some((b) => isSportBlock(b) && RUN_RE.test(norm(b.title))));
  let keptRuns = false;
  const plan = settings.plan.map((old): TrainingPlanDay => {
    if (!runsPlanned && old.kind === 'run' && old.intensity !== 'rest') {
      keptRuns = true;
      return old;
    }
    const t = found.find((f) => f.weekday === old.weekday)?.training;
    if (!t) return old;
    if (t.items.length === 0) return { weekday: old.weekday, ...REST_DAY };
    return { weekday: old.weekday, title: t.title, intensity: t.intensity, kind: t.kind };
  });
  return { plan, keptRuns };
}

export function trainingFromSchedule(schedule: DaySchedule, settings: TrainingSettings): ScheduleTraining {
  const blocks = schedule.blocks.filter(isSportBlock).sort((a, b) => a.start - b.start);
  const parts = blocks.map((b) => {
    const run = RUN_RE.test(norm(b.title));
    const entry = run ? runEntry(b.title, settings.plan, schedule.weekday) : sportEntry(b.title, settings.plan, schedule.weekday);
    return { title: b.title, label: `${b.title} ${toHHMM(b.start)}–${toHHMM(b.end)}`, intensity: entry.intensity, kind: (run ? 'run' : 'sport') as TrainingKind };
  });
  // Sportunterricht im Stundenplan zählt mit (z. B. Mittwoch: Lauf + Schulsport).
  const schoolSport = schedule.lessons.filter((l) => /sport/i.test(l.title));
  if (schoolSport.length > 0) {
    const first = schoolSport[0];
    parts.push({ title: 'Schulsport', label: `Schulsport ${toHHMM(first.start)}–${toHHMM(schoolSport[schoolSport.length - 1].end)}`, intensity: 'medium', kind: 'sport' });
  }

  if (parts.length === 0) return { title: 'Ruhetag (kein Sport im Tagesplan)', intensity: 'rest', kind: 'sport', items: [] };
  const main = parts.reduce((a, b) => (ORDER.indexOf(b.intensity) > ORDER.indexOf(a.intensity) ? b : a));
  const titles = [...new Set(parts.map((p) => p.title))];
  return { title: titles.join(' + '), intensity: main.intensity, kind: main.kind, items: parts.map((p) => p.label) };
}
