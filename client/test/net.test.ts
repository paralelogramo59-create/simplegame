import { describe, it, expect } from 'vitest';
import { serverUrl } from '../src/net';

const page = (hostname: string, origin: string) => ({ hostname, origin });

describe('serverUrl', () => {
  it('uses the configured URL when present', () => {
    expect(serverUrl('https://jogo.example.org', page('192.168.0.10', 'http://192.168.0.10:5173'), true)).toBe('https://jogo.example.org');
    expect(serverUrl('https://jogo.example.org', page('x.netlify.app', 'https://x.netlify.app'), false)).toBe('https://jogo.example.org');
  });
  it('in development, falls back to the page host on port 2567', () => {
    expect(serverUrl(undefined, page('192.168.0.10', 'http://192.168.0.10:5173'), true)).toBe('http://192.168.0.10:2567');
    expect(serverUrl('', page('localhost', 'http://localhost:5173'), true)).toBe('http://localhost:2567');
  });
  it('a built page with no configured URL talks to the server that served it', () => {
    expect(serverUrl(undefined, page('simplegame-nt0r.onrender.com', 'https://simplegame-nt0r.onrender.com'), false))
      .toBe('https://simplegame-nt0r.onrender.com');
  });
});
