// ═══════════════════════════════════════════════════════════════
// Zustand Game Store — Single source of truth for the app
// ═══════════════════════════════════════════════════════════════
import { create } from 'zustand';
import { ENGLISH_TRACKS } from '@/utils/englishTracks';
import { TRACKS } from '@/utils/constants';
import { romanizeLine, hasNonAscii } from '@/utils/romanize';
import { getSocket } from '@/services/socket';

const generateClientId = () => 'u_' + Math.random().toString(36).slice(2, 9);
const builtInTracks = [...ENGLISH_TRACKS, ...TRACKS];
const trackKey = id => `nitchat_lyrics_tracks:${id}`;
const hiddenKey = id => `nitchat_lyrics_hidden_tracks:${id}`;
const raceTrackKey = 'nitchat_lyrics_race_track';
const friendRoomKey = 'nitchat_lyrics_friend_room';

export function getRoomOpponents(players, localPlayerId) {
  return Object.entries(players || {})
    .filter(([id]) => id !== localPlayerId)
    .map(([id, player]) => ({ ...player, id, charIndex: player.progress ?? 0 }));
}

export function readFriendRoom(accountId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(friendRoomKey));
    return saved?.accountId === accountId && saved.token ? saved : null;
  } catch { return null; }
}

function clearFriendRoom() {
  try { sessionStorage.removeItem(friendRoomKey); } catch { /* Storage is optional. */ }
}

function saveRaceTrack({ accountId, romanizeEnabled, syncMode }, track) {
  try {
    sessionStorage.setItem(raceTrackKey, JSON.stringify({ accountId, track, romanizeEnabled, syncMode }));
  } catch { /* Playback still works without browser storage. */ }
}

function readRaceTrack(accountId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(raceTrackKey));
    if (saved?.accountId === accountId && saved.track?.id && Array.isArray(saved.track.lines)) return saved;
  } catch { /* Ignore unavailable or invalid session data. */ }
  return null;
}

