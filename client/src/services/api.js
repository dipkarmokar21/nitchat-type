// ═══════════════════════════════════════════════════════════════
// API Service — talks to the Express backend
// ═══════════════════════════════════════════════════════════════

const API_BASE = '/api/lyrics-typing';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'omit',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    throw new Error('Lyrics Typing service is unavailable.');
  }
  if (!res.ok) throw new Error(data?.error || 'Request failed');
  return data.data;
}

export const api = {
  // ── YouTube & Free Lyrics ───────────────────────────
  searchYoutube: (q) => request(`/youtube/search?q=${encodeURIComponent(q)}`),
  fetchLyrics: ({ q = '', title = '', artist = '', fallbackQ = '', duration = 0 }) =>
    request(
      `/lyrics?q=${encodeURIComponent(q)}&title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&fallbackQ=${encodeURIComponent(fallbackQ)}&duration=${duration}`
    ),

  // ── Tracks ──────────────────────────────────────────
  getTracks: (signal) => request('/tracks', { signal }),
  createTrack: (body) => request('/tracks', { method: 'POST', body: JSON.stringify(body) }),

  // ── Scores ──────────────────────────────────────────
  saveScore: (body) => request('/scores', { method: 'POST', body: JSON.stringify(body) }),
  getLeaderboard: (signal) => request('/scores/leaderboard', { signal }),
};

export default api;
