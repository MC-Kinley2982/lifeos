import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { Check, Eye, Keyboard, PartyPopper, RotateCcw, X } from 'lucide-react';
import type { ID, VocabDirection } from '../../domain/types';
import { isAnswerCorrect, isDueIn, isNewCard } from '../../services/vocab/leitner';
import { useToday } from '../../store/hooks';
import { useAppStore } from '../../store/useAppStore';
import { Button, IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { isEditable } from '../../ui/interaction';
import { Sheet } from '../../ui/Sheet';
import { useKeyboardBox } from '../../ui/viewport';

interface QueueItem {
  id: ID;
  /** Wiederholung in derselben Einheit (nach "nicht gewusst") – ändert den Lernstand nicht noch einmal. */
  retry: boolean;
  /** forward = Vorderseite zeigen, Rückseite nennen. */
  dir: 'forward' | 'backward';
}

const pickDir = (direction: VocabDirection): QueueItem['dir'] => (direction === 'mixed' ? (Math.random() < 0.5 ? 'forward' : 'backward') : direction);

/** "Antwort tippen" merkt sich dieses Gerät (am Handy oft anders als am PC). */
const TYPING_KEY = 'lifeos-vocab-typing';

function loadTyping(): boolean {
  try {
    return localStorage.getItem(TYPING_KEY) === '1';
  } catch {
    return false;
  }
}

function saveTyping(on: boolean) {
  try {
    localStorage.setItem(TYPING_KEY, on ? '1' : '0');
  } catch {
    /* privater Modus – dann eben nicht gemerkt */
  }
}

/** Tipp auf einen Knopf soll dem Antwortfeld nicht den Fokus nehmen – sonst klappt am Handy die Tastatur zu und wieder auf. */
const keepKeyboard = (e: MouseEvent) => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
};

/**
 * Lerneinheit: Karte zeigen → aufdecken (oder Antwort tippen) → "Gewusst" / "Nicht gewusst".
 * Nicht Gewusstes kommt am Ende der Einheit noch einmal. Tastatur: Leertaste/Enter = aufdecken,
 * 1 bzw. ← = nicht gewusst, 2 bzw. → = gewusst.
 *
 * Am Handy: ganzer Bildschirm, passt sich über die Tastatur ein (Vokabel oben, Eingabe direkt über der Tastatur),
 * die Tastatur bleibt von Karte zu Karte offen, und nur das X beendet die Einheit.
 */
