import { Router } from 'express';
import { z } from 'zod';
import { getAllTracks, createTrack } from '../services/trackService.js';
import { success, created, fail } from '../utils/response.js';

const router = Router();
const trackInput = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().min(1).max(200),
  youtubeId: z.string().regex(/^([\w-]{11})?$/),
  lines: z.array(z.string().trim().min(1).max(500)).min(1).max(300),
});

router.get('/', async (_req, res, next) => {
  try {
    success(res, await getAllTracks());
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  const parsed = trackInput.safeParse(req.body);
  if (!parsed.success) return fail(res, 'Enter a title, artist and 1–300 lyric lines. Each line can have up to 500 characters.');
  try {
    created(res, await createTrack(parsed.data));
  } catch (error) {
    next(error);
  }
});

export default router;
