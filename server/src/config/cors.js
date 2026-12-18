export function isTrustedOrigin(origin, env = process.env) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.origin !== origin) return false;

  const trusted = new Set([
    env.CLIENT_URL,
    ...(env.CORS_ALLOWED_ORIGINS || '').split(',').map((v) => v.trim()).filter(Boolean),
  ]);
  if (trusted.has(origin)) return true;

  return env.NODE_ENV !== 'production' && parsed.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
}

export const corsOptions = {
  origin(origin, callback) {
    if (isTrustedOrigin(origin)) return callback(null, true);
    const error = new Error('Origin is not allowed');
    error.statusCode = 403;
    callback(error);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 600,
};
