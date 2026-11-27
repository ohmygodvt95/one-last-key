import type { StateInfo } from '../shared/messages';

/** Server the popup connects to on first run. Set at build time; empty means "ask the user". */
export const DEFAULT_SERVER_URL: string = (import.meta.env.VITE_DEFAULT_SERVER_URL ?? '').trim();

/** Progress of the one automatic connection attempt in this popup. */
export type AutoConnect = 'idle' | 'connecting' | 'failed';

/**
 * What the popup does about the server:
 * - `connect`: nothing is stored yet and the build has a default, so connect to it without asking;
 * - `askServer`: show the server screen (no default, the attempt failed, or the user chose "change server");
 * - `continue`: a server is configured; carry on with sign-in, unlock or the vault.
 *
 * "Change server" reports `noServer` with the current `serverUrl` still set, and a failed attempt is
 * `failed` for the rest of this popup, so neither can start another automatic connection.
 */
export function serverStep(state: Pick<StateInfo, 'status' | 'serverUrl'>, defaultUrl: string, auto: AutoConnect): 'connect' | 'askServer' | 'continue' {
  if (state.status !== 'noServer') return 'continue';
  if (state.serverUrl || !defaultUrl.trim() || auto === 'failed') return 'askServer';
  return 'connect';
}

/** What the server screen starts with: the stored server, else the build's default. */
export function serverScreenInitial(state: Pick<StateInfo, 'serverUrl'>, defaultUrl: string): string {
  return state.serverUrl ?? defaultUrl.trim();
}
