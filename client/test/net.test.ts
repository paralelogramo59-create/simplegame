import { describe, it, expect } from 'vitest';
import { serverUrl } from '../src/net';

describe('serverUrl', () => {
  it('uses the configured URL when present', () => {
    expect(serverUrl('https://jogo.example.org', '192.168.0.10')).toBe('https://jogo.example.org');
  });
  it('falls back to the page host on port 2567', () => {
    expect(serverUrl(undefined, '192.168.0.10')).toBe('http://192.168.0.10:2567');
    expect(serverUrl('', 'localhost')).toBe('http://localhost:2567');
  });
});
