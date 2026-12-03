// Notes — several Markdown notes with autosave, search, preview (lazy marked + DOMPurify),
// CJK-aware counts, copy and .md export. Imports the old site's single notepad once.
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, Download, FilePlus2, Search, Trash2 } from 'lucide-react';
import { useMediaQuery } from '@/lib/hooks';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { copyText, downloadBlob, pickStrings, useToast } from '../shared/utils';
import { countStats, createNote, fileNameFor, noteSnippet, noteTitle, parseLegacy, sanitizeNotes, searchNotes, type Note } from './notes';
import { loadMarkdown, type RenderMarkdown } from './markdown';

const ID = 'notes';

type ViewMode = 'edit' | 'preview' | 'split';

const STRINGS = {
  ko: {
    notes: '메모 목록',
    newNote: '새 메모',
    search: '메모 검색',
    untitled: '제목 없음',
    noMatch: '검색 결과가 없어요.',
    empty: '아직 메모가 없어요.',
    view: { edit: '편집', preview: '미리보기', split: '나란히' },
    viewLabel: '보기 방식',
    editor: '메모 내용 (마크다운)',
    placeholder: '# 제목\n\n마크다운으로 자유롭게 적어 보세요…',
    chars: '자',
    words: '단어',
    copy: '복사',
    copied: '복사했어요',
    copyFail: '복사하지 못했어요',
    export: '.md 내보내기',
    del: '삭제',
    confirmDel: '이 메모를 삭제할까요?',
    yes: '삭제',
    cancel: '취소',
    loading: '미리보기 불러오는 중…',
    loadFail: '미리보기를 불러오지 못했어요.',
    nothing: '미리볼 내용이 없어요.',
    edited: '수정',
    deleted: '삭제했어요',
  },
  en: {
    notes: 'Notes',
    newNote: 'New note',
    search: 'Search notes',
    untitled: 'Untitled',
    noMatch: 'No notes match.',
    empty: 'No notes yet.',
    view: { edit: 'Edit', preview: 'Preview', split: 'Split' },
    viewLabel: 'View',
    editor: 'Note (Markdown)',
    placeholder: '# Title\n\nWrite anything in Markdown…',
    chars: 'chars',
    words: 'words',
    copy: 'Copy',
    copied: 'Copied',
    copyFail: 'Could not copy',
    export: 'Export .md',
    del: 'Delete',
    confirmDel: 'Delete this note?',
    yes: 'Delete',
    cancel: 'Cancel',
    loading: 'Loading preview…',
    loadFail: 'Could not load the preview.',
    nothing: 'Nothing to preview.',
    edited: 'Edited',
    deleted: 'Note deleted',
  },
  zh: {
    notes: '笔记列表',
    newNote: '新建笔记',
    search: '搜索笔记',
    untitled: '无标题',
    noMatch: '没有匹配的笔记。',
    empty: '还没有笔记。',
    view: { edit: '编辑', preview: '预览', split: '分栏' },
    viewLabel: '视图',
    editor: '笔记内容（Markdown）',
    placeholder: '# 标题\n\n用 Markdown 随意记录…',
    chars: '字',
    words: '词',
    copy: '复制',
    copied: '已复制',
    copyFail: '复制失败',
    export: '导出 .md',
    del: '删除',
    confirmDel: '确定删除这篇笔记？',
    yes: '删除',
    cancel: '取消',
    loading: '正在加载预览…',
    loadFail: '预览加载失败。',
    nothing: '没有可预览的内容。',
    edited: '编辑于',
    deleted: '已删除',
  },
};

const LOCALE = { ko: 'ko-KR', en: 'en-US', zh: 'zh-CN' } as const;

