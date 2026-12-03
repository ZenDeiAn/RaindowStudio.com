// Instagram caption helper: live counts, IG-safe copy (keeps blank lines), hashtag chips and saved hashtag sets.
import { useId, useMemo, useState } from 'react';
import { ClipboardCopy, Copy, Plus, Save, Trash2, X } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { copyText, pickStrings, useToast } from '../shared/utils';
import {
  appendHashtags,
  countGraphemes,
  countLines,
  extractHashtags,
  extractMentions,
  IG_CHAR_LIMIT,
  prepareForInstagram,
  removeHashtag,
  summarizeHashtags,
} from './text';

const ID = 'caption';
const TAG_LIMITS = [3, 5, 10, 30] as const;
type TagLimit = (typeof TAG_LIMITS)[number];

interface HashtagSet {
  id: string;
  name: string;
  tags: string[];
}

const STRINGS = {
  ko: {
    caption: '캡션',
    placeholder: '여기에 캡션을 쓰세요.\n\n빈 줄도 인스타그램에서 그대로 보이게 복사해 드려요.\n\n#해시태그 #사진',
    chars: '글자',
    hashtags: '해시태그',
    mentions: '멘션',
    lines: '줄',
    tagLimit: '해시태그 한도',
    tagLimitNote: '인스타그램은 최대 30개까지 허용하지만, 요즘은 3–5개를 권장해요. 규칙은 바뀔 수 있어요.',
    copyIg: '인스타그램용 복사',
    copyPlain: '그대로 복사',
    copyHint: '인스타그램용 복사는 빈 줄을 보이지 않는 점자 공백(U+2800)으로 바꿔 줄바꿈이 사라지지 않게 해요.',
    copied: '복사했어요!',
    copyFail: '복사에 실패했어요',
    overChars: (n: number) => `글자 수 한도를 ${n}자 넘었어요.`,
    overTags: (n: number, limit: number) => `해시태그가 ${n}개예요. 한도(${limit}개)를 넘었어요.`,
    dupes: (list: string) => `중복된 해시태그: ${list}`,
    tagsTitle: '캡션 속 해시태그',
    noTags: '아직 해시태그가 없어요.',
    removeTag: (t: string) => `${t} 캡션에서 지우기`,
    sets: '해시태그 세트',
    setName: '세트 이름',
    setNamePh: '예: 서울 야경',
    save: '현재 태그 저장',
    noSets: '저장된 세트가 없어요. 캡션에 해시태그를 쓰고 이름을 붙여 저장해 보세요.',
    insert: '넣기',
    insertSet: (n: string) => `${n} 세트를 캡션 끝에 넣기`,
    deleteSet: (n: string) => `${n} 세트 삭제`,
    saved: '세트를 저장했어요',
    tags: '개',
  },
  en: {
    caption: 'Caption',
    placeholder: 'Write your caption here.\n\nBlank lines will survive the trip to Instagram.\n\n#hashtags #photo',
    chars: 'characters',
    hashtags: 'hashtags',
    mentions: 'mentions',
    lines: 'lines',
    tagLimit: 'Hashtag limit',
    tagLimitNote: 'Instagram allows up to 30, but currently recommends 3–5. The rules change from time to time.',
    copyIg: 'Copy for Instagram',
    copyPlain: 'Plain copy',
    copyHint: '“Copy for Instagram” turns blank lines into an invisible braille blank (U+2800) so your line breaks are kept.',
    copied: 'Copied!',
    copyFail: 'Copy failed',
    overChars: (n: number) => `${n} characters over the limit.`,
    overTags: (n: number, limit: number) => `${n} hashtags — more than your limit of ${limit}.`,
    dupes: (list: string) => `Duplicate hashtags: ${list}`,
    tagsTitle: 'Hashtags in the caption',
    noTags: 'No hashtags yet.',
    removeTag: (t: string) => `Remove ${t} from the caption`,
    sets: 'Hashtag sets',
    setName: 'Set name',
    setNamePh: 'e.g. Seoul night',
    save: 'Save current tags',
    noSets: 'No saved sets yet. Write some hashtags, name the set and save it.',
    insert: 'Insert',
    insertSet: (n: string) => `Insert set ${n} at the end of the caption`,
    deleteSet: (n: string) => `Delete set ${n}`,
    saved: 'Set saved',
    tags: 'tags',
  },
  zh: {
    caption: '文案',
    placeholder: '在这里写文案。\n\n空行复制到 Instagram 后也不会消失。\n\n#话题 #摄影',
    chars: '字数',
    hashtags: '话题标签',
    mentions: '提及',
    lines: '行',
    tagLimit: '标签上限',
    tagLimitNote: 'Instagram 最多允许 30 个，但目前建议 3–5 个。规则可能会变。',
    copyIg: '复制到 Instagram',
    copyPlain: '原样复制',
    copyHint: '“复制到 Instagram”会把空行换成看不见的盲文空格（U+2800），换行就不会被吞掉。',
    copied: '已复制！',
    copyFail: '复制失败',
    overChars: (n: number) => `超出字数上限 ${n} 字。`,
    overTags: (n: number, limit: number) => `有 ${n} 个标签，超过上限 ${limit} 个。`,
    dupes: (list: string) => `重复的标签：${list}`,
    tagsTitle: '文案中的标签',
    noTags: '还没有标签。',
    removeTag: (t: string) => `从文案中删除 ${t}`,
    sets: '标签组',
    setName: '标签组名称',
    setNamePh: '例：首尔夜景',
    save: '保存当前标签',
    noSets: '还没有标签组。写好标签、起个名字保存吧。',
    insert: '插入',
    insertSet: (n: string) => `把标签组 ${n} 插入文案末尾`,
    deleteSet: (n: string) => `删除标签组 ${n}`,
    saved: '已保存标签组',
    tags: '个',
  },
};

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="w-panel p-3 text-center">
      <div className="w-mono text-xl font-bold tabular-nums sm:text-2xl" style={{ color: warn ? 'var(--mag)' : 'var(--text)' }}>
        {value}
      </div>
      <div className="w-mono text-[11px] text-faint">{label}</div>
    </div>
  );
}

