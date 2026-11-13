import { Room, type Client } from 'colyseus';
import { MatchState, PlayerState } from './MatchState.js';

export class MatchRoom extends Room {
  maxClients = 2;
  state = new MatchState();

  onJoin(client: Client) {
    this.state.players.set(client.sessionId, new PlayerState());
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
  }
}
