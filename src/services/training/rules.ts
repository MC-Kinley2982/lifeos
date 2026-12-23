import { addDays, diffDays, getWeekday } from '../../domain/time';
import type { DateKey, HrvStatus, SyncedTraining, TrafficLight, TrainingCheckin, TrainingIntensity, TrainingKind, TrainingPlanDay, TrainingSettings } from '../../domain/types';

/**
 * Ampel für den täglichen Garmin-Check-in – feste Regeln, keine KI.
 *
 * 🔴 Bereitschaft < 25, krank oder Schmerzen → Pause.
 * 🟡 Bereitschaft 25–49, HRV-Status nicht "ausgeglichen", HRV unter dem eigenen Normalbereich
 *    (ohne Bereich: deutlich unter dem 7-Tage-Ø) oder schwere Beine → lockerer/kürzer.
 *    Ist die HRV niedrig, heißt das beim Laufen: heute besser nicht.
 * 🟢 sonst → Plan wie geplant.
 *
 * Kein Arzt-Ersatz: Die Regeln sind bewusst vorsichtig und einfach nachvollziehbar.
 */

/** Unter diesem Wert: rot. */
export const READINESS_RED = 25;
/** Ab diesem Wert: grün (sofern sonst alles passt). */
export const READINESS_GREEN = 50;
/** HRV gilt als "deutlich unter Ø", wenn sie mehr als 10 % unter dem 7-Tage-Durchschnitt liegt. */
export const HRV_DROP = 0.9;
/** So viele Tage hintereinander Schmerzen → Arzt oder Physio. */
export const PAIN_DAYS_DOCTOR = 3;
/** Mindestens so viele HRV-Werte der letzten 7 Tage, um selbst einen Durchschnitt zu bilden. */
const MIN_HRV_VALUES = 3;

export const INTENSITY_LABELS: Record<TrainingIntensity, string> = {
  easy: 'locker',
  medium: 'mittel',
  hard: 'hart',
  long: 'lang',
  rest: 'Ruhe',
};

export const HRV_STATUS_LABELS: Record<HrvStatus, string> = {
  balanced: 'Ausgeglichen',
  unbalanced: 'Unausgeglichen',
  low: 'Niedrig',
  poor: 'Schlecht',
};

export const LIGHT_META: Record<TrafficLight, { label: string; short: string; color: string; emoji: string }> = {
  green: { label: 'Grün', short: 'Plan wie geplant', color: '#34d399', emoji: '🟢' },
  yellow: { label: 'Gelb', short: 'Lockerer & kürzer', color: '#fbbf24', emoji: '🟡' },
  red: { label: 'Rot', short: 'Pause', color: '#f87171', emoji: '🔴' },
};

export interface PlannedTraining {
  title: string;
  intensity: TrainingIntensity;
  kind: TrainingKind;
  /** Kommt aus dem Tagesplan ("Synchronisieren") statt aus dem Wochenplan. */
  synced?: SyncedTraining;
}

/** Geplantes Training für ein Datum: laut Tagesplan, wenn synchronisiert – sonst laut Wochenplan. */
export function plannedFor(settings: TrainingSettings, date: DateKey, synced?: SyncedTraining): PlannedTraining {
  if (synced) return { title: synced.title, intensity: synced.intensity, kind: synced.kind, synced };
  const wd = getWeekday(date);
  const day: TrainingPlanDay | undefined = settings.plan.find((d) => d.weekday === wd);
  return day ? { title: day.title, intensity: day.intensity, kind: day.kind } : { title: 'Ruhetag', intensity: 'rest', kind: 'sport' };
}

/**
 * HRV-Durchschnitt, gegen den verglichen wird: der von der Uhr eingetragene 7-Tage-Ø,
 * sonst der Schnitt der HRV-Werte aus den 7 Tagen davor (mind. 3 Werte).
 */
