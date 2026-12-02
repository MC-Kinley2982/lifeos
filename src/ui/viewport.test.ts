import { describe, expect, it } from 'vitest';
import { keyboardBox } from './viewport';

// iPhone 14: 844 px hoch, die Tastatur nimmt gut 330 px.
const LAYOUT = 844;

describe('Sichtbarer Bereich über der Handy-Tastatur', () => {
  it('Tastatur offen: der Dialog passt sich in den sichtbaren Ausschnitt ein', () => {
    expect(keyboardBox({ height: 508.4, offsetTop: 0, scale: 1 }, LAYOUT)).toEqual({ top: 0, height: 508 });
    // iOS schiebt den Ausschnitt beim Tippen nach unten
    expect(keyboardBox({ height: 508, offsetTop: 120.6, scale: 1 }, LAYOUT)).toEqual({ top: 121, height: 508 });
    expect(keyboardBox({ height: 508, offsetTop: -8, scale: 1 }, LAYOUT)).toEqual({ top: 0, height: 508 });
  });

  it('ohne Tastatur bleibt das normale Layout (auch wenn nur die Adressleiste Platz nimmt)', () => {
    expect(keyboardBox({ height: 844, offsetTop: 0, scale: 1 }, LAYOUT)).toBeNull();
    expect(keyboardBox({ height: 760, offsetTop: 0, scale: 1 }, LAYOUT)).toBeNull();
  });

  it('Zoomen mit zwei Fingern ist keine Tastatur', () => {
    expect(keyboardBox({ height: 420, offsetTop: 100, scale: 2 }, LAYOUT)).toBeNull();
  });
});
