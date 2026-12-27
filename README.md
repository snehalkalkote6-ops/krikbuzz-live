# Krikbuzz Live

A time-aware cricket companion powered by MatchPulse.

- Live demo: [https://krikbuzz-live-imfq.onrender.com]
- Source: [https://github.com/snehalkalkote6-ops/krikbuzz-live.git]

Predictions are for fun and skill only. No betting, no money.

---

## The problem and our idea

Cricket matches move quickly, and fans who miss a stretch of play do not want to scroll through dozens of raw ball lines to figure out what happened.

Krikbuzz Live solves this with **MatchPulse**, a time-aware companion built on top of stored ball-by-ball records:

- **Time-window Catch-up (30-second, 2-minute, 5-minute):** Computed directly in plain JavaScript ([client/src/lib/summaries.js](client/src/lib/summaries.js)) from stored balls using the latest ball's timestamp. No AI is used here, so summaries cannot invent numbers.
- **What changed since your last visit:** Tracks your previous `seq` in `localStorage` and fetches missed deliveries (`GET /api/matches/:id/balls?since=...&limit=500`) to show a dismissible catch-up banner ([client/src/match/CatchUp.jsx](client/src/match/CatchUp.jsx)).
- **One-Over Insight Challenge:** Fans predict total runs in upcoming overs (`0-5`, `6-10`, or `11+`), earn points automatically when each over finishes, and compete on the match leaderboard.
- **Ask the match (with Voice bonus):** Fans ask natural-language questions backed by a deterministic fact pack, with an optional browser speech-to-text microphone button (`en-IN` via `SpeechRecognition` / `webkitSpeechRecognition`) and optional read-aloud (`speechSynthesis`) in [client/src/match/AskPanel.jsx](client/src/match/AskPanel.jsx).

---

## Feature checklist (M1-M7)

| Milestone | Feature | Status | Where it lives |
| --- | --- | --- | --- |
| M1 | Responsive React shell, routing, Express health check | Built | [client/src/App.jsx](client/src/App.jsx), [client/src/pages/HomePage.jsx](client/src/pages/HomePage.jsx), [server/src/routes/health.js](server/src/routes/health.js) |
| M2 | PostgreSQL + Prisma schema, signup/login JWT auth, FAN/ADMIN roles | Built | [server/prisma/schema.prisma](server/prisma/schema.prisma), [server/src/routes/auth.js](server/src/routes/auth.js), [server/src/middleware/auth.js](server/src/middleware/auth.js), [client/src/auth/AuthContext.jsx](client/src/auth/AuthContext.jsx) |
| M3 | Cricket scoring rules, demo match ball simulator, Scoreboard, Admin controls | Built | [server/src/engine/scoring.js](server/src/engine/scoring.js), [server/src/simulator/service.js](server/src/simulator/service.js), [client/src/match/Scoreboard.jsx](client/src/match/Scoreboard.jsx), [client/src/match/AdminPanel.jsx](client/src/match/AdminPanel.jsx) |
| M4 | Gap-free WebSocket hub (`/ws`), reconnect replay, live feed, screen-reader announcer, 50-client load test | Built | [server/src/realtime/hub.js](server/src/realtime/hub.js), [server/src/realtime/ballBus.js](server/src/realtime/ballBus.js), [server/scripts/load-test.js](server/scripts/load-test.js), [client/src/match/useMatchStream.js](client/src/match/useMatchStream.js), [client/src/match/BallFeed.jsx](client/src/match/BallFeed.jsx), [client/src/match/Announcer.jsx](client/src/match/Announcer.jsx) |
| M5 | MatchPulse 30s/2m/5m catch-up and "What changed since your last visit" | Built | [client/src/lib/summaries.js](client/src/lib/summaries.js), [client/src/match/CatchUp.jsx](client/src/match/CatchUp.jsx) |
| M6 | One-over predictions (`0-5`, `6-10`, `11+`), transactional locking, auto-scoring, leaderboard | Built | [server/src/engine/predictions.js](server/src/engine/predictions.js), [server/src/services/predictionService.js](server/src/services/predictionService.js), [server/src/realtime/predictionScorer.js](server/src/realtime/predictionScorer.js), [client/src/match/PredictionPanel.jsx](client/src/match/PredictionPanel.jsx), [client/src/match/Leaderboard.jsx](client/src/match/Leaderboard.jsx) |
| M7 | Template + async AI commentary, moderated fan chat, grounded Ask the match + voice | Built | [server/src/ai/](server/src/ai/), [server/src/commentary/](server/src/commentary/), [server/src/moderation/](server/src/moderation/), [server/src/ask/](server/src/ask/), [client/src/match/ChatPanel.jsx](client/src/match/ChatPanel.jsx), [client/src/match/AskPanel.jsx](client/src/match/AskPanel.jsx) |
| G1 | Multi-instance Redis pub/sub scaling | Not built | Single Node.js process only |
| G2 | AI-generated innings summary | Not built | -- |
| -- | Push notifications | Not built | -- |
| -- | Offline PWA support | Not built | -- |

---

## Architecture

```mermaid
flowchart LR
  ReactApp["React SPA (client)"] <-->|"HTTP /api/*"| Express["Express Server (server)"]
  ReactApp <-->|"WS /ws"| Hub["WebSocket Hub"]
  Express -->|"Reads & Writes"| Postgres[("PostgreSQL (Prisma)")]
  Simulator["Match Simulator"] -->|"TX + Increment seq"| Postgres
  Simulator -->|"ball / inningsComplete"| BallBus["ballBus EventEmitter"]
  BallBus --> Hub
  BallBus --> Scorer["Prediction Scorer"]
  BallBus --> CommWorker["Commentary Worker"]
  Scorer --> Postgres
  Scorer -->|"over_scored / leaderboard"| Hub
  CommWorker -->|"Validate & Upgrade"| Postgres
  CommWorker -->|"commentary event"| Hub
  CommWorker <-->|"Budgeted JSON calls"| Gemini["Google Gemini API"]
  Express <-->|"Chat moderation / Ask"| Gemini
```

**Single-service hosting:** In production (or whenever `client/dist/index.html` exists), [server/src/app.js](server/src/app.js) mounts all `/api/*` routes first, attaches the `/ws` WebSocket hub to the same HTTP server, serves static files from `client/dist` (with immutable caching for `/assets/*`), and uses an HTML fallback middleware for client-side React Router routes. Unknown `/api/*` routes still return JSON `404`.

---

## API contract

Authentication uses `Authorization: Bearer <token>`. Error responses return `{ "error": "..." }` (plus `details` for Zod validation errors and `retryAfterSeconds` on `429` responses).

| Method and path | Auth | Request shape | Response shape |
| --- | --- | --- | --- |
| `GET /api/health` | None | -- | `200 { status: "ok" }` |
| `POST /api/auth/signup` | None | `{ email, password, name }` | `201 { token, user }` (`409` duplicate email) |
| `POST /api/auth/login` | None | `{ email, password }` | `200 { token, user }` (`401` invalid, `429` brute-force guard) |
| `GET /api/auth/me` | Bearer JWT | -- | `200 { user }` |
| `GET /api/matches` | None | -- | `200 { matches: [...] }` |
| `GET /api/matches/:id` | None | -- | `200 { match }` (`404` missing) |
| `GET /api/matches/:id/balls` | None | Query `?since=<seq>&limit=<1..5000>` | `200 { balls: [...] }` |
| `POST /api/matches/:id/simulate` | Bearer JWT + `ADMIN` | `{ balls }` (`1..120`, default `1`) | `200 { generated, firstSeq, lastSeq }` |
| `GET /api/matches/:id/predictions/window` | None | -- | `200 { open: { innings, nextOver } \| null }` |
| `GET /api/matches/:id/predictions/me` | Bearer JWT | -- | `200 { predictions: [...] }` (latest 100) |
| `POST /api/matches/:id/predictions` | Bearer JWT | `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`) | `201 { prediction }` (`409` locked or duplicate) |
| `GET /api/matches/:id/leaderboard` | None | Query `?limit=<1..200>` (default `50`) | `200 { leaderboard: [...] }` |
| `GET /api/matches/:id/chat` | None | Query `?limit=<1..100>` (default `50`) | `200 { messages: [...] }` (oldest first) |
| `POST /api/matches/:id/chat` | Bearer JWT | `{ text }` (`1..280` chars) | `201 { message }` (`422` moderated, `429` rate limit) |
| `POST /api/matches/:id/ask` | Optional Bearer JWT | `{ question }` (`3..300` chars) | `200 { answer, grounded, source }` (`429` rate limit) |
| `WS /ws` | None | Query `?matchId=<id>&since=<seq>&events=all` | Streams `ball` events; with `events=all`, also `commentary`, `chat`, `leaderboard`, `over_scored` |

---

## Data model summary

Defined in [server/prisma/schema.prisma](server/prisma/schema.prisma) using 6 tables:

- **`User`:** `id`, unique `email`, `name`, `passwordHash`, `role` (`FAN` or `ADMIN`, default `FAN`).
- **`Match`:** `id`, `title`, `teamA`, `teamB`, `oversPerInnings` (default `20`), `status` (`SCHEDULED` / `LIVE` / `COMPLETED`), `isSimulated`, `lastSeq` (default `0`).
- **`Innings`:** `matchId`, `number`, `battingTeam`, `bowlingTeam`, `totalRuns`, `wickets`, `legalBalls`, `status`. Unique `(matchId, number)`.
- **`Ball`:** `matchId`, `seq`, `inningsNumber`, `over`, `ballInOver`, `isLegal`, `batter`, `bowler`, `runsBatter`, `extraType` (`NONE` / `WIDE` / `NO_BALL` / `BYE` / `LEG_BYE`), `extraRuns`, `isWicket`, `wicketType`, `dismissedBatter`, cumulative `inningsRuns` / `inningsWickets` / `inningsLegalBalls`, `commentary`, `commentarySource`. Unique `(matchId, seq)`, indexed `(matchId, inningsNumber, over)`.
- **`Prediction`:** `userId`, `matchId`, `inningsNumber`, `over`, `bucket`, `actualBucket`, `points`, `scoredAt`. Unique `(userId, matchId, inningsNumber, over)` (one prediction per user per over).
- **`ChatMessage`:** `matchId`, `userId`, `text`, `createdAt`, indexed `(matchId, createdAt)`.

---

## Cricket scoring rules and transactional sequencing

Implemented as pure functions in [server/src/engine/scoring.js](server/src/engine/scoring.js) and committed in [server/src/simulator/service.js](server/src/simulator/service.js):

- **Legal deliveries:** `NONE`, `BYE`, and `LEG_BYE` count as legal balls (`isLegal = true`). `WIDE` and `NO_BALL` do not (`isLegal = false`).
- **Delivery runs:** `totalRuns = runsBatter + extraRuns`. On `NO_BALL`, `extraRuns` must be `1` (plus `0..6` batter runs). On `WIDE`, `runsBatter` is `0` and `extraRuns` is `1..5`. On `BYE` and `LEG_BYE`, `runsBatter` is `0` and `extraRuns` is `1..4`.
- **Overs formatting:** Computed with integer arithmetic on legal balls: `Math.floor(legalBalls / 6) + "." + (legalBalls % 6)`.
- **Run rate:** `(runs * 6) / legalBalls` rounded to 2 decimal places (`0` when `legalBalls === 0`).
- **Innings completion:** Ends when `wickets >= 10` or `legalBalls >= oversPerInnings * 6`.
- **Strict `seq` ordering:** Ball generation runs through a single in-memory promise queue and a single `prisma.$transaction`: it increments `Match.lastSeq`, inserts the `Ball` row with that `seq`, and updates `Innings` totals. `ballBus.emit('ball', ...)` is called only after the transaction commits.

---

## Real-time and reconnect design

Implemented in [server/src/realtime/hub.js](server/src/realtime/hub.js) and [client/src/match/useMatchStream.js](client/src/match/useMatchStream.js):

1. **Subscribe first, replay second:** On WebSocket connection (`matchId` required, optional non-negative integer `since`), the server validates the match and adds the client to `clientsByMatch` before starting any database replay. If `since` is omitted, the server re-reads `Match.lastSeq` after registering so live balls arriving during setup are not missed.
2. **Paged database replay:** Replay reads `Ball` rows where `seq > lastSentSeq` in batches of 500 ordered by `seq` ascending, awaiting delivery acknowledgement (`sendWithAck`) at the end of each page.
3. **Deduplication and gap fill:** Every live `ballBus` delivery runs through a per-client sequential promise chain (`client.chain`). If `ball.seq <= lastSentSeq`, it is skipped as already sent. If `ball.seq > lastSentSeq + 1`, the hub queries PostgreSQL for the missing range `lastSentSeq < seq <= ball.seq` and sends them in order.
4. **Slow-client protection and heartbeat:** If `ws.bufferedAmount > 2 MB` or `client.pending > 1000`, the hub terminates the socket so the client can reconnect with its last received `seq`. A 30-second ping/pong heartbeat terminates unresponsive sockets.

---

## Predictions and leaderboard

Implemented in [server/src/engine/predictions.js](server/src/engine/predictions.js), [server/src/services/predictionService.js](server/src/services/predictionService.js), and [server/src/realtime/predictionScorer.js](server/src/realtime/predictionScorer.js):

- **Open and lock rule:** Predictions are open for the current innings from `nextOver = latestBall.over + 1` through `oversPerInnings` (or innings `1`, over `1` before any balls exist; or `latest.number + 1`, over `1` after an innings completes). `createPrediction` locks the `Match` row (`SELECT ... FOR UPDATE`) inside a transaction so storing the first delivery of an over immediately locks predictions for that over (`HTTP 409`).
- **Scoring:** Runs in an over are the sum of `runsBatter + extraRuns` across every delivery of that over (including extras). Buckets are `0-5`, `6-10`, and `11+`:
  - Exact bucket match: **10 points**
  - Adjacent bucket (`0-5` vs `6-10`, or `6-10` vs `11+`): **3 points**
  - Opposite ends (`0-5` vs `11+`): **0 points**
- **Automatic scoring:** `predictionScorer.js` scores predictions when legal ball `6` of an over commits, when `inningsComplete` fires, and catches up on startup via `scoreFinishedOvers`.
- **Leaderboard:** `GET /api/matches/:id/leaderboard` aggregates predictions per user and sorts by total points (desc), accuracy (`correct / scored`, desc), and name (asc).

---

## AI design and guardrails

1. **Template-first commentary:** Every simulated ball is written immediately with a deterministic line from [server/src/commentary/template.js](server/src/commentary/template.js) (`commentarySource: "template"`).
2. **Active-match AI upgrade:** [server/src/commentary/worker.js](server/src/commentary/worker.js) batches recent balls (`batchSize = 4`) only when `activity.isActive(matchId)` is true (at least one WebSocket client connected, or an API view/ask within the last 120 seconds).
3. **Budget and circuit breaker:** [server/src/ai/budget.js](server/src/ai/budget.js) enforces a per-minute limit (`AI_RPM_LIMIT`, default `8`) and daily limit (`AI_DAILY_LIMIT`, default `400`, resetting at midnight `America/Los_Angeles`). Commentary may use at most `floor(rpm * 0.6)` per minute and the first 70% of the daily quota, reserving 30% for moderation and Ask. [server/src/ai/gemini.js](server/src/ai/gemini.js) wraps calls in `Promise.race` timeouts (default 8s; 3.5s moderation; 6s Ask) and pauses all AI calls for 60 seconds after HTTP 429 / 5xx / network errors.
4. **Commentary validator:** [server/src/commentary/validate.js](server/src/commentary/validate.js) accepts an AI line only if it is a single line up to 140 characters, contains no digits outside the ball's real numbers/score, and contains none of the forbidden detail words (such as shot placements, weather, records, or crowd). Rejected lines keep their template text.
5. **Fact pack + number verification for Ask:** [server/src/ask/factPack.js](server/src/ask/factPack.js) computes all batter, bowler, score, boundary, extra, and chase numbers in code. [server/src/ask/service.js](server/src/ask/service.js) treats `<question>` as untrusted text, checks every number in an AI answer against `collectNumbers(pack)`, rejects any ungrounded number, and falls back to [server/src/ask/rules.js](server/src/ask/rules.js) or a refusal response.
6. **Local + AI chat moderation:** [server/src/moderation/local.js](server/src/moderation/local.js) runs normalisation (leet-speak, repeated letters, spaced-out obfuscations), profanity/slur lists, violent-threat rules, and person-directed insult rules first. Messages that pass locally go to Gemini moderation (`abusive === true` with `confidence >= 0.6` blocks); if Gemini is unavailable, chat fails open for messages that passed the local filter.
7. **UI transparency:** In [client/src/match/BallFeed.jsx](client/src/match/BallFeed.jsx), each ball is explicitly labelled `AI` (`commentarySource === "ai"`) or `Auto` (template). Ask answers are labelled `From match data`, `AI, checked against match data`, or `Not enough data`.

---

## Run locally (Windows PowerShell)

### Prerequisites

- **Node.js 24+** (`engines.node: ">=24"` in [server/package.json](server/package.json))
- **PostgreSQL** running locally (with an empty database such as `krikbuzz`)

### 1. Configure and start the backend (`server/`)

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` and set your local `DATABASE_URL` and a `JWT_SECRET` of at least 32 characters (plus optional `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `GEMINI_API_KEY`).

