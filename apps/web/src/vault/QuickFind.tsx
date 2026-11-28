import { type VaultItem, isArchived, parseTotp, totpCode } from '@my-password/core';
import { BookOpen, Copy, ExternalLink, Hash, KeyRound, Keyboard, Lock, Pencil, RefreshCw, Settings, ShieldCheck, User, WandSparkles } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { type CommandAction, type CommandGroup, type CommandItem, CommandPalette, Kbd } from '../components/ui';
import { useCopy } from '../copy';
import { useT } from '../i18n';
import { recentIds } from '../prefs';
import { EntryIcon } from './EntryIcon';
import { fold } from './filters';
import { Highlight } from './highlight';
import { KINDS, KIND_ORDER, type KindId, type ListItem, isListItem, kindOf } from './kinds';
import { shortcutKeys } from './shortcuts';
import { type Entry, listEntries } from './unified';

const MAX_RESULTS = 30;

export type QuickFindProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: VaultItem[];
  onOpenItem: (id: string) => void;
  onEditItem: (id: string) => void;
  onNew: (kind: KindId) => void;
  onGenerator: () => void;
  onSync: () => void;
  onHealth: () => void;
  onSettings: () => void;
  onShortcuts: () => void;
  onLock: () => void;
  onGuide: () => void;
};

function CommandIcon({ children }: { children: ReactNode }) {
  return <span className="flex size-8 items-center justify-center rounded-control bg-surface-sunken text-fg-muted ring-1 ring-border ring-inset">{children}</span>;
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">
      {keys.map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
    </span>
  );
}

/**
 * Ctrl/Cmd+K: find any item or run a command without leaving the keyboard. Empty, it offers the
 * items opened last and the commands; → on an item lists what can be done with its fields.
 * To add a command, add it to `commands` below; item actions per kind are in `actionsFor`.
 */
