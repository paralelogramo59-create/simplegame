/** Invite links: `<site>/?sala=<roomId>` opens the game straight into that private room. */

const ROOM_ID = /^[A-Za-z0-9_-]{4,32}$/;

export function inviteUrl(origin: string, roomId: string): string {
  return `${origin}/?sala=${roomId}`;
}

/** The room an invite link points at, or null when the address has none (or junk). */
export function invitedRoom(search: string): string | null {
  const id = new URLSearchParams(search).get('sala');
  return id && ROOM_ID.test(id) ? id : null;
}

export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'shown';

interface ShareNav {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
}

/**
 * Hands the link on: the phone's share sheet if it has one, else the clipboard, else the
 * caller shows the link. Must run from a tap (browsers open the share sheet only then).
 */
export async function shareInvite(url: string, nav: ShareNav): Promise<ShareResult> {
  if (nav.share) {
    try {
      await nav.share({ title: 'Duelo na Masmorra', text: 'Vem duelar comigo na masmorra!', url });
      return 'shared';
    } catch (error) {
      // The player closed the sheet: they saw it, so don't copy behind their back.
      if ((error as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  if (nav.clipboard) {
    try {
      await nav.clipboard.writeText(url);
      return 'copied';
    } catch { /* no permission, or no focus */ }
  }
  return 'shown';
}

/** The waiting screen's line after sharing; null keeps the current one (sheet closed). */
export function shareMessage(result: ShareResult, url: string): string | null {
  if (result === 'shared') return 'Convite enviado! Esperando seu amigo...';
  if (result === 'copied') return `Link copiado! Cole numa conversa com seu amigo:\n${url}`;
  if (result === 'shown') return `Envie este link para seu amigo:\n${url}`;
  return null;
}
