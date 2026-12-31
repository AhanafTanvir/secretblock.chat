# SecretBlock

Anonymous 1-on-1 chat for Bashundhara R/A. *Your neighbor is online. Say hi.*

- `server/`: Express + Socket.io (matchmaking, moderation, presence). Everything is held in memory; chats are never stored or logged.
- `client/`: Next.js App Router + Tailwind CSS.

## Run locally

Needs Node 20.9 or newer.

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env.local
npm run dev
```

Open http://localhost:3000. To chat with yourself, open the second user in a
**private window or another browser**: tabs in one browser count as the same
person and are never matched together.

| Command | What it does |
| --- | --- |
| `npm run dev` | Both servers with live reload |
| `npm run build` / `npm start` | Production build / run both |
| `npm test` | Server tests |
| `npm run typecheck` | Type-check both packages |

## How matching works

1. Someone with a shared tag always wins, longest wait first.
2. After 3 seconds without one, a tagged user accepts anyone.
3. Users without tags accept anyone immediately.

A pair is allowed as soon as either person accepts anyone, so someone with no
tags can be matched with a tagged user before that user's 3 seconds are up.

## Location and distance

- Everyone must share their location before entering the queue. Browsers only
  allow this over **https or localhost**, so `http://192.168.x.x` cannot work.
- The server snaps each position to a grid of about 55 m on arrival, keeps it in
  memory only, and clears it when the user leaves or disconnects.
- Neighbors only receive text such as `~350m away`, measured once per match.
  Snapping and the single measurement stop someone with a faked location from
  pinpointing a neighbor, so keep both if you change this. They also mean the
  figure can be off by up to about 80 m, plus the device's own error.
- Browser location can be faked, so treat distance as a hint, not proof.

## Avatars

Optional pictures from `client/public/avatars`, sent as a key such as `boy_22`
and shown to the matched neighbor. Nothing in the app names or labels them. To
add one, put the image there and add its key to `AVATARS` in both `types.ts`
files and to `client/lib/avatars.ts`.

## Reactions

Each person can put one of 👍 ❤️ 😮 😂 😢 on any message: hover and click the smiley
on desktop, long-press on a phone, or double-tap for ❤️. The server checks and
relays reactions without storing them.

## Reports and blocks

- 3 different reporters block a browser session for 24 hours.
- 10 different reporters block an IP address (`IP_REPORT_THRESHOLD`, `0` turns
  it off). This is higher because campus Wi-Fi puts many students behind one IP.
- Two people are not rematched for 24 hours after one reports the other.

## Deploying

### Server on Render (Web Service)

| Setting | Value |
| --- | --- |
| Root Directory | leave blank (the lockfile is at the repo root) |
| Build Command | `npm ci --include=dev && npm run build -w server` |
| Start Command | `npm start -w server` |
| Health Check Path | `/health` |
| Instances | 1 |

Environment variables:

- `CLIENT_URL`: the site's origin, e.g. `https://secretblock.chat,https://www.secretblock.chat`
- `IP_REPORT_THRESHOLD=0`: turns IP blocking off. Without a correct
  `TRUST_PROXY_HOPS` every visitor appears to share the proxy's IP, so an IP
  block could lock everyone out. Session blocking still works.

Do not set `PORT`; Render provides it.

### Client on Vercel

- Root Directory: `client` (framework preset: Next.js, default commands)
- `NEXT_PUBLIC_SOCKET_URL`: the Render URL, starting with `https://`. It is baked
  in at build time, so redeploy after changing it.

The queue, rooms and blocks live in one server process: a restart clears them,
and two instances would not see each other.
