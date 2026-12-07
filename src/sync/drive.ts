// Minimal Google Drive REST v3 client for one JSON file in the app-private appDataFolder.
// Only needs the drive.appdata scope: it cannot see or touch any other file in the user's Drive.

import { FILE_NAME_DEFAULT } from './config';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,version,modifiedTime';

export interface RemoteFile {
  id: string;
  /** Drive's monotonically increasing version, as a string */
  version: string;
  modifiedTime?: string;
}

export class DriveError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly reason?: string,
  ) {
    super(message);
    this.name = 'DriveError';
  }
  get unauthorized() {
    return this.status === 401;
  }
  get notFound() {
    return this.status === 404;
  }
  get rateLimited() {
    return this.status === 429 || (this.status === 403 && /rate|limit/i.test(this.reason ?? ''));
  }
  get storageFull() {
    return this.status === 403 && /storageQuota/i.test(this.reason ?? '');
  }
}

export interface Account {
  id: string;
  email?: string;
  name?: string;
}

export interface DriveApi {
  find(): Promise<RemoteFile[]>;
  meta(id: string): Promise<RemoteFile>;
  download(id: string): Promise<string>;
  create(body: string): Promise<RemoteFile>;
  update(id: string, body: string): Promise<RemoteFile>;
  remove(id: string): Promise<void>;
  /** who is signed in: a stable id (Drive permissionId) and an e-mail / name to show */
  account(): Promise<Account | undefined>;
}

export function createDrive(getToken: () => string, fetchImpl: typeof fetch = (...a) => fetch(...a), fileName = FILE_NAME_DEFAULT): DriveApi {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${getToken()}`);
    const res = await fetchImpl(url, { ...init, headers, cache: 'no-store' });
    if (!res.ok) {
      let reason: string | undefined;
      let message = `Drive ${res.status}`;
      try {
        const j = (await res.json()) as { error?: { message?: string; errors?: { reason?: string }[] } };
        reason = j.error?.errors?.[0]?.reason;
        if (j.error?.message) message = `Drive ${res.status}: ${j.error.message}`;
      } catch {
        /* not JSON */
      }
      throw new DriveError(res.status, message, reason);
    }
    return res;
  }

  return {
    async find() {
      const q = encodeURIComponent(`name = '${fileName}' and trashed = false`);
      const res = await call(`${API}?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=10&fields=files(${FIELDS})`);
      return ((await res.json()) as { files?: RemoteFile[] }).files ?? [];
    },
    async meta(id) {
      return (await call(`${API}/${encodeURIComponent(id)}?fields=${FIELDS}`)).json() as Promise<RemoteFile>;
    },
    async download(id) {
      return (await call(`${API}/${encodeURIComponent(id)}?alt=media`)).text();
    },
    async create(body) {
      const boundary = `deian-${Math.random().toString(36).slice(2)}`;
      const metadata = { name: fileName, parents: ['appDataFolder'], mimeType: 'application/json' };
      const multipart =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`;
      const res = await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipart,
      });
      return res.json() as Promise<RemoteFile>;
    },
    async update(id, body) {
      const res = await call(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body,
      });
      return res.json() as Promise<RemoteFile>;
    },
    async remove(id) {
      try {
        await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch (e) {
        if (!(e instanceof DriveError && e.notFound)) throw e;
      }
    },
    async account() {
      const res = await call('https://www.googleapis.com/drive/v3/about?fields=user(permissionId,emailAddress,displayName)');
      const u = ((await res.json()) as { user?: { permissionId?: string; emailAddress?: string; displayName?: string } }).user;
      return u?.permissionId ? { id: u.permissionId, email: u.emailAddress || undefined, name: u.displayName || undefined } : undefined;
    },
  };
}
