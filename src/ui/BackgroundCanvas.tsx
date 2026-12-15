import { useEffect, useRef } from 'react';

/**
 * Bewegter Hintergrund: leuchtendes Partikel-Netz plus zwei weiche Wellen am unteren Rand.
 * Bewusst sparsam gebaut:
 *  - zeichnet nur, solange der Tab sichtbar ist (Pause bei verdecktem Tab / Bildschirm aus),
 *  - respektiert „Bewegung reduzieren“ (dann ein ruhiges Standbild ohne Animation),
 *  - am Handy weniger Punkte, kleinere Auflösung und weniger Bilder pro Sekunde,
 *  - kein Mausfolgen, keine Schatten/Filter – nur Linien und Punkte.
 */

interface Dot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export function BackgroundCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const small = () => window.innerWidth < 768;
    let w = 0;
    let h = 0;
    let dots: Dot[] = [];
    let raf = 0;
    let last = 0;
    let t = 0;

    const resize = () => {
      const mobile = small();
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(mobile ? 26 : 64, (w * h) / (mobile ? 16000 : 20000)));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: 0.8 + Math.random() * 1.4,
      }));
      draw();
    };

    const wave = (base: number, amp: number, len: number, speed: number, alpha: number) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 24) ctx.lineTo(x, base + Math.sin(x / len + t * speed) * amp + Math.sin(x / (len * 0.43) - t * speed * 1.4) * amp * 0.35);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = `rgba(45, 212, 191, ${alpha})`;
      ctx.fill();
    };

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      wave(h * 0.88, 14, 140, 0.5, 0.035);
      wave(h * 0.94, 10, 90, 0.8, 0.03);
      const link = small() ? 95 : 130;
      ctx!.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < link * link) {
            ctx!.strokeStyle = `rgba(94, 231, 255, ${0.16 * (1 - Math.sqrt(d2) / link)})`;
            ctx!.beginPath();
            ctx!.moveTo(a.x, a.y);
            ctx!.lineTo(b.x, b.y);
            ctx!.stroke();
          }
        }
      }
      ctx!.fillStyle = 'rgba(165, 243, 252, 0.55)';
      for (const d of dots) {
        ctx!.beginPath();
        ctx!.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < (small() ? 50 : 28)) return; // ca. 20 bzw. 35 Bilder pro Sekunde reichen für diesen Look
      const dt = Math.min(64, now - last) / 16.7;
      last = now;
      t += dt * 0.016;
      for (const d of dots) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < -10) d.x = w + 10;
        else if (d.x > w + 10) d.x = -10;
        if (d.y < -10) d.y = h + 10;
        else if (d.y > h + 10) d.y = -10;
      }
      draw();
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const start = () => {
      if (raf || reduceQuery.matches || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const sync = () => (document.hidden || reduceQuery.matches ? (stop(), draw()) : start());

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    };

    resize();
    start();
    document.addEventListener('visibilitychange', sync);
    reduceQuery.addEventListener('change', sync);
    window.addEventListener('resize', onResize);
    return () => {
      stop();
      window.clearTimeout(resizeTimer);
      document.removeEventListener('visibilitychange', sync);
      reduceQuery.removeEventListener('change', sync);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
