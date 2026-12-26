# Gold Master

A small top-down gold-mining game for the browser. Mine gold, sell it at the bank, redeem gift codes, and spend your cash in the Games House (a 3D claw machine and slots). It runs fully in the browser, is single player, and saves progress offline in `localStorage`.

Built with TypeScript, Vite, React, Zustand, Three.js and Canvas 2D.

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or newer (with `npm`).

```bash
npm install          # once
npm run dev          # start the dev server
```

Then open the address it prints, usually http://localhost:5173/ (the game) and http://localhost:5173/generator.html (the code generator).

Other commands:

```bash
npm test             # run all tests
npm run typecheck    # check types
npm run sim:claw     # claw machine payout simulator
npm run sim:slots    # slots payout simulator (20,000,000 spins by default)
```

## Build and deploy

```bash
npm run build
```

This checks the types and writes the static site to `dist/`:

```
dist/
  index.html         the game
  generator.html     the code generator
  assets/            scripts and styles
```

Deploy the **contents of `dist/`** to the website:

1. Upload everything inside `dist/` (not the `dist` folder itself) to the web root of your site, or to any static host (Netlify, Cloudflare Pages, GitHub Pages, a normal web server).
2. The game is at `https://your-site/` and the generator is at `https://your-site/generator.html`.
3. Nothing on the site needs Node.js or a server. It is plain static files.

Set `VITE_CODE_SECRET` in `.env.local` (copy `.env.example`) **before** you build. The value is baked into the build. The game and the generator must use the same secret.

Keep the generator page private. Anyone who can open `/generator.html` can make free cash codes. Either do not upload `generator.html` (and the `generator-*.js` file it uses) or protect that URL on your server.

## How the code generator page works

The generator is a separate page (`generator.html`) that runs in your browser. It makes gift codes that players redeem inside the game.

- **Secret key:** the top box shows the secret the codes are signed with. It is loaded from the browser's storage, or from `VITE_CODE_SECRET` the first time. The game must use the same secret (the game also accepts the old default `goldminer-dev-secret`).
- **Make codes:** pick a preset amount or type one (whole dollars from $1 to $250,000), choose how many codes (1 to 100), and press **Generate**. Codes look like `GMN-XXXX-XXXX-XXXX`.
- **Copy and history:** click a code to copy it, or press **Copy all**. Recent codes are listed below and are saved in this browser only. **Download CSV** downloads the current list.
- **Check:** paste a code and press **Check** to see if it is valid for the current secret and which amount it carries.
- **One use only:** a code works one time. The game remembers every used code in its save, so a second try is rejected.

### Code format

12 Base32 characters (60 bits): amount (20 bits) | nonce (20 bits) | tag (20 bits). The tag is the first 20 bits of `HMAC-SHA256(secret, "GMN:<amount>:<nonce>")`. The amount field alone allows up to 1,048,575, but the game rejects codes above $250,000.

## Where things live

```
src/balance.ts            every tunable number (mine, bank, claw, slots, codes)
src/world/map.ts          the overworld map, regions, mine sites, path finding
src/world/engine.ts       movement, click-to-walk, auto-mining
src/state/                save data and the game store
src/codes/                code format and code signer
src/ui/                   HUD, Bank, Codes, Settings, Games House, Generator
src/games/claw/           3D claw machine
src/games/slots/          slots
tests/                    Vitest tests
PLAN.md                   the full design plan
```

## Save data

The game saves to `localStorage` under `goldmaster.save.v1`. Old saves under `goldminer.save.v1` are moved over automatically on load. To start over, use **Settings → Reset game**.
