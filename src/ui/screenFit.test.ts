import { describe, expect, it } from 'vitest';
import { screenFit } from './screenFit';

describe('Heute-Seite an den Bildschirm anpassen', () => {
  it('lässt das Handy in Ruhe', () => {
    expect(screenFit(390, 844)).toBeNull();
  });

  it('bleibt bei normaler Fenstergröße fast unverändert', () => {
    expect(screenFit(1280, 820)?.zoom).toBe(1);
  });

  it('vergrößert auf großen Bildschirmen, begrenzt durch die knappere Seite', () => {
    expect(screenFit(1920, 950)?.zoom).toBe(1.16);
    expect(screenFit(2560, 1300)?.zoom).toBe(1.59);
    expect(screenFit(1500, 1400)?.zoom).toBe(1.17);
  });

  it('verkleinert nur wenig', () => {
    expect(screenFit(1366, 620)?.zoom).toBe(0.85);
  });
});
