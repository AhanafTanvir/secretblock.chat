# SecretBlock

Anonymous 1-on-1 chat for Bashundhara R/A. *Your neighbor is online. Say hi.*

- `server/`: Express + Socket.io (matchmaking, moderation, presence). Chats are never stored or logged. Only signed-in users' friendships and avatars are saved, in Firestore.
- `client/`: Next.js App Router + Tailwind CSS.

## Run locally

Needs Node 22.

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

## Sign-in and friends (optional)

Guests can chat without an account. Signing in with Facebook or a phone number
adds friends. Without the Firebase keys the sign-in buttons are hidden on the
live site (in development they explain what is missing).

**What is stored in Firestore**

| Collection | Contents |
| --- | --- |
| `accounts/{firebase uid}` | `anonId`, the only link between a sign-in and the anonymous user |
| `users/{anonId}` | `avatar`, `createdAt` |
| `friendships/{hash}` | `userA_id`, `userB_id`, `createdAt` |

Firebase Auth itself keeps the phone number or Facebook name, email and photo of
each account; you can see them in the Firebase console. The app never reads
them, and they are never sent to neighbors or logged. Friends do not see each
other's `anonId` either, only an id for the friendship.

**How it behaves**

- Signing in during a chat keeps the chat open.
- A declined request cannot be repeated in the same chat.
- Private chats need both friends online. One invites from the Friends drawer
  and the other accepts; an unanswered invite ends after 45 seconds.
- Reporting someone also ends a friendship with them.

### Firebase setup

1. Create a project at https://console.firebase.google.com and add a **Web app**.
   Copy its four values into `client/.env.local`.
2. **Firestore Database > Create database**, in production mode. Publish the
   rules from `firestore.rules`, which let only the server in.
3. **Project settings > Service accounts > Generate new private key**. Turn the
   file into one line and put it in `server/.env` as `FIREBASE_SERVICE_ACCOUNT`:
   `node -p "fs.readFileSync('key.json').toString('base64')"`. Never commit the
   file; delete it once the key is saved.
4. **Authentication > Sign-in method**: enable **Phone**. Real SMS needs the
   Blaze (pay as you go) plan. Under **Settings > SMS region policy** allow only
   Bangladesh: new projects allow no region at all, and a short list limits SMS
   fraud. For testing, add a fictional number and code under Phone; `localhost`
   cannot send real codes.
5. Create an app at https://developers.facebook.com with Facebook Login. Put its
   App ID and secret into **Authentication > Sign-in method > Facebook**, and
   copy the redirect URI shown there into the Facebook app's *Valid OAuth
   Redirect URIs*. Until the app is published, only its own testers can sign in;
   publishing requires a privacy policy and data deletion instructions.
6. **Authentication > Settings > Authorized domains**: add `secretblock.chat` and
   `www.secretblock.chat`.

### Try it without a Firebase project

The Firebase emulators (Java 25 or newer) need no account and send no SMS; codes
are printed in their terminal.

1. `npx firebase-tools emulators:start --project demo-secretblock`
2. In `server/.env`: `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` and
   `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`
3. In `client/.env.local`: `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099`,
   `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-secretblock`, and any text for the other three

Never set the emulator variables on a live server: it would accept forged sign-ins.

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

- `FIREBASE_SERVICE_ACCOUNT`: the base64 key, to turn on sign-in (optional)

Do not set `PORT`; Render provides it.

### Client on Vercel

- Root Directory: `client` (framework preset: Next.js, default commands)
- `NEXT_PUBLIC_SOCKET_URL`: the Render URL, starting with `https://`. It is baked
  in at build time, so redeploy after changing it.
- The four `NEXT_PUBLIC_FIREBASE_*` values, to turn on sign-in (optional; also
  baked in at build time)

The queue, rooms and blocks live in one server process: a restart clears them,
and two instances would not see each other.
