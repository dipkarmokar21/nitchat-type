import { Router } from 'express';
import prisma from '../config/db.js';
import { success, fail } from '../utils/response.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1 FROM lyrics_typing.tracks WHERE false
                           UNION ALL SELECT 1 FROM lyrics_typing.scores WHERE false`;
    success(res, { status: 'ok' });
  } catch {
    fail(res, 'Lyrics Typing storage is unavailable.', 503);
  }
});

export default router;
