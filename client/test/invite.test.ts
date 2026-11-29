import { describe, it, expect } from 'vitest';
import { invitedRoom, inviteUrl, shareInvite } from '../src/invite';

describe('invite link', () => {
  it('points at the site with the room id', () => {
    expect(inviteUrl('https://duelo-na-masmorra.netlify.app', 'AbC12_x-')).toBe('https://duelo-na-masmorra.netlify.app/?sala=AbC12_x-');
  });
  it('reads the room id from the address', () => {
    expect(invitedRoom('?sala=AbC12_x-')).toBe('AbC12_x-');
    expect(invitedRoom('?foo=1&sala=Zz9yy')).toBe('Zz9yy');
  });
  it('ignores a missing or malformed room id', () => {
    expect(invitedRoom('')).toBeNull();
    expect(invitedRoom('?sala=')).toBeNull();
    expect(invitedRoom('?sala=%3Cscript%3E')).toBeNull();
    expect(invitedRoom('?sala=abc')).toBeNull();
    expect(invitedRoom(`?sala=${'a'.repeat(33)}`)).toBeNull();
  });
});

describe('sharing an invite', () => {
  const url = 'https://x.test/?sala=AbCd1';
  it('opens the share sheet when there is one', async () => {
    const shared: unknown[] = [];
    const nav = { share: async (data: unknown) => { shared.push(data); } };
    expect(await shareInvite(url, nav)).toBe('shared');
    expect(shared).toHaveLength(1);
    expect((shared[0] as { url: string }).url).toBe(url);
  });
  it('treats closing the share sheet as a choice, not a failure', async () => {
    const nav = {
      share: async () => { throw Object.assign(new Error('cancel'), { name: 'AbortError' }); },
      clipboard: { writeText: async () => { throw new Error('should not copy'); } },
    };
    expect(await shareInvite(url, nav)).toBe('cancelled');
  });
  it('copies the link when there is no share sheet, or it fails', async () => {
    const copied: string[] = [];
    const clipboard = { writeText: async (t: string) => { copied.push(t); } };
    expect(await shareInvite(url, { clipboard })).toBe('copied');
    const broken = { share: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); }, clipboard };
    expect(await shareInvite(url, broken)).toBe('copied');
    expect(copied).toEqual([url, url]);
  });
  it('falls back to showing the link when nothing else works', async () => {
    expect(await shareInvite(url, {})).toBe('shown');
    expect(await shareInvite(url, { clipboard: { writeText: async () => { throw new Error('denied'); } } })).toBe('shown');
  });
});

describe('shareMessage', () => {
  const url = 'https://x.test/?sala=AbCd1';
  it('says what happened, and shows the link whenever the player has to paste or send it', async () => {
    const { shareMessage } = await import('../src/invite');
    expect(shareMessage('shared', url)).toBe('Convite enviado! Esperando seu amigo...');
    expect(shareMessage('copied', url)).toBe(`Link copiado! Cole numa conversa com seu amigo:\n${url}`);
    expect(shareMessage('shown', url)).toBe(`Envie este link para seu amigo:\n${url}`);
    expect(shareMessage('cancelled', url)).toBeNull();
  });
});
