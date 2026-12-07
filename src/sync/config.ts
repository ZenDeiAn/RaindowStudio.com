// Google Drive sync configuration. Tiny on purpose: the pages import this to decide whether to show the feature.

/** OAuth Web client ID (see docs/google-drive-sync.md). Without it the feature is hidden and nothing loads. */
export const CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
export const SYNC_AVAILABLE = CLIENT_ID.length > 0;

/** App-private folder only: the site can never see the user's other Drive files. */
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const FILE_NAME_DEFAULT = 'deian-tools.json';

// localStorage keys used by sync itself (outside "deian:v1:", so they are never synced or exported)
export const K_ON = 'deian:sync:on';
export const K_META = 'deian:sync:meta';
export const K_TOKEN = 'deian:sync:token';
export const K_STATE = 'deian:sync:state';
export const K_OVERWRITTEN = 'deian:sync:overwritten';
/** id of the Google account the live tool data in this browser belongs to (absent = not signed in) */
export const K_OWNER = 'deian:sync:owner';
/** + account id: another account's tool data, put away while it is signed out ("local cache" per account) */
export const K_PROFILE = 'deian:sync:profile:';
