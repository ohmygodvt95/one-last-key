import { DEFAULT_GENERATOR, type GeneratorOptions } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { type GeneratorDeps, PENDING_KEY, loadGeneratorOptions, parkGeneratorOptions, readPending, saveGeneratorChoice } from './generatorSettings';

const withLength = (length: number): GeneratorOptions => ({ ...DEFAULT_GENERATOR, chars: { ...DEFAULT_GENERATOR.chars, length } });

function deps(initial: { legacy?: string; vault?: GeneratorOptions; online?: boolean } = {}) {
  const data = new Map<string, string>();
  if (initial.legacy !== undefined) data.set(PENDING_KEY, initial.legacy);
  const state = { vault: initial.vault ?? DEFAULT_GENERATOR, online: initial.online ?? true, saves: 0 };
  const d: GeneratorDeps = {
    storage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) },
    fetchVault: async () => state.vault,
    saveVault: async (o) => {
      if (!state.online) throw new Error('network');
      state.saves++;
      state.vault = o;
    },
  };
  return { d, data, state };
}

describe('generator settings', () => {
  it('come from the vault when the popup has nothing of its own', async () => {
    const { d, state } = deps({ vault: withLength(31) });
    expect((await loadGeneratorOptions(d)).chars.length).toBe(31);
    expect(state.saves).toBe(0);
  });

  it('move the popup\'s old private copy into the vault, then drop it', async () => {
    const { d, data, state } = deps({ legacy: JSON.stringify({ mode: 'words', words: { words: 7, capitalize: true } }), vault: withLength(31) });
    const o = await loadGeneratorOptions(d);
    expect(o).toMatchObject({ mode: 'words', words: { words: 7, capitalize: true, separator: '-' } });
    expect(state.vault).toEqual(o);
    expect(data.has(PENDING_KEY)).toBe(false);
    // From now on the vault is the only source.
    state.vault = withLength(40);
    expect((await loadGeneratorOptions(d)).chars.length).toBe(40);
  });

  it('keep the old copy, and keep using it, while it cannot be written', async () => {
    const { d, data, state } = deps({ legacy: JSON.stringify(withLength(28)), vault: withLength(31), online: false });
    expect((await loadGeneratorOptions(d)).chars.length).toBe(28);
    expect(readPending(d.storage)?.chars.length).toBe(28);
    state.online = true;
    expect((await loadGeneratorOptions(d)).chars.length).toBe(28);
    expect(state.vault.chars.length).toBe(28);
    expect(data.has(PENDING_KEY)).toBe(false);
  });

  it('ignore a broken stored copy', async () => {
    for (const legacy of ['{not json', '"text"', '[1,2]', 'null', '']) {
      const { d } = deps({ legacy, vault: withLength(33) });
      expect((await loadGeneratorOptions(d)).chars.length).toBe(33);
    }
  });

  it('repair out-of-range values instead of failing', async () => {
    const { d } = deps({ legacy: JSON.stringify({ mode: 'chars', chars: { length: 9999, upper: false, lower: false, digits: false, symbols: false } }) });
    const o = await loadGeneratorOptions(d);
    expect(o.chars.length).toBe(128);
    expect(o.chars.lower).toBe(true);
  });

  it('fall back to the defaults when the vault cannot be read', async () => {
    const { d } = deps();
    d.fetchVault = async () => {
      throw new Error('locked');
    };
    expect(await loadGeneratorOptions(d)).toEqual(DEFAULT_GENERATOR);
  });

  it('a change goes to the vault and leaves nothing behind', async () => {
    const { d, data, state } = deps();
    expect(await saveGeneratorChoice(d, withLength(24))).toBe(true);
    expect(state.vault.chars.length).toBe(24);
    expect(data.has(PENDING_KEY)).toBe(false);
  });

  it('a change made offline is parked and written next time', async () => {
    const { d, state } = deps({ online: false });
    expect(await saveGeneratorChoice(d, withLength(24))).toBe(false);
    expect(readPending(d.storage)?.chars.length).toBe(24);
    state.online = true;
    expect((await loadGeneratorOptions(d)).chars.length).toBe(24);
    expect(state.vault.chars.length).toBe(24);
  });

  it('a slow save does not erase a newer choice parked meanwhile', async () => {
    const { d, data } = deps();
    let release!: () => void;
    d.saveVault = () => new Promise<void>((r) => (release = r));
    const first = saveGeneratorChoice(d, withLength(24));
    parkGeneratorOptions(d, withLength(25));
    release();
    await first;
    expect(JSON.parse(data.get(PENDING_KEY)!).chars.length).toBe(25);
  });
});
