import { fileURLToPath } from 'node:url';
import express from 'express';
import { defineServer, defineRoom, LobbyRoom } from 'colyseus';
import { DuelRoom } from './rooms/DuelRoom.js';

export const server = defineServer({
  rooms: {
    lobby: defineRoom(LobbyRoom),
    duel: defineRoom(DuelRoom).enableRealtimeListing(),
  },
  // The game page, once built (Render builds it on deploy): the server's address is the game.
  express: (app) => {
    app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));
  },
});

export default server;
