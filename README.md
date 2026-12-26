# ==========================================================
# Krikbuzz Live — Live Cricket Match Centre with AI
# ==========================================================

A full-stack, real-time cricket match centre featuring an always-live demo match (`demo`), live ball-by-ball commentary, over run predictions with automatic scoring and leaderboard updates, moderated real-time fan chat with rate limiting, and a strictly grounded **Ask the Match AI** assistant.

---

## Key Features

- **Always-Live Demo Match (`demo`)**: Automatic Python simulator generating realistic T20 deliveries (dots, 1–6 runs, wickets, wides, no-balls) every **2.5 seconds** (strictly under the 3s requirement) with monotonic `seq` numbers, legal vs illegal delivery tracking, CRR/RRR, innings transitions, and indefinite match cycling.
- **Dual Real-Time Transport & Reconnection Replay**:
  - **Native WebSocket** endpoint: `/ws?matchId=:id&since=:seq` (zero duplicates, zero lost balls, strict sequence ordering, non-blocking per-client replay queues).
  - **Flask-SocketIO** support for the React frontend with automatic `since=lastSeq` replay on reconnect.
- **Authentication & Server-Side RBAC**: Signup/Login with Werkzeug password hashing, JWT bearer tokens (`Flask-JWT-Extended`), default `fan` role enforced server-side, and `admin`-only simulator controls (`POST /api/matches/:id/simulate`).
- **Over Predictions & Live Leaderboard**:
  - Three buckets: `0-5`, `6-10`, `11+`.
  - One prediction per fan per over (unique DB constraint + HTTP `409`).
  - Automatic lock the moment an over begins.
  - Scoring on over completion: **10 pts** exact, **3 pts** adjacent bucket, **0 pts** otherwise.
- **Moderated Fan Chat**:
  - Real-time match-based chat with usernames and timestamps.
  - Sliding-window rate limit: **5 messages per 10 seconds** per user (HTTP `429`).
  - Separate AI moderation service with safe deterministic fallback rejecting abusive messages with **HTTP 422** (never saved or broadcast).
- **AI Commentary & Ask the Match**:
  - Non-blocking per-ball commentary (configurable LLM provider with grounded deterministic fallback).
  - `POST /api/matches/:id/ask` strictly grounded in persisted database stats — never hallucinates or invents figures.
- **Responsive Sports Dashboard**: Mobile-first React + Vite interface with dark navy, emerald green, and white theme.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite, React Router, Axios, Socket.IO Client, Lucide Icons, Custom Responsive CSS |
| Backend | Python 3.11+ (tested on 3.13.5), Flask, Flask-SocketIO, flask-sock, Flask-CORS, Flask-JWT-Extended, SQLAlchemy 2, PyMySQL |
| Database | MySQL 8.0 (MySQL Workbench compatible; SQLite fallback supported for isolated local testing) |
| AI | Configurable provider (`openai`, `gemini`, or `fallback`) — API keys read only on backend |

---

## Project Structure

```text
krikbuzz-live/
├── database/
│   └── schema.sql            # MySQL 8.0 Workbench-ready DDL with FKs & indexes
├── backend/
│   ├── app.py                # Flask + Socket.IO + native /ws entrypoint
│   ├── wsgi.py               # Production WSGI entrypoint (Gunicorn)
│   ├── Procfile              # Deployment process definition
│   ├── config.py             # Environment configuration & DB URL builder
│   ├── database.py           # SQLAlchemy engine & session manager
│   ├── models.py             # ORM tables (users, matches, balls, predictions, chat_messages, leaderboard)
│   ├── seed.py               # Idempotent DB init & demo seed script
│   ├── requirements.txt
│   ├── .env.example
│   ├── routes/
│   │   ├── auth.py
│   │   ├── matches.py
│   │   ├── predictions.py
│   │   ├── chat.py
│   │   └── ai.py
│   ├── services/
│   │   ├── ai_client.py      # Configurable OpenAI / Gemini HTTP client
│   │   ├── commentary.py     # Ball commentary + grounded fallback
│   │   ├── match_qa.py       # Strictly grounded Ask-the-Match QA engine
│   │   ├── match_state.py    # Single source of truth for scoreboards & stats
│   │   ├── moderation.py     # Separate AI + policy chat moderation
│   │   ├── scoring.py        # Prediction scoring & leaderboard updates
│   │   ├── simulator.py      # Continuous cricket ball simulator w/ process lock
│   │   └── websocket.py      # Native /ws + Flask-SocketIO broadcast & replay
│   └── tests/
│       └── test_api_and_realtime.py
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json
│   ├── .env.example
│   └── src/
│       ├── components/       # Navbar, BallChip
│       ├── context/          # AuthContext
│       ├── hooks/            # useLiveMatch (Socket.IO + replay)
│       ├── pages/            # LiveDashboard, Login, Signup, Predictions, Leaderboard, Chat, AskAI
│       ├── services/         # api.js (Axios)
│       ├── App.jsx
│       ├── main.jsx
│       └── index.css
├── .env.example
├── .gitignore
└── README.md
```

---

## Setup & Local Installation

### 1. MySQL Database Setup (MySQL Workbench compatible)
1. Start MySQL 8.0.
2. Open **MySQL Workbench** (or `mysql` CLI) and execute [`database/schema.sql`](database/schema.sql):
   ```sql
   SOURCE /path/to/krikbuzz-live/database/schema.sql;
   ```

