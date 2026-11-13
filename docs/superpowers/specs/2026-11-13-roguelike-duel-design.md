# Roguelike Duel: Design

Date: 2026-11-13. Status: approved by the owner in conversation.

## Intent

A 1v1 online game for phones. Each player clears a roguelike floor alone and
gets stronger by the choices they make there. The two players then fight each
other with the builds they collected. The floor is where skill and decisions
turn into power; the duel is where that power is tested.

Players are in Brazil. All game text is Brazilian Portuguese.

## Goals

- Playable in a mobile browser by opening a link. No install.
- A public lobby: anyone can create a room, anyone can join an open one.
- A floor with rooms, enemies, items and a boss, in the style of top-down
  room-based roguelikes.
- A real-time duel that feels fair on a Brazilian mobile connection.
- Cute pixel art.
- Free to run.

## Non-goals (version 1)

- Accounts, ranking, persistent progress, any database.
- More than two players in a match.
- Native app builds.
- Desktop-first controls (keyboard works for testing only).

## Anti-goals

- Copying a specific existing game. Mechanics come from the genre; every
  name, item, enemy, room and sprite is original or from a CC0 pack.
- A duel decided before it starts. Item power is capped per stat so a strong
  floor run gives an edge, not a guaranteed win.
- A match that can be held hostage by one player.

## Match flow

1. **Lobby.** A public list of open rooms. A player creates a room or taps
   one to join. A room leaves the list when it has two players.
2. **Mode.** The host picks the mode when creating the room. The list shows it.
   - *Single*: one floor, then one duel.
   - *Best of three*: floor then duel, repeated until one player has won two
     duels. Each round uses a new floor and a fresh build (design call: this
     stops the first duel's winner from snowballing).
3. **Floor.** Both players get the same seed, so the same layout and the same
   item pool. Each plays alone on their own phone.
4. **Wait.** The duel starts only when both players have finished the floor.
   The player who is waiting sees the other's progress (rooms cleared, boss
   reached).
5. **Duel.** Real-time fight in an arena using the collected builds.
6. **Forfeit.** A player who sends no input for 60 seconds, or who disconnects
   and does not return within the reconnection window, loses the match.

Dying on the floor ends that player's floor run; they enter the duel with
reduced health (design call).

## Controls

Landscape only. Left thumb: movement stick. Right thumb: aim stick, which
fires while held. In portrait the game pauses and asks the player to rotate
the phone.

## Items

Items are data records, not code: a trigger, an operation, a target stat and a
value. Stats are computed in a fixed order (base, then items in pickup order,
then caps). Every stat has a cap.

## Architecture

| Part | Choice |
|---|---|
| Client | Phaser 4, Vite, TypeScript. Hosted on Netlify. |
| Server | Colyseus 0.18 on Node. Hosted on the owner's Oracle Cloud VM, São Paulo region. |
| Secure connection | Free subdomain plus Caddy on the VM (a page on HTTPS can only open a secure WebSocket). |
| Repo | `simplegame`, npm workspaces: `client`, `server`, `shared`. |
| Database | None. Rooms and matches live in server memory. |

**Game rules live in `shared` as plain TypeScript.** The server cannot run
Phaser, and the client must predict the same movement the server computes, so
the simulation is engine-free and fixed-step. Phaser draws and reads input.

**The floor runs on the phone.** The server does not simulate it. This keeps
the server to one small simulation per match. When a player finishes, the
client sends the list of item IDs it picked up. The server rejects any item
that is not in the seeded pool and computes the stats itself, so a client
cannot send arbitrary stats.

**The duel runs on the server.** The phone predicts its own character and
smooths the opponent. Projectiles are slow and visible, which hides lag better
than instant hits.

## Approaches considered

1. **Floor on the phone, duel on the server (chosen).** Light on the server,
   free to host, cheating limited by the item-list check. A determined cheater
   can still fake a floor clear; acceptable for version 1.
2. **Everything on the server.** Three simulations per match and server-side
   enemies. Stronger against cheating, but several times the server load and
   the work.
3. **No game server, sync through a realtime database.** No referee, more lag,
   and free write quotas run out within minutes of play.

## Hosting notes

- Oracle Always Free VM, home region São Paulo. Two firewalls must be opened:
  the console's network rules and the VM's own firewall.
- Unverified: Oracle may reclaim Always Free VMs that stay idle for 7 days.
  Check Oracle's documentation before launch.
- Unverified: free ARM capacity may be unavailable; the small x86 shape is the
  fallback.

## Art

Base pack: Kenney Tiny Dungeon (CC0, 16x16). Only CC0 packs or original
sprites are used. Gaps are expected and will need custom sprites later.

## Build order

1. Skeleton: three packages, client and server talking, opened on a phone.
2. One room that feels good: move, shoot, one enemy type, touch sticks.
   **Checkpoint: the owner plays it on a phone before work continues.**
3. A floor: generation, locked doors, 3-4 enemy types, boss, about 10 items.
4. Lobby and duel: public room list, arena, prediction, reconnect, forfeit.
5. Full loop: both modes, build check, results, rematch.
6. Deploy: Oracle VM, subdomain, Caddy, Netlify.
7. Polish: game feel, sound, balance, more items.

Each step gets its own implementation plan, written after the step before it
is done. Steps 1 and 2 share the first plan.

## Left to the builder

- Exact enemy behaviours, item list and stat caps (tuned by play).
- Floor size and room templates.
- Arena layout for the duel.
- Reconnection window length.
