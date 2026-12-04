// Owner-only photo info editor (date, place, tags, captions). Loaded with React.lazy behind
// `import.meta.env.DEV` in src/pages/Gallery.tsx, so it never reaches the production bundle.
// Saving POSTs to the dev-server middleware in vite-plugins/content.ts, which writes only these
// fields into content/media/gallery.json (commit that file to publish).
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import { CalendarDays, MapPin, Tag, X } from 'lucide-react';
import { imgProps } from '@/content/media';
import { collectPlaces, collectTags, isValidDay, normalizePlace, normalizeTag } from '@/lib/gallery-meta';
import { GALLERY_META_ENDPOINT, addTags, canonicalTag, draftUpdate, removeTag, toDraft, type MetaDraft, type MetaUpdate } from '@/lib/gallery-meta-edit';
import { LANGS, type Lang, type Photo } from '@/lib/types';

type SaveStatus = { kind: 'idle' | 'saving' | 'saved' | 'error'; msg?: string };
type Drafts = Record<string, MetaDraft>;

const LANG_NAME: Record<Lang, string> = { ko: '한국어', en: 'English', zh: '中文' };
const TAG_SPLIT = /[,，、]/;

interface Props {
  /** Every photo (hidden ones too), in display order. */
  photos: Photo[];
  lang: Lang;
  onDone: () => void;
  /** sessionStorage key: set before the post-save reload so the Gallery page reopens this editor. */
  reopenKey: string;
}

