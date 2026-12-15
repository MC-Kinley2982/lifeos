import type { BlockKind, DaySchedule, ScheduleBlock } from '../../domain/types';

/**
 * „Jetzt“-Karte auf der Heute-Seite (reine Logik): Was läuft gerade, was kommt danach, wie viel ist frei?
 * Schlaf zählt nicht als „aktuell“. Überlappen sich Blöcke, gewinnt der wichtigere (Schule/Termin vor Essen/Weg).
 */

const WEIGHT: Record<BlockKind, number> = {
  school: 6,
  routine: 6,
  exam: 6,
  event: 6,
  task: 5,
  homework: 5,
  study: 5,
  meal: 3,
  break: 2,
  travel: 1,
  sleep: -1,
};

export interface NowInfo {
  /** Der gerade laufende Block (oder undefined = frei). */
  current?: ScheduleBlock;
  /** Der nächste Block danach (beginnt nach `nowMin`). */
  next?: ScheduleBlock;
  /** Minuten bis zum Ende des aktuellen Blocks. */
  remainingMin: number;
  /** Gesamtlänge des aktuellen Blocks. */
  totalMin: number;
  /** Ohne aktuellen Block: Minuten bis zum nächsten Block (bzw. bis zum Ende des Tages). */
  freeUntilMin: number;
  /** Noch freie Minuten heute (ab jetzt). */
  freeLeftMin: number;
}

export function nowInfo(schedule: DaySchedule, nowMin: number): NowInfo {
  const shown = schedule.blocks.filter((b) => b.kind !== 'sleep' && b.end > b.start);
  const running = shown
    .filter((b) => b.start <= nowMin && nowMin < b.end)
    .sort((a, b) => WEIGHT[b.kind] - WEIGHT[a.kind] || b.start - a.start);
  const current = running[0];
  const upcoming = shown.filter((b) => b.start > nowMin && b !== current && b.kind !== 'travel').sort((a, b) => a.start - b.start || WEIGHT[b.kind] - WEIGHT[a.kind]);
  const next = upcoming[0];
  const freeLeftMin = schedule.freeSlots.reduce((sum, s) => sum + Math.max(0, s.end - Math.max(s.start, nowMin)), 0);
  return {
    current,
    next,
    remainingMin: current ? current.end - nowMin : 0,
    totalMin: current ? current.end - current.start : 0,
    freeUntilMin: current ? 0 : Math.max(0, (next?.start ?? schedule.awake.end) - nowMin),
    freeLeftMin,
  };
}

/** Pillen-Reihe „Dein Tag“: jeder Block bekommt eine Bahn, damit sich Überlappendes nicht verdeckt. */
export interface StripItem {
  block: ScheduleBlock;
  lane: number;
}

export function stripItems(schedule: DaySchedule): { items: StripItem[]; lanes: number } {
  const blocks = schedule.blocks.filter((b) => b.kind !== 'sleep' && b.kind !== 'travel' && b.end > b.start).sort((a, b) => a.start - b.start || b.end - a.end);
  const laneEnd: number[] = [];
  const items: StripItem[] = [];
  for (const block of blocks) {
    let lane = laneEnd.findIndex((end) => end <= block.start);
    if (lane === -1) lane = laneEnd.length;
    laneEnd[lane] = block.end;
    items.push({ block, lane });
  }
  return { items, lanes: Math.max(1, laneEnd.length) };
}