export function QuickFind(p: QuickFindProps) {
  const t = useT();
  const copy = useCopy();
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (p.open) setQuery('');
  }, [p.open]);

  const actionsFor = (item: ListItem): CommandAction[] => {
    const d = item.data;
    const out: CommandAction[] = [];
    if (d.kind === 'login') {
      if (d.username) out.push({ id: 'user', label: t.copyUsername, icon: <User size={15} />, onSelect: () => void copy(d.username) });
      if (d.password) out.push({ id: 'pass', label: t.copyPassword, icon: <KeyRound size={15} />, onSelect: () => void copy(d.password, { secret: true }) });
      if (d.totp) {
        const secret = d.totp;
        out.push({
          id: 'totp',
          label: t.copyTotp,
          icon: <Hash size={15} />,
          onSelect: () => void (async () => copy(await totpCode(parseTotp(secret), Date.now())))().catch(() => {}),
        });
      }
      const url = d.urls.find((u) => /^https?:\/\//i.test(u.url))?.url;
      if (url) out.push({ id: 'open', label: t.open, icon: <ExternalLink size={15} />, onSelect: () => void window.open(url, '_blank', 'noopener,noreferrer') });
    } else if (d.kind === 'note') {
      if (d.notes) out.push({ id: 'copy', label: t.copyNote, icon: <Copy size={15} />, onSelect: () => void copy(d.notes) });
    } else if (d.kind === 'card') {
      if (d.number) out.push({ id: 'number', label: t.copyCardNumber, icon: <Copy size={15} />, onSelect: () => void copy(d.number, { secret: true }) });
      if (d.cvv) out.push({ id: 'cvv', label: t.copyCvv, icon: <Copy size={15} />, onSelect: () => void copy(d.cvv, { secret: true }) });
    } else {
      if (d.email) out.push({ id: 'email', label: `${t.copy} ${t.profileFields.email}`, icon: <Copy size={15} />, onSelect: () => void copy(d.email) });
      if (d.phone) out.push({ id: 'phone', label: `${t.copy} ${t.profileFields.phone}`, icon: <Copy size={15} />, onSelect: () => void copy(d.phone) });
    }
    out.push({ id: 'edit', label: t.edit, icon: <Pencil size={15} />, onSelect: () => p.onEditItem(item.id) });
    return out;
  };

  const toItem = (e: Entry): CommandItem => {
    const name = e.title || kindOf(e.item.data).untitled(t);
    return {
      id: e.item.id,
      name,
      icon: <EntryIcon data={e.item.data} size={32} />,
      title: <Highlight text={name} query={e.title ? query : ''} />,
      subtitle: e.match ? (
        <>
          {e.match.label(t)}: <Highlight text={e.match.text} query={query} />
        </>
      ) : e.subtitle ? (
        <Highlight text={e.subtitle} query={query} />
      ) : (
        t.kindNames[e.kind]
      ),
      onSelect: () => p.onOpenItem(e.item.id),
      actions: actionsFor(e.item),
    };
  };

  const groups = useMemo((): CommandGroup[] => {
    if (!p.open) return [];
    const q = fold(query.trim());
    const commands: (CommandItem & { text: string })[] = [
      ...KIND_ORDER.map((k) => {
        const Icon = KINDS[k].icon;
        return { id: `new-${k}`, text: KINDS[k].newLabel(t), icon: <Icon size={16} />, trailing: k === 'login' ? <Keys keys={shortcutKeys('new')} /> : undefined, onSelect: () => p.onNew(k) };
      }),
      { id: 'generator', text: t.generator, icon: <WandSparkles size={16} />, onSelect: p.onGenerator },
      { id: 'health', text: t.health, icon: <ShieldCheck size={16} />, onSelect: p.onHealth },
      { id: 'sync', text: t.sync, icon: <RefreshCw size={16} />, onSelect: p.onSync },
      { id: 'settings', text: t.settings, icon: <Settings size={16} />, onSelect: p.onSettings },
      { id: 'shortcuts', text: t.shortcuts, icon: <Keyboard size={16} />, trailing: <Keys keys={shortcutKeys('help')} />, onSelect: p.onShortcuts },
      { id: 'guide', text: t.guide.title, icon: <BookOpen size={16} />, onSelect: p.onGuide },
      { id: 'lock', text: t.lock, icon: <Lock size={16} />, onSelect: p.onLock },
    ].map((c) => ({ ...c, icon: <CommandIcon>{c.icon}</CommandIcon>, title: <Highlight text={c.text} query={query} /> }));

    if (!q) {
      const live = new Map(p.items.filter((i): i is ListItem => isListItem(i) && !i.deletedAt && !isArchived(i.data)).map((i) => [i.id, i]));
      const recent = recentIds()
        .map((id) => live.get(id))
        .filter((i): i is ListItem => !!i)
        .slice(0, 5)
        .map((item): Entry => ({ item, kind: item.data.kind, title: item.data.name, subtitle: kindOf(item.data).subtitle(item.data), match: null }));
      return [
        { id: 'recent', heading: t.recent, items: recent.map(toItem) },
        { id: 'commands', heading: t.commands, items: commands },
      ];
    }
    return [
      { id: 'results', heading: t.results, items: listEntries(p.items, { type: 'all' }, query).slice(0, MAX_RESULTS).map(toItem) },
      // A command that starts with what was typed beats one that merely contains it ("khoa": Khóa before Thêm tài khoản).
      { id: 'commands', heading: t.commands, items: commands.filter((c) => fold(c.text).includes(q)).sort((a, b) => Number(fold(b.text).startsWith(q)) - Number(fold(a.text).startsWith(q))) },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open, p.items, query, t]);

  return (
    <CommandPalette
      open={p.open}
      onOpenChange={p.onOpenChange}
      label={t.quickFind}
      placeholder={t.quickFindPlaceholder}
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      emptyText={t.quickFindEmpty}
      hints={{ navigate: t.hintNavigate, select: t.hintOpen, actions: t.hintActions, back: t.hintBack, close: t.hintClose }}
      actionsLabel={t.itemActions}
    />
  );
}
