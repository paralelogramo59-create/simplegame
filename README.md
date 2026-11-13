# simplegame

A 1v1 online roguelike for phones. Each player clears a floor alone, then the two fight with what they collected.
Today the floor is playable on its own; the duel comes next.

## A floor

- 9 rooms on a grid, generated from a seed (same seed, same floor).
- Doors lock until every enemy in the room is gone; walk into an open door to go through.
- Enemies: slimes chase, imps fly around, necromancers shoot, goblins wind up and dash; a demon boss fires rings of bullets.
- One item room and one boss item. Ten items change your stats (fire rate, speed, range, damage, health, triple shot, piercing shots and more), each capped.
- Cleared rooms sometimes drop a heart. Beating the boss opens a ladder to finish the floor.
- The minimap (top right) shows rooms you have seen: yellow is the item room, red the boss.

## Requirements

- Node.js 26 (developed on 26.13.0)
- A phone and a PC on the same Wi-Fi, to play on the phone

## Install

```bash
npm install
```

## Run

Start the game server and the client in two terminals:

```bash
npm run dev -w server   # game server on port 2567
npm run dev -w client   # web client on port 5173
```

Open the `Local` URL that Vite prints on the PC. On the phone, open the `Network` URL (for example `http://192.168.x.x:5173`) and hold the phone sideways.

If the phone cannot load the page, allow Node.js through Windows Firewall for private networks (ports 5173 and 2567).

`npm run dev -w client` listens on every network interface, including VPN adapters. Stop it when you are not testing.

## Controls

- Phone: left thumb moves, right thumb aims and fires while held.
- PC: WASD moves, arrow keys aim and fire.

## Tests

```bash
npm test            # all packages
npm run typecheck   # strict TypeScript in all packages
```

Server tests start a real in-process Colyseus server; nothing is mocked.

## Layout

| Folder | What it holds |
|---|---|
| `shared` | Game rules in plain TypeScript, used by client and server |
| `server` | Colyseus game server |
| `client` | Phaser 4 web client |
| `docs/superpowers` | Design and implementation plans |

## Art

[16x16 DungeonTileset II](https://0x72.itch.io/dungeontileset-ii) by 0x72, CC0 (see `client/public/assets/0x72/License.txt`). Bullets are drawn in code.
