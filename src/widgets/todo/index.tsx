// To-do — auto-saving list with drag (pointer events → mouse + touch), keyboard reorder,
// inline edit, filters, and a hand-off to the focus timer.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, GripVertical, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState, wkey } from '../shared/storage';
import { pickStrings } from '../shared/utils';
import {
  FILTERS,
  MAX_TEXT,
  addTodo,
  clearCompleted,
  countTodos,
  dropIndex,
  editTodo,
  filterTodos,
  moveBy,
  moveVisible,
  removeTodo,
  sanitizeTodos,
  toggleTodo,
  type Filter,
  type Todo,
} from './list';

const ID = 'todo';

const STRINGS = {
  ko: {
    placeholder: '할 일을 입력하고 Enter',
    add: '추가',
    newTask: '새 할 일',
    filter: { all: '전체', active: '진행 중', done: '완료' },
    filters: '필터',
    clear: '완료 항목 지우기',
    left: (n: number) => `${n}개 남음`,
    empty: '아직 할 일이 없어요. 위에서 첫 할 일을 추가해 보세요.',
    emptyActive: '모두 끝냈어요! 🎉',
    emptyDone: '아직 완료한 항목이 없어요.',
    toggle: (s: string) => `완료 표시: ${s}`,
    edit: '편집',
    save: '저장',
    cancel: '취소',
    remove: '삭제',
    up: '위로',
    down: '아래로',
    drag: '드래그해서 순서 바꾸기 (방향키로도 이동)',
    focus: '이 일에 집중하기',
    editLabel: '할 일 편집',
    moved: (i: number, n: number) => `${n}개 중 ${i}번째로 이동했어요`,
    hint: '더블클릭으로 편집 · Alt+↑/↓로 순서 이동',
  },
  en: {
    placeholder: 'Add a task and press Enter',
    add: 'Add',
    newTask: 'New task',
    filter: { all: 'All', active: 'Active', done: 'Done' },
    filters: 'Filter',
    clear: 'Clear completed',
    left: (n: number) => `${n} left`,
    empty: 'Nothing here yet. Add your first task above.',
    emptyActive: 'All done! 🎉',
    emptyDone: 'Nothing completed yet.',
    toggle: (s: string) => `Mark done: ${s}`,
    edit: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    remove: 'Delete',
    up: 'Move up',
    down: 'Move down',
    drag: 'Drag to reorder (or use arrow keys)',
    focus: 'Focus on this',
    editLabel: 'Edit task',
    moved: (i: number, n: number) => `Moved to position ${i} of ${n}`,
    hint: 'Double-click to edit · Alt+↑/↓ to reorder',
  },
  zh: {
    placeholder: '输入待办，按 Enter 添加',
    add: '添加',
    newTask: '新待办',
    filter: { all: '全部', active: '进行中', done: '已完成' },
    filters: '筛选',
    clear: '清除已完成',
    left: (n: number) => `剩余 ${n} 项`,
    empty: '还没有待办，先在上面添加一条吧。',
    emptyActive: '全部完成！🎉',
    emptyDone: '还没有完成的项目。',
    toggle: (s: string) => `标记完成：${s}`,
    edit: '编辑',
    save: '保存',
    cancel: '取消',
    remove: '删除',
    up: '上移',
    down: '下移',
    drag: '拖动排序（也可用方向键）',
    focus: '专注做这件事',
    editLabel: '编辑待办',
    moved: (i: number, n: number) => `已移动到第 ${i} 项，共 ${n} 项`,
    hint: '双击编辑 · Alt+↑/↓ 调整顺序',
  },
};

/** Hand a task to the focus timer: written synchronously (same envelope as storage.ts) so it survives the navigation. */
function writeFocusTask(text: string) {
  try {
    localStorage.setItem(wkey('focus-timer', 'task'), JSON.stringify({ v: 1, d: text }));
  } catch {
    /* storage unavailable */
  }
}