export function hrvBaseline(checkin: Pick<TrainingCheckin, 'date' | 'hrvAvg'>, history: TrainingCheckin[]): number | undefined {
  if (checkin.hrvAvg && checkin.hrvAvg > 0) return checkin.hrvAvg;
  const from = addDays(checkin.date, -7);
  const values = history.filter((c) => c.date >= from && c.date < checkin.date && c.hrv && c.hrv > 0).map((c) => c.hrv!);
  if (values.length < MIN_HRV_VALUES) return undefined;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Tage mit Schmerzen in Folge bis einschließlich dieses Tages (fehlende Tage unterbrechen die Serie). */
export function painStreak(checkin: Pick<TrainingCheckin, 'date' | 'pain'>, history: TrainingCheckin[]): number {
  if (!checkin.pain) return 0;
  const byDate = new Map(history.map((c) => [c.date, c]));
  let n = 1;
  let d = addDays(checkin.date, -1);
  while (byDate.get(d)?.pain) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export type CheckinValues = Omit<TrainingCheckin, 'id' | 'createdAt' | 'updatedAt'>;

export interface Verdict {
  light: TrafficLight;
  /** Was zur Farbe geführt hat (für "Warum?"). */
  reasons: string[];
  /** Tipp passend zum geplanten Training. */
  advice: string;
  /** Wichtige Zusatzhinweise (Eltern, Arzt/Physio). */
  warnings: string[];
  /** Kleine Hinweise, die die Farbe nicht ändern (Schlaf, Body Battery). */
  notes: string[];
  hrvBaseline?: number;
}

export type HrvRange = Pick<TrainingSettings, 'hrvLow' | 'hrvHigh'>;

export function evaluate(c: CheckinValues, history: TrainingCheckin[] = [], range: HrvRange = {}): Verdict {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];
  const floor = range.hrvLow && range.hrvLow > 0 ? range.hrvLow : undefined;
  const baseline = c.hrv || floor ? hrvBaseline(c, history) : undefined;
  // Mit eigenem Normalbereich zählt der, sonst der Vergleich mit dem 7-Tage-Schnitt (der selbst niedrig sein kann).
  const nightLow = !!(c.hrv && (floor ? c.hrv < floor : baseline && c.hrv < baseline * HRV_DROP));
  const avgLow = !!(floor && baseline && baseline < floor);
  const status = c.hrvStatus && c.hrvStatus !== 'balanced' ? c.hrvStatus : undefined;
  /** Deutlich niedrig: dann heißt es beim Laufen "heute besser nicht". */
  const hrvVeryLow = status === 'low' || status === 'poor' || avgLow;
  const hrvWarn = nightLow || avgLow || !!status;

  let light: TrafficLight = 'green';
  if (c.sick || c.pain || c.readiness < READINESS_RED) {
    light = 'red';
    if (c.sick) reasons.push('Du bist krank');
    if (c.pain) reasons.push('Du hast Schmerzen');
    if (c.readiness < READINESS_RED) reasons.push(`Bereitschaft ${c.readiness} (unter ${READINESS_RED})`);
  } else if (c.readiness < READINESS_GREEN || hrvWarn || c.legs === 'heavy') {
    light = 'yellow';
    if (c.readiness < READINESS_GREEN) reasons.push(`Bereitschaft ${c.readiness} (unter ${READINESS_GREEN})`);
    if (status) reasons.push(`HRV-Status: ${HRV_STATUS_LABELS[status].toLowerCase()}`);
    if (avgLow) reasons.push(`HRV-Schnitt ${baseline} ms unter deinem Normalbereich (ab ${floor} ms)`);
    if (nightLow) {
      reasons.push(
        floor ? `HRV letzte Nacht ${c.hrv} ms, unter deinem Normalbereich (ab ${floor} ms)` : `HRV ${c.hrv} ms – ${Math.round((1 - c.hrv! / baseline!) * 100)} % unter deinem Ø von ${baseline} ms`,
      );
    }
    if (c.legs === 'heavy') reasons.push('Beine fühlen sich schwer an');
  } else {
    reasons.push(`Bereitschaft ${c.readiness}`);
    if (c.hrv && (floor || baseline)) reasons.push(`HRV ${c.hrv} ms im Normalbereich${baseline ? ` (Ø ${baseline} ms)` : ''}`);
    else if (c.hrvStatus === 'balanced') reasons.push('HRV-Status ausgeglichen');
    reasons.push(c.legs === 'good' ? 'Beine gut' : 'Beine okay');
  }

  if (c.sick || c.pain) warnings.push('Sag deinen Eltern Bescheid.');
  if (c.pain) {
    const streak = painStreak(c, history);
    warnings.push(
      streak >= PAIN_DAYS_DOCTOR
        ? `Schmerzen seit ${streak} Tagen – lass das von einem Arzt oder Physio anschauen.`
        : 'Wenn die Schmerzen nach ein paar Tagen nicht weg sind: Arzt oder Physio.',
    );
  }

  if (c.sleepMin !== undefined && c.sleepMin > 0 && c.sleepMin < 8 * 60) notes.push('Weniger als 8 h Schlaf – heute Abend lieber früher ins Bett.');
  if (c.bodyBattery !== undefined && c.bodyBattery < 30 && light !== 'red') notes.push(`Body Battery nur ${c.bodyBattery} – achte heute auf Pausen und Essen.`);

  return { light, reasons, advice: adviceFor(light, c, hrvVeryLow), warnings, notes, hrvBaseline: baseline };
}

function adviceFor(light: TrafficLight, c: CheckinValues, hrvVeryLow = false): string {
  const { plannedIntensity: intensity, plannedKind: kind } = c;
  if (intensity === 'rest') {
    return light === 'red' ? 'Ruhetag – passt perfekt. Ruh dich richtig aus.' : 'Ruhetag – genieß ihn, auch wenn du dich fit fühlst. Erholung gehört zum Plan.';
  }
  if (light === 'red') {
    if (c.sick) return 'Pause – mit Krankheit kein Sport, auch kein lockerer Lauf. Erst wieder trainieren, wenn du dich richtig gesund fühlst.';
    if (c.pain) return 'Pause – nicht über Schmerzen hinweg trainieren. Heute kein Lauf und kein Spiel.';
    return 'Pause – heute kein Training. Dein Körper braucht Erholung, morgen sieht es meist schon besser aus.';
  }
  if (light === 'yellow') {
    if (hrvVeryLow) {
      return kind === 'run'
        ? 'Deine HRV ist niedrig: heute besser nicht laufen. Wenn du dich richtig fit fühlst, höchstens 20 min ganz locker.'
        : 'Deine HRV ist niedrig: nichts Hartes. Höchstens kurz und locker mitmachen, sonst lieber aussetzen.';
    }
    if (kind === 'run') {
      if (intensity === 'hard') return 'Statt Intervallen 30 min ganz locker laufen – oder heute ganz weglassen.';
      if (intensity === 'long') return 'Langen Lauf kürzen: etwa 40–45 min ganz locker statt der vollen Länge.';
      return 'Locker und kürzer laufen (20–30 min), kein Tempo und kein Crescendo am Ende.';
    }
    if (intensity === 'hard') return 'Mitspielen geht, aber nicht voll: kürzer spielen, öfter Pause, keine Sprints bis zum Anschlag. Harte Einheit weglassen.';
    return 'Locker mitmachen und früher aufhören, wenn du merkst, dass es zäh wird.';
  }
  if (kind === 'run') {
    if (intensity === 'hard') return 'Plan wie geplant – Intervalle durchziehen. Gut aufwärmen und auslaufen.';
    if (intensity === 'long') return 'Langer Lauf wie geplant – ruhig anfangen, gleichmäßig bleiben, genug trinken.';
    return 'Plan wie geplant – locker bleiben, du solltest dich dabei noch unterhalten können.';
  }
  return 'Plan wie geplant – viel Spaß! Danach etwas essen und trinken.';
}

/** Tage bis zum Wettkampf (negativ = vorbei). */
export function daysUntil(date: DateKey | undefined, today: DateKey): number | undefined {
  return date ? diffDays(today, date) : undefined;
}

/**
 * Schlafdauer aus einer Eingabe wie "7:45", "7.45", "7h45", "745", "7,5" (= 7:30) oder "7" → Minuten.
 * Ungültig oder leer → undefined.
 */
export function parseSleep(input: string): number | undefined {
  const s = input.trim();
  if (!s) return undefined;
  let h: number;
  let m: number;
  const sep = s.match(/^(\d{1,2})\s*([:.,h ])\s*(\d{1,2})?\s*(?:min|m)?$/i);
  if (sep) {
    h = Number(sep[1]);
    const rest = sep[3] ?? '';
    // "7,5" bzw. "7.5" = 7,5 Stunden; "7:5" = 7:05
    m = rest.length === 1 && (sep[2] === ',' || sep[2] === '.') ? Number(rest) * 6 : Number(rest || 0);
  } else if (/^\d{3,4}$/.test(s)) {
    h = Number(s.slice(0, -2));
    m = Number(s.slice(-2));
  } else if (/^\d{1,2}$/.test(s)) {
    h = Number(s);
    m = 0;
  } else return undefined;
  if (m >= 60 || h > 16) return undefined;
  return h * 60 + m;
}

export function formatSleep(min: number | undefined): string {
  if (min === undefined) return '';
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}
