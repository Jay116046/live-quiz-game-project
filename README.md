# PulseQuiz Live — Real-Time Live Quiz Game

A full-stack, mobile-friendly **Live Quiz Show** built with **React**, **Tailwind CSS**, **Node.js + Express**, **Socket.IO**, and **MongoDB**.

A host starts a quiz and sends questions one by one. Every player gets each question at the exact same moment with a **10-second countdown**. Faster correct answers earn more points (`500–1000` pts), late or duplicate answers are blocked by the server, the leaderboard updates after every question, and players who drop out on patchy networks can rejoin without losing their score.

---

## 1. Design Note: How to Scale This for 100,000 Concurrent Players

If **100,000 players** join a 9 PM show and answer the same question within a 10-second window, a single Node process writing synchronously to MongoDB would bottleneck on sockets, CPU, and DB connection pools. Here are the 6 architectural pillars to scale this system to 100k simultaneous players:

1. **Horizontally Scaled WebSocket Gateways + Pub/Sub Fan-Out**
   Run multiple stateless WebSocket/Socket.IO gateway servers behind an L4/L7 load balancer (each holding ~5k–10k open sockets). When the host starts a question, the game coordinator publishes one `question:start` message to **Redis Pub/Sub** (or NATS), and all gateway nodes fan it out simultaneously to their connected players.
2. **In-Memory Hot Path & Atomic Redis Deduplication**
   Keep active question data (`startedAt`, `expiresAt`, `correctIndex`) cached in memory and enforce "one answer per player per question" atomically in a **Redis Cluster** (`SETNX ans:{gameId}:{qIdx}:{playerId} 1 EX 60`) instead of hitting MongoDB synchronously for every tap.
3. **Server-Authoritative Timing & Clock-Offset Sync**
   Include `serverNow` and `questionExpiresAt` in every question payload so clients adjust for device clock skew. Enforce the 10-second cutoff at the edge gateway using NTP-synced server time (with a small network grace window, e.g. 200 ms, while capping scored elapsed time at `10,000 ms`) and drop expired requests immediately.
4. **Write-Behind Batching to MongoDB**
   Push accepted answers into a partitioned stream (**Kafka** or **Redis Streams**) and have background workers flush them into MongoDB via unordered `insertMany` / `bulkWrite` micro-batches (backed by the unique index `{ gameId, questionIndex, playerId }`). This absorbs 100k-write bursts smoothly without exhausting database connections.
5. **Fast O(log N) Live Leaderboards via Redis Sorted Sets**
   Track live scores in a **Redis Sorted Set** (`ZINCRBY lb:{gameId} points playerId`, encoding response time in the fractional part for tie-breaking). Fetching the Top 50 (`ZREVRANGE`) or any player's rank (`ZREVRANK`) takes microseconds at 100k scale instead of sorting 100k MongoDB documents after every round.
6. **Patchy-Network Resilience & Thundering Herd Protection**
   Store a signed session token (`playerToken`) on the player's phone, reconnect with **jittered exponential backoff** so 30,000 dropped mobile users don't spike the servers at the exact same millisecond, and serve static media via a CDN so reconnects only need one lightweight `game:sync` state payload.

---

## 2. How the App Works (User Flows)

| Screen | URL | What You Can Do |
| :--- | :--- | :--- |
| **Home** | `/` | Join a live quiz with a Room Code + Nickname, or pick a quiz and launch a room as Host. |
| **Admin Dashboard** | `/admin` | Create, edit, clone, preview, delete, and seed quizzes in MongoDB; view live/past sessions and DB status. |
| **Host Studio** | `/host/:roomCode` | Share the 6-character Room Code / invite link, monitor connected players & live answer counts, send questions one by one, and view reveal charts + standings. |
| **Player Arena** | `/play/:roomCode` | Mobile-first answer cards (`A/B/C/D`), server-synced 10s timer, instant answer lock-in, live network status badge, and automatic score/state recovery after drops. |

### Fairness & Anti-Cheat Rules Built In
- **Simultaneous Start & Clock Sync**: Clients calculate `clockOffset = serverNow - Date.now()` so the 10-second bar matches the server clock.
- **No Late Answers**: Server rejects any submission arriving after `questionExpiresAt` (`TIME_EXPIRED`).
- **No Double Answers**: Guarded both in memory and by a MongoDB unique index on `(gameId, questionIndex, playerId)` (`ALREADY_ANSWERED`).
- **Hidden Answer Keys**: `correctIndex` is never sent to players while a question is active—only during `QUESTION_REVEAL`.
- **Speed-Based Scoring**: Correct answers earn `500` to `1000` points linearly based on response speed; ties on the leaderboard are broken by lowest total response time.

---

## 3. Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Socket.IO Client, Lucide Icons
- **Backend**: Node.js, Express, Socket.IO, Mongoose (MongoDB)
- **Testing**: Node built-in test runner (`node --test`)

---

## 4. Project Structure

