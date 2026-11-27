import { type CardData, type ItemData, type LoginData, type NoteData, type ProfileData, type VaultItem, CARD_BRAND_NAMES, PROFILE_FIELDS, cardBrand, emptyCard, emptyLogin, emptyNote, emptyProfile, maskCard, registrableDomain } from '@my-password/core';
import { CreditCard, IdCard, KeyRound, type LucideIcon, NotebookPen } from 'lucide-react';
import type { Dict } from '../i18n';
import type { Filter } from './filters';

/**
 * The item kinds the vault lists, searches and edits. Everything that differs per kind is
 * declared here; the list, quick find, sidebar and "new item" menu read this table.
 *
 * To add a kind: add its data type to ListData, an entry below, a `{ type }` to
 * `Filter` + `route.ts`, and its view/form in ItemView.tsx / ItemForm.tsx.
 */
export type ListData = LoginData | NoteData | ProfileData | CardData;
export type KindId = ListData['kind'];
export type ListItem<D extends ListData = ListData> = VaultItem & { data: D };

export type SearchField = { label: (t: Dict) => string; value: string };

export type KindDef<D extends ListData = ListData> = {
  kind: D['kind'];
  /** The sidebar filter that shows only this kind. */
  filter: Extract<Filter, { type: 'logins' | 'notes' | 'profiles' | 'cards' }>;
  icon: LucideIcon;
  /** Plural label for the sidebar. */
  label: (t: Dict) => string;
  /** "New …" label for the add menu and the form title. */
  newLabel: (t: Dict) => string;
  editLabel: (t: Dict) => string;
  untitled: (t: Dict) => string;
  /** Shown when the kind's own list is empty. */
  emptyText: (t: Dict) => string;
  empty: () => D;
  /** Second line of a list row. */
  subtitle: (d: D) => string;
  /** Seed for the avatar colour (logins of one site share a colour); null = show the kind icon instead. */
  avatarSeed: (d: D) => string | null;
  /** Everything search looks at besides the name, tags and custom fields. Never a password, 2FA key, card number or CVV. */
  searchFields: (d: D) => SearchField[];
  /** Whether the data type has a `favorite` flag. */
  canFavorite: boolean;
};

const login: KindDef<LoginData> = {
  kind: 'login',
  filter: { type: 'logins' },
  icon: KeyRound,
  label: (t) => t.logins,
  newLabel: (t) => t.newLogin,
  editLabel: (t) => t.editLogin,
  untitled: (t) => t.untitled,
  emptyText: (t) => t.empty,
  empty: emptyLogin,
  subtitle: (d) => d.username || registrableDomain(d.urls[0]?.url ?? '') || '',
  avatarSeed: (d) => registrableDomain(d.urls[0]?.url ?? '') ?? d.name,
  searchFields: (d) => [
    { label: (t) => t.username, value: d.username },
    ...d.urls.map((u) => ({ label: (t: Dict) => t.urls, value: u.url })),
    { label: (t) => t.notes, value: d.notes },
  ],
  canFavorite: true,
};

const note: KindDef<NoteData> = {
  kind: 'note',
  filter: { type: 'notes' },
  icon: NotebookPen,
  label: (t) => t.notesSection,
  newLabel: (t) => t.newNote,
  editLabel: (t) => t.editNote,
  untitled: (t) => t.untitledNote,
  emptyText: (t) => t.noNotes,
  empty: emptyNote,
  subtitle: (d) => d.notes.split('\n').find((l) => l.trim())?.trim() ?? '',
  avatarSeed: () => null,
  searchFields: (d) => [{ label: (t) => t.noteBody, value: d.notes }],
  canFavorite: true,
};

const profile: KindDef<ProfileData> = {
  kind: 'profile',
  filter: { type: 'profiles' },
  icon: IdCard,
  label: (t) => t.profiles,
  newLabel: (t) => t.newProfile,
  editLabel: (t) => t.editProfile,
  untitled: (t) => t.untitledProfile,
  emptyText: (t) => t.noProfiles,
  empty: emptyProfile,
  subtitle: (d) => [d.fullName, d.email].filter(Boolean).join(' · '),
  avatarSeed: () => null,
  searchFields: (d) => PROFILE_FIELDS.map((f) => ({ label: (t: Dict) => t.profileFields[f], value: d[f] })),
  canFavorite: false,
};

const card: KindDef<CardData> = {
  kind: 'card',
  filter: { type: 'cards' },
  icon: CreditCard,
  label: (t) => t.cards,
  newLabel: (t) => t.newCard,
  editLabel: (t) => t.editCard,
  untitled: (t) => t.untitledCard,
  emptyText: (t) => t.noCards,
  empty: emptyCard,
  subtitle: (d) => {
    const brand = cardBrand(d.number);
    return [brand && CARD_BRAND_NAMES[brand], maskCard(d.number)].filter(Boolean).join(' ') || d.cardholder;
  },
  avatarSeed: () => null,
  searchFields: (d) => [
    { label: (t) => t.cardholder, value: d.cardholder },
    { label: (t) => t.notes, value: d.notes },
  ],
  canFavorite: true,
};

export const KINDS = { login, note, profile, card } as const;
/** Display order (sidebar, add menu). */
export const KIND_ORDER: readonly KindId[] = ['login', 'card', 'note', 'profile'];

export const isListData = (d: ItemData): d is ListData => Object.hasOwn(KINDS, d.kind);
export const isListItem = (i: VaultItem): i is ListItem => isListData(i.data);
export const kindOf = (d: ListData): KindDef => KINDS[d.kind] as unknown as KindDef;
export const isFavorite = (d: ListData): boolean => 'favorite' in d && d.favorite === true;
/** The kind a filter is about, if any (drives what "Add" creates). */
export const kindOfFilter = (f: Filter): KindId | null => KIND_ORDER.find((k) => KINDS[k].filter.type === f.type) ?? null;
