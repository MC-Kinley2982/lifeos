import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import type { DateKey } from '../../domain/types';
import { todosForDay } from '../../services/todos/todos';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';
import { focusCapture } from '../today/CaptureBar';
import { useWidgetLevel } from '../today/widgets/WidgetLevel';
import { TodoQuickAdd } from './TodoQuickAdd';
import { TodoRow } from './TodoRow';
import { TodoSheet } from './TodoSheet';

/** So viele To-dos zeigt die Kachel je Detailstufe (klein / normal / groß); der Rest steht unter „Alle“. */
const MAX_SHOWN = { 1: 3, 2: 5, 3: 10 } as const;

/**
 * Schnellzugriff-Kachel „To-dos“: kleine Liste mit Abhaken und direktem „Neues To-do“.
 * Heute: „Neues To-do“ springt in die Schnelleingabe unten. Andere Tage: eigenes Eingabefeld in der Kachel.
 */
export function TodayTodosCard({ date, today, className }: { date: DateKey; today: DateKey; className?: string }) {
  const todos = useAppStore((s) => s.todos);
  const hideCompleted = useAppStore((s) => s.settings.ui.hideCompletedTodos);
  const list = useMemo(() => todosForDay(todos, date, today, hideCompleted), [todos, date, today, hideCompleted]);
  const [openId, setOpenId] = useState<string | null>(null);
  const level = useWidgetLevel();
  const done = list.filter((t) => t.completed).length;
  // Offene zuerst, dann Erledigtes – so rutscht Abgehaktes nicht über das, was noch zu tun ist.
  const shown = useMemo(() => [...list.filter((t) => !t.completed), ...list.filter((t) => t.completed)].slice(0, MAX_SHOWN[level]), [list, level]);

  return (
    <Card className={`px-2 sm:px-3 ${className ?? ''}`}>
      <div className="mb-2 flex items-start justify-between gap-3 px-2">
        <div className="min-w-0">
          <p className="eyebrow">To-dos</p>
          <p className="mt-1 text-xs text-ink-muted">
            {list.length ? `${done} von ${list.length} erledigt` : date === today ? 'Nichts auf der Liste für heute' : 'Nichts für diesen Tag'}
          </p>
        </div>
        <a href={hrefFor(PATHS.todos)} className="shrink-0 text-xs text-accent-soft hover:underline">
          Alle
        </a>
      </div>
      {shown.length > 0 && (
        <div className="mb-2">
          {shown.map((t) => (
            <TodoRow key={t.id} todo={t} today={today} onOpen={(x) => setOpenId(x.id)} />
          ))}
          {list.length > shown.length && (
            <a href={hrefFor(PATHS.todos)} className="block px-3 py-1 text-xs text-ink-faint hover:text-ink-muted">
              + {list.length - shown.length} weitere
            </a>
          )}
        </div>
      )}
      {date === today && (
        <div className="px-1 pb-1">
          <button
            type="button"
            onClick={() => focusCapture()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-sm font-medium text-accent-soft transition-colors hover:bg-white/[0.04] active:scale-[0.99]"
          >
            <Plus size={16} /> Neues To-do
          </button>
        </div>
      )}
      {date > today && (
        <div className="px-1 pb-1">
          <TodoQuickAdd today={today} fixedDate={date} placeholder="To-do für diesen Tag …" />
        </div>
      )}
      {openId && <TodoSheet todoId={openId} onClose={() => setOpenId(null)} />}
    </Card>
  );
}
