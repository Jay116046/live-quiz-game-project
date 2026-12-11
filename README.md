# PulseQuiz Live — Real-Time 9 PM Quiz Game

A full-stack, mobile-first **Live Quiz Game** built with **React**, **Tailwind CSS**, **Node.js + Express**, **Socket.IO**, and **MongoDB**.

A host launches a live room and sends questions one by one; every player receives each question simultaneously on a synchronized **10-second** timer, fast correct answers earn more points (`500–1000` pts), late or duplicate answers are rejected by the server, and players who drop out on patchy networks automatically reconnect without losing their score or progress.

---

## Design Note: Scaling to 100,000 Players Answering Simultaneously

If 100,000 players join a 9 PM show on mobile networks and answer the same question within a 10-second window, a single Node process + synchronous MongoDB writes would saturate CPU, sockets, and connection pools. Here is how I would scale this architecture to handle **100,000 concurrent players**:

1. **Horizontally Scaled WebSocket Gateways + Pub/Sub Fan-Out**: Run a fleet of stateless Socket.IO/WebSocket gateway nodes behind an L4/L7 load balancer (with WebSocket sticky sessions or pure WebSocket upgrade). When the host sends a question, the game coordinator publishes a single `question:start` event to **Redis Pub/Sub** (or NATS), and every gateway pod fans it out concurrently over its local ~5k–10k open sockets—eliminating single-node fan-out bottlenecks and delivering the question at the same moment.
2. **In-Memory Hot Path & Atomic Redis Deduplication**: Never hit MongoDB synchronously on the answer-submission hot path. Keep active question metadata (`startedAt`, `expiresAt`, `correctIndex`) cached in memory on gateway/worker nodes and perform duplicate-answer checks atomically in a **Redis Cluster** (`SETNX ans:{gameId}:{qIdx}:{playerId} 1 EX 60`) before accepting a submission.
3. **Server-Authoritative Deadlines & Clock-Offset Sync**: Broadcast `serverNow` alongside `questionExpiresAt` so clients compute clock drift and show an accurate countdown regardless of device clock skew. Enforce the 10-second cutoff at the edge gateway using synchronized NTP server time (plus a small configurable network-transit grace window, e.g. 200 ms, while capping scored `elapsedMs` at `10,000 ms`), dropping late packets immediately before queuing.
4. **Write-Behind Micro-Batching to MongoDB**: Push accepted answer events onto a partitioned stream (**Kafka** or **Redis Streams** partitioned by `gameId`/`playerId`) and let background consumer workers flush them to MongoDB via unordered `bulkWrite` / `insertMany` micro-batches (backed by the unique compound index `{ gameId, questionIndex, playerId }`). This absorbs 100k-write spikes in 10 seconds without exhausting MongoDB connection pools.
5. **O(log N) Live Leaderboard with Redis Sorted Sets**: Maintain live room scores in a **Redis Sorted Set** (`ZINCRBY lb:{gameId} points playerId`, encoding tie-breaker response time in the fractional score). Fetching the Top 50 (`ZREVRANGE`) and any player's personal rank (`ZREVRANK`) takes microseconds at `N = 100,000`, instead of running a full MongoDB collection sort after every round.
6. **Patchy-Network Resilience & Thundering Herd Protection**: Issue each player a signed session token (`playerToken`/JWT) stored on the device, use jittered exponential backoff on reconnect (`randomizationFactor`) so 30,000 dropped mobile users don't hammer the gateway at the exact same millisecond, and serve question assets/images via a CDN ahead of `question:start` (or inline lightweight text payloads) so reconnects hydrate state cleanly from Redis/MongoDB in one `game:sync` round-trip.

---

## Implemented Features & Fairness Guarantees

- **Simultaneous Delivery & Clock Sync**: Server stamps `questionStartedAt`, `questionExpiresAt`, and `serverNow`. Clients compute `clockOffset = serverNow - Date.now()` so countdowns stay accurate across mismatched device clocks.
- **Strict 10-Second Server Cutoff**: Answers arriving after `questionExpiresAt` are rejected with `TIME_EXPIRED`.
- **Zero Double Answering**: Guarded both in-memory (`Set`) and at the database layer via a compound unique index on `(gameId, questionIndex, playerId)` in `Answer`.
- **Speed-Weighted Scoring (`500–1000` pts)**:
  - Wrong or missed answer: `0` pts.
  - Correct answer: $\text{round}(500 + 500 \times (1 - \text{elapsedMs} / \text{durationMs}))$.
  - Leaderboard ties are broken by lowest `totalResponseMs`.
