import { useMemo } from 'react';
import { Shuffle, Sparkles } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import type { DateKey } from '../../domain/types';
import { dueCards, newCardsForToday } from '../../services/vocab/leitner';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';
import { useWidgetLevel } from '../today/widgets/WidgetLevel';

/**
 * Schnellzugriff-Kachel „Vokabeln“: immer da, sobald es Decks gibt – „x fällig · y neu“.
 * „Lernen“ startet direkt die Einheit (alles Fällige), „Alle lernen“ mischt alle Karten.
 */
export function VocabTodayCard({ today, className }: { today: DateKey; className?: string }) {
  const decks = useAppStore((s) => s.vocabDecks);
  const cards = useAppStore((s) => s.vocabCards);
  const { due, fresh } = useMemo(
    () => ({
      due: decks.reduce((n, d) => n + dueCards(d, cards, today).length, 0),
      fresh: decks.reduce((n, d) => n + newCardsForToday(d, cards, today).length, 0),
    }),
    [decks, cards, today],
  );
  const level = useWidgetLevel();
  if (decks.length === 0) return null;
  const nothingToDo = due + fresh === 0;

  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-3">
        <a href={hrefFor(PATHS.vocab())} className="min-w-0">
          <p className="eyebrow">Vokabeln</p>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight tabular">{due}</span>
            <span className="text-sm text-ink-muted">fällig · {fresh} neu</span>
          </p>
          {level > 1 && <p className="mt-1 text-xs text-ink-faint">{nothingToDo ? 'Für heute alles gelernt ✓' : `${decks.length} ${decks.length === 1 ? 'Deck' : 'Decks'}`}</p>}
        </a>
        <div className="flex shrink-0 flex-col items-stretch gap-2">
          <a
            href={hrefFor(`${PATHS.vocab()}/lernen`)}
            className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-cyan-300 to-teal-300 px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-900/30 transition active:scale-95 hover:brightness-110 ${nothingToDo ? 'opacity-60' : ''}`}
          >
            <Sparkles size={15} /> Lernen
          </a>
          {cards.length > 0 && level > 1 && (
            <a
              href={hrefFor(`${PATHS.vocab()}/alle`)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white/[0.03] px-3 text-sm font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Shuffle size={14} /> Alle lernen
            </a>
          )}
        </div>
      </div>
      {level === 3 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-muted">
          {decks.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3">
              <span className="truncate">{d.name}</span>
              <span className="shrink-0 tabular">
                {dueCards(d, cards, today).length} fällig · {newCardsForToday(d, cards, today).length} neu
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
