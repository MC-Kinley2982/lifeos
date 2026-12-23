import { useEffect, useState } from 'react';

/**
 * Die Heute-Seite ist für 1280 × 820 entworfen und wächst am Rechner mit dem Fenster mit,
 * damit auf großen Bildschirmen nichts verloren in der Mitte steht. Am Handy bleibt alles wie es ist.
 */
const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 820;
/** Kopfzeile mit dem Menü – sie wird nicht mitvergrößert. */
export const NAV_HEIGHT = 65;

export interface ScreenFit {
  zoom: number;
  /** Verfügbare Höhe unter dem Menü, in den Maßen innerhalb der vergrößerten Seite. */
  height: number;
}

/** `null` = nicht anpassen (schmaler als die Rechner-Ansicht). */
export function screenFit(width: number, height: number): ScreenFit | null {
  if (width < 1024) return null;
  const zoom = Math.round(Math.min(2, Math.max(0.85, Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT))) * 100) / 100;
  return { zoom, height: Math.floor((height - NAV_HEIGHT) / zoom) };
}

export function useScreenFit(active: boolean): ScreenFit | null {
  const [fit, setFit] = useState(() => screenFit(window.innerWidth, window.innerHeight));
  useEffect(() => {
    if (!active) return;
    const update = () => setFit(screenFit(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [active]);
  return active ? fit : null;
}