export function StudySession({ cardIds, title, mode = 'due', onClose }: { cardIds: ID[]; title: string; mode?: 'due' | 'all'; onClose: () => void }) {
  const today = useToday();
  const cards = useAppStore((s) => s.vocabCards);
  const decks = useAppStore((s) => s.vocabDecks);
  const reviewVocabCard = useAppStore((s) => s.reviewVocabCard);
  const [queue, setQueue] = useState<QueueItem[]>(() =>
    cardIds.map((id) => {
      const card = useAppStore.getState().vocabCards.find((c) => c.id === id);
      const deck = useAppStore.getState().vocabDecks.find((d) => d.id === card?.deckId);
      return { id, retry: false, dir: pickDir(deck?.direction ?? 'forward') };
    }),
  );
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typing, setTyping] = useState(loadTyping);
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const compact = useKeyboardBox(true) !== null;

  const item = queue[index];
  const card = useMemo(() => cards.find((c) => c.id === item?.id), [cards, item]);
  const deck = decks.find((d) => d.id === card?.deckId);
  const done = !item;
  const firstRound = cardIds.length;
  const question = card ? (item.dir === 'forward' ? card.front : card.back) : '';
  const answer = card ? (item.dir === 'forward' ? card.back : card.front) : '';
  const askLabel = deck ? (item?.dir === 'forward' ? deck.frontLabel : deck.backLabel) : '';
  const answerLabel = deck ? (item?.dir === 'forward' ? deck.backLabel : deck.frontLabel) : '';
  const typingNow = typing && !done && !!card;

  const next = () => {
    setRevealed(false);
    setTyped('');
    setVerdict(null);
    setIndex((i) => i + 1);
  };

  const grade = (correct: boolean) => {
    if (!item || !card) return next();
    if (!item.retry) {
      // "Alle lernen": Was noch gar nicht fällig ist, wird nur geübt (Richtig ändert den Lernstand nicht).
      const practice = mode === 'all' && !!deck && !isNewCard(card) && !isDueIn(deck, card, today);
      reviewVocabCard(card.id, correct, today, practice);
      setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), wrong: s.wrong + (correct ? 0 : 1) }));
    }
    if (!correct) setQueue((q) => [...q, { ...item, retry: true }]);
    next();
  };

  const check = () => {
    setVerdict(isAnswerCorrect(typed, answer));
    setRevealed(true);
  };

  const toggleTyping = () => {
    const on = !typing;
    saveTyping(on);
    // Sofort neu zeichnen und fokussieren: Das iPhone öffnet die Tastatur nur direkt aus dem Antippen heraus.
    flushSync(() => setTyping(on));
    if (on) inputRef.current?.focus({ preventScroll: true });
  };

  // Tastatur (nicht, während in einem Feld getippt wird – im Antwortfeld übernehmen das Formular und onKeyDown).
  const gradeRef = useRef(grade);
  gradeRef.current = grade;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || isEditable(e.target as Element)) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        if (!typing) setRevealed(true);
      } else if (revealed && (e.key === '1' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        gradeRef.current(false);
      } else if (revealed && (e.key === '2' || e.key === 'ArrowRight' || (e.key === 'Enter' && verdict !== null))) {
        e.preventDefault();
        gradeRef.current(verdict ?? true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [done, revealed, typing, verdict]);

  // Neue Karte: nach oben (die Frage soll sichtbar sein) und beim Tippen gleich ins Antwortfeld.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (typing) inputRef.current?.focus({ preventScroll: true });
  }, [typing, index]);

  const progress = Math.min(index, queue.length);

  const footer = done ? (
    <Button variant="primary" block onClick={onClose}>
      Fertig
    </Button>
  ) : typingNow ? (
    <div className="space-y-2" onMouseDown={keepKeyboard}>
      {revealed && verdict === false && (
        <Button variant="ghost" size="sm" block onClick={() => grade(true)}>
          Zählt doch als richtig
        </Button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (revealed) grade(verdict ?? false);
          else check();
        }}
        className="flex items-center gap-2"
      >
        <IconButton icon={Eye} label="Aufdecken statt tippen" variant="secondary" className="h-12 w-11 rounded-2xl" onClick={toggleTyping} />
        <input
          ref={inputRef}
          value={typed}
          // Nach dem Prüfen bleibt das Feld offen (Tastatur bleibt oben), nur die Antwort ändert sich nicht mehr.
          onChange={(e) => !revealed && setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (revealed && (e.key === '1' || e.key === '2')) {
              e.preventDefault();
              grade(e.key === '2');
            }
          }}
          placeholder={`${answerLabel} …`}
          aria-label="Antwort"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint={revealed ? 'next' : 'done'}
          className={cn(
            'h-12 min-w-0 flex-1 rounded-2xl border bg-surface px-4 text-base focus:outline-none',
            verdict === true ? 'border-emerald-400/60' : verdict === false ? 'border-amber-300/60' : 'border-line focus:border-violet-400/60',
          )}
        />
        <Button type="submit" variant="primary" size="lg" className="shrink-0 px-4">
          {revealed ? 'Weiter' : typed.trim() ? 'Prüfen' : 'Zeigen'}
        </Button>
      </form>
    </div>
  ) : !revealed ? (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="lg" icon={Keyboard} onClick={toggleTyping}>
        Antwort tippen
      </Button>
      <Button variant="primary" size="lg" className="ml-auto flex-1 sm:flex-none" onClick={() => setRevealed(true)}>
        Aufdecken
      </Button>
    </div>
  ) : verdict === null ? (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => grade(false)}
        className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border border-red-400/25 bg-red-500/10 text-[15px] font-medium text-red-200 transition-colors hover:bg-red-500/20 active:scale-[0.98] sm:h-12"
      >
        <X size={17} /> Nicht gewusst
      </button>
      <button
        type="button"
        onClick={() => grade(true)}
        className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 text-[15px] font-medium text-emerald-100 transition-colors hover:bg-emerald-500/25 active:scale-[0.98] sm:h-12"
      >
        <Check size={17} /> Gewusst
      </button>
    </div>
  ) : (
    // Getippt, geprüft und dann auf "Aufdecken" umgeschaltet
    <div className="flex items-center gap-2">
      {!verdict && (
        <Button variant="ghost" size="lg" onClick={() => grade(true)}>
          Zählt doch als richtig
        </Button>
      )}
      <Button variant="primary" size="lg" className="ml-auto" onClick={() => grade(verdict)}>
        Weiter
      </Button>
    </div>
  );

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      fullscreenOnMobile
      dismissOnBackdrop={false}
      bodyRef={bodyRef}
      title={title}
      subtitle={done ? 'Fertig für heute' : `${Math.min(progress + 1, queue.length)} / ${queue.length}${queue.length > firstRound ? ' (inkl. Wiederholungen)' : ''}`}
      footer={footer}
    >
      {done ? (
        <div className="flex flex-col items-center py-8 text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
            <PartyPopper size={26} />
          </span>
          <p className="text-lg font-semibold">Geschafft!</p>
          <p className="mt-1 text-sm text-ink-muted">
            {score.correct} gewusst · {score.wrong} noch nicht{mode === 'all' ? '.' : ' – die kommen morgen wieder dran.'}
          </p>
        </div>
      ) : card ? (
        <div className={compact ? 'space-y-2' : 'space-y-4'}>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/6">
            <div className="h-full rounded-full bg-violet-400 transition-[width] duration-300" style={{ width: `${(progress / queue.length) * 100}%` }} />
          </div>
          <div
            // Ohne Tippen deckt auch ein Tipp auf die Karte auf (am Handy bequemer als der Knopf).
            onClick={!typing && !revealed ? () => setRevealed(true) : undefined}
            className={cn('rounded-3xl border border-line bg-surface text-center', compact ? 'p-3' : 'p-5 sm:p-8', !typing && !revealed && 'cursor-pointer')}
          >
            <div className="text-[11px] font-medium tracking-wide text-ink-faint uppercase">
              {askLabel}
              {item.retry && (
                <span className="ml-2 inline-flex items-center gap-1 normal-case">
                  <RotateCcw size={10} /> Wiederholung
                </span>
              )}
            </div>
            <div className={cn('font-semibold break-words', compact ? 'mt-1 text-xl' : 'mt-2 text-2xl sm:text-3xl')}>{question}</div>
            {revealed && (
              <div className={cn('animate-fade-in border-t border-line', compact ? 'mt-2 pt-2' : 'mt-5 pt-5')} aria-live="polite">
                <div className="text-[11px] font-medium tracking-wide text-ink-faint uppercase">{answerLabel}</div>
                <div className={cn('font-semibold break-words', compact ? 'mt-1 text-xl' : 'mt-2 text-2xl sm:text-3xl', verdict === true && 'text-emerald-300', verdict === false && 'text-amber-200')}>
                  {answer}
                </div>
                {card.note && <p className={cn('text-sm text-ink-muted', compact ? 'mt-1' : 'mt-2')}>{card.note}</p>}
                {verdict !== null && (
                  <p className={cn('text-sm', compact ? 'mt-1' : 'mt-3', verdict ? 'text-emerald-300' : 'text-amber-200')}>
                    {verdict ? 'Richtig ✓' : `Deine Antwort: „${typed.trim() || '–'}“`}
                  </p>
                )}
              </div>
            )}
          </div>
          <p className="hidden text-center text-[11px] text-ink-faint sm:block">
            {typing ? 'Tastatur: Enter = prüfen bzw. weiter · nach dem Prüfen 1 = nicht gewusst · 2 = gewusst' : 'Tastatur: Leertaste = aufdecken · 1 / ← = nicht gewusst · 2 / → = gewusst'}
          </p>
        </div>
      ) : (
        <div className="py-8 text-center">
          <p className="text-sm text-ink-muted">Diese Karte gibt es nicht mehr.</p>
          <Button className="mt-3" onClick={next}>
            Nächste Karte
          </Button>
        </div>
      )}
    </Sheet>
  );
}
