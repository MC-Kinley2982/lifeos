import { describe, expect, it } from 'vitest';
import { CATEGORY_IDS, defaultTrainingSettings } from '../../domain/defaults';
import type { DaySchedule, LessonInfo, ScheduleBlock, Weekday } from '../../domain/types';
import { isSportBlock, trainingFromSchedule } from './fromSchedule';

const block = (title: string, start: number, end: number, extra: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id: title,
  date: '2026-12-15',
  start,
  end,
  kind: 'routine',
  title,
  color: '#fff',
  sourceKey: `routine:${title}`,
  blocksFreeTime: true,
  skippable: true,
  ...extra,
});

const day = (weekday: Weekday, blocks: ScheduleBlock[], lessons: Partial<LessonInfo>[] = []) =>
  ({ date: '2026-12-15', weekday, blocks, lessons }) as unknown as DaySchedule;

const settings = defaultTrainingSettings();

describe('Training aus dem Tagesplan', () => {
  it('erkennt Sport-Blöcke – Wege, Essen und Schule zählen nicht', () => {
    expect(isSportBlock(block('Fußballtraining', 0, 1))).toBe(true);
    expect(isSportBlock(block('Joggen', 0, 1))).toBe(true);
    expect(isSportBlock(block('Irgendwas', 0, 1, { categoryId: CATEGORY_IDS.sport }))).toBe(true);
    expect(isSportBlock(block('Hinweg · Fußballtraining', 0, 1, { kind: 'travel' }))).toBe(false);
    expect(isSportBlock(block('Mittagessen', 0, 1, { kind: 'meal' }))).toBe(false);
    expect(isSportBlock(block('Hausaufgaben', 0, 1))).toBe(false);
  });

  it('Fußball am Dienstag → hart, mit Uhrzeit', () => {
    const t = trainingFromSchedule(day(1, [block('Fußballtraining', 17 * 60 + 30, 19 * 60 + 30)]), settings);
    expect(t).toMatchObject({ title: 'Fußballtraining', intensity: 'hard', kind: 'sport', items: ['Fußballtraining 17:30–19:30'] });
  });

  it('Hallenfußball passt zum Hallenfußball-Eintrag (mittel), Spikeball zu Spikeball (hart)', () => {
    expect(trainingFromSchedule(day(3, [block('Hallenfußball', 20 * 60, 21 * 60 + 30)]), settings).intensity).toBe('medium');
    expect(trainingFromSchedule(day(4, [block('Spikeball', 20 * 60, 22 * 60)]), settings).intensity).toBe('hard');
  });

  it('verschobener Lauf: Montags-Lauf am Dienstag bleibt hart; "langer Lauf" ist lang', () => {
    const moved = trainingFromSchedule(day(1, [block('Laufen', 16 * 60, 17 * 60)]), settings);
    expect(moved).toMatchObject({ intensity: 'hard', kind: 'run' });
    expect(trainingFromSchedule(day(6, [block('Langer Lauf', 10 * 60, 11 * 60)]), settings).intensity).toBe('long');
  });

  it('nichts im Tagesplan (z. B. Ferien ohne Fußball) → Ruhetag', () => {
    const t = trainingFromSchedule(day(1, [block('Mittagessen', 12 * 60, 13 * 60, { kind: 'meal' })]), settings);
    expect(t).toMatchObject({ intensity: 'rest', items: [] });
  });

  it('mehrere Einheiten: Lauf + Schulsport, die härtere zählt', () => {
    const t = trainingFromSchedule(day(2, [block('Lauf locker', 16 * 60, 16 * 60 + 45)], [{ title: 'Sport', start: 8 * 60, end: 9 * 60 + 30 }]), settings);
    expect(t.title).toBe('Lauf locker + Schulsport');
    expect(t.kind).toBe('run');
    expect(t.items).toHaveLength(2);
  });
});