export default function TodoWidget({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const navigate = useNavigate();
  const [raw, setRaw] = usePersistentState<Todo[]>(ID, 'items', []);
  const items = useMemo(() => sanitizeTodos(raw), [raw]);
  const setItems = (next: Todo[]) => setRaw(next);
  const [filter, setFilter] = usePersistentState<Filter>(ID, 'filter', 'all');
  const activeFilter: Filter = FILTERS.includes(filter) ? filter : 'all';

  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');

  const visible = useMemo(() => filterTodos(items, activeFilter), [items, activeFilter]);
  const visibleIds = useMemo(() => visible.map((x) => x.id), [visible]);
  const counts = countTodos(items);

  // refs for window-level drag listeners
  const rows = useRef(new Map<string, HTMLLIElement>());
  const latest = useRef({ items, visibleIds });
  latest.current = { items, visibleIds };

  // keep keyboard focus on the moved row after a reorder
  const pendingFocus = useRef<{ id: string; role: string } | null>(null);
  useLayoutEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    const row = rows.current.get(p.id);
    const el = row?.querySelector<HTMLElement>(`[data-role="${p.role}"]:not(:disabled)`) ?? row?.querySelector<HTMLElement>('[data-role="handle"]');
    el?.focus();
  });

  const add = () => {
    const next = addTodo(items, draft, Date.now());
    if (next !== items) {
      setItems(next);
      setDraft('');
      if (activeFilter === 'done') setFilter('all');
    }
  };

  const move = (id: string, delta: number, role: string) => {
    const next = moveBy(items, visibleIds, id, delta);
    if (next === items) return;
    pendingFocus.current = { id, role };
    setItems(next);
    const pos = visibleIds.indexOf(id) + delta;
    setAnnounce(t.moved(pos + 1, visibleIds.length));
  };

  // ref guard: Enter/Esc unmount the input, which can still fire a (stale) blur → save
  const editingRef = useRef<string | null>(null);
  const startEdit = (x: Todo) => {
    editingRef.current = x.id;
    setEditingId(x.id);
    setEditDraft(x.text);
  };
  const finishEdit = (save: boolean, refocus = true) => {
    const id = editingRef.current;
    if (!id) return;
    editingRef.current = null;
    if (save) setItems(editTodo(items, id, editDraft));
    if (refocus) pendingFocus.current = { id, role: 'edit' };
    setEditingId(null);
  };

  const focusOn = (x: Todo) => {
    writeFocusTask(x.text);
    void navigate('/widgets/focus-timer');
  };

  // ── pointer drag (works for mouse, pen and touch)
  const dragCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const onHandleDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    dragCleanup.current?.();
    setDragId(id);
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      const { items: cur, visibleIds: vis } = latest.current;
      const mids = vis.map((vid) => {
        const r = rows.current.get(vid)?.getBoundingClientRect();
        return r ? r.top + r.height / 2 : 0;
      });
      const from = vis.indexOf(id);
      const to = dropIndex(mids, ev.clientY, from);
      if (from >= 0 && to !== from) {
        const next = moveVisible(cur, vis, id, to);
        latest.current = { items: next, visibleIds: filterTodos(next, activeFilter).map((x) => x.id) };
        setItems(next);
      }
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const vis = latest.current.visibleIds;
      setAnnounce(t.moved(vis.indexOf(id) + 1, vis.length));
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      dragCleanup.current = null;
      setDragId(null);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    dragCleanup.current = cleanup;
  };

  const onRowKey = (e: ReactKeyboardEvent<HTMLLIElement>, id: string) => {
    if (editingId === id) return;
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const role = (document.activeElement as HTMLElement | null)?.dataset.role ?? 'handle';
    move(id, e.key === 'ArrowUp' ? -1 : 1, role);
  };

  const emptyText = items.length === 0 ? t.empty : activeFilter === 'active' ? t.emptyActive : t.emptyDone;

  return (
    <div className="w-stack">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="w-input"
          value={draft}
          maxLength={MAX_TEXT}
          placeholder={t.placeholder}
          aria-label={t.newTask}
          enterKeyHint="done"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Korean/Chinese IME: Enter that confirms a composition must not submit
            if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault();
          }}
        />
        <button type="submit" className="w-btn primary shrink-0" disabled={!draft.trim()} aria-label={t.add}>
          <Plus /> <span className="hidden sm:inline">{t.add}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-seg max-w-full overflow-x-auto" role="group" aria-label={t.filters}>
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={activeFilter === f} onClick={() => setFilter(f)}>
              {t.filter[f]} <span className="w-mono text-xs text-faint">{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="w-mono text-xs text-faint">{t.left(counts.active)}</span>
          <button className="w-btn sm danger" disabled={counts.done === 0} onClick={() => setItems(clearCompleted(items))}>
            <Trash2 /> {t.clear}
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="w-panel text-center">
          <p className="w-muted">{emptyText}</p>
        </div>
      ) : (
        <ul className="grid gap-2" aria-label={t.filter[activeFilter]}>
          {visible.map((x, i) => {
            const editing = editingId === x.id;
            const dragging = dragId === x.id;
            return (
              <li
                key={x.id}
                ref={(el) => {
                  if (el) rows.current.set(x.id, el);
                  else rows.current.delete(x.id);
                }}
                onKeyDown={(e) => onRowKey(e, x.id)}
                className="w-panel flex items-center gap-2 p-2 sm:p-3"
                style={
                  dragging
                    ? { borderColor: 'var(--cyan)', boxShadow: '0 0 0 1px var(--cyan), 0 10px 30px -12px color-mix(in srgb, var(--cyan) 60%, transparent)', position: 'relative', zIndex: 1 }
                    : undefined
                }
              >
                <button
                  type="button"
                  data-role="handle"
                  className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-faint hover:text-cyan active:cursor-grabbing"
                  aria-label={`${t.drag}: ${x.text}`}
                  title={t.drag}
                  onPointerDown={(e) => onHandleDown(e, x.id)}
                  onKeyDown={(e) => {
                    if (e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                    e.preventDefault();
                    e.stopPropagation();
                    move(x.id, e.key === 'ArrowUp' ? -1 : 1, 'handle');
                  }}
                >
                  <GripVertical className="h-4 w-4" aria-hidden />
                </button>
                <input type="checkbox" data-role="check" className="w-check" checked={x.done} aria-label={t.toggle(x.text)} onChange={() => setItems(toggleTodo(items, x.id))} />

                {editing ? (
                  <input
                    className="w-input h-9 flex-1 py-1"
                    value={editDraft}
                    maxLength={MAX_TEXT}
                    aria-label={t.editLabel}
                    autoFocus
                    onChange={(e) => setEditDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        finishEdit(true);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        finishEdit(false);
                      }
                    }}
                    onBlur={() => finishEdit(true, false)}
                  />
                ) : (
                  <span
                    className={`min-w-0 flex-1 break-words text-[15px] select-text ${x.done ? 'text-faint line-through' : 'text-text'}`}
                    onDoubleClick={() => startEdit(x)}
                  >
                    {x.text}
                  </span>
                )}

                <div className="flex shrink-0 items-center gap-1">
                  {editing ? (
                    <>
                      <button type="button" className="w-btn sm icon" aria-label={t.save} title={t.save} onMouseDown={(e) => e.preventDefault()} onClick={() => finishEdit(true)}>
                        <Check />
                      </button>
                      <button type="button" className="w-btn sm icon" aria-label={t.cancel} title={t.cancel} onMouseDown={(e) => e.preventDefault()} onClick={() => finishEdit(false)}>
                        <X />
                      </button>
                    </>
                  ) : (
                    <>
                      {!x.done && (
                        <button type="button" data-role="focus" className="w-btn sm icon" aria-label={`${t.focus}: ${x.text}`} title={t.focus} onClick={() => focusOn(x)}>
                          <Target />
                        </button>
                      )}
                      <button type="button" data-role="edit" className="w-btn sm icon" aria-label={`${t.edit}: ${x.text}`} title={t.edit} onClick={() => startEdit(x)}>
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        data-role="up"
                        className="w-btn sm icon hidden sm:inline-flex"
                        aria-label={`${t.up}: ${x.text}`}
                        title={`${t.up} (Alt+↑)`}
                        disabled={i === 0}
                        onClick={() => move(x.id, -1, 'up')}
                      >
                        <ChevronUp />
                      </button>
                      <button
                        type="button"
                        data-role="down"
                        className="w-btn sm icon hidden sm:inline-flex"
                        aria-label={`${t.down}: ${x.text}`}
                        title={`${t.down} (Alt+↓)`}
                        disabled={i === visible.length - 1}
                        onClick={() => move(x.id, 1, 'down')}
                      >
                        <ChevronDown />
                      </button>
                      <button type="button" data-role="remove" className="w-btn sm icon danger" aria-label={`${t.remove}: ${x.text}`} title={t.remove} onClick={() => setItems(removeTodo(items, x.id))}>
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {items.length > 0 && <p className="hidden text-xs text-faint sm:block">{t.hint}</p>}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
    </div>
  );
}
