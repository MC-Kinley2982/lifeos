import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import type { DateKey } from '../../domain/types';
import type { QuickTokenKind } from '../../services/nlp/quickAdd';
import { applyQuickParse, todosForDay, topTodos, whenToFields } from '../../services/todos/todos';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';
import { toast } from '../../ui/toast';
import { QuickParseChips, useQuickParse } from '../shared/QuickParseChips';
import { useWidgetLevel } from '../today/widgets/WidgetLevel';
import { TodoRow } from './TodoRow';
import { TodoSheet } from './TodoSheet';

/** So viele To-dos zeigt die Kachel je Detailstufe (klein / normal / groß); der Rest steht unter „Alle“. */
const MAX_SHOWN = { 1: 3, 2: 3, 3: 5 } as const;
const KINDS: QuickTokenKind[] = ['date', 'time', 'duration', 'priority', 'repeat'];

/** Kleines Feld direkt in der Kachel: tippen, Enter – fertig. */
function MiniAdd({ date, today }: { date: DateKey; today: DateKey }) {
  const addTodo = useAppStore((s) => s.addTodo);
  const weekStartsOn = useAppStore((s) => s.settings.ui.weekStartsOn);
  const [title, setTitle] = useState('');
  const quick = useQuickParse(title, today, KINDS);

  return (
    <form
      data-no-drag
      className="px-1 pb-1"
      onSubmit={(e) => {
        e.preventDefault();
        const t = title.trim();
        if (!t) return;
        addTodo(applyQuickParse({ title: t, ...whenToFields('date', today, weekStartsOn, date), priority: 'medium' }, quick.parse));
        setTitle('');
        quick.reset();
        toast('To-do hinzugefügt', 'success');
      }}
    >
      <label className="flex h-11 items-center gap-2 rounded-2xl border border-dashed border-line-strong px-3 focus-within:border-solid focus-within:border-violet-400/60">
        <Plus size={16} className="shrink-0 text-accent-soft" />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Neues To-do"
          aria-label="Neues To-do"
          enterKeyHint="done"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-faint focus:outline-none sm:text-sm"
        />
      </label>
      <QuickParseChips className="mt-2 px-1" parse={quick.parse} ignored={quick.ignored} onToggle={quick.toggle} />
    </form>
  );
}

/**
 * Kachel „To-dos“: die obersten To-dos (heute zuerst, sonst die nächsten wichtigen) mit Abhaken und kleinem Eingabefeld.
 */
export function TodayTodosCard({ date, today, className }: { date: DateKey; today: DateKey; className?: string }) {
  const todos = useAppStore((s) => s.todos);
  const hideCompleted = useAppStore((s) => s.settings.ui.hideCompletedTodos);
  const level = useWidgetLevel();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useMemo(() => todosForDay(todos, date, today, hideCompleted), [todos, date, today, hideCompleted]);
  const shown = useMemo(() => topTodos(todos, date, today, MAX_SHOWN[level]), [todos, date, today, level]);
  const open = list.filter((t) => !t.completed).length;
  const done = list.length - open;

  return (
    <Card className={`flex flex-col px-2 sm:px-3 ${className ?? ''}`}>
      <div className="mb-1 flex items-start justify-between gap-3 px-2">
        <div className="min-w-0">
          <p className="eyebrow">To-dos</p>
          <p className="mt-1 text-xs text-ink-muted">
            {open ? `${open} offen${date === today ? ' für heute' : ''}` : done ? 'Alles erledigt' : date === today ? (shown.length ? 'Heute nichts – als Nächstes:' : 'Heute nichts offen') : 'Nichts für diesen Tag'}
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
        </div>
      )}
      {date >= today && (
        <div className="mt-auto">
          <MiniAdd date={date} today={today} />
        </div>
      )}
      {openId && <TodoSheet todoId={openId} onClose={() => setOpenId(null)} />}
    </Card>
  );
}
