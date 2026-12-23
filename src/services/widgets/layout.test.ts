import { describe, expect, it } from 'vitest';
import { defaultZones, hiddenWidgets, normalizeZones, putWidget, removeWidget, shiftWidget, WIDGET_IDS } from './layout';

describe('Heute-Anordnung', () => {
  it('nimmt ohne gespeicherten Stand den Standard', () => {
    expect(normalizeZones(undefined)).toEqual(defaultZones());
  });

  it('entfernt Unbekanntes und Doppeltes', () => {
    expect(normalizeZones({ left: ['now', 'gibtsnicht'], middle: ['now', 'todos'] })).toEqual({ left: ['now'], middle: ['todos'], right: [], bottom: [] });
  });

  it('verschiebt, entfernt und fügt hinzu', () => {
    const z = defaultZones();
    expect(shiftWidget(z, 'todos', -1).middle).toEqual(['todos', 'now']);
    expect(shiftWidget(z, 'now', -1)).toBe(z);
    const moved = putWidget(z, 'now', 'bottom');
    expect(moved.middle).toEqual(['todos']);
    expect(moved.bottom).toEqual(['stats', 'school', 'now']);
    expect(hiddenWidgets(removeWidget(z, 'now'))).toContain('now');
    expect(hiddenWidgets(z).length).toBe(WIDGET_IDS.length - 8);
  });
});
