import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from './cn';
import { isEditable } from './interaction';
import { useKeyboardBox } from './viewport';

/** Offene Dialoge (oberster zuletzt) – ESC schließt nur den obersten. */
const openStack: symbol[] = [];

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
  /** Auf dem Handy den ganzen Bildschirm nutzen (z. B. zum Lernen) statt als Bottom-Sheet. */
  fullscreenOnMobile?: boolean;
  /** `false`: Ein Tipp neben den Dialog schließt ihn nicht (nur X bzw. ESC). */
  dismissOnBackdrop?: boolean;
  /** Der scrollbare Inhaltsbereich. */
  bodyRef?: Ref<HTMLDivElement>;
}

/**
 * Dialog: auf dem Smartphone als Bottom-Sheet, auf dem Desktop zentriert.
 * Schließt per ESC (nur der oberste Dialog), Klick auf den Hintergrund oder X.
 * Danach kehrt der Fokus zum vorher fokussierten Element zurück (außer bei Eingabefeldern –
 * sonst würde auf dem iPhone ungefragt die Tastatur aufgehen).
 * Ist die Handy-Tastatur offen, passt sich der Dialog in den sichtbaren Bereich darüber ein; ein Tipp daneben
 * schließt dann nur die Tastatur, nicht den Dialog.
 */
export function Sheet({ open, onClose, title, subtitle, children, footer, size = 'md', fullscreenOnMobile = false, dismissOnBackdrop = true, bodyRef }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const keyboard = useKeyboardBox(open);
  /** War beim Antippen des Hintergrunds gerade ein Eingabefeld aktiv? (Beim Klick ist der Fokus schon weg.) */
  const wasTyping = useRef(false);

  useEffect(() => {
    if (!open) return;
    const token = Symbol('sheet');
    openStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openStack[openStack.length - 1] === token) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    const prevFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      openStack.splice(openStack.indexOf(token), 1);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (prevFocus instanceof HTMLElement && prevFocus.isConnected && !isEditable(prevFocus)) prevFocus.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const onBackdrop = () => {
    if (wasTyping.current) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      return;
    }
    if (dismissOnBackdrop) onClose();
  };

  return createPortal(
    <div
      className={cn('fixed inset-0 z-50 flex justify-center sm:items-center sm:p-6', fullscreenOnMobile ? 'items-stretch' : 'items-end')}
      style={keyboard ? { top: keyboard.top, height: keyboard.height, bottom: 'auto' } : undefined}
      role="dialog"
      aria-modal="true"
    >
      <div
        data-backdrop
        className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm"
        onPointerDown={() => (wasTyping.current = isEditable(document.activeElement))}
        onClick={onBackdrop}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'relative flex w-full touch-manipulation animate-slide-up flex-col border-line-strong bg-surface-2 shadow-2xl outline-none sm:rounded-3xl sm:border',
          fullscreenOnMobile ? 'h-full sm:h-auto sm:max-h-[92dvh]' : 'max-h-[92dvh] rounded-t-3xl border',
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg',
        )}
        style={keyboard ? { maxHeight: '100%' } : undefined}
      >
        {!fullscreenOnMobile && !keyboard && <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/15 sm:hidden" />}
        {/* Vollbild: oben Platz für Uhr/Notch lassen */}
        {fullscreenOnMobile && !keyboard && <div className="pt-safe sm:hidden" />}
        <div className={cn('flex items-start justify-between gap-3 px-5 sm:px-6', keyboard ? 'pt-2 pb-1.5' : 'pt-4 pb-3 sm:pt-5')}>
          <div className={cn('min-w-0', keyboard && 'flex items-baseline gap-2')}>
            <h2 className={cn('font-semibold tracking-tight', keyboard ? 'truncate text-sm' : 'text-lg')}>{title}</h2>
            {subtitle && <p className={cn('text-ink-muted', keyboard ? 'shrink-0 text-xs' : 'mt-0.5 text-sm')}>{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className={cn('-mr-2 flex shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-white/5 hover:text-ink', keyboard ? 'h-7 w-9' : 'h-9 w-9')}
          >
            <X size={18} />
          </button>
        </div>
        <div ref={bodyRef} className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6', keyboard ? 'pb-2' : 'pb-5')}>
          {children}
        </div>
        {footer && <div className={cn('border-t border-line px-5 sm:px-6', keyboard ? 'py-2' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:py-4')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