export default function Caption({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const uid = useId();
  const [text, setText] = usePersistentState<string>(ID, 'draft', '', { debounceMs: 400 });
  const [tagLimit, setTagLimit] = usePersistentState<TagLimit>(ID, 'tagLimit', 30);
  const [sets, setSets] = usePersistentState<HashtagSet[]>(ID, 'sets', []);
  const [setName, setSetName] = useState('');
  const [toast, showToast] = useToast();

  const stats = useMemo(() => {
    const tags = extractHashtags(text);
    const summary = summarizeHashtags(tags);
    return {
      chars: countGraphemes(text),
      tags,
      summary,
      dupes: summary.filter((s) => s.count > 1),
      mentions: extractMentions(text).length,
      lines: countLines(text),
    };
  }, [text]);

  const charRatio = stats.chars / IG_CHAR_LIMIT;
  const overChars = stats.chars - IG_CHAR_LIMIT;
  const overTags = stats.tags.length > tagLimit;
  const barColor = charRatio > 1 ? '#ff4d6d' : charRatio > 0.9 ? 'var(--mag)' : 'var(--cyan)';

  const copy = async (value: string) => showToast((await copyText(value)) ? t.copied : t.copyFail);

  const saveSet = () => {
    const name = setName.trim();
    if (!name || !stats.summary.length) return;
    const tags = stats.summary.map((s) => s.tag);
    const existing = sets.find((s) => s.name === name);
    setSets(existing ? sets.map((s) => (s.id === existing.id ? { ...s, tags } : s)) : [...sets, { id: newId(), name, tags }]);
    setSetName('');
    showToast(t.saved);
  };

  return (
    <div className="w-stack">
      <div>
        <label className="w-label" htmlFor={`${uid}-text`}>
          {t.caption}
        </label>
        <textarea
          id={`${uid}-text`}
          className="w-textarea"
          style={{ minHeight: 240 }}
          value={text}
          placeholder={t.placeholder}
          onChange={(e) => setText(e.target.value)}
          spellCheck
          aria-describedby={`${uid}-warn`}
        />
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full"
          style={{ background: 'var(--line)' }}
          role="progressbar"
          aria-label={`${t.chars} / ${IG_CHAR_LIMIT}`}
          aria-valuemin={0}
          aria-valuemax={IG_CHAR_LIMIT}
          aria-valuenow={Math.min(stats.chars, IG_CHAR_LIMIT)}
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.min(100, charRatio * 100)}%`, background: barColor, boxShadow: `0 0 10px ${barColor}`, transition: 'width .2s, background .2s' }}
          />
        </div>
      </div>

      <div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t.chars} value={`${stats.chars.toLocaleString()} / ${IG_CHAR_LIMIT.toLocaleString()}`} warn={overChars > 0} />
          <Stat label={t.hashtags} value={`${stats.tags.length} / ${tagLimit}`} warn={overTags} />
          <Stat label={t.mentions} value={String(stats.mentions)} />
          <Stat label={t.lines} value={String(stats.lines)} />
        </div>
        <div id={`${uid}-warn`} aria-live="polite" className="grid gap-1">
          {overChars > 0 && <p className="w-mono mt-2 text-sm text-mag">⚠ {t.overChars(overChars)}</p>}
          {overTags && <p className="w-mono mt-2 text-sm text-mag">⚠ {t.overTags(stats.tags.length, tagLimit)}</p>}
          {stats.dupes.length > 0 && <p className="w-mono mt-2 text-sm text-mag">⚠ {t.dupes(stats.dupes.map((d) => `${d.tag} ×${d.count}`).join(', '))}</p>}
        </div>
      </div>

      <div className="w-row">
        <button className="w-btn primary" disabled={!text.trim()} onClick={() => void copy(prepareForInstagram(text))}>
          <ClipboardCopy /> {t.copyIg}
        </button>
        <button className="w-btn" disabled={!text} onClick={() => void copy(text)}>
          <Copy /> {t.copyPlain}
        </button>
      </div>
      <p className="w-muted -mt-2 text-xs">{t.copyHint}</p>

      <div className="w-panel">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <span className="w-label mb-0">{t.tagsTitle}</span>
          <label className="flex items-center gap-2">
            <span className="w-label mb-0">{t.tagLimit}</span>
            <select className="w-select h-9 w-20 py-0" value={tagLimit} onChange={(e) => setTagLimit(Number(e.target.value) as TagLimit)}>
              {TAG_LIMITS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="w-muted mt-1 text-xs">{t.tagLimitNote}</p>
        {stats.summary.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {stats.summary.map((s) => (
              <li key={s.tag.toLocaleLowerCase()}>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors hover:border-[var(--mag)]"
                  style={{
                    borderColor: s.count > 1 ? 'var(--mag)' : 'color-mix(in srgb, var(--cyan) 40%, var(--line))',
                    color: s.count > 1 ? 'var(--mag)' : 'var(--cyan)',
                    background: 'color-mix(in srgb, var(--cyan) 6%, transparent)',
                  }}
                  aria-label={t.removeTag(s.tag)}
                  title={t.removeTag(s.tag)}
                  onClick={() => setText(removeHashtag(text, s.tag))}
                >
                  {s.tag}
                  {s.count > 1 && <span className="w-mono text-xs">×{s.count}</span>}
                  <X className="h-3.5 w-3.5 opacity-70" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="w-muted mt-3">{t.noTags}</p>
        )}
      </div>

      <div className="w-panel">
        <span className="w-label">{t.sets}</span>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            saveSet();
          }}
        >
          <input
            className="w-input"
            value={setName}
            onChange={(e) => setSetName(e.target.value)}
            placeholder={t.setNamePh}
            aria-label={t.setName}
            maxLength={40}
          />
          <button type="submit" className="w-btn shrink-0" disabled={!setName.trim() || !stats.summary.length}>
            <Save /> {t.save}
          </button>
        </form>
        {sets.length ? (
          <ul className="mt-3 grid gap-2">
            {sets.map((s) => (
              <li key={s.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {s.name} <span className="w-mono text-xs text-faint">· {s.tags.length} {t.tags}</span>
                  </div>
                  <div className="w-mono truncate text-xs text-muted" title={s.tags.join(' ')}>
                    {s.tags.join(' ')}
                  </div>
                </div>
                <button className="w-btn sm" aria-label={t.insertSet(s.name)} onClick={() => setText(appendHashtags(text, s.tags))}>
                  <Plus /> {t.insert}
                </button>
                <button className="w-btn sm icon danger" aria-label={t.deleteSet(s.name)} onClick={() => setSets(sets.filter((x) => x.id !== s.id))}>
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="w-muted mt-3">{t.noSets}</p>
        )}
      </div>
      {toast}
    </div>
  );
}
