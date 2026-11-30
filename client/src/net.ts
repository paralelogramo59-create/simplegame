import { Client } from '@colyseus/sdk';
import type { ListedRoom } from './lobby';

export const SERVER_PORT = 2567;

/**
 * The configured server URL; else, in development, the page's host on the game server
 * port; else the page's own origin (the game server serves the built page too).
 */
export function serverUrl(envUrl: string | undefined, page: { hostname: string; origin: string }, dev: boolean): string {
  if (envUrl) return envUrl;
  return dev ? `http://${page.hostname}:${SERVER_PORT}` : page.origin;
}

let client: Client | undefined;

/** One Colyseus client for the whole page. */
export function getClient(): Client {
  client ??= new Client(serverUrl(import.meta.env.VITE_SERVER_URL, location, import.meta.env.DEV));
  return client;
}

/**
 * Joins the lobby, filtered to duel rooms, and reports the whole list on every change.
 * Never throws: failing to join, or losing the lobby later, calls onOffline.
 * Returns a function that leaves the lobby.
 */
export async function watchLobby(
  onList: (rooms: ListedRoom[]) => void,
  onOffline: () => void,
): Promise<() => void> {
  try {
    const lobby = await getClient().joinOrCreate('lobby', { filter: { name: 'duel' } });
    // The lobby keeps no seat for a dropped client, so the SDK's own retries (about a
    // minute) would only delay the offline notice. The menu rejoins by itself instead.
    lobby.reconnection.enabled = false;
    let rooms: ListedRoom[] = [];
    lobby.onMessage('rooms', (list: ListedRoom[]) => {
      rooms = list;
      onList(rooms);
    });
    lobby.onMessage('+', ([roomId, room]: [string, ListedRoom]) => {
      rooms = [...rooms.filter((r) => r.roomId !== roomId), room];
      onList(rooms);
    });
    lobby.onMessage('-', (roomId: string) => {
      rooms = rooms.filter((r) => r.roomId !== roomId);
      onList(rooms);
    });
    let leaving = false;
    lobby.onLeave(() => { if (!leaving) onOffline(); });
    return () => {
      leaving = true;
      void lobby.leave();
    };
  } catch {
    onOffline();
    return () => {};
  }
}
