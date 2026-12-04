// The only sync module the pages import. It is a few hundred bytes: the engine, the Drive client and
// the Google script are fetched with import() / <script> only once sync is turned on.

import { useEffect, useSyncExternalStore } from 'react';
import { CLIENT_ID, K_ON, SYNC_AVAILABLE } from './config';
import type { SyncActions, SyncStatus } from './types';

type Engine = import('./engine').SyncEngine;

let enginePromise: Promise<Engine> | null = null;
let status: SyncStatus | null = null;
const listeners = new Set<() => void>();

function isOn() {
  try {
    return localStorage.getItem(K_ON) === '1';
  } catch {
    return false;
  }
}

function current(): SyncStatus {
  if (!status) {
    const on = isOn();
    status = { state: on ? 'loading' : 'off', on };
  }
  return status;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function loadEngine(): Promise<Engine> {
  enginePromise ??= import('./engine')
    .then((m) => m.getEngine(CLIENT_ID))
    .then((e) => {
      e.subscribe((s) => {
        status = s;
        for (const fn of listeners) fn();
      });
      return e;
    })
    .catch((err: unknown) => {
      enginePromise = null;
      status = { ...current(), state: 'error', error: 'network' };
      for (const fn of listeners) fn();
      throw err;
    });
  return enginePromise;
}

const run = (fn: (e: Engine) => unknown) => () => void loadEngine().then(fn, () => undefined);

const actions: SyncActions & { preload(): void } = {
  connect: run((e) => e.connect()),
  reconnect: run((e) => e.reconnect()),
  cancel: run((e) => e.cancel()),
  syncNow: run((e) => e.syncNow()),
  retry: run((e) => e.retry()),
  disconnect: () => loadEngine().then((e) => e.disconnect()),
  deleteRemote: () => loadEngine().then((e) => e.deleteRemote()),
  /** hover / focus on "Connect": fetch the engine and Google's script so the popup opens straight from the click */
  preload: run((e) => e.preload().catch(() => undefined)),
};

/** null when no OAuth client ID is configured (feature hidden). */
export function useDriveSync(): { status: SyncStatus; actions: typeof actions } | null {
  const s = useSyncExternalStore(subscribe, current, current);
  useEffect(() => {
    if (!SYNC_AVAILABLE) return;
    // sync was turned on earlier (here or in another tab): carry on without asking
    const resume = () => {
      if (isOn()) void loadEngine().then((e) => e.resume(), () => undefined);
    };
    resume();
    const onStorage = (e: StorageEvent) => {
      if (e.key === K_ON && e.newValue === '1' && current().state === 'off') resume();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return SYNC_AVAILABLE ? { status: s, actions } : null;
}
