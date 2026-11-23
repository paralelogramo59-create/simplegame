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

## Publishing

Two parts: the game server, and the web client on Netlify.

### 1. Game server on Render (free)

`render.yaml` describes the service (free plan, Virginia region, Node from `.node-version`).

1. Sign in to https://render.com with GitHub and let Render read this repo.
2. **New > Blueprint**, pick this repo and the `main` branch, then **Deploy Blueprint**.
3. When the deploy is live, opening the service URL (`https://<name>.onrender.com`) shows
   `Colyseus <version>`. That URL is the server address for the client build below.

Free services sleep after 15 minutes without traffic; the first visitor then waits about a
minute while it wakes (the menu keeps retrying). Every push to `main` redeploys it.

### 1b. Game server on your own Ubuntu VM (alternative)

Oracle Cloud's Always Free VM in São Paulo is closer to Brazilian players, but in November
2026 its sign-up from Brazil only offered the Corporate (CNPJ) customer type.

1. In the Oracle Cloud console, create a compute instance in your home region: Ubuntu 24.04,
   shape VM.Standard.A1.Flex (1 OCPU, 6 GB) or VM.Standard.E2.1.Micro if Ampere is out of
   capacity. Let it generate an SSH key pair and save the private key.
2. In the instance's subnet security list, add ingress rules for TCP 80 and 443 from 0.0.0.0/0.
3. From this PC, in Git Bash at the repo root (the VM's public IP, and the same IP with
   dashes for the sslip.io name):

   ```bash
   bash deploy/ship.sh ~/Downloads/ssh-key.key ubuntu@129.151.1.2 129-151-1-2.sslip.io
   ```

   It copies the committed code to the VM (the repo can stay private) and runs
   `deploy/setup-server.sh` there: Node.js, Caddy, the server as a service, a TLS
   certificate for the name, and the VM firewall. Run it again to ship an update.

### 2. Web client (Netlify)

```bash
VITE_SERVER_URL=https://129-151-1-2.sslip.io npm run build -w client
npx netlify-cli deploy --prod --dir client/dist
```

Or connect the repo in Netlify (build settings come from `netlify.toml`) and set
`VITE_SERVER_URL` in the site's environment variables.