export default function NotesWidget({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const uid = useId();
  const listId = `${uid}-list`;
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [toast, showToast] = useToast();

  const [raw, setRaw] = usePersistentState<Note[]>(ID, 'notes', [], {
    legacyKeys: ['rs_notepad'],
    legacyParse: (s) => parseLegacy(s),
    debounceMs: 400,
  });
  const notes = useMemo(() => sanitizeNotes(raw), [raw]);
  const [activeId, setActiveId] = usePersistentState<string>(ID, 'active', '');
  const [mode, setMode] = usePersistentState<ViewMode>(ID, 'view', 'edit');
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const listed = useMemo(() => searchNotes(notes, query), [notes, query]);
  const active = notes.find((n) => n.id === activeId) ?? searchNotes(notes, '')[0] ?? null;
  const body = active?.body ?? '';
  const stats = useMemo(() => countStats(body), [body]);
  const view: ViewMode = mode === 'split' && !isDesktop ? 'edit' : mode === 'edit' || mode === 'preview' || mode === 'split' ? mode : 'edit';

  // reset the delete confirmation when switching notes
  const [confirmFor, setConfirmFor] = useState(active?.id);
  if (confirmFor !== active?.id) {
    setConfirmFor(active?.id);
    setConfirming(false);
  }

  // ── lazy Markdown preview
  const [render, setRender] = useState<RenderMarkdown | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    if (view === 'edit' || render) return;
    let live = true;
    setLoadError(false);
    loadMarkdown().then(
      (r) => live && setRender(() => r),
      () => live && setLoadError(true),
    );
    return () => {
      live = false;
    };
  }, [view, render]);
  const deferredBody = useDeferredValue(body);
  const html = useMemo(() => (render && view !== 'edit' ? render(deferredBody) : ''), [render, view, deferredBody]);

  // ── actions
  const editor = useRef<HTMLTextAreaElement>(null);
  const focusEditor = useRef(false);
  useEffect(() => {
    if (focusEditor.current && editor.current) {
      focusEditor.current = false;
      editor.current.focus();
    }
  });

  const newNote = () => {
    const n = createNote(Date.now());
    // don't pile up blank notes
    setRaw([n, ...notes.filter((x) => x.body.trim())]);
    setActiveId(n.id);
    setQuery('');
    setListOpen(false);
    if (mode === 'preview') setMode('edit');
    focusEditor.current = true;
  };

  const selectNote = (id: string) => {
    setActiveId(id);
    setListOpen(false);
  };

  const updateBody = (text: string) => {
    if (!active) return;
    setRaw(notes.map((n) => (n.id === active.id ? { ...n, body: text, updatedAt: Date.now() } : n)));
  };

  const deleteActive = () => {
    if (!active) return;
    const rest = notes.filter((n) => n.id !== active.id);
    const order = searchNotes(notes, '');
    const idx = order.findIndex((n) => n.id === active.id);
    const next = order[idx + 1] ?? order[idx - 1];
    setRaw(rest);
    setActiveId(next?.id ?? '');
    setConfirming(false);
    showToast(t.deleted);
  };

  const fmtTime = (ms: number) =>
    ms ? new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ms)) : '';

  // ── empty state
  if (notes.length === 0) {
    return (
      <div className="w-panel grid justify-items-center gap-4 py-12 text-center">
        <p className="w-muted">{t.empty}</p>
        <button className="w-btn primary" onClick={newNote}>
          <FilePlus2 /> {t.newNote}
        </button>
        {toast}
      </div>
    );
  }

  const activeTitle = noteTitle(body) || t.untitled;

  return (
    <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
      {/* ── list / sidebar */}
      <aside className="grid content-start gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            className="w-btn min-w-0 flex-1 justify-between md:hidden"
            aria-expanded={listOpen}
            aria-controls={listId}
            onClick={() => setListOpen((o) => !o)}
          >
            <span className="truncate">{activeTitle}</span>
            <span className="inline-flex shrink-0 items-center gap-1 text-faint">
              <span className="w-mono text-xs">{notes.length}</span>
              <ChevronDown style={{ transform: listOpen ? 'rotate(180deg)' : undefined }} aria-hidden />
            </span>
          </button>
          <button type="button" className="w-btn primary shrink-0 md:flex-1" onClick={newNote} aria-label={t.newNote} title={t.newNote}>
            <FilePlus2 /> <span className="hidden md:inline">{t.newNote}</span>
          </button>
        </div>

        <div id={listId} className={`${listOpen ? 'grid' : 'hidden'} gap-3 md:grid`}>
          <label className="relative block">
            <span className="sr-only">{t.search}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
            <input className="w-input pl-9" type="search" value={query} placeholder={t.search} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <nav aria-label={t.notes}>
            {listed.length === 0 ? (
              <p className="w-muted px-1 py-2">{t.noMatch}</p>
            ) : (
              <ul className="grid max-h-[60vh] gap-1.5 overflow-y-auto pr-1">
                {listed.map((n) => {
                  const isActive = n.id === active?.id;
                  const title = noteTitle(n.body);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => selectNote(n.id)}
                        className="grid w-full gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors"
                        style={{
                          borderColor: isActive ? 'color-mix(in srgb, var(--cyan) 55%, var(--line))' : 'transparent',
                          background: isActive ? 'color-mix(in srgb, var(--cyan) 8%, var(--card2))' : 'transparent',
                        }}
                      >
                        <span className={`truncate text-sm font-semibold ${title ? 'text-text' : 'text-faint italic'}`}>{title || t.untitled}</span>
                        <span className="truncate text-xs text-muted">{noteSnippet(n.body) || ' '}</span>
                        <span className="w-mono text-[11px] text-faint">{fmtTime(n.updatedAt)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>
        </div>
      </aside>

      {/* ── editor */}
      {active && (
        <section className="grid min-w-0 content-start gap-3" aria-label={activeTitle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="w-seg" role="group" aria-label={t.viewLabel}>
              {(isDesktop ? (['edit', 'preview', 'split'] as const) : (['edit', 'preview'] as const)).map((m) => (
                <button key={m} type="button" aria-pressed={view === m} onClick={() => setMode(m)}>
                  {t.view[m]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="w-btn sm"
                onClick={async () => showToast((await copyText(body)) ? t.copied : t.copyFail)}
                disabled={!body}
                aria-label={t.copy}
                title={t.copy}
              >
                <Copy /> <span className="hidden sm:inline">{t.copy}</span>
              </button>
              <button
                type="button"
                className="w-btn sm"
                onClick={() => downloadBlob(new Blob([body], { type: 'text/markdown;charset=utf-8' }), fileNameFor(body))}
                disabled={!body}
                aria-label={t.export}
                title={t.export}
              >
                <Download /> <span className="hidden sm:inline">{t.export}</span>
              </button>
              <button type="button" className="w-btn sm icon danger" onClick={() => setConfirming(true)} aria-label={t.del} title={t.del} aria-expanded={confirming}>
                <Trash2 />
              </button>
            </div>
          </div>

          {confirming && (
            <div
              className="w-panel flex flex-wrap items-center justify-between gap-3 py-3"
              role="alertdialog"
              aria-label={t.confirmDel}
              style={{ borderColor: 'color-mix(in srgb, #ff4d6d 55%, var(--line))' }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setConfirming(false);
              }}
            >
              <span className="text-sm text-text">{t.confirmDel}</span>
              <div className="flex gap-2">
                <button type="button" className="w-btn sm" onClick={() => setConfirming(false)} autoFocus>
                  {t.cancel}
                </button>
                <button type="button" className="w-btn sm danger" style={{ color: '#ff4d6d', borderColor: '#ff4d6d' }} onClick={deleteActive}>
                  <Trash2 /> {t.yes}
                </button>
              </div>
            </div>
          )}

          <div className={view === 'split' ? 'grid min-w-0 grid-cols-2 gap-3' : 'grid min-w-0'}>
            {view !== 'preview' && (
              <textarea
                ref={editor}
                className="w-textarea min-h-[50vh] text-[15px]"
                value={body}
                placeholder={t.placeholder}
                aria-label={t.editor}
                spellCheck
                onChange={(e) => updateBody(e.target.value)}
              />
            )}
            {view !== 'edit' && (
              <div className="w-panel min-h-[50vh] min-w-0 overflow-auto" aria-live="off">
                {loadError ? (
                  <p className="w-muted">{t.loadFail}</p>
                ) : !render ? (
                  <p className="w-muted">{t.loading}</p>
                ) : body.trim() ? (
                  <div className="prose max-w-none break-words" dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  <p className="w-muted">{t.nothing}</p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-faint">
            <span className="w-mono">
              {stats.chars.toLocaleString(LOCALE[lang])} {t.chars} · {stats.words.toLocaleString(LOCALE[lang])} {t.words}
            </span>
            <span className="w-mono">
              {t.edited} {fmtTime(active.updatedAt)}
            </span>
          </div>
        </section>
      )}
      {toast}
    </div>
  );
}
