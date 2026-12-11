export const DEFAULT_QUIZZES = [
  {
    title: '9 PM Live Show: Tech, Science & Pop Culture',
    description:
      'Fast-paced 6-question evening show! Answer within 10 seconds — speed counts.',
    category: 'Live Show Mix',
    isDefault: true,
    questions: [
      {
        prompt:
          'Which protocol enables full-duplex, low-latency communication over a single TCP connection?',
        options: ['HTTP/1.0 Polling', 'WebSocket', 'FTP', 'SMTP'],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'What is the only planet in our solar system that rotates clockwise on its axis (retrograde)?',
        options: ['Mars', 'Saturn', 'Venus', 'Neptune'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'In MongoDB, which index guarantees a player cannot submit two answers for the same question?',
        options: [
          'Text index',
          'TTL index',
          'Compound unique index',
          'Geospatial index',
        ],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'Which animated film studio created "Spirited Away" and "My Neighbor Totoro"?',
        options: ['Pixar', 'Studio Ghibli', 'DreamWorks', 'Kyoto Animation'],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'Approximately how long does light from the Sun take to reach Earth?',
        options: ['8 seconds', '8 minutes', '8 hours', '8 days'],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'Which data structure gives O(log N) rank lookups for a 100,000-player live leaderboard?',
        options: [
          'Redis Sorted Set',
          'Singly Linked List',
          'Unindexed CSV File',
          'Circular Buffer',
        ],
        correctIndex: 0,
        durationSec: 10,
      },
    ],
  },
  {
    title: 'Rapid Fire: World & Logic Sprint',
    description:
      'Five quick-fire 10-second questions to test speed and accuracy.',
    category: 'Quick Sprint',
    isDefault: true,
    questions: [
      {
        prompt: 'Which country has the most natural lakes in the world?',
        options: ['Finland', 'Canada', 'Brazil', 'Norway'],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'What is the HTTP status code for "Too Many Requests" during rate limiting?',
        options: ['403', '409', '429', '503'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'If a fair 6-sided die is rolled once, what is the probability of rolling a prime number?',
        options: ['1/6', '1/3', '1/2', '2/3'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt: 'Which chemical element has the symbol "Au"?',
        options: ['Silver', 'Argon', 'Gold', 'Aluminum'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'Which city is known as the "City of Canals" and sits across more than 100 islands?',
        options: ['Bruges', 'Venice', 'Amsterdam', 'Bangkok'],
        correctIndex: 1,
        durationSec: 10,
      },
    ],
  },
  {
    title: 'Full-Stack Engineering Challenge',
    description:
      'Real-world JavaScript, React, Node.js, and distributed systems trivia.',
    category: 'Engineering',
    isDefault: true,
    questions: [
      {
        prompt:
          'In Node.js, which mechanism allows non-blocking I/O operations on a single main thread?',
        options: [
          'Event Loop & libuv',
          'Forked Browser Tabs',
          'Synchronous Mutex Locks',
          'Static Linking',
        ],
        correctIndex: 0,
        durationSec: 10,
      },
      {
        prompt:
          'Which React hook memoizes a callback reference between renders unless dependencies change?',
        options: ['useRef', 'useCallback', 'useId', 'useReducer'],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'What does HTTP status 101 represent during a WebSocket connection handshake?',
        options: [
          'Moved Permanently',
          'Switching Protocols',
          'Service Unavailable',
          'Gateway Timeout',
        ],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'Why do distributed reconnect clients add random jitter to exponential backoff?',
        options: [
          'To compress JSON payloads',
          'To avoid thundering herd spikes',
          'To disable TLS encryption',
          'To skip DNS resolution',
        ],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt:
          'Which MongoDB aggregation stage filters documents early in the pipeline to leverage indexes?',
        options: ['$unwind', '$project', '$match', '$lookup'],
        correctIndex: 2,
        durationSec: 10,
      },
    ],
  },
  {
    title: 'Movies, Music & Global Sports',
    description:
      'High-energy entertainment and sports showdown for Friday night.',
    category: 'Entertainment',
    isDefault: true,
    questions: [
      {
        prompt:
          'How many players from each team are on a standard soccer (football) field during play?',
        options: ['9', '10', '11', '12'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'Who composed the iconic film scores for "Inception", "Interstellar", and "Dune"?',
        options: [
          'John Williams',
          'Hans Zimmer',
          'Howard Shore',
          'Ludwig Goransson',
        ],
        correctIndex: 1,
        durationSec: 10,
      },
      {
        prompt: 'Which Grand Slam tennis tournament is played on grass courts?',
        options: ['US Open', 'French Open', 'Wimbledon', 'Australian Open'],
        correctIndex: 2,
        durationSec: 10,
      },
      {
        prompt:
          'Which 2019 South Korean thriller became the first non-English language film to win Best Picture at the Oscars?',
        options: ['Oldboy', 'Parasite', 'Minari', 'Decision to Leave'],
        correctIndex: 1,
        durationSec: 10,
      },
    ],
  },
];

export const DEFAULT_ADMIN = {
  username: process.env.ADMIN_USERNAME || 'admin',
  email: process.env.ADMIN_EMAIL || 'admin@pulsequiz.live',
  displayName: 'Quiz Show Admin',
  password: process.env.ADMIN_PASSWORD || 'Admin@123',
};

export const DEMO_SHOW_PLAYERS = [
  { nickname: 'AaravSpeed', score: 5420, correctCount: 6, streak: 6, totalResponseMs: 9200 },
  { nickname: 'MayaLogic', score: 4980, correctCount: 6, streak: 4, totalResponseMs: 14100 },
  { nickname: 'RohanLive', score: 4120, correctCount: 5, streak: 3, totalResponseMs: 15800 },
  { nickname: 'PriyaSpark', score: 3390, correctCount: 4, streak: 2, totalResponseMs: 12400 },
  { nickname: 'KabirNight', score: 2510, correctCount: 3, streak: 1, totalResponseMs: 11200 },
];
