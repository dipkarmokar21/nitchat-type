import { Router } from 'express';
import { z } from 'zod';
import { saveScore, getLeaderboard } from '../services/scoreService.js';
import { success, created, fail } from '../utils/response.js';

const router = Router();
const scoreInput = z.object({
  id: z.string().uuid(),
  player_name: z.string().trim().min(1).max(40),
  track_title: z.string().trim().min(1).max(200),
  wpm: z.number().int().min(0).max(1000),
  accuracy: z.number().int().min(0).max(100),
  score: z.number().int().min(0).max(2147483647),
  max_combo: z.number().int().min(0).max(2147483647),
  mode: z.enum(['solo', 'friend']),
});

router.post('/', async (req, res, next) => {
  const parsed = scoreInput.safeParse(req.body);
  if (!parsed.success) return fail(res, 'Invalid race result.');
  try {
    created(res, await saveScore(parsed.data));
  } catch (error) {
    next(error);
  }
});

router.get('/leaderboard', async (_req, res, next) => {
  try {
    success(res, await getLeaderboard());
  } catch (error) {
    next(error);
  }
});

export default router;