```text
live-quiz-game-project/
├── package.json                 # Root scripts: install:all, dev, seed, test, build
├── scripts/dev.mjs              # Runs backend + frontend together cleanly
├── server/
│   ├── .env.example             # Environment variable template
│   ├── src/
│   │   ├── index.js             # Server entry point (DB connect, HTTP/Socket server)
│   │   ├── app.js               # Express app, CORS, Socket.IO setup
│   │   ├── config/db.js         # MongoDB connection (+ optional local fallback)
│   │   ├── models/              # Quiz, GameSession, Player, Answer schemas
│   │   ├── routes/              # /api/health, /api/quizzes, /api/games
│   │   ├── services/
│   │   │   ├── scoring.js       # Speed scoring, time-window checks, leaderboard sort
│   │   │   ├── store.js         # MongoDB persistence layer
│   │   │   ├── gameEngine.js    # Authoritative state machine & 10s timers
│   │   │   └── seed.js          # 4 ready-to-play dummy quizzes + demo show data
│   │   ├── socket/handlers.js   # Real-time Host & Player Socket.IO events
│   │   └── scripts/seedAtlas.js # CLI script to seed dummy data into MongoDB
│   └── tests/                   # Unit & integration tests
└── client/
    ├── vite.config.js           # Vite dev server + /api & /socket.io proxy
    └── src/
        ├── context/SocketContext.jsx
        ├── hooks/useServerClock.js
        ├── lib/api.js
        ├── components/          # CountdownBar, OptionGrid, Leaderboard, QuizBuilderModal, ConnectionBadge
        └── pages/               # HomePage, AdminDashboard, HostDashboard, PlayerArena
```

---

## 5. Step-by-Step Setup Guide

### Prerequisites
- **Node.js** `>= 20`
- **MongoDB** (a free **MongoDB Atlas** cluster or local MongoDB)

### Step 1: Install All Dependencies
From the project root (`live-quiz-game-project/`):
```bash
npm run install:all
```

### Step 2: Configure Environment Variables
Create a file named `server/.env` (copying from `server/.env.example`):
```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/live_quiz_game?retryWrites=true&w=majority
CLIENT_ORIGIN=http://localhost:5173
ALLOW_IN_MEMORY_FALLBACK=false

# Default Admin Account seeded into MongoDB (change before production)
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@pulsequiz.live
ADMIN_PASSWORD=Admin@123
ADMIN_JWT_SECRET=change-this-to-a-long-random-secret
```
> **Important for MongoDB Atlas:**
> - Replace `<username>`, `<password>`, and `<cluster-url>` with your real Atlas credentials.
> - Make sure your current IP address (or `0.0.0.0/0` for development) is allowed under **MongoDB Atlas → Network Access**.
> - Keep secrets only inside `server/.env` (gitignored), never in `server/.env.example`.

*(Optional: If you want to test locally without MongoDB running, set `ALLOW_IN_MEMORY_FALLBACK=true` in `server/.env`.)*

### Step 3: Seed Dummy Data into MongoDB
Run the seed script to populate **4 dummy quizzes** (20 questions total) plus a sample completed show (`DEMO9P` with 5 players):
```bash
npm run seed
```

### Step 4: Start the App
```bash
npm run dev
```
- **Frontend UI**: `http://localhost:5173`
- **Admin Dashboard**: `http://localhost:5173/admin`
- **Backend API Health**: `http://localhost:5000/api/health`

---

## 6. Quick Demo Walkthrough (2 Minutes)

1. Open `http://localhost:5173/admin` and sign in with the MongoDB Admin account (default: `admin@pulsequiz.live` or `admin` / `Admin@123`), inspect database stats, and create, edit, or seed quizzes.
2. Click **Host Live** on any quiz (or launch one from the Home page) to get a **6-character Room Code**.
3. Open `http://localhost:5173` in a second browser tab or mobile viewport, enter the Room Code + a Nickname, and join.
4. On the Host screen, click **Send Question 1**. Both screens start the synced 10-second timer.
5. Tap an answer on the Player screen, then try refreshing the player tab mid-question or between rounds—your score, rank, and state are restored automatically.

---

## 7. API & Socket.IO Reference

### REST Endpoints
- `GET /api/health` — Server status & database mode (`mongodb` or `in-memory-fallback`)
- `POST /api/admin/login` — Authenticate the MongoDB Admin user (`{ identifier, password }`)
- `GET /api/admin/overview` *(Admin)* — Full dashboard metrics, DB info, quizzes, and sessions with players
- `GET /api/quizzes` — List all quizzes
- `POST /api/quizzes` *(Admin)* — Create a new quiz
- `PUT /api/quizzes/:id` *(Admin)* — Update an existing quiz
- `DELETE /api/quizzes/:id` *(Admin)* — Delete a quiz
- `POST /api/quizzes/seed` *(Admin)* — Insert default dummy quizzes (idempotent)
- `GET /api/games` *(Admin)* — List recent live/finished sessions & summary stats
- `POST /api/games` *(Admin)* — Create a new live game room (`{ quizId }`)
- `GET /api/games/:roomCode` — Public room metadata
- `DELETE /api/games/:roomCode` *(Admin)* — Remove a session and its player/answer records

### Socket.IO Events
- **Client → Server**: `host:join`, `host:start_question`, `host:end_game`, `player:join`, `player:submit_answer`
- **Server → Client**: `lobby:update`, `host:lobby_update`, `question:start`, `host:answer_progress`, `question:reveal`, `game:finished`

---

## 8. Running Tests & Build

```bash
npm test    # Runs backend unit & API integration tests
npm run build   # Builds the production React + Tailwind bundle in client/dist
```

### Common Troubleshooting
- **Port `5000` already in use (`EADDRINUSE`) / `ws proxy socket error`**: Stop any old Node process using port `5000`, or set `PORT=5001` in `server/.env` and start Vite with `VITE_API_TARGET=http://127.0.0.1:5001`.
- **Atlas connection error on startup**: Verify `server/.env` exists, `<username>`/`<password>` have no `< >` brackets left, and your IP is whitelisted in MongoDB Atlas.
