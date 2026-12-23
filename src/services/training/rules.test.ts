import { describe, expect, it } from 'vitest';
import { defaultTrainingSettings } from '../../domain/defaults';
import type { TrainingCheckin } from '../../domain/types';
import { daysUntil, evaluate, hrvBaseline, painStreak, parseSleep, plannedFor, type CheckinValues } from './rules';

const base: CheckinValues = {
  date: '2026-12-14', // Montag
  readiness: 70,
  legs: 'good',
  sick: false,
  pain: false,
  plannedTitle: 'Garmin-Lauf (meist Intervalle)',
  plannedIntensity: 'hard',
  plannedKind: 'run',
};

const stored = (v: Partial<CheckinValues> & { date: string }): TrainingCheckin => ({ ...base, ...v, id: v.date, createdAt: '', updatedAt: '' });

describe('Training-Ampel', () => {
  it('grün: gute Bereitschaft, Beine ok → Plan wie geplant', () => {
    const v = evaluate(base);
    expect(v.light).toBe('green');
    expect(v.advice).toMatch(/Plan wie geplant/);
    expect(v.warnings).toEqual([]);
  });

  it('gelb: Bereitschaft 25–49 bei harter Einheit → statt Intervallen locker', () => {
    const v = evaluate({ ...base, readiness: 40 });
    expect(v.light).toBe('yellow');
    expect(v.advice).toMatch(/Statt Intervallen 30 min ganz locker/);
  });

  it('gelb: schwere Beine oder HRV deutlich unter Ø', () => {
    expect(evaluate({ ...base, legs: 'heavy' }).light).toBe('yellow');
    expect(evaluate({ ...base, hrv: 50, hrvAvg: 60 }).light).toBe('yellow'); // 17 % darunter
    expect(evaluate({ ...base, hrv: 56, hrvAvg: 60 }).light).toBe('green'); // nur 7 % darunter
  });

  it('rot: Bereitschaft < 25, krank oder Schmerzen – mit Hinweis an die Eltern', () => {
    expect(evaluate({ ...base, readiness: 20 }).light).toBe('red');
    expect(evaluate({ ...base, readiness: 20 }).warnings).toEqual([]);
    const sick = evaluate({ ...base, sick: true });
    expect(sick.light).toBe('red');
    expect(sick.warnings).toContain('Sag deinen Eltern Bescheid.');
    const pain = evaluate({ ...base, pain: true });
    expect(pain.warnings.join(' ')).toMatch(/Arzt oder Physio/);
  });

  it('Grenzen: 25 ist gelb, 50 ist grün', () => {
    expect(evaluate({ ...base, readiness: 25 }).light).toBe('yellow');
    expect(evaluate({ ...base, readiness: 50 }).light).toBe('green');
  });

  it('Tipp passt zum Training: langer Lauf kürzen, Ruhetag bleibt Ruhetag', () => {
    expect(evaluate({ ...base, readiness: 30, plannedIntensity: 'long' }).advice).toMatch(/kürzen/);
    expect(evaluate({ ...base, plannedIntensity: 'rest', plannedKind: 'sport' }).advice).toMatch(/Ruhetag/);
  });

  it('HRV-Ø aus den letzten 7 Tagen, wenn keiner eingetragen ist (mind. 3 Werte)', () => {
    const history = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((date, i) => stored({ date, hrv: 60 + i }));
    expect(hrvBaseline({ date: '2026-12-14' }, history)).toBe(62);
    expect(hrvBaseline({ date: '2026-12-14' }, history.slice(0, 2))).toBeUndefined();
    expect(hrvBaseline({ date: '2026-12-14', hrvAvg: 55 }, history)).toBe(55);
  });

  it('Schmerzen mehrere Tage in Folge → Arzt oder Physio anschauen lassen', () => {
    const history = [stored({ date: '2026-12-12', pain: true }), stored({ date: '2026-12-13', pain: true })];
    expect(painStreak({ date: '2026-12-14', pain: true }, history)).toBe(3);
    expect(evaluate({ ...base, pain: true }, history).warnings.join(' ')).toMatch(/seit 3 Tagen/);
  });
});

describe('Training: Hilfsfunktionen', () => {
  it('Schlafdauer verstehen', () => {
    expect(parseSleep('7:45')).toBe(465);
    expect(parseSleep('7,5')).toBe(450);
    expect(parseSleep('7.45')).toBe(465);
    expect(parseSleep('745')).toBe(465);
    expect(parseSleep('8')).toBe(480);
    expect(parseSleep('7:75')).toBeUndefined();
    expect(parseSleep('')).toBeUndefined();
  });

  it('Wochenplan: Montag hart, Sonntag Ruhetag; Countdown', () => {
    const s = defaultTrainingSettings();
    expect(plannedFor(s, '2026-12-14').intensity).toBe('hard');
    expect(plannedFor(s, '2026-12-20').intensity).toBe('rest');
    expect(daysUntil('2027-02-27', '2026-12-17')).toBe(72);
  });
});

describe('HRV-Status und Normalbereich', () => {
  const range = { hrvLow: 61, hrvHigh: 68 };

  it('gelb, wenn der Status nicht ausgeglichen ist', () => {
    expect(evaluate({ ...base, hrvStatus: 'unbalanced' }).light).toBe('yellow');
    expect(evaluate({ ...base, hrvStatus: 'balanced' }).light).toBe('green');
  });

  it('niedrige HRV beim Lauf: heute besser nicht laufen', () => {
    expect(evaluate({ ...base, hrvStatus: 'low' }).advice).toMatch(/besser nicht laufen/);
    expect(evaluate({ ...base, hrv: 56, hrvAvg: 54 }, [], range).advice).toMatch(/besser nicht laufen/);
  });

  it('mit Normalbereich zählt der, nicht der niedrige 7-Tage-Schnitt', () => {
    expect(evaluate({ ...base, hrv: 55, hrvAvg: 56 }).light).toBe('green');
    expect(evaluate({ ...base, hrv: 55, hrvAvg: 56 }, [], range).light).toBe('yellow');
    expect(evaluate({ ...base, hrv: 63, hrvAvg: 64 }, [], range).light).toBe('green');
  });

  it('krank bleibt rot', () => {
    expect(evaluate({ ...base, sick: true, hrvStatus: 'low' }, [], range).light).toBe('red');
  });
});
