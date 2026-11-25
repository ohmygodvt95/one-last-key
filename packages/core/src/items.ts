import { decrypt, encrypt } from './crypto';
import { utf8Decode, utf8Encode } from './encoding';
import type { GeneratorOptions } from './generator';

export type UrlMatch = 'domain' | 'host';

export type LoginData = {
  kind: 'login';
  name: string;
  urls: { url: string; match: UrlMatch }[];
  username: string;
  password: string;
  notes: string;
  categoryId: string | null;
  favorite: boolean;
  passwordUpdatedAt: string | null;
};

export type CategoryData = { kind: 'category'; name: string };

export type SettingsData = { kind: 'settings'; neverSave: string[]; generator: GeneratorOptions };

/** Item kinds this client does not understand are carried through untouched. */
export type UnknownData = { kind: string; [k: string]: unknown };

export type ItemData = LoginData | CategoryData | SettingsData | UnknownData;

export type VaultItem = { id: string; revision: number; deletedAt: string | null; data: ItemData };

export const isLogin = (d: ItemData): d is LoginData => d.kind === 'login';
export const isCategory = (d: ItemData): d is CategoryData => d.kind === 'category';
export const isSettings = (d: ItemData): d is SettingsData => d.kind === 'settings';

const itemAad = (userId: string, id: string) => `item:${userId}:${id}`;

export function encryptItem(vaultKey: Uint8Array, userId: string, id: string, data: ItemData): Promise<string> {
  return encrypt(vaultKey, utf8Encode(JSON.stringify(data)), itemAad(userId, id));
}

export async function decryptItem(vaultKey: Uint8Array, userId: string, id: string, payload: string): Promise<ItemData> {
  const data = JSON.parse(utf8Decode(await decrypt(vaultKey, payload, itemAad(userId, id))));
  if (!data || typeof data !== 'object' || typeof data.kind !== 'string') throw new Error('invalid item');
  return data as ItemData;
}

export function emptyLogin(): LoginData {
  return { kind: 'login', name: '', urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null };
}
