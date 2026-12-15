import { describe, expect, it } from 'vitest';
import { normalizeData } from '../../store/persistence';
import {
  addWidget,
  clampSpan,
  defaultLayout,
  hiddenWidgets,
  levelForSpan,
  moveWidget,
  normalizeLayout,
  removeWidget,
  resizeWidget,
  WIDGET_IDS,
} from './layout';

const ids = (l: { id: string }[]) => l.map((p) => p.id);

describe('Heute-Widgets: Anordnung', () => {
  it('Standard enthält jedes Widget genau einmal', () => {
    expect(ids(defaultLayout()).sort()).toEqual([...WIDGET_IDS].sort());
    expect(normalizeLayout(undefined)).toEqual(defaultLayout());
  });

  it('Gespeicherte Anordnung wird bereinigt: Unbekanntes, Doppeltes, kaputte Größen', () => {
    const out = normalizeLayout([
      { id: 'todos', span: 99 },
      { id: 'todos', span: 3 },
      { id: 'gibtsnicht', span: 3 },
      { id: 'vocab', span: 0, height: 133 },
      { id: 'tasks', span: 'x' },
      null,
    ]);
    expect(out).toEqual([
      { id: 'todos', span: 6 },
      { id: 'vocab', span: 2, height: 140 },
      { id: 'tasks', span: 3 },
    ]);
    expect(normalizeLayout([])).toEqual([]); // alles entfernt bleibt leer – nicht wieder der Standard
  });

  it('Detailstufe richtet sich nach der Breite', () => {
    expect([1, 2, 3, 4, 5, 6].map(levelForSpan)).toEqual([1, 1, 2, 2, 3, 3]);
    expect([0, 1, 2.4, 7].map(clampSpan)).toEqual([2, 2, 2, 6]);
  });

  it('Größe ändern, verschieben, entfernen, hinzufügen', () => {
    let l = defaultLayout();
    l = resizeWidget(l, 'todos', 5, 205);
    expect(l.find((p) => p.id === 'todos')).toEqual({ id: 'todos', span: 5, height: 200 });
    l = resizeWidget(l, 'todos', 2); // ohne Höhe = automatische Höhe
    expect(l.find((p) => p.id === 'todos')).toEqual({ id: 'todos', span: 2 });

    const first = ids(l)[0];
    const moved = moveWidget(l, first, 'free');
    expect(ids(moved).at(-1)).toBe(first);
    expect(moveWidget(l, first, first)).toBe(l);
    expect(moveWidget(l, 'nix', 'free')).toBe(l);

    const removed = removeWidget(l, 'vocab');
    expect(ids(removed)).not.toContain('vocab');
    expect(hiddenWidgets(removed)).toEqual(['vocab']);
    expect(ids(addWidget(removed, 'vocab')).at(-1)).toBe('vocab');
    expect(addWidget(l, 'vocab')).toBe(l); // schon da
  });

  it('Speichern: Einstellung übersteht normalizeData (Cloud-Sync, alter Stand ohne Feld)', () => {
    const base = normalizeData(undefined);
    expect(base.settings.ui.todayWidgets).toBeUndefined();
    const custom = [{ id: 'todos', span: 4 }, { id: 'vocab', span: 2, height: 160 }];
    const data = normalizeData({ ...base, settings: { ...base.settings, ui: { ...base.settings.ui, todayWidgets: custom } } });
    expect(normalizeLayout(data.settings.ui.todayWidgets)).toEqual(custom);
  });
});
