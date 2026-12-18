// server/src/middleware/sanitize.js
import xss from 'xss';

// XSS filter options: strip ALL HTML tags for maximum safety
const xssOptions = {
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
};

// Fields that contain passwords, tokens, or binary data — must NOT be sanitized
const SKIP_FIELDS = new Set([
  'password',
  'newPassword',
  'credential',
  'refreshToken',
  'token',
  'accessToken',
  'imageUrl',
  'audioUrl',
  'audioData',
]);

function sanitizeValue(value) {
  if (typeof value === 'string') {
    return xss(value, xssOptions);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value !== null && typeof value === 'object') {
    return sanitizeObject(value);
  }
  return value;
}

function sanitizeObject(obj) {
  const cleaned = {};
  for (const [key, val] of Object.entries(obj)) {
    if (SKIP_FIELDS.has(key)) {
      cleaned[key] = val;
    } else {
      cleaned[key] = sanitizeValue(val);
    }
  }
  return cleaned;
}

/**
 * Global XSS sanitization middleware
 * Sanitizes all string values in req.body, req.query, req.params
 * Skips password fields and binary data to avoid mangling
 */
export function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  next();
}
