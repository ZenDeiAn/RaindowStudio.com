// Pure list logic for the to-do tool.

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export type Filter = 'all' | 'active' | 'done';
export const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

export const MAX_TEXT = 500;

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/** Normalise user text: trim, collapse newlines, cap the length. Returns '' when nothing is left. */
export const cleanText = (s: string) => s.replace(/\s*[\r\n]+\s*/g, ' ').trim().slice(0, MAX_TEXT);

export function addTodo(list: Todo[], text: string, now: number, id: string = newId()): Todo[] {
  const t = cleanText(text);
  if (!t) return list;
  return [...list, { id, text: t, done: false, createdAt: now }];
}

export const toggleTodo = (list: Todo[], id: string): Todo[] => list.map((x) => (x.id === id ? { ...x, done: !x.done } : x));

export function editTodo(list: Todo[], id: string, text: string): Todo[] {
  const t = cleanText(text);
  if (!t) return list; // empty edit = keep the old text
  return list.map((x) => (x.id === id ? { ...x, text: t } : x));
}

export const removeTodo = (list: Todo[], id: string): Todo[] => list.filter((x) => x.id !== id);

export const clearCompleted = (list: Todo[]): Todo[] => list.filter((x) => !x.done);

export function filterTodos(list: Todo[], f: Filter): Todo[] {
  if (f === 'active') return list.filter((x) => !x.done);
  if (f === 'done') return list.filter((x) => x.done);
  return list;
}

export function countTodos(list: Todo[]) {
  const done = list.filter((x) => x.done).length;
  return { all: list.length, active: list.length - done, done };
}

/** Move the element at `from` to index `to` (both in `list`). */
export function arrayMove<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const out = list.slice();
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return out;
}

/**
 * Reorder while only a filtered subset is visible: move `id` so that it lands at
 * `toVisible` among the visible ids, keeping hidden items where they are relative to the rest.
 */
export function moveVisible(list: Todo[], visibleIds: string[], id: string, toVisible: number): Todo[] {
  const fromVisible = visibleIds.indexOf(id);
  if (fromVisible < 0) return list;
  const target = Math.max(0, Math.min(visibleIds.length - 1, toVisible));
  if (target === fromVisible) return list;
  const anchorId = visibleIds[target];
  const without = list.filter((x) => x.id !== id);
  const item = list.find((x) => x.id === id);
  if (!item) return list;
  const anchor = without.findIndex((x) => x.id === anchorId);
  // moving down → after the anchor, moving up → before it
  const insertAt = target > fromVisible ? anchor + 1 : anchor;
  without.splice(insertAt, 0, item);
  return without;
}

/** Move by ±1 within the visible ids (keyboard / buttons). */
export const moveBy = (list: Todo[], visibleIds: string[], id: string, delta: number): Todo[] =>
  moveVisible(list, visibleIds, id, visibleIds.indexOf(id) + delta);

/**
 * Where the dragged row should sit: the number of *other* rows whose vertical
 * centre (`mids`, in visual order) is above the pointer `y`.
 */
export function dropIndex(mids: number[], y: number, current: number): number {
  let n = 0;
  for (let i = 0; i < mids.length; i++) if (i !== current && y > mids[i]) n++;
  return n;
}

/** Validate persisted data. */
export function sanitizeTodos(raw: unknown): Todo[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Todo[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Partial<Record<keyof Todo, unknown>>;
    if (typeof o.text !== 'string' || !o.text.trim()) continue;
    let id = typeof o.id === 'string' && o.id ? o.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    out.push({ id, text: o.text.slice(0, MAX_TEXT), done: o.done === true, createdAt: typeof o.createdAt === 'number' ? o.createdAt : 0 });
  }
  return out;
}
