import { describe, expect, it } from 'vitest';
import {
  addTodo,
  arrayMove,
  cleanText,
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
  type Todo,
} from './list';

const mk = (ids: string, doneIds = ''): Todo[] => ids.split('').map((id, i) => ({ id, text: id.toUpperCase(), done: doneIds.includes(id), createdAt: i }));
const ids = (l: Todo[]) => l.map((x) => x.id).join('');

describe('todo list', () => {
  it('adds trimmed items and ignores empty text', () => {
    let l = addTodo([], '  write tests \n now ', 5, 'a');
    expect(l).toEqual([{ id: 'a', text: 'write tests now', done: false, createdAt: 5 }]);
    l = addTodo(l, '   ', 6, 'b');
    expect(l).toHaveLength(1);
    expect(cleanText('x'.repeat(900))).toHaveLength(500);
  });

  it('toggles, edits, removes', () => {
    let l = mk('abc');
    l = toggleTodo(l, 'b');
    expect(l[1].done).toBe(true);
    l = editTodo(l, 'a', ' new ');
    expect(l[0].text).toBe('new');
    expect(editTodo(l, 'a', '   ')[0].text).toBe('new');
    expect(ids(removeTodo(l, 'c'))).toBe('ab');
  });

  it('filters, counts, clears completed', () => {
    const l = mk('abcd', 'bd');
    expect(ids(filterTodos(l, 'all'))).toBe('abcd');
    expect(ids(filterTodos(l, 'active'))).toBe('ac');
    expect(ids(filterTodos(l, 'done'))).toBe('bd');
    expect(countTodos(l)).toEqual({ all: 4, active: 2, done: 2 });
    expect(ids(clearCompleted(l))).toBe('ac');
  });
});

describe('reorder', () => {
  it('arrayMove', () => {
    expect(arrayMove([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(arrayMove([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
    expect(arrayMove([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
    expect(arrayMove([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
  });

  it('moves within the full list', () => {
    const l = mk('abcd');
    const v = ['a', 'b', 'c', 'd'];
    expect(ids(moveVisible(l, v, 'a', 2))).toBe('bcad');
    expect(ids(moveVisible(l, v, 'd', 0))).toBe('dabc');
    expect(ids(moveBy(l, v, 'b', 1))).toBe('acbd');
    expect(ids(moveBy(l, v, 'b', -1))).toBe('bacd');
    // out of range is a no-op
    expect(moveBy(l, v, 'a', -1)).toBe(l);
    expect(moveBy(l, v, 'd', 1)).toBe(l);
  });

  it('moves within a filtered view, keeping hidden items in place', () => {
    const l = mk('abcde', 'bd'); // active: a c e
    const v = ['a', 'c', 'e'];
    expect(ids(moveBy(l, v, 'a', 1))).toBe('bcade');
    expect(ids(moveBy(l, v, 'e', -1))).toBe('abecd');
    expect(ids(moveVisible(l, v, 'e', 0))).toBe('eabcd');
  });

  it('computes the drop index from row centres', () => {
    const mids = [10, 30, 50, 70];
    expect(dropIndex(mids, 0, 1)).toBe(0);
    expect(dropIndex(mids, 25, 0)).toBe(0); // still above row 1's centre
    expect(dropIndex(mids, 35, 0)).toBe(1);
    expect(dropIndex(mids, 55, 0)).toBe(2);
    expect(dropIndex(mids, 99, 0)).toBe(3);
    expect(dropIndex(mids, 45, 3)).toBe(2);
  });

  it('sanitizes persisted data', () => {
    const out = sanitizeTodos([{ id: 'a', text: 'x', done: true, createdAt: 1 }, { id: 'a', text: 'y' }, { text: '' }, null, 'junk']);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ id: 'a', text: 'x', done: true, createdAt: 1 });
    expect(out[1].id).not.toBe('a');
    expect(sanitizeTodos('nope')).toEqual([]);
  });
});