export default function GalleryMetaEditor({ photos, lang, onDone, reopenKey }: Props) {
  const initial = useMemo(() => Object.fromEntries(photos.map((p) => [p.id, toDraft(p)])) as Drafts, [photos]);
  const [drafts, setDrafts] = useState<Drafts>(initial);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const lastClicked = useRef<number | null>(null);
  const uid = useId();
  const placesListId = `${uid}-places`;
  const tagsListId = `${uid}-tags`;

  const { updates, errorById } = useMemo(() => {
    const updates: MetaUpdate[] = [];
    const errorById = new Map<string, string>();
    for (const p of photos) {
      const r = draftUpdate(p, drafts[p.id]);
      if (r.update) updates.push(r.update);
      if (r.error) errorById.set(p.id, r.error);
    }
    return { updates, errorById };
  }, [photos, drafts]);
  const dirtyIds = useMemo(() => new Set(updates.map((u) => u.id)), [updates]);
  const errors = errorById.size;
  const dirty = updates.length > 0;

  // suggestions come from the forms, so a place typed on one photo is offered on the next
  const draftList = useMemo(() => Object.values(drafts), [drafts]);
  const knownPlaces = useMemo(() => collectPlaces(draftList.map((d) => ({ place: normalizePlace(d.place) || undefined }))), [draftList]);
  const knownTags = useMemo(() => collectTags(draftList).map((c) => c.tag), [draftList]);

  const visible = useMemo(
    () => (onlyMissing ? photos.filter((p) => !p.place || !p.tags?.length) : photos),
    [photos, onlyMissing],
  );

  // after a save the page reloads: come back to the same scroll position and say so
  useEffect(() => {
    const raw = sessionStorage.getItem(reopenKey);
    if (!raw) return;
    sessionStorage.removeItem(reopenKey);
    try {
      const { y, n } = JSON.parse(raw) as { y?: number; n?: number };
      setStatus({ kind: 'saved', msg: n ? `Saved ${n} photo${n === 1 ? '' : 's'}.` : 'Saved.' });
      requestAnimationFrame(() => window.scrollTo({ top: y ?? 0, behavior: 'instant' }));
    } catch {
      /* ignore */
    }
  }, [reopenKey]);

  // warn before leaving with unsaved edits
  const leaveOk = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const on = (e: BeforeUnloadEvent) => {
      if (leaveOk.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [dirty]);

  const touched = useCallback(() => setStatus((s) => (s.kind === 'saving' ? s : { kind: 'idle' })), []);

  const patch = useCallback(
    (id: string, change: Partial<MetaDraft>) => {
      setDrafts((cur) => ({ ...cur, [id]: { ...cur[id], ...change } }));
      touched();
    },
    [touched],
  );

  const patchSelected = (fn: (d: MetaDraft) => Partial<MetaDraft>) => {
    setDrafts((cur) => {
      const next = { ...cur };
      for (const id of selected) if (next[id]) next[id] = { ...next[id], ...fn(next[id]) };
      return next;
    });
    touched();
  };

  const onSelect = useCallback(
    (index: number, checked: boolean, shift: boolean) => {
      // shift-click selects (or clears) the whole range since the last click
      const last = lastClicked.current;
      lastClicked.current = index;
      const from = shift && last !== null ? Math.min(last, index) : index;
      const to = shift && last !== null ? Math.max(last, index) : index;
      const ids = visible.slice(from, to + 1).map((p) => p.id);
      setSelected((cur) => {
        const next = new Set(cur);
        for (const id of ids) {
          if (checked) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
    [visible],
  );

  const save = async () => {
    if (!dirty || errors) return;
    setStatus({ kind: 'saving' });
    try {
      const res = await fetch(GALLERY_META_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ updates }) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; changed?: number };
      if (!res.ok || !body.ok) throw new Error(body.error || `HTTP ${res.status}`);
      if (!body.changed) {
        setStatus({ kind: 'idle', msg: 'Nothing changed on disk.' });
        return;
      }
      try {
        sessionStorage.setItem(reopenKey, JSON.stringify({ y: Math.round(window.scrollY), n: body.changed }));
      } catch {
        /* ignore */
      }
      leaveOk.current = true;
      setStatus({ kind: 'saved', msg: 'Saved — reloading…' });
      // The dev server reloads the page when gallery.json changes; reload ourselves if it does not.
      window.setTimeout(() => location.reload(), 2500);
    } catch (err) {
      setStatus({ kind: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  const cancel = () => {
    if (dirty && status.kind !== 'saved' && !window.confirm('Discard unsaved changes?')) return;
    onDone();
  };

  const busy = status.kind === 'saving' || (status.kind === 'saved' && dirty);
  const statusText =
    status.kind === 'saving'
      ? 'Saving…'
      : status.kind === 'error'
        ? `Save failed: ${status.msg ?? 'unknown error'}`
        : errors
          ? `${errors} photo${errors === 1 ? ' has' : 's have'} an invalid date`
          : dirty && status.kind !== 'saved'
            ? `Unsaved changes · ${updates.length} photo${updates.length === 1 ? '' : 's'}`
            : (status.msg ?? 'No changes');

  const allVisibleSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));

  return (
    <section className="gedit gmeta" aria-label="Edit photo info">
      <div className="gedit-bar gmeta-bar">
        <div className="gedit-actions">
          <button
            type="button"
            className="gedit-btn"
            onClick={() => setSelected(allVisibleSelected ? new Set() : new Set(visible.map((p) => p.id)))}
            disabled={busy || !visible.length}
          >
            {allVisibleSelected ? 'Select none' : 'Select all'}
          </button>
          <label className="gmeta-check">
            <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
            Only photos missing a place or tags
          </label>
        </div>
        <span className={`gedit-status${status.kind === 'error' || errors ? ' is-err' : status.kind === 'saved' ? ' is-ok' : ''}`} role="status">
          {statusText}
        </span>
        <div className="gedit-actions">
          <button type="button" className="gedit-btn" onClick={cancel} disabled={status.kind === 'saving'}>
            {dirty && status.kind !== 'saved' ? 'Cancel' : 'Close'}
          </button>
          <button type="button" className="gedit-btn is-primary" onClick={save} disabled={!dirty || !!errors || busy}>
            Save
          </button>
        </div>
        {selected.size > 0 && (
          <BulkBar
            count={selected.size}
            placesListId={placesListId}
            tagsListId={tagsListId}
            knownTags={knownTags}
            disabled={busy}
            onPlace={(place) => patchSelected(() => ({ place }))}
            onDate={(day, to) => patchSelected(() => ({ day, to }))}
            onAddTag={(typed) => patchSelected((d) => ({ tags: addTags(d.tags, typed, knownTags) }))}
            onRemoveTag={(typed) => {
              const tag = canonicalTag(typed, knownTags).toLocaleLowerCase();
              patchSelected((d) => ({ tags: d.tags.filter((t) => t.toLocaleLowerCase() !== tag) }));
            }}
            onClear={() => setSelected(new Set())}
          />
        )}
      </div>

      <datalist id={placesListId}>
        {knownPlaces.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id={tagsListId}>
        {knownTags.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      {visible.length === 0 ? (
        <p className="gedit-hint">Every photo has a place and tags.</p>
      ) : (
        <ol className="gmeta-list">
          {visible.map((p, i) => (
            <MetaRow
              key={p.id}
              photo={p}
              index={i}
              total={visible.length}
              lang={lang}
              draft={drafts[p.id]}
              dirty={dirtyIds.has(p.id)}
              error={errorById.get(p.id)}
              selected={selected.has(p.id)}
              disabled={busy}
              placesListId={placesListId}
              tagsListId={tagsListId}
              knownTags={knownTags}
              onPatch={patch}
              onSelect={onSelect}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------

function BulkBar(props: {
  count: number;
  placesListId: string;
  tagsListId: string;
  knownTags: string[];
  disabled: boolean;
  onPlace: (place: string) => void;
  onDate: (day: string, to: string) => void;
  onAddTag: (typed: string) => void;
  onRemoveTag: (typed: string) => void;
  onClear: () => void;
}) {
  const [place, setPlace] = useState('');
  const [tag, setTag] = useState('');
  const [day, setDay] = useState('');
  const [to, setTo] = useState('');
  const uid = useId();
  const dateOk = isValidDay(day) && (!to || (isValidDay(to) && to >= day));
  const hasTag = !!normalizeTag(tag.replace(TAG_SPLIT, ''));
  const addTag = () => {
    if (!hasTag) return;
    props.onAddTag(tag);
    setTag('');
  };
  const onTagKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      addTag();
    }
  };
  const onPlaceKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && normalizePlace(place)) {
      e.preventDefault();
      props.onPlace(normalizePlace(place));
    }
  };
  return (
    <div className="gmeta-bulk" role="group" aria-label="Edit selected photos">
      <b className="gmeta-bulk-n">{props.count} selected</b>
      <span className="gmeta-bulk-item">
        <CalendarDays aria-hidden="true" />
        <label className="sr-only" htmlFor={`${uid}-day`}>
          Date for the selected photos
        </label>
        <input id={`${uid}-day`} type="date" className="gmeta-input gmeta-date" value={day} onChange={(e) => setDay(e.target.value)} disabled={props.disabled} />
        <span aria-hidden="true">–</span>
        <label className="sr-only" htmlFor={`${uid}-to`}>
          Last day (optional, for a trip)
        </label>
        <input id={`${uid}-to`} type="date" className="gmeta-input gmeta-date" value={to} min={day || undefined} onChange={(e) => setTo(e.target.value)} disabled={props.disabled} />
        <button type="button" className="gedit-btn" onClick={() => props.onDate(day, to > day ? to : '')} disabled={props.disabled || !dateOk}>
          Set date
        </button>
      </span>
      <span className="gmeta-bulk-item">
        <label className="sr-only" htmlFor={`${uid}-place`}>
          Place for the selected photos
        </label>
        <MapPin aria-hidden="true" />
        <input
          id={`${uid}-place`}
          className="gmeta-input"
          list={props.placesListId}
          value={place}
          placeholder="Place"
          autoComplete="off"
          onChange={(e) => setPlace(e.target.value)}
          onKeyDown={onPlaceKey}
          disabled={props.disabled}
        />
        <button type="button" className="gedit-btn" onClick={() => props.onPlace(normalizePlace(place))} disabled={props.disabled || !normalizePlace(place)}>
          Set place
        </button>
        <button type="button" className="gedit-btn" onClick={() => props.onPlace('')} disabled={props.disabled}>
          Clear place
        </button>
      </span>
      <span className="gmeta-bulk-item">
        <label className="sr-only" htmlFor={`${uid}-tag`}>
          Tag for the selected photos
        </label>
        <Tag aria-hidden="true" />
        <input
          id={`${uid}-tag`}
          className="gmeta-input"
          list={props.tagsListId}
          value={tag}
          placeholder="Tag"
          autoComplete="off"
          onChange={(e) => setTag(e.target.value)}
          onKeyDown={onTagKey}
          disabled={props.disabled}
        />
        <button type="button" className="gedit-btn" onClick={addTag} disabled={props.disabled || !hasTag}>
          Add tag
        </button>
        <button
          type="button"
          className="gedit-btn"
          onClick={() => {
            props.onRemoveTag(tag);
            setTag('');
          }}
          disabled={props.disabled || !hasTag}
        >
          Remove tag
        </button>
      </span>
      <button type="button" className="gedit-btn" onClick={props.onClear}>
        Clear selection
      </button>
    </div>
  );
}

interface RowProps {
  photo: Photo;
  index: number;
  total: number;
  lang: Lang;
  draft: MetaDraft;
  dirty: boolean;
  error?: string;
  selected: boolean;
  disabled: boolean;
  placesListId: string;
  tagsListId: string;
  knownTags: string[];
  onPatch: (id: string, change: Partial<MetaDraft>) => void;
  onSelect: (index: number, checked: boolean, shift: boolean) => void;
}

const MetaRow = memo(function MetaRow({ photo: p, index, total, lang, draft, dirty, error, selected, disabled, placesListId, tagsListId, knownTags, onPatch, onSelect }: RowProps) {
  const uid = useId();
  const label = p.alt?.[lang] || p.caption?.[lang] || p.source;
  const hasCaption = LANGS.some((l) => draft.caption[l]);
  const [capsOpen] = useState(hasCaption); // initial state only: never collapse while typing
  const shift = useRef(false);

  return (
    <li className={`gmeta-row${selected ? ' is-sel' : ''}${dirty ? ' is-dirty' : ''}`} aria-label={`Photo ${index + 1} of ${total}: ${label}`}>
      <div className="gmeta-head">
        <input
          type="checkbox"
          className="gmeta-sel"
          aria-label={`Select photo ${index + 1} (${p.source})`}
          checked={selected}
          onClick={(e: ReactMouseEvent<HTMLInputElement>) => (shift.current = e.shiftKey)}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onSelect(index, e.target.checked, shift.current)}
        />
        <div className="gmeta-thumb">
          <img {...imgProps(p, '120px', { target: 240 })} alt="" />
        </div>
        <div className="gmeta-file">
          <span className="gmeta-name">{p.source}</span>
          <span className="gmeta-sub">
            {p.album} · {p.id}
            {p.hidden && <span className="gmeta-badge">hidden</span>}
            {dirty && <span className="gmeta-badge is-dirty">edited</span>}
          </span>
        </div>
      </div>

      <div className="gmeta-fields">
        <div className="gmeta-field">
          <label htmlFor={`${uid}-date`}>
            Date <span className="gmeta-hint">to = last day of a trip (optional)</span>
          </label>
          <span className="gmeta-dates">
            <input
              id={`${uid}-date`}
              type="date"
              className={`gmeta-input gmeta-date${error ? ' is-err' : ''}`}
              value={draft.day}
              onChange={(e) => onPatch(p.id, { day: e.target.value })}
              aria-invalid={!!error}
              aria-describedby={error ? `${uid}-err` : undefined}
              disabled={disabled}
            />
            <span aria-hidden="true">–</span>
            <input
              type="date"
              aria-label="Last day (optional)"
              className={`gmeta-input gmeta-date${error ? ' is-err' : ''}`}
              value={draft.to}
              min={draft.day || undefined}
              onChange={(e) => onPatch(p.id, { to: e.target.value })}
              disabled={disabled}
            />
            {draft.to && (
              <button type="button" className="gmeta-x" aria-label="Single day (remove the last day)" onClick={() => onPatch(p.id, { to: '' })} disabled={disabled}>
                <X />
              </button>
            )}
          </span>
          {error && (
            <span id={`${uid}-err`} className="gmeta-err">
              {error}
            </span>
          )}
        </div>
        <div className="gmeta-field">
          <label htmlFor={`${uid}-place`}>Place</label>
          <input
            id={`${uid}-place`}
            className="gmeta-input"
            list={placesListId}
            value={draft.place}
            placeholder="e.g. Sangūbashi Station, Tokyo"
            autoComplete="off"
            onChange={(e) => onPatch(p.id, { place: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="gmeta-field is-wide">
          <label htmlFor={`${uid}-tags`}>Tags</label>
          <TagInput id={`${uid}-tags`} tags={draft.tags} known={knownTags} listId={tagsListId} disabled={disabled} onChange={(tags) => onPatch(p.id, { tags })} />
        </div>
        <details className="gmeta-field is-wide gmeta-caps" open={capsOpen || undefined}>
          <summary>Caption{hasCaption ? ` (${LANGS.filter((l) => draft.caption[l]).join(' / ')})` : ''}</summary>
          <div className="gmeta-caps-grid">
            {LANGS.map((l) => (
              <label key={l} className="gmeta-cap">
                <span>{LANG_NAME[l]}</span>
                <input
                  className="gmeta-input"
                  lang={l}
                  value={draft.caption[l]}
                  onChange={(e) => onPatch(p.id, { caption: { ...draft.caption, [l]: e.target.value } })}
                  disabled={disabled}
                />
              </label>
            ))}
          </div>
        </details>
      </div>
    </li>
  );
});

/** Chip input: Enter or comma adds a tag, × (or Backspace in an empty field) removes one. */
function TagInput({ id, tags, known, listId, disabled, onChange }: { id: string; tags: string[]; known: string[]; listId: string; disabled: boolean; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const commit = (value: string) => {
    if (normalizeTag(value.replace(TAG_SPLIT, ' '))) onChange(addTags(tags, value, known));
    setText('');
  };

  const onInput = (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    if (TAG_SPLIT.test(v)) {
      // "a, b, c" (typed or pasted): add everything before the last comma, keep the rest in the field
      const parts = v.split(TAG_SPLIT);
      const rest = parts.pop() ?? '';
      onChange(addTags(tags, parts.join(','), known));
      setText(rest.trimStart());
      return;
    }
    // picking a suggestion from the datalist adds it right away
    const inputType = (e.nativeEvent as InputEvent).inputType;
    if ((!inputType || inputType === 'insertReplacementText') && known.includes(v)) {
      onChange(addTags(tags, v, known));
      setText('');
      return;
    }
    setText(v);
  };

  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return; // Korean / Chinese IME: Enter confirms the composition
    if (e.key === 'Enter') {
      e.preventDefault();
      commit(text);
    } else if (e.key === 'Backspace' && !text && tags.length) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className={`gmeta-tags${disabled ? ' is-disabled' : ''}`} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      {tags.map((tag) => (
        <span key={tag} className="gmeta-chip">
          #{tag}
          <button type="button" aria-label={`Remove tag ${tag}`} title="Remove" onClick={() => onChange(removeTag(tags, tag))} disabled={disabled}>
            <X aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        ref={input}
        id={id}
        list={listId}
        value={text}
        placeholder={tags.length ? '' : 'Add a tag, press Enter'}
        autoComplete="off"
        enterKeyHint="enter"
        onChange={onInput}
        onKeyDown={onKey}
        onBlur={() => commit(text)}
        disabled={disabled}
      />
    </div>
  );
}
