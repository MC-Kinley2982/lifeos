import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { SyncIndicator } from '../features/cloud/SyncIndicator';
import { useNow } from '../store/hooks';
import { useCloud } from '../store/cloud';
import { useAppStore } from '../store/useAppStore';
import { BackgroundCanvas } from '../ui/BackgroundCanvas';
import { cn } from '../ui/cn';
import { useScreenFit } from '../ui/screenFit';
import { isActive, MOBILE_NAV, TOP_MORE_ITEMS, TOP_NAV } from './navigation';
import { hrefFor, PATHS, type RouteName } from './router';

export function Logo({ className }: { className?: string }) {
  // Eigene IDs je Exemplar: Das Logo steht mehrfach auf der Seite, teils in ausgeblendeten Leisten.
  const id = useId();
  return (
    <svg viewBox="72 85 368 368" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}sun`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="0.55" stopColor="#ff7ab6" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={`${id}sea`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset="1" stopColor="#5ee7ff" />
        </linearGradient>
      </defs>
      <path d="M118 266 A138 138 0 0 1 394 266 Z" fill={`url(#${id}sun)`} />
      <rect x="72" y="282" width="368" height="32" rx="16" fill={`url(#${id}sea)`} />
      <rect x="128" y="336" width="256" height="30" rx="15" fill={`url(#${id}sea)`} opacity="0.75" />
      <rect x="190" y="388" width="132" height="28" rx="14" fill={`url(#${id}sea)`} opacity="0.5" />
    </svg>
  );
}

/** Aufklappmenü hinter "Mehr" im Pillen-Menü. */
function MoreMenu({ route, children }: { route: RouteName; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const item = TOP_NAV[TOP_NAV.length - 1];
  const active = isActive(item, route);

  useEffect(() => setOpen(false), [route]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-9 items-center gap-1 rounded-full px-4 text-sm font-medium transition-colors',
          active ? 'bg-accent-soft text-slate-950' : 'text-ink-muted hover:text-ink',
        )}
      >
        Mehr <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="panel absolute right-0 z-50 mt-2 w-52 animate-pop rounded-2xl border border-line-strong bg-surface-2/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function AppShell({ route, children }: { route: RouteName; children: ReactNode }) {
  const name = useAppStore((s) => s.settings.profile.name);
  const cloudOn = useCloud((s) => s.mode !== 'off');
  const now = useNow();
  const animated = useAppStore((s) => s.settings.ui.animatedBackground !== false);
  // Nur die Heute-Seite wächst mit dem Bildschirm (siehe ui/screenFit) – alle anderen Seiten bleiben, wie sie sind.
  const fit = useScreenFit(route === 'today' || route === 'day');

  return (
    <div className="relative min-h-dvh">
      {animated && <BackgroundCanvas />}
      {/* Oberes Pillen-Menü (Desktop) */}
      <header className="sticky top-0 z-40 hidden border-b border-line bg-bg/70 backdrop-blur-xl lg:block">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-6 px-10" style={fit ? { maxWidth: 1600 * fit.zoom, paddingInline: 40 * fit.zoom } : undefined}>
          <a href={hrefFor(PATHS.today)} className="flex items-center gap-2.5">
            <Logo className="h-7 w-7" />
            <span className="text-[17px] font-bold tracking-tight">LifeOS</span>
          </a>
          <nav aria-label="Hauptmenü" className="mx-auto flex items-center gap-1 rounded-full border border-line-strong bg-surface/60 p-1 backdrop-blur">
            {TOP_NAV.slice(0, -1).map((item) => (
              <a
                key={item.route}
                href={hrefFor(item.path)}
                aria-current={isActive(item, route) ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors',
                  isActive(item, route) ? 'bg-accent-soft text-slate-950' : 'text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
              </a>
            ))}
            <MoreMenu route={route}>
              {(close) =>
                TOP_MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.route}
                      role="menuitem"
                      href={hrefFor(item.path)}
                      onClick={close}
                      className={cn('flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors', isActive(item, route) ? 'bg-white/[0.08] text-ink' : 'text-ink-muted hover:bg-white/[0.05] hover:text-ink')}
                    >
                      <Icon size={16} className="text-accent-soft" />
                      {item.label}
                    </a>
                  );
                })
              }
            </MoreMenu>
          </nav>
          <div className="flex min-w-0 items-center gap-4 text-xs text-ink-muted">
            {cloudOn && <SyncIndicator />}
            <span className="whitespace-nowrap tabular">
              {name ? `${name} · ` : ''}
              {now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>
        </div>
      </header>

      {/* Inhalt */}
      <main className="pt-safe relative z-10 min-w-0">
        {/* Mobil: schmale Leiste mit Sync-Status (nur wenn die Cloud eingerichtet ist) */}
        {cloudOn && (
          <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/80 px-4 py-2 backdrop-blur-xl lg:hidden">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Logo className="h-5 w-5" /> LifeOS
            </span>
            <SyncIndicator />
          </div>
        )}
        <div
          className={cn('mx-auto w-full px-4 pt-6 pb-32 sm:px-6 lg:px-10 lg:pt-8 lg:pb-16', fit ? 'max-w-[100rem]' : 'max-w-7xl')}
          style={fit ? ({ zoom: fit.zoom, '--fit-height': `${fit.height}px` } as CSSProperties) : undefined}
        >
          {children}
        </div>
      </main>

      {/* Mobile Bottom-Navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-2">
          {MOBILE_NAV.map((item) => {
            const active = isActive(item, route);
            const Icon = item.icon;
            return (
              <a
                key={item.route}
                href={hrefFor(item.path)}
                className={cn('flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors', active ? 'text-ink' : 'text-ink-faint')}
              >
                <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', active && 'bg-accent/20')}>
                  <Icon size={19} className={active ? 'text-accent-ink' : ''} />
                </span>
                {item.label}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
