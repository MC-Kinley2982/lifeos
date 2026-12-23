import { describe, expect, it } from 'vitest';
import { createDefaultSettings, STATE_IDS } from '../../domain/defaults';
import { addDays } from '../../domain/time';
import type { CalendarEvent } from '../../domain/types';
import { holidayName, isHolidayEvent, mergeHolidays } from './holidays';

const states = createDefaultSettings().dayStates;
const event = (date: string, title: string): CalendarEvent => ({
  id: `${title}-${date}`, title, date, start: '00:00', end: '24:00', allDay: true, categoryId: 'x',
  blocksFreeTime: true, travelBeforeMin: 0, travelAfterMin: 0, source: 'google', createdAt: '', updatedAt: '',
});
const days = (from: string, count: number, title: string) => Array.from({ length: count }, (_, i) => event(addDays(from, i), title));

describe('Ferien aus dem Google Kalender', () => {
  it('erkennt Ferien, aber keinen Ferienjob', () => {
    expect(isHolidayEvent(event('2026-12-23', 'Weihnachtsferien 2026 Baden-Württemberg'))).toBe(true);
    expect(isHolidayEvent(event('2026-12-23', 'Ferienjob'))).toBe(false);
    expect(holidayName('Weihnachtsferien 2026 Baden-Württemberg')).toBe('Weihnachtsferien 2026');
  });

  it('macht aus den Tagen einen Zeitraum und bleibt beim erneuten Abgleich gleich', () => {
    const events = days('2026-12-23', 18, 'Weihnachtsferien 2026 Baden-Württemberg');
    const first = mergeHolidays([], events, states);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ name: 'Weihnachtsferien 2026', startDate: '2026-12-23', endDate: '2027-01-09', stateId: STATE_IDS.holidays, source: 'google' });
    expect(mergeHolidays(first, events, states)).toBe(first);
  });

  it('behält den Anfang, wenn Google nur noch die restlichen Tage liefert, und die eigenen Einstellungen', () => {
    const [v] = mergeHolidays([], days('2026-12-23', 18, 'Weihnachtsferien'), states);
    const mine = [{ ...v, sourceRules: { 'routine:fussball': false } }];
    const next = mergeHolidays(mine, days('2026-12-28', 13, 'Weihnachtsferien'), states, { from: '2026-12-28', to: '2028-01-01' });
    expect(next[0]).toMatchObject({ startDate: '2026-12-23', endDate: '2027-01-09', sourceRules: { 'routine:fussball': false } });
  });

  it('übernimmt die Einstellungen ins nächste Jahr', () => {
    const [v] = mergeHolidays([], days('2026-10-26', 5, 'Herbstferien 2026'), states);
    const next = mergeHolidays([{ ...v, sourceRules: { 'routine:spikeball': true } }], days('2027-11-02', 4, 'Herbstferien 2027'), states);
    expect(next[1].sourceRules).toEqual({ 'routine:spikeball': true });
  });
});