Run migrations, seed the demo match (`demo`), and start the backend on `http://localhost:4000`:

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

### 2. Start the frontend (`client/`)

In a second PowerShell terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/ws` to `http://localhost:4000`.

---

## Tests

### What currently runs

- **Backend tests (`server/`):** `104` tests across `18` suites (`npm test`) covering scoring, delivery generation, prediction rules/locking/scoring/leaderboard, WebSocket replay/fan-out (including a 50-client test), auth & login brute-force protection, static/SPA serving, AI budget, commentary templates/validator/worker, local moderation, Ask fact pack/rules/service/route, and chat route/rate limiter.
- **Frontend tests and checks (`client/`):** `12` unit tests across `3` suites (`npm test`) covering `summaries.js`, `ballStore.js`, and `matchHelpers.js`, plus `npm run lint` and `npm run build`.

Run all checks from PowerShell:

```powershell
cd server
npm test
```

```powershell
cd client
npm test
npm run lint
npm run build
```

### 50-client WebSocket load test

With the backend running locally (or against a deployed server):

```powershell
cd server
npm run load-test -- --url http://localhost:4000 --match demo --clients 50 --seconds 30 --reconnect 10
```

### What is NOT covered by automated tests

- **Real Gemini network calls:** `npm test` uses fake/stubbed AI objects so the test suite runs offline with zero external API calls.
- **Scale beyond 50 clients:** Both `hub.test.js` and `load-test.js` are tested at 50 concurrent clients, not hundreds or thousands.
- **WebSocket heartbeat & slow-client eviction:** The 30-second ping/pong timeout and the `> 2 MB` buffered / `> 1000` pending termination branches in [server/src/realtime/hub.js](server/src/realtime/hub.js) do not have dedicated unit tests.

