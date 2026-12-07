import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, CloudAlert, CloudCheck, CloudOff, CloudUpload, HardDrive, LoaderCircle, LockKeyhole, RefreshCw, Trash2, Unplug, X, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { cachedAccounts, forgetCached, useDriveSync } from '@/sync/client';
import type { SyncState, SyncStatus } from '@/sync/types';

type Sync = NonNullable<ReturnType<typeof useDriveSync>>;

const ICON: Record<SyncState, LucideIcon> = {
  off: CloudOff,
  loading: LoaderCircle,
  connecting: LoaderCircle,
  syncing: RefreshCw,
  synced: CloudCheck,
  reconnect: CloudUpload,
  error: CloudAlert,
};
const SPIN = new Set<SyncState>(['loading', 'connecting', 'syncing']);

function timeLabel(at: number | undefined, lang: string): string {
  if (!at) return '';
  const d = new Date(at);
  const today = new Date().toDateString() === d.toDateString();
  return new Intl.DateTimeFormat(lang, today ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

function StateIcon({ state }: { state: SyncState }) {
  const Icon = ICON[state];
  return <Icon className={SPIN.has(state) ? 'dsync-spin' : undefined} aria-hidden="true" />;
}

/** One line describing the current state. */
function useStatusText(s: SyncStatus): string {
  const { t, lang } = useI18n();
  const time = timeLabel(s.lastSyncAt, lang);
  switch (s.state) {
    case 'off':
      return t.sync.intro;
    case 'loading':
      return t.sync.loading;
    case 'connecting':
      return t.sync.connecting;
    case 'syncing':
      return t.sync.syncing;
    case 'synced':
      return time ? t.sync.synced(time) : t.sync.syncing;
    case 'reconnect':
      return t.sync.reconnectText;
    case 'error':
      return t.sync.errors[s.error ?? 'unknown'];
  }
}

function Panel({ sync, headingId }: { sync: Sync; headingId: string }) {
  const { t } = useI18n();
  const { status: s, actions: a } = sync;
  const text = useStatusText(s);
  const [busy, setBusy] = useState(false);
  const working = SPIN.has(s.state) || busy;
  // accounts whose data waits in this browser (shown while signed out)
  const [cacheRev, setCacheRev] = useState(0);
  const cached = s.state === 'off' ? cachedAccounts() : [];
  void cacheRev;
  const forget = (id: string, label: string) => {
    if (!window.confirm(t.sync.confirmForget(label))) return;
    forgetCached(id);
    setCacheRev((n) => n + 1);
  };

  const del = async () => {
    if (!window.confirm(t.sync.confirmDelete)) return;
    setBusy(true);
    try {
      await a.deleteRemote();
    } finally {
      setBusy(false);
    }
  };
  const off = async () => {
    if (!window.confirm(t.sync.confirmDisconnect)) return;
    setBusy(true);
    try {
      await a.disconnect();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dsync" data-state={s.state} aria-busy={working || undefined}>
      <span className="dsync-icon">
        <StateIcon state={s.state} />
      </span>
      <div className="dsync-main">
        <h2 className="dsync-title" id={headingId}>
          {t.sync.title}
          {s.state === 'off' && <span className="dsync-badge">{t.sync.off}</span>}
        </h2>
        <p className="dsync-status" role="status" aria-live="polite">
          {text}
          {s.pending && (s.state === 'reconnect' || s.state === 'error') && <span className="dsync-sub">{t.sync.pending}</span>}
          {s.account && s.on && <span className="dsync-sub">{t.sync.account(s.account)}</span>}
        </p>
        {cached.length > 0 && (
          <div className="dsync-cached">
            <span className="dsync-cached-h">
              <HardDrive aria-hidden="true" />
              {t.sync.cached}
            </span>
            <ul>
              {cached.map((c) => {
                const label = c.label ?? t.sync.someAccount;
                return (
                  <li key={c.id}>
                    <span>{label}</span>
                    <button type="button" className="dsync-x" aria-label={t.sync.forget(label)} title={t.sync.forget(label)} onClick={() => forget(c.id, label)}>
                      <X aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <p className="dsync-note">
          <LockKeyhole aria-hidden="true" />
          {t.sync.privacy}
        </p>
      </div>
      <div className="dsync-actions">
        {s.state === 'off' && (
          <button type="button" className="dsync-btn primary" onClick={a.connect} onPointerEnter={a.preload} onFocus={a.preload}>
            {t.sync.connect}
          </button>
        )}
        {s.state === 'connecting' && (
          <button type="button" className="dsync-btn" onClick={a.cancel}>
            {t.sync.cancel}
          </button>
        )}
        {s.state === 'reconnect' && (
          <button type="button" className="dsync-btn primary" onClick={a.reconnect} onPointerEnter={a.preload} onFocus={a.preload}>
            {t.sync.reconnect}
          </button>
        )}
        {s.state === 'error' && (
          <button type="button" className="dsync-btn primary" onClick={a.retry} onPointerEnter={a.preload} onFocus={a.preload}>
            {t.sync.retry}
          </button>
        )}
        {(s.state === 'synced' || s.state === 'syncing') && (
          <button type="button" className="dsync-btn" onClick={a.syncNow} disabled={s.state === 'syncing'}>
            <RefreshCw aria-hidden="true" /> {t.sync.syncNow}
          </button>
        )}
        {s.on && s.state !== 'connecting' && s.state !== 'loading' && (
          <>
            <button type="button" className="dsync-btn" onClick={() => void off()} disabled={busy}>
              <Unplug aria-hidden="true" /> {t.sync.disconnect}
            </button>
            <button type="button" className="dsync-btn danger" onClick={() => void del()} disabled={busy}>
              <Trash2 aria-hidden="true" /> {t.sync.deleteCopy}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Full control, for the /widgets page. Renders nothing when no OAuth client ID is configured. */
export function DriveSyncPanel() {
  const sync = useDriveSync();
  const id = useId();
  if (!sync) return null;
  return (
    <section className="dsync-card" aria-labelledby={id}>
      <Panel sync={sync} headingId={id} />
    </section>
  );
}

/** Small status pill with a pop-over, for tool pages. */
export function DriveSyncButton() {
  const sync = useDriveSync();
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();
  const time = timeLabel(sync?.status.lastSyncAt, lang);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!sync) return null;
  const s = sync.status;
  const label =
    s.state === 'synced' && time
      ? t.sync.synced(time)
      : s.state === 'syncing'
        ? t.sync.syncing
        : s.state === 'reconnect'
          ? t.sync.reconnect
          : s.state === 'error'
            ? t.sync.retry
            : s.state === 'connecting' || s.state === 'loading'
              ? t.sync.loading
              : t.sync.short;

  return (
    <div className="dsync-pop" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="dsync-pill"
        data-state={s.state}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${t.sync.title}: ${label}`}
        onClick={() => setOpen((o) => !o)}
        onPointerEnter={s.state === 'off' || s.state === 'reconnect' ? sync.actions.preload : undefined}
      >
        <StateIcon state={s.state} />
        <span>{label}</span>
        <ChevronDown className="dsync-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="dsync-sheet" id={panelId} role="region" aria-labelledby={headingId}>
          <Panel sync={sync} headingId={headingId} />
        </div>
      )}
    </div>
  );
}
