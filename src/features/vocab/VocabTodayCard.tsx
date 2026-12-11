import { useMemo } from 'react';
import { Languages, Shuffle, Sparkles } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import type { DateKey } from '../../domain/types';
import { dueCards, newCardsForToday } from '../../services/vocab/leitner';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';

/** Vokabeln auf der Heute-Seite: immer da, sobald es Decks gibt – „x fällig · y neu“ plus Lernen / Alle lernen. */
export function VocabTodayCard({ today }: { today: DateKey }) {
  const decks = useAppStore((s) => s.vocabDecks);
  const cards = useAppStore((s) => s.vocabCards);
  const { due, fresh } = useMemo(
    () => ({
      due: decks.reduce((n, d) => n + dueCards(d, cards, today).length, 0),
      fresh: decks.reduce((n, d) => n + newCardsForToday(d, cards, today).length, 0),
    }),
    [decks, cards, today],
  );
  if (decks.length === 0) return null;
  const nothingToDo = due + fresh === 0;

  return (
    <Card className="flex flex-wrap items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-200">
        <Languages size={19} />
      </span>
      <a href={hrefFor(PATHS.vocab())} className="min-w-[10rem] flex-1">
        <span className="block text-[15px] font-semibold tracking-tight">Vokabeln</span>
        <span className="block whitespace-nowrap text-xs text-ink-muted">
          {due} fällig · {fresh} neu{nothingToDo ? ' – für heute alles gelernt ✓' : ''}
        </span>
      </a>
      <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
        {cards.length > 0 && (
          <a
            href={hrefFor(`${PATHS.vocab()}/alle`)}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border sm:flex-none border-line bg-surface px-3 text-sm font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-white"
          >
            <Shuffle size={14} /> Alle lernen
          </a>
        )}
        <a
          href={hrefFor(`${PATHS.vocab()}/lernen`)}
          className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl sm:flex-none bg-gradient-to-br from-violet-500 to-indigo-500 px-3.5 text-sm font-medium text-white shadow-lg shadow-violet-900/30 ${nothingToDo ? 'opacity-60' : ''}`}
        >
          <Sparkles size={14} /> Lernen
        </a>
      </div>
    </Card>
  );
}
