# My demo games

Short branded browser games for event stalls, store screens and social campaigns, live at
**https://mydemogames.duckdns.org**. The brands are made up.

| Game | Address | Folder |
|---|---|---|
| Zesto Catch: catch juice bottles, dodge bees, win a mystery prize code | `/zesto/` | `zesto/` |

The gallery page is `index.html` at the root.

## Run on this PC

Plain files, no build step. Serve the repo folder and open `http://localhost:5200/zesto/`:

```powershell
python -m http.server 5200 --bind 127.0.0.1
```

Tests: with that running, open `http://localhost:5200/zesto/test.html` (catch, wall bounce, miss, bee, overlap). It is kept off the live site.

## Put it live

```bash
deploy/deploy.sh SERVER_IP
```

The games run in a small container on the same server as Medina and use Medina's Caddy for HTTPS: the deploy
script copies `deploy/sites.caddy` to `/opt/hakim/caddy-sites`, which Medina's Caddyfile imports.

## Reskinning a game for a client

Each game keeps its brand in one place. For Zesto Catch that is `BRAND` in `zesto/assets.js`: labels, logo,
colours, music, prize scores and odds, stall-mode timers, the QR link, and `bucket` (what the player moves).
Bucket options to show clients: `/zesto/buckets.html` live, pictures in `zesto/options/`. Music: "Happy Clappy Loop" by
OwlishMedia (CC0, opengameart.org).
