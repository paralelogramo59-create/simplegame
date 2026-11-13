import { Client, Callbacks } from '@colyseus/sdk';

export const SERVER_PORT = 2567;

/** The configured server URL, or the page's own host on the game server port. */
export function serverUrl(envUrl: string | undefined, hostname: string): string {
  return envUrl ? envUrl : `http://${hostname}:${SERVER_PORT}`;
}

/**
 * Joins (or creates) a "match" room and reports the player count on every change.
 * Never throws: any failure to join, and any later leave, calls onOffline.
 */
export async function connect(onCount: (n: number) => void, onOffline: () => void): Promise<void> {
  try {
    const client = new Client(serverUrl(import.meta.env.VITE_SERVER_URL, location.hostname));
    const room = await client.joinOrCreate('match');
    const callbacks = Callbacks.get(room);
    const report = () => onCount(room.state.players.size);
    callbacks.onAdd('players', report);
    callbacks.onRemove('players', report);
    room.onLeave(() => onOffline());
  } catch {
    onOffline();
  }
}