function readList(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

const useGameStore = create((set, get) => ({
  // ── Identity ──────────────────────────────────────────────
  clientId: generateClientId(),
  accountId: null,
  handle: '',
  avatarIdx: 4,
  personalBest: Number(localStorage.getItem('nitchat_lyrics_pb') || 0),

  // ── Mode & Config ─────────────────────────────────────────
  mode: 'solo',           // 'solo' | 'friend'
  soundOn: true,
  romanizeEnabled: true,  // Banglish / Hinglish / Romaji phonetic typing
  syncMode: 'unsynced',   // 'unsynced' | 'synced'
  selectedTrackId: TRACKS[0]?.id || null,

  // ── Room / Multiplayer ────────────────────────────────────
  roomCode: null,
  roomPassword: null,
  roomSongLocked: false,
  roomRace: null,
  isHost: false,
  opponents: [],
  meRevealed: false,

  // ── View State ────────────────────────────────────────────
  currentView: 'lobby',   // 'lobby' | 'waiting' | 'arena' | 'result'
  customModalOpen: false,

  // ── Typing Engine ─────────────────────────────────────────
  raceActive: false,
  lines: [],
  syncedTimestamps: [],   // optional [seconds, ...] matching lines
  totalChars: 0,
  lineIdx: 0,
  charIdx: 0,
  globalTypedChars: 0,
  correctKeystrokes: 0,
  totalKeystrokes: 0,
  combo: 0,
  maxCombo: 0,
  score: 0,
  startTime: null,
  result: null,
  countdownNum: null,

  // ── Tracks Data ───────────────────────────────────────────
  tracks: [...readList(trackKey(null)), ...builtInTracks],
  savedIds: new Set(readList(trackKey(null)).map(track => track.id)),
  hiddenIds: new Set(readList(hiddenKey(null))),

  // ── Toast ─────────────────────────────────────────────────
  toastMessage: null,
  toastVisible: false,

  // ── Chat Messages ─────────────────────────────────────────
  chatMessages: [],

  // ═══════════════════════════════════════════════════════════
  // ACTIONS
  // ═══════════════════════════════════════════════════════════

  setMode: (mode) => set({ mode }),
  setHandle: (handle) => set({ handle }),
  setAvatar: (avatarIdx) => set({ avatarIdx }),
  setSelectedTrack: (id) => {
    const track = get().tracks.find((t) => t.id === id);
    const nonAscii = (track?.lines || []).some((l) => hasNonAscii(l));
    set({ selectedTrackId: id, romanizeEnabled: nonAscii });
  },
  toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
  setRomanizeEnabled: (val) => set({ romanizeEnabled: val }),
  setSyncMode: (syncMode) => set({ syncMode }),
  setView: (view) => set({ currentView: view }),
  setCustomModalOpen: (open) => set({ customModalOpen: open }),

  setAccount: (user) => {
    const accountId = user?.id ?? null;
    const storedAvatar = user?.avatarId;
    const avatarIdx = [12, 13, 14, 15].includes(storedAvatar) ? storedAvatar - 12 : 4;
    const profile = { accountId, handle: user?.username || 'Guest', avatarIdx };
    if (accountId === get().accountId) return set(profile);

    const previous = get();
    const firstSession = !previous.accountId && accountId;
    if (!firstSession) {
      getSocket().disconnect();
      get().resetToLobby();
    }
    const savedTracks = readList(trackKey(accountId));
    const savedIds = new Set(savedTracks.map(({ id }) => id));
    const hiddenIds = new Set(readList(hiddenKey(accountId)));
    const catalog = firstSession ? previous.tracks.filter(track => !previous.savedIds.has(track.id)) : builtInTracks;
    const tracks = [...savedTracks, ...catalog.filter(({ id }) => !savedIds.has(id) && !hiddenIds.has(id))];
    if (firstSession) {
      const room = readFriendRoom(previous.accountId);
      if (previous.roomCode && room) get().rememberFriendRoom(room.token, room.password, accountId);
      const playing = previous.lines.length > 0 || previous.roomCode;
      if (playing && !tracks.some(track => track.id === previous.selectedTrackId)) tracks.push(previous.getSelectedTrack());
      if (playing && readRaceTrack(previous.accountId)) {
        saveRaceTrack({ ...previous, accountId }, previous.getSelectedTrack());
      }
      const selectedTrackId = tracks.some(track => track.id === previous.selectedTrackId)
        ? previous.selectedTrackId : (savedTracks[0] || TRACKS[0]).id;
      return set({ ...profile, tracks, savedIds, hiddenIds, selectedTrackId });
    }
    const selected = savedTracks[0] || TRACKS[0];
    set({ ...profile, tracks, savedIds, hiddenIds, lines: [], mode: 'solo', selectedTrackId: selected.id,
      romanizeEnabled: selected.lines.some(hasNonAscii), syncMode: 'unsynced' });
  },

  saveTrack: (track) => {
    get().addTrack(track);
    const { accountId, savedIds, hiddenIds } = get();
    const key = trackKey(accountId);
    set({ savedIds: new Set([...savedIds, track.id]), hiddenIds: new Set([...hiddenIds].filter(id => id !== track.id)) });
    try {
      const previous = readList(key);
      localStorage.setItem(key, JSON.stringify([track, ...previous.filter(({ id }) => id !== track.id)].slice(0, 50)));
      localStorage.setItem(hiddenKey(accountId), JSON.stringify([...get().hiddenIds]));
      return true;
    } catch {
      get().showToast('Browser storage is unavailable. This track may not survive a reload.');
      return false;
    }
  },

  removeTrack: (id) => {
    const { accountId, savedIds, hiddenIds, tracks, selectedTrackId } = get();
    if (!savedIds.has(id)) return;
    const builtin = builtInTracks.find(track => track.id === id);
    const remaining = tracks.filter(track => track.id !== id);
    if (builtin) remaining.push(builtin);
    const hidden = new Set(hiddenIds);
    if (!builtin) hidden.add(id);
    try {
      localStorage.setItem(hiddenKey(accountId), JSON.stringify([...hidden]));
      localStorage.setItem(trackKey(accountId), JSON.stringify(readList(trackKey(accountId)).filter(track => track.id !== id)));
    } catch {
      get().showToast('Could not update saved tracks in this browser.');
      return;
    }
    set({ tracks: remaining, savedIds: new Set([...savedIds].filter(trackId => trackId !== id)), hiddenIds: hidden });
    if (selectedTrackId === id) get().setSelectedTrack((builtin || remaining[0])?.id);
  },

  showToast: (message) => {
    set({ toastMessage: message, toastVisible: true });
    setTimeout(() => set({ toastVisible: false }), 2600);
  },

  addChatMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearChat: () => set({ chatMessages: [] }),

  getSelectedTrack: () => {
    const { tracks, selectedTrackId } = get();
    return tracks.find((t) => t.id === selectedTrackId) || tracks[0];
  },

  // ── Race Setup ────────────────────────────────────────────
  prepareRace: ({ restore = false } = {}) => {
    const state = get();
    const saved = restore ? readRaceTrack(state.accountId) : null;
    const track = saved?.track || state.getSelectedTrack();
    if (!track) return;
    const romanizeEnabled = saved?.romanizeEnabled ?? state.romanizeEnabled;
    const syncMode = saved?.syncMode ?? state.syncMode;

    const rawLines = track.lines || [];
    const rawSynced = track.synced || [];
    const lines = [];
    const syncedTimestamps = [];

    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i];
      const text = romanizeEnabled && hasNonAscii(raw) ? romanizeLine(raw) : raw;
      if (text && text.trim()) {
        lines.push(text.trim());
        if (rawSynced[i] !== undefined) {
          syncedTimestamps.push(rawSynced[i].time);
        }
      }
    }

    const totalChars = lines.reduce((sum, l) => sum + l.length, 0);

    set({
      ...(saved && {
        tracks: [track, ...state.tracks.filter(({ id }) => id !== track.id)],
        selectedTrackId: track.id,
        romanizeEnabled,
        syncMode,
      }),
      lines,
      syncedTimestamps,
      totalChars,
      lineIdx: 0,
      charIdx: 0,
      globalTypedChars: 0,
      correctKeystrokes: 0,
      totalKeystrokes: 0,
      combo: 0,
      maxCombo: 0,
      score: 0,
      startTime: null,
      result: null,
      raceActive: false,
      countdownNum: null,
    });
    saveRaceTrack({ accountId: state.accountId, romanizeEnabled, syncMode }, track);
  },

  startRace: () => set({ raceActive: true, startTime: Date.now(), countdownNum: null }),

  endRace: (result) => set({ raceActive: false, result }),

  setCountdown: (num) => set({ countdownNum: num }),

  jumpToLine: (newLineIdx) => {
    const s = get();
    if (newLineIdx < 0 || newLineIdx >= s.lines.length || newLineIdx === s.lineIdx) return;
    const offset = s.lines.slice(0, newLineIdx).reduce((sum, l) => sum + l.length, 0);
    set({
      lineIdx: newLineIdx,
      charIdx: 0,
      globalTypedChars: offset,
    });
  },

  advanceChar: () => {
    const s = get();
    const currentLine = s.lines[s.lineIdx];
    if (!currentLine) return false;

    const newCharIdx = s.charIdx + 1;
    const newGlobal = s.globalTypedChars + 1;
    const newCombo = s.combo + 1;
    const newMaxCombo = Math.max(newCombo, s.maxCombo);
    const newScore = s.score + 10 + Math.min(20, Math.floor(newCombo / 5) * 2);

    if (newCharIdx >= currentLine.length) {
      const newLineIdx = s.lineIdx + 1;
      if (newLineIdx >= s.lines.length) {
        set({
          charIdx: newCharIdx,
          globalTypedChars: newGlobal,
          correctKeystrokes: s.correctKeystrokes + 1,
          combo: newCombo,
          maxCombo: newMaxCombo,
          score: newScore,
          raceActive: false,
        });
        return 'finished';
      }
      set({
        lineIdx: newLineIdx,
        charIdx: 0,
        globalTypedChars: newGlobal,
        correctKeystrokes: s.correctKeystrokes + 1,
        combo: newCombo,
        maxCombo: newMaxCombo,
        score: newScore,
      });
      return 'newline';
    }

    set({
      charIdx: newCharIdx,
      globalTypedChars: newGlobal,
      correctKeystrokes: s.correctKeystrokes + 1,
      combo: newCombo,
      maxCombo: newMaxCombo,
      score: newScore,
    });
    return 'char';
  },

  handleMistake: () => {
    set((s) => ({
      combo: 0,
    }));
  },

  incrementKeystrokes: () => {
    set((s) => ({ totalKeystrokes: s.totalKeystrokes + 1 }));
  },

  updatePersonalBest: (wpm) => {
    const s = get();
    if (wpm > s.personalBest) {
      localStorage.setItem('nitchat_lyrics_pb', String(wpm));
      set({ personalBest: wpm });
    }
  },

  setOpponents: (opponents) => set({ opponents }),

  updateOpponentProgress: (progress, playerId) => {
    set(state => state.opponents.some(player => player.id === playerId)
      ? { opponents: state.opponents.map(player => player.id === playerId ? { ...player, ...progress } : player) }
      : state);
  },

  setRoom: ({ code, password = null, isHost, songLocked = false, roomRace = null }) =>
    set({ roomCode: code, roomPassword: password, isHost, roomSongLocked: songLocked, roomRace }),
  setRoomSongLocked: (songLocked) => set({ roomSongLocked: songLocked }),
  rememberFriendRoom: (token, password, accountId = get().accountId) => {
    if (!token) return;
    try { sessionStorage.setItem(friendRoomKey, JSON.stringify({ token, password, accountId })); } catch { /* Storage is optional. */ }
  },
  clearRoom: () => {
    clearFriendRoom();
    set({ roomCode: null, roomPassword: null, roomSongLocked: false, roomRace: null, isHost: false, opponents: [] });
  },

  loadTracks: (tracks) => set((state) => {
    const existing = new Set(state.tracks.map(({ id }) => id));
    return { tracks: [...tracks.filter(({ id }) => !existing.has(id) && !state.hiddenIds.has(id)), ...state.tracks] };
  }),

  addTrack: (track) => {
    const nonAscii = (track?.lines || []).some((l) => hasNonAscii(l));
    set((s) => {
      const filtered = s.tracks.filter((t) => t.id !== track.id);
      return {
        tracks: [track, ...filtered],
        selectedTrackId: track.id,
        romanizeEnabled: nonAscii,
      };
    });
  },

  resetToLobby: () => {
    if (get().roomCode && getSocket().connected) getSocket().emit('room:leave');
    clearFriendRoom();
    try { sessionStorage.removeItem(raceTrackKey); } catch { /* Storage is optional. */ }
    set({
      currentView: 'lobby',
      raceActive: false,
      roomCode: null,
      roomPassword: null,
      roomSongLocked: false,
      roomRace: null,
      isHost: false,
      opponents: [],
      result: null,
      meRevealed: false,
      chatMessages: [],
      countdownNum: null,
    });
  },
}));

export default useGameStore;
