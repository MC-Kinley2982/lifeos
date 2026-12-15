import { describe, expect, it } from 'vitest';
import { toMinutes } from '../../domain/time';
import type { BlockKind, DaySchedule, ScheduleBlock } from '../../domain/types';
import { nowInfo, stripItems } from './nowInfo';

function block(title: string, kind: BlockKind, start: string, end: string): ScheduleBlock {
  return { id: title, date: '2026-12-15', start: toMinutes(start), end: toMinutes(end), kind, title, color: '#fff', sourceKey: `x:${title}` as never, blocksFreeTime: true, skippable: false };
}

function day(blocks: ScheduleBlock[], free: Array<[string, string]> = []): DaySchedule {
  return {
    date: '2026-12-15',
    awake: { start: toMinutes('07:00'), end: toMinutes('22:30') },
    blocks,
    freeSlots: free.map(([a, b]) => ({ start: toMinutes(a), end: toMinutes(b) })),
  } as unknown as DaySchedule;
}

describe('„Jetzt“-Karte', () => {
  const s = day([block('Schlaf', 'sleep', '00:00', '07:00'), block('Schule', 'school', '08:00', '13:00'), block('Essen', 'meal', '12:30', '13:00'), block('Fußball', 'routine', '17:00', '18:30'), block('Blender', 'task', '19:00', '20:00')], [['13:00', '17:00'], ['18:30', '19:00']]);

  it('läuft ein Block, zeigt sie Rest, Gesamtlänge und den nächsten Block', () => {
    const i = nowInfo(s, toMinutes('17:12'));
    expect(i.current?.title).toBe('Fußball');
    expect(i.remainingMin).toBe(78);
    expect(i.totalMin).toBe(90);
    expect(i.next?.title).toBe('Blender');
  });

  it('bei Überlappung gewinnt der wichtigere Block (Schule vor Essen)', () => {
    expect(nowInfo(s, toMinutes('12:45')).current?.title).toBe('Schule');
  });

  it('Schlaf zählt nie als „jetzt“; dazwischen ist frei bis zum nächsten Block', () => {
    expect(nowInfo(s, toMinutes('03:00')).current).toBeUndefined();
    const i = nowInfo(s, toMinutes('14:00'));
    expect(i.current).toBeUndefined();
    expect(i.next?.title).toBe('Fußball');
    expect(i.freeUntilMin).toBe(180);
    expect(i.freeLeftMin).toBe(3 * 60 + 30 + 30 - 30); // 14–17 Uhr + 18:30–19 Uhr = 210 min
  });

  it('nach dem letzten Block: frei bis Tagesende', () => {
    const i = nowInfo(s, toMinutes('21:00'));
    expect(i.current).toBeUndefined();
    expect(i.next).toBeUndefined();
    expect(i.freeUntilMin).toBe(90);
  });
});

describe('Zeitleiste „Dein Tag“', () => {
  it('überlappende Blöcke bekommen eigene Bahnen, Schlaf und Weg fehlen', () => {
    const { items, lanes } = stripItems(day([block('Schlaf', 'sleep', '00:00', '07:00'), block('Weg', 'travel', '07:30', '08:00'), block('Schule', 'school', '08:00', '13:00'), block('Essen', 'meal', '12:30', '13:00'), block('Blender', 'task', '13:00', '14:00')]));
    expect(items.map((i) => [i.block.title, i.lane])).toEqual([
      ['Schule', 0],
      ['Essen', 1],
      ['Blender', 0],
    ]);
    expect(lanes).toBe(2);
  });
});
