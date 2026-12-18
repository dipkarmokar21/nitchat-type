import './config/env.js';
import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { Server } from 'socket.io';

import prisma from './config/db.js';
import { corsOptions, isTrustedOrigin } from './config/cors.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sanitizeInput } from './middleware/sanitize.js';

import lyricsTypingRoutes from './routes/index.js';
import registerRaceHandlers from './sockets/raceHandler.js';

const app = express();
app.set('trust proxy', 1);

const server = http.createServer({ maxHeaderSize: 16 * 1024 }, app);

const io = new Server(server, {
  cors: corsOptions,
  allowRequest: (req, done) => done(null, isTrustedOrigin(req.headers.origin)),
  pingTimeout: 20000,
  pingInterval: 25000,
});

registerRaceHandlers(io.of('/lyrics-typing'));

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors(corsOptions));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(sanitizeInput);
app.use('/api', apiLimiter);

app.get('/api/ping', (_req, res) => {
  res.status(200).send('pong');
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'nitchat-type',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.use('/api/lyrics-typing', lyricsTypingRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

app.use(errorHandler);

async function ensureSchema() {
  await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS lyrics_typing`);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS lyrics_typing.tracks (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      artist text NOT NULL,
      tag text NOT NULL,
      youtube_id text NOT NULL DEFAULT '',
      lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array'),
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS lyrics_typing.scores (
      id uuid PRIMARY KEY,
      player_name text NOT NULL,
      track_title text NOT NULL,
      wpm integer NOT NULL CHECK (wpm BETWEEN 0 AND 1000),
      accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
      score integer NOT NULL CHECK (score >= 0),
      max_combo integer NOT NULL CHECK (max_combo >= 0),
      mode text NOT NULL CHECK (mode IN ('solo', 'friend')),
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS tracks_created_idx ON lyrics_typing.tracks (created_at DESC, id)`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS scores_leaderboard_idx ON lyrics_typing.scores (wpm DESC, accuracy DESC, created_at, id)`);
}

const PORT = process.env.PORT || 5050;
try {
  await prisma.$connect();
  await ensureSchema();
} catch (error) {
  console.error('PostgreSQL connection or schema setup failed:', error.message);
  process.exit(1);
}

server.listen(PORT, () => {
  console.log(`NitChat Type API server running on port ${PORT}`);
  console.log(`Socket.IO /lyrics-typing namespace ready`);
});
