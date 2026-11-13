import { defineServer, defineRoom } from 'colyseus';
import { MatchRoom } from './rooms/MatchRoom.js';

export const server = defineServer({
  rooms: {
    match: defineRoom(MatchRoom),
  },
});

export default server;
