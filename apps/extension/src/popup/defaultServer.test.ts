import { describe, expect, it } from 'vitest';
import { serverScreenInitial, serverStep } from './defaultServer';

const PROD = 'https://onelastkey.com';

describe('serverStep', () => {
  it('connects to the default on first run without asking', () => {
    expect(serverStep({ status: 'noServer', serverUrl: null }, PROD, 'idle')).toBe('connect');
    // Still "connect" while the attempt runs, so the popup keeps showing its loading state.
    expect(serverStep({ status: 'noServer', serverUrl: null }, PROD, 'connecting')).toBe('connect');
  });

  it('falls back to the server screen when the attempt failed, and does not retry by itself', () => {
    expect(serverStep({ status: 'noServer', serverUrl: null }, PROD, 'failed')).toBe('askServer');
    expect(serverScreenInitial({ serverUrl: null }, PROD)).toBe(PROD);
  });

  it('asks first when the build has no default (today\'s behaviour)', () => {
    expect(serverStep({ status: 'noServer', serverUrl: null }, '', 'idle')).toBe('askServer');
    expect(serverStep({ status: 'noServer', serverUrl: null }, '   ', 'idle')).toBe('askServer');
    expect(serverScreenInitial({ serverUrl: null }, '')).toBe('');
  });

  it('never auto-connects once a server is stored: "change server" opens the screen prefilled with it', () => {
    const changing = { status: 'noServer', serverUrl: 'https://vault.example.org' } as const;
    expect(serverStep(changing, PROD, 'idle')).toBe('askServer');
    expect(serverScreenInitial(changing, PROD)).toBe('https://vault.example.org');
    // Also after a successful automatic connection to the default itself.
    expect(serverStep({ status: 'noServer', serverUrl: PROD }, PROD, 'idle')).toBe('askServer');
  });

  it('stays out of the way once a server is configured', () => {
    for (const status of ['signedOut', 'needsSetup', 'locked', 'unlocked'] as const) {
      expect(serverStep({ status, serverUrl: PROD }, PROD, 'idle')).toBe('continue');
    }
  });
});
