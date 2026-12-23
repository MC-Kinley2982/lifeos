import { useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import type { DateKey } from '../../domain/types';
import type { QuickTokenKind } from '../../services/nlp/quickAdd';
import { applyQuickParse, whenToFields } from '../../services/todos/todos';
import { useAppStore } from '../../store/useAppStore';
import { QuickParseChips, useQuickParse } from '../shared/QuickParseChips';

const KINDS: QuickTokenKind[] = ['date', 'time', 'duration', 'priority', 'repeat'];
export const CAPTURE_INPUT_ID = 'capture-input';

/** Fokus ins Schnelleingabe-Feld (für „Neues To-do“-Knöpfe). Gibt es das Feld nicht, passiert nichts. */
export function focusCapture(): boolean {
  const el = document.getElementById(CAPTURE_INPUT_ID) as HTMLInputElement | null;
  el?.focus();
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return !!el;
}

/**
 * Schnelleingabe unten: einfach lostippen („Referat bis Freitag wichtig“) – der Parser erkennt Tag,
 * Uhrzeit, Dauer, Wichtigkeit und Wiederholung. Ohne Datumsangabe landet das To-do auf dem angezeigten Tag.
 * Am Handy sitzt die Zeile über der unteren Tab-Leiste, am Rechner unten in der linken Spalte.
 */
export function CaptureBar({ date, today, inline = false }: { date: DateKey; today: DateKey; inline?: boolean }) {
  const addTodo = useAppStore((s) => s.addTodo);
  const weekStartsOn = useAppStore((s) => s.settings.ui.weekStartsOn);
  const [title, setTitle] = useState('');
  const quick = useQuickParse(title, today, KINDS);

  const submit = () => {
    const t = title.trim();
    if (!t) return;
    addTodo(applyQuickParse({ title: t, ...whenToFields('date', today, weekStartsOn, date), priority: 'medium' }, quick.parse));
    setTitle('');
    quick.reset();
  };

  return (
    <div className={inline ? 'mt-auto hidden lg:block' : 'pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 px-3 lg:hidden'}>
      <form
        className="panel pointer-events-auto mx-auto max-w-2xl rounded-[28px] border border-line-strong bg-surface-2/90 pl-4 shadow-xl shadow-black/40 backdrop-blur-xl"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-accent-soft shadow-[0_0_10px_var(--color-accent-soft)]" />
          <input
            id={inline ? undefined : CAPTURE_INPUT_ID}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={inline ? 'Schreib los …' : 'Schreib einfach los … „Referat bis Freitag wichtig“'}
            aria-label="Neues To-do schnell eintragen"
            enterKeyHint="done"
            autoComplete="off"
            className="h-12 min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-faint focus:outline-none"
          />
          <button type="submit" aria-label="To-do speichern" disabled={!title.trim()} className="mr-1.5 flex h-9 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-slate-950 transition active:scale-95 disabled:opacity-40">
            <CornerDownLeft size={16} />
          </button>
        </div>
        {title.trim() && (
          <div className="pr-4 pb-2">
            <QuickParseChips parse={quick.parse} ignored={quick.ignored} onToggle={quick.toggle} />
          </div>
        )}
      </form>
    </div>
  );
}