---

## Deployment on Render

[render.yaml](render.yaml) defines a Render Blueprint with one Node web service (`krikbuzz-live`) and one Postgres database (`krikbuzz-db`), both on the `free` plan in `singapore`:

- **Build command:** `npm --prefix client ci --include=dev && npm --prefix client run build && npm --prefix server ci && npm --prefix server run db:generate`
- **Start command:** `npm --prefix server run start:prod` (runs `prisma migrate deploy && node --env-file-if-exists=.env src/server.js`)
- **Health check path:** `/api/health`

### Environment variable names

| Variable | Where configured | Purpose |
| --- | --- | --- |
| `NODE_VERSION` | `render.yaml` | Pin Node runtime (`24`) |
| `NODE_ENV` | `render.yaml` | Enable production CORS (`production`) |
| `DATABASE_URL` | `render.yaml` (`krikbuzz-db`) / `.env` | PostgreSQL connection string |
| `JWT_SECRET` | `render.yaml` (`generateValue: true`) / `.env` | HMAC key for JWT tokens (>= 32 chars) |
| `ADMIN_EMAIL` | Render dashboard (`sync: false`) / `.env` | Optional admin account email |
| `ADMIN_PASSWORD` | Render dashboard (`sync: false`) / `.env` | Optional admin account password |
| `ADMIN_NAME` | Render dashboard (`sync: false`) / `.env` | Optional admin display name |
| `GEMINI_API_KEY` | Render dashboard (`sync: false`) / `.env` | Optional Google Gemini API key |
| `GEMINI_MODEL` | `render.yaml` / `.env` | Gemini model name (`gemini-3.1-flash-lite`) |
| `AI_RPM_LIMIT` | `render.yaml` / `.env` | Shared AI requests-per-minute cap (`8`) |
| `AI_DAILY_LIMIT` | `render.yaml` / `.env` | Shared daily AI request cap (`400`) |
| `SIM_INTERVAL_MS` | `render.yaml` / `.env` | Demo simulator ball interval (`2500`) |
| `SIMULATOR_ENABLED` | `render.yaml` / `.env` | Auto-start demo match simulator (`true`) |
| `PORT` | Render runtime / `.env` | HTTP listening port (default `4000`) |
| `CLIENT_ORIGIN` | `.env` (non-production) | Comma-separated dev CORS origins |
| `CLIENT_DIST_DIR` | Optional env | Custom path to built frontend folder |