- **Anti-Cheat Payload Stripping**: `correctIndex` is omitted from player payloads while `QUESTION_ACTIVE` and only released on `QUESTION_REVEAL`.
- **Seamless Reconnect Recovery**: Players store a per-room `playerToken` in `localStorage`. On network drop or page refresh, Socket.IO reconnects with jittered backoff and receives a `game:sync` snapshot restoring score, streak, rank, active question timer, and locked answer state.
- **Host Studio & Custom Quiz Builder**: Pre-seeded with two ready-to-play quizzes plus a modal UI to create and persist custom quizzes to MongoDB.

---

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Socket.IO Client, Lucide Icons
- **Backend**: Node.js, Express, Socket.IO, Mongoose (MongoDB)
- **Testing**: Node built-in test runner (`node --test`)

---

## Project Structure

```text
live-quiz-game-project/
├── package.json                 # Root helper scripts (dev, test, build)
├── scripts/dev.mjs              # Concurrent dev launcher for server + client
├── server/
│   ├── .env.example             # Environment template (PORT, MONGODB_URI, CLIENT_ORIGIN)
│   ├── src/
│   │   ├── app.js               # Express + Socket.IO application factory
│   │   ├── index.js             # Entrypoint with DB connect & graceful shutdown
│   │   ├── config/db.js         # Mongoose connection + optional dev fallback
│   │   ├── models/              # Quiz, GameSession, Player, Answer schemas & indexes
│   │   ├── routes/              # /api/health, /api/quizzes, /api/games
│   │   ├── services/
│   │   │   ├── scoring.js       # Pure speed scoring, window checks & tie-breaker sort
│   │   │   ├── store.js         # MongoDB persistence layer
│   │   │   ├── gameEngine.js    # Authoritative room state machine & 10s timers
│   │   │   └── seed.js          # Pre-loaded 9 PM live show quizzes
│   │   └── socket/handlers.js   # Host & Player real-time Socket.IO handlers
│   └── tests/                   # Unit & integration tests
└── client/
    ├── src/
    │   ├── context/SocketContext.jsx
    │   ├── hooks/useServerClock.js
    │   ├── components/          # ConnectionBadge, CountdownBar, OptionGrid, Leaderboard, QuizBuilderModal
    │   └── pages/               # HomePage, HostDashboard, PlayerArena
    └── vite.config.js           # Dev proxy for /api and /socket.io
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20` (tested on `v24.2.0`)
- **MongoDB** (local `mongod` on `127.0.0.1:27017` or a MongoDB Atlas URI)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment (Optional)
Copy `server/.env.example` to `server/.env` and update `MONGODB_URI` if using MongoDB Atlas or a custom port:
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/live_quiz_game
CLIENT_ORIGIN=http://localhost:5173
ALLOW_IN_MEMORY_FALLBACK=false
```
> **Note:** If you start the dev server without a local MongoDB daemon running and `ALLOW_IN_MEMORY_FALLBACK` is not set to `false`, the server logs a warning and activates an in-memory store fallback so you can still test the full real-time flow locally. Set `ALLOW_IN_MEMORY_FALLBACK=false` in production to enforce MongoDB connectivity.

### 3. Run Development Servers
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API & Socket.IO**: `http://localhost:5000`

### 4. Run Tests & Production Build
```bash
npm test        # Runs backend unit + integration tests
npm run build   # Builds production React bundle in client/dist
```

---

## How to Play / Demo Flow

1. Open `http://localhost:5173` in a desktop browser, pick a quiz under **Host a Show**, and click **Launch Live Room**.
2. Copy the **6-character Room Code** (or click **Copy Join Link**).
3. Open `http://localhost:5173` (or `/play/<ROOM_CODE>`) in one or more mobile viewports / incognito tabs, enter a nickname, and join.
4. On the Host Studio, click **Send Question 1**. All connected players receive the question simultaneously with a 10-second countdown.
5. Refresh or disconnect a player tab mid-question or between rounds—when it reconnects, the player's score, rank, and active question state are restored automatically.
