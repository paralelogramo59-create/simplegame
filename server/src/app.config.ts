import { defineServer, defineRoom, LobbyRoom } from 'colyseus';
import { DuelRoom } from './rooms/DuelRoom.js';

export const server = defineServer({
  rooms: {
    lobby: defineRoom(LobbyRoom),
    duel: defineRoom(DuelRoom).enableRealtimeListing(),
  },
});

export default server;