**Render free-tier notes:**
- The free web service spins down after 15 minutes of idle traffic, so an external uptime pinger hitting `/api/health` is used to keep it awake.
- The free Render PostgreSQL database expires after 30 days.

---

## Security notes

- **Passwords:** Hashed with `bcryptjs` (10 salt rounds). Login runs a dummy bcrypt check when an email does not exist so timing does not leak registered accounts.
- **Tokens & roles:** `HS256` JWTs expire after 7 days and store only `{ sub: userId }`. [server/src/middleware/auth.js](server/src/middleware/auth.js) reloads the user from PostgreSQL on every request, ignoring any client-supplied role. Public signup always sets `role: "FAN"`.
- **Input validation & headers:** Bodies are validated with `zod` under a `10kb` JSON limit. `x-powered-by` is disabled, and `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy` headers are set on every response.
- **Rate limits:**
  - Fan chat: `5` messages per `10` seconds per user (`POST /api/matches/:id/chat`).
  - Failed logins: `8` failed attempts per `15` minutes per `email|ip` (`POST /api/auth/login`).
  - Ask the match: `10` requests per `60` seconds per logged-in user, or `5` per `60` seconds per IP for anonymous callers (`POST /api/matches/:id/ask`).
- **Secrets management:** Real `.env` files are ignored by [.gitignore](.gitignore); only [server/.env.example](server/.env.example) is committed.

