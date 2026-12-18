// server/src/middleware/rateLimiter.js
import rateLimit from 'express-rate-limit';

// API rate limiter for local server endpoints
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/ping' || req.path === '/health',
  message: {
    error: 'Too many requests, please slow down.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});
