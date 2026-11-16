/** A room as the lobby lists it. `locked` is sent by the server though the SDK type omits it. */
export interface ListedRoom {
  name: string;
  roomId: string;
  clients: number;
  maxClients: number;
  locked?: boolean;
  metadata?: { host?: string; mode?: string };
}

export const NICKNAMES = ['Elfa', 'Fada', 'Gato', 'Sapo', 'Panda', 'Coruja', 'Raposa', 'Lontra'];

/** Duel rooms someone can still join: fullest first (a waiting host), then by id for a stable order. */
export function openRooms<T extends ListedRoom>(list: T[]): T[] {
  return list
    .filter((r) => r.name === 'duel' && r.clients < r.maxClients && !r.locked)
    .sort((a, b) => b.clients - a.clients || (a.roomId < b.roomId ? -1 : a.roomId > b.roomId ? 1 : 0));
}

export function roomLabel(r: ListedRoom): string {
  const host = r.metadata?.host || 'Jogador';
  return `Sala de ${host} · ${r.metadata?.mode === 'bo3' ? 'Melhor de 3' : '1 rodada'}`;
}

/** e.g. "Elfa 42". `rand` returns floats in [0, 1). */
export function makeNickname(rand: () => number): string {
  const name = NICKNAMES[Math.floor(rand() * NICKNAMES.length)];
  return `${name} ${10 + Math.floor(rand() * 90)}`;
}
