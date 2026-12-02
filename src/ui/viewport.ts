import { useEffect, useState } from 'react';

/**
 * Sichtbarer Bildschirmbereich, wenn die Handy-Tastatur offen ist.
 *
 * iPhone (und Android-Chrome) legen die Tastatur ÜBER die Seite: `position: fixed` und `dvh` merken davon nichts,
 * alles Untere liegt dann verdeckt dahinter. Nur `window.visualViewport` kennt den wirklich sichtbaren Ausschnitt.
 */
export interface ViewportBox {
  /** Abstand des sichtbaren Ausschnitts vom oberen Rand der Seite (iOS verschiebt ihn beim Tippen). */
  top: number;
  height: number;
}

/** So viel Höhe muss fehlen, damit es eine Tastatur ist (nicht nur eine ein-/ausfahrende Adressleiste). */
export const KEYBOARD_MIN_HEIGHT = 150;

/** `null` = keine Tastatur offen (oder mit zwei Fingern gezoomt) → das normale Layout gilt. */
export function keyboardBox(visual: { height: number; offsetTop: number; scale: number }, layoutHeight: number): ViewportBox | null {
  if (visual.scale > 1.05) return null;
  if (layoutHeight - visual.height < KEYBOARD_MIN_HEIGHT) return null;
  return { top: Math.max(0, Math.round(visual.offsetTop)), height: Math.round(visual.height) };
}

function readBox(): ViewportBox | null {
  const visual = typeof window === 'undefined' ? null : window.visualViewport;
  if (!visual) return null;
  return keyboardBox(visual, Math.max(document.documentElement.clientHeight, window.innerHeight));
}

/** Der sichtbare Ausschnitt über der Tastatur, solange sie offen ist. */
export function useKeyboardBox(active: boolean): ViewportBox | null {
  const [box, setBox] = useState<ViewportBox | null>(null);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!active || !visual) return;
    const update = () => {
      const next = readBox();
      setBox((prev) => (prev?.top === next?.top && prev?.height === next?.height ? prev : next));
    };
    update();
    visual.addEventListener('resize', update);
    visual.addEventListener('scroll', update);
    return () => {
      visual.removeEventListener('resize', update);
      visual.removeEventListener('scroll', update);
      setBox(null);
    };
  }, [active]);
  return box;
}