---

## Design notes for the walkthrough

### 1. How does a reconnecting fan get missed balls?

Every ball gets a gap-free `seq` stored in PostgreSQL inside the same database transaction that saves the ball and updates the innings totals. When a fan reconnects, the client opens `/ws?matchId=...&since=<lastSeq>`. The hub registers the client for live `ballBus` events **first**, then replays pages of 500 stored balls (`seq > since`) from PostgreSQL in order through a per-client sequential promise chain. Any live event whose `seq` was already replayed is skipped, and any unexpected jump triggers a targeted database fill for the missing range.

### 2. How do we stop the AI inventing stats?

Code computes a JSON fact pack directly from stored `Ball` rows ([server/src/ask/factPack.js](server/src/ask/factPack.js)), and Gemini is instructed to phrase answers using only that JSON while treating the user's question inside `<question>` tags as untrusted data. Before returning an AI answer, `isAnswerGrounded` checks that every integer or decimal in the answer exists in `collectNumbers(pack)`; if any number does not match, the AI reply is rejected and replaced by deterministic rules or a refusal. Commentary lines go through a similar digit and forbidden-word check ([server/src/commentary/validate.js](server/src/commentary/validate.js)) before replacing the template line.

### 3. What breaks first at 100,000 fans?

We tested up to 50 concurrent WebSocket clients, not 100,000. At 100,000 fans on this architecture, two things break first: (1) a single Node.js process holding all WebSocket connections and fanning out `ballBus` / chat / leaderboard broadcasts in memory hits CPU, memory, and socket-limit bottlenecks, and (2) a reconnect storm after a drop sends thousands of replay queries directly to one PostgreSQL database. To scale further, you would run multiple backend instances connected via Redis pub/sub, keep recent balls in an in-memory/Redis cache so reconnects avoid hitting Postgres, and add database connection pooling plus a read replica. Per-ball AI commentary is already shared (generated once per ball batch, not per fan), whereas per-fan `Ask` queries at that scale would require response caching for common questions and a higher paid Gemini quota.

---

## Known limitations and future work

- **Simulated match only:** The included match (`demo`) uses fictional teams (`Midnight XI`, `Teal Strikers`) and generated deliveries rather than a live cricket feed.
- **Single-process in-memory state:** Rate limiters, strike rotation, active-match tracking, and WebSocket fan-out live in process memory (no Redis).
- **UI component tests:** Backend APIs and frontend pure helper modules (`summaries.js`, `ballStore.js`, `matchHelpers.js`) have automated tests, while React UI components do not yet have automated rendering tests (verified via `npm run build` and `npm run lint`).
- **Voice input browser support:** Microphone dictation in Ask relies on `SpeechRecognition` / `webkitSpeechRecognition`, which is unavailable in some browsers (handled gracefully by hiding the button).

---

## Admin access

Admin credentials are provided with the submission, not stored in this repository.
