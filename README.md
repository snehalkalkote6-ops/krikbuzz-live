# Krikbuzz Live

A time-aware cricket companion powered by MatchPulse.

## The problem

Cricket fans who cannot watch every ball need a quick, accurate way to catch up on what they missed.

## Our idea (planned, not built yet)

All of the core MatchPulse and fan features below are planned for future steps and are not built yet:

- **Smart Catch-up**: 30-second, 2-minute, and 5-minute recaps generated from stored ball-by-ball data.
- **What Changed**: a quick summary of key shifts while you were away.
- **One-Over Insight Challenge**: skill-based predictions for upcoming overs.
- **Fan Insight Profile**: a personal profile tracking prediction accuracy over time.
- **Smart Match Alerts**: opt-in notifications for key match moments.

## Current status

Built so far:

- A responsive React frontend shell in `client/` with a clearly labelled demo preview of the MatchPulse Catch-up screen (placeholder text only, no real match data).
- An Express backend in `server/` with one working endpoint: `GET /api/health`.

Everything else is NOT built yet:

- Database, login, live match simulator, WebSockets, predictions, leaderboard, chat, and AI features.

## Tech stack

### Used now

- **Frontend**: React, Vite, React Router, Lucide React icons
- **Backend**: Node.js, Express

### Planned

- **Database**: PostgreSQL, Prisma
- **Real-time updates**: WebSocket with the `ws` package
- **AI**: Google Gemini API

## Project structure

```text
krikbuzz-live/
  client/                 - React frontend app
    public/               - Static public assets (favicon)
    src/
      assets/             - Local asset folder (currently empty)
      components/         - Shared UI components (Navbar, Footer, DemoBadge)
      features/
        matchpulse/       - MatchPulse demo preview and engagement loop UI
      pages/              - Route pages (HomePage, NotFoundPage)
  server/                 - Node.js + Express backend
    src/
      routes/             - Express route handlers (health check)
```

## Run locally (Windows PowerShell)

Requires **Node.js 24 LTS**.

### Backend

Runs on `http://localhost:4000`. Copying `.env.example` to `.env` is optional and only needed if you want to change the port.

```powershell
cd server
npm install
npm run dev
```

Optional environment copy (if you want a custom port):

```powershell
Copy-Item .env.example .env
```

### Frontend

Opens on `http://localhost:5173`.

```powershell
cd client
npm install
npm run dev
```

### Checks

Run backend tests (from `server/`):

```powershell
cd server
npm test
```

Run frontend linter and production build (from `client/`):

```powershell
cd client
npm run lint
npm run build
```

## Current API

| Method and path | Response |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}` |

## Security

Secrets live in `.env` files that are never committed to Git (ignored by `.gitignore`). Only `.env.example` template files are tracked.

## Fair play

Predictions are for fun and skill only. No betting, no money.
