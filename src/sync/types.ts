// Shared types for the optional Google Drive sync. No runtime code here, so the UI can import it freely.

export type SyncState =
  /** feature never enabled (or disconnected) in this browser */
  | 'off'
  /** sync is on, engine is still loading */
  | 'loading'
  /** Google popup is open / first pull is running */
  | 'connecting'
  | 'syncing'
  | 'synced'
  /** token missing or expired: one click on "Reconnect" resumes (no popup is ever opened on its own) */
  | 'reconnect'
  | 'error';

export type SyncErrorCode = 'popup' | 'denied' | 'offline' | 'network' | 'quota' | 'unknown';

export interface SyncStatus {
  state: SyncState;
  /** sync is turned on in this browser (even while it needs a reconnect or hit an error) */
  on?: boolean;
  /** ms epoch of the last successful sync */
  lastSyncAt?: number;
  /** local edits not yet in Drive */
  pending?: boolean;
  error?: SyncErrorCode;
  /** Google account e-mail, when Drive told us */
  account?: string;
}

export interface SyncActions {
  /** must be called from a click handler (opens Google's popup) */
  connect(): void;
  reconnect(): void;
  cancel(): void;
  syncNow(): void;
  /** after an error: reconnects or syncs again, whichever is needed */
  retry(): void;
  disconnect(): Promise<void>;
  /** delete the Drive file, then disconnect; local data is kept */
  deleteRemote(): Promise<void>;
}