### 2. Backend Setup
```bash
cd backend
python -m venv venv

# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```
Edit `backend/.env` and set your MySQL password, secrets, and optional AI key:
```env
DATABASE_URL=mysql+pymysql://root:YOUR_MYSQL_PASSWORD@127.0.0.1:3306/krikbuzz_live
AI_PROVIDER=fallback   # or openai | gemini
OPENAI_API_KEY=        # optional backend-only key
GEMINI_API_KEY=        # optional backend-only key
```

> **Note:** If neither `DATABASE_URL` nor `DB_PASSWORD` is configured, `config.py` safely falls back to a local SQLite file (`backend/krikbuzz_local.db`) for zero-friction local evaluation and automated tests.

Seed the database (also runs automatically on server startup):
```bash
python seed.py
```

Start the Flask backend (automatically starts the live `demo` match simulator):
```bash
python app.py
```
Backend runs at `http://localhost:5000`.

### 3. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Frontend runs at `http://localhost:5173`.

---

## Seeded Demo Credentials

Only accounts created by `backend/seed.py`:

| Role | Email | Password |
| --- | --- | --- |
| **Fan** | `fan@krikbuzz.live` | `FanPassword123!` |
| **Admin** | `admin@krikbuzz.live` | `AdminPassword123!` |

*(All new signups via `/signup` or `POST /api/auth/signup` are always assigned the `fan` role server-side.)*

---

## API Contract Reference

| Method | Endpoint | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{"status": "ok"}` |
| `POST` | `/api/auth/signup` | Public | `{name, email, password}` → creates `fan`, returns JWT + user |
| `POST` | `/api/auth/login` | Public | `{email, password}` → returns `{token, user}` |
| `GET` | `/api/auth/me` | JWT | Returns current authenticated user |
| `GET` | `/api/matches` | Public | Returns available matches including `demo` |
| `GET` | `/api/matches/:id` | Public | Full live scoreboard, stats, recent balls |
| `GET` | `/api/matches/:id/balls?since=:seq` | Public | Returns `{"balls": [...]}` with `seq > since` |
| `POST` | `/api/matches/:id/predictions` | JWT | `{innings, over, bucket}` (`0-5`, `6-10`, `11+`); `409` on duplicate |
| `GET` | `/api/matches/:id/predictions` | JWT | Current user's predictions & statuses |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent match chat messages |
| `POST` | `/api/matches/:id/chat` | JWT | `{text}`; rate limit `429` (5/10s), moderation reject `422` |
| `POST` | `/api/matches/:id/ask` | Public | `{question}` → `{"answer": "..."}` grounded strictly in DB |
| `POST` | `/api/matches/:id/simulate` | **Admin JWT** | Control simulator (`start`, `pause`, `step`, `reset`); `403` for fans |
| `WS` | `/ws?matchId=:id&since=:seq` | Public | Live ball stream + ordered replay before live frames |

### Testing APIs with Postman / cURL
```bash
# Health
curl http://localhost:5000/api/health

# Live match replay since seq 0
curl "http://localhost:5000/api/matches/demo/balls?since=0"

# Login as seeded fan
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"fan@krikbuzz.live","password":"FanPassword123!"}'

# Ask the Match AI
curl -X POST http://localhost:5000/api/matches/demo/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"What is the current score?"}'
```

### Testing Native WebSocket (`/ws`)
Using Python `websocket-client` or `websocat`:
```bash
websocat "ws://localhost:5000/ws?matchId=demo&since=0"
```
Every ball arrives as JSON with `"type": "ball"` and strictly increasing `"seq"`. Reconnecting with `since=<last_seq>` replays missed balls in ascending order before resuming live delivery.

---

## Automated Tests

```bash
cd backend
.\venv\Scripts\pytest.exe tests/test_api_and_realtime.py -v
```
Tests verify:
- `/api/health` contract
- Signup, login, password hashing, and server-side RBAC (`fan` gets `403` on `/simulate`)
- Matches listing & `/balls?since=` replay
- Prediction bucket validation, over locking, duplicate rejection (`409`), and scoring formula
- Legal vs illegal deliveries (wides/no-balls) and run rate accuracy
- Chat rate limit (`429` on 6th message in 10s) and moderation rejection (`422`, not stored)
- Ask the Match factual grounding and `"unavailable"` response for out-of-scope questions
- Concurrent native `/ws?matchId=demo&since=X` replay + live `< 1s` delivery latency with zero duplicates

---

## Deployment

### Frontend (Vercel)
1. Import the repository into Vercel and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` is pre-configured for SPA routing.
3. Add environment variables:
   - `VITE_API_BASE_URL=https://<your-backend-domain>`
   - `VITE_SOCKET_URL=https://<your-backend-domain>`

### Backend (Render / Railway / Fly.io)
1. Set **Root Directory** to `backend`.
2. Build command: `pip install -r requirements.txt`
3. Start command (single worker with threads prevents duplicate simulators and supports WebSockets):
   ```bash
   gunicorn --worker-class gthread --workers 1 --threads 100 --bind 0.0.0.0:$PORT --timeout 120 wsgi:app
   ```
4. Configure environment variables: `DATABASE_URL` (hosted MySQL 8.0), `SECRET_KEY`, `JWT_SECRET_KEY`, `CORS_ORIGINS`, `SIMULATOR_AUTO_START=true`, and optional `AI_PROVIDER` + API key.
