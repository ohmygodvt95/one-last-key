import { describe, expect, it } from 'vitest';
import { registrableDomain } from './domain';

describe('registrableDomain', () => {
  it('reduces to eTLD+1', () => {
    expect(registrableDomain('https://accounts.google.com/x')).toBe('google.com');
    expect(registrableDomain('app.example.co.uk')).toBe('example.co.uk');
    expect(registrableDomain('HTTPS://Login.Example.COM')).toBe('example.com');
  });
  it('keeps IPs and localhost', () => {
    expect(registrableDomain('http://192.168.1.10:8080')).toBe('192.168.1.10');
    expect(registrableDomain('http://localhost:3000/login')).toBe('localhost');
  });
  it('rejects non-urls', () => {
    expect(registrableDomain('not a url')).toBeNull();
    expect(registrableDomain('')).toBeNull();
  });
});
