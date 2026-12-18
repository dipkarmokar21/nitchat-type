import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { createRoom, getRoom, joinRoom, leaveRoom, updatePlayerProgress } from '../services/roomService.js';

const trackInput = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  artist: z.string().min(1).max(200),
  tag: z.string().max(50).optional(),
  youtubeId: z.string().regex(/^([\w-]{11})?$/).optional(),
  lines: z.array(z.string().min(1).max(500)).min(1).max(300),
  synced: z.array(z.object({ time: z.number().finite().nonnegative() })).max(300).optional(),
});
const playerInput = z.object({
  name: z.string().trim().max(40).transform((name) => name || 'Anonymous'),
  avatarIdx: z.number().int().min(0).max(4),
});
const settingsInput = z.object({
  track: trackInput,
  songLocked: z.boolean(),
  syncMode: z.enum(['synced', 'unsynced']),
  romanizeEnabled: z.boolean(),
});

function raceSettings(room) {
  const { track, songLocked, syncMode, romanizeEnabled } = room;
  return { track, songLocked, syncMode, romanizeEnabled };
}

function roomState(room, sockets) {
  const players = Object.fromEntries([...room.players].map(([id, player]) => [id, { ...player, connected: sockets.has(id) }]));
  return { code: room.code, hostId: room.hostId, state: room.state, maxPlayers: room.maxPlayers, players, ...raceSettings(room) };
}

export default function registerRaceHandlers(io) {
  const memberships = new Map();

  io.on('connection', (socket) => {
    let currentRoom = null;
    let resumeToken = null;

    function removePlayer(code, playerId) {
      if (!getRoom(code)?.players.has(playerId)) return;
      leaveRoom(code, playerId);
      io.to(code).emit('room:player-left', { playerId, hostId: getRoom(code)?.hostId });
    }

    function leaveCurrentRoom() {
      if (!currentRoom) return;
      const code = currentRoom;
      currentRoom = null;
      if (resumeToken && memberships.get(resumeToken)?.playerId === socket.id) memberships.delete(resumeToken);
      resumeToken = null;
      socket.leave(code);
      removePlayer(code, socket.id);
    }

    function enter(room) {
      currentRoom = room.code;
      socket.join(room.code);
      if (room.password && !resumeToken) {
        resumeToken = randomUUID();
        memberships.set(resumeToken, { code: room.code, playerId: socket.id });
      }
    }

    function useRoom(input, hostOnly = false) {
      if (!currentRoom || input?.code !== currentRoom) return null;
      const room = getRoom(currentRoom);
      if (!room?.players.has(socket.id) || (hostOnly && room.hostId !== socket.id)) return null;
      return room;
    }

    socket.on('room:create', (input, callback) => {
      if (typeof callback !== 'function') return;
      const parsed = settingsInput.extend({ playerData: playerInput }).safeParse(input);
      if (!parsed.success) return callback({ error: 'Invalid room settings.' });
      const { playerData, track, songLocked, syncMode, romanizeEnabled } = parsed.data;
      leaveCurrentRoom();
      const room = createRoom(socket.id, playerData, track, songLocked, syncMode, romanizeEnabled);
      enter(room);
      callback({ code: room.code, password: room.password, resumeToken, ...raceSettings(room), room: roomState(room, io.sockets) });
    });

    socket.on('room:join', (input, callback) => {
      if (typeof callback !== 'function') return;
      const parsed = z.object({
        code: z.string().trim().toUpperCase().regex(/^NIT-[A-Z2-9]{4}$/),
        password: z.string().regex(/^\d{4}$/),
        playerData: playerInput,
      }).safeParse(input);
      if (!parsed.success) return callback({ error: 'Invalid room ID or password.' });
      const { code, password, playerData } = parsed.data;
      const result = joinRoom(code, password, socket.id, playerData);
      if (result.error) return callback({ error: result.error });
      if (currentRoom !== code) leaveCurrentRoom();
      const { room } = result;
      enter(room);
      socket.to(code).emit('room:player-joined', { playerId: socket.id, playerData });
      callback({ room: roomState(room, io.sockets), resumeToken });
    });

    socket.on('room:resume', (input, callback) => {
      if (typeof callback !== 'function') return;
      const membership = memberships.get(input?.token);
      const room = membership && getRoom(membership.code);
      const player = room?.players.get(membership.playerId);
      if (!player) return callback({ error: 'Room expired' });
      const oldId = membership.playerId;
      if (oldId !== socket.id) {
        leaveCurrentRoom();
        io.sockets.get(oldId)?.leave(room.code);
        room.players.delete(oldId);
        room.players.set(socket.id, player);
        if (room.hostId === oldId) room.hostId = socket.id;
        socket.to(room.code).emit('room:player-reconnected', { oldId, playerId: socket.id });
      }
      clearTimeout(membership.timer);
      membership.playerId = socket.id;
      resumeToken = input.token;
      enter(room);
      callback({ room: roomState(room, io.sockets) });
    });

    socket.on('room:set-lock', (input) => {
      const room = useRoom(input, true);
      if (room?.state !== 'waiting' || typeof input.songLocked !== 'boolean') return;
      room.songLocked = input.songLocked;
      socket.to(room.code).emit('room:lock-updated', { songLocked: room.songLocked });
    });

    socket.on('room:set-settings', (input) => {
      const room = useRoom(input, true);
      if (room?.state !== 'waiting') return;
      if (input.syncMode === 'synced' || input.syncMode === 'unsynced') room.syncMode = input.syncMode;
      if (typeof input.romanizeEnabled === 'boolean') room.romanizeEnabled = input.romanizeEnabled;
      socket.to(room.code).emit('room:settings-updated', { syncMode: room.syncMode, romanizeEnabled: room.romanizeEnabled });
    });

    socket.on('race:start', (input, callback) => {
      const reply = typeof callback === 'function' ? callback : () => {};
      const room = useRoom(input, true);
      const parsed = settingsInput.safeParse(input);
      if (room?.state !== 'waiting' || !parsed.success) return reply({ error: 'Could not start this race.' });
      if (room.players.size < 2 || [...room.players.keys()].some(id => !io.sockets.has(id))) {
        return reply({ error: 'Waiting for players to connect.' });
      }
      for (const player of room.players.values()) {
        player.progress = 0;
        player.wpm = 0;
        player.finished = false;
        player.accuracy = 100;
        player.score = 0;
        player.combo = 0;
        player.bestCombo = 0;
        player.elapsed = 0;
      }
      Object.assign(room, parsed.data, { state: 'racing' });
      io.to(room.code).emit('race:go', roomState(room, io.sockets));
      reply({ ok: true });
    });

    socket.on('room:rematch', (input) => {
      const room = useRoom(input, true);
      if (!room || room.state === 'waiting') return;
      room.state = 'waiting';
      for (const player of room.players.values()) {
        player.progress = 0;
        player.wpm = 0;
        player.finished = false;
        player.accuracy = 100;
        player.score = 0;
        player.combo = 0;
        player.bestCombo = 0;
        player.elapsed = 0;
      }
      io.to(room.code).emit('room:rematched', roomState(room, io.sockets));
    });

    function syncMedia(input, heartbeat) {
      const room = useRoom(input, heartbeat);
      if (room?.state !== 'racing' || (!heartbeat && room.songLocked)) return;
      if (!Number.isFinite(input.time) || input.time < 0 || typeof input.isPlaying !== 'boolean') return;
      socket.to(room.code).emit('race:media-sync', { time: input.time, isPlaying: input.isPlaying, heartbeat });
    }

    socket.on('race:media-sync', (input) => syncMedia(input, false));
    socket.on('race:host-heartbeat', (input) => syncMedia(input, true));

    socket.on('race:progress', (input) => {
      const room = useRoom(input);
      if (!room || (room.state !== 'racing' && room.state !== 'finishing')) return;
      const { charIndex, wpm, finished } = input;
      if (!Number.isInteger(charIndex) || charIndex < 0 || !Number.isInteger(wpm) || wpm < 0 ||
          typeof finished !== 'boolean' || room.players.get(socket.id).finished ||
          (room.state === 'finishing' && !finished)) return;
      const stats = {};
      for (const [key, max] of [['accuracy', 100], ['score', 1e9], ['combo', 150000], ['bestCombo', 150000], ['elapsed', 86400]]) {
        if (Number.isInteger(input[key]) && input[key] >= 0 && input[key] <= max) stats[key] = input[key];
      }
      updatePlayerProgress(room.code, socket.id, { progress: charIndex, wpm, finished, ...stats });
      socket.to(room.code).emit('race:opponent-progress', { playerId: socket.id, charIndex, wpm, finished, ...stats });
      if (!finished) return;
      if ([...room.players.values()].every((player) => player.finished)) {
        room.state = 'finished';
      } else if (room.password && room.state === 'racing') {
        room.state = 'finishing';
        socket.to(room.code).emit('race:end', { code: room.code });
      }
    });

    socket.on('race:results', (input, callback) => {
      if (typeof callback !== 'function') return;
      const room = useRoom(input);
      callback(room ? { players: Object.fromEntries(room.players) } : null);
    });

    socket.on('chat:message', (input) => {
      const room = useRoom(input);
      const player = room?.players.get(socket.id);
      if (!player?.finished || typeof input.text !== 'string') return;
      const text = input.text.trim().slice(0, 500);
      if (text) socket.to(room.code).emit('chat:message', { playerId: socket.id, name: player.name, text });
    });

    socket.on('room:leave', leaveCurrentRoom);
    socket.on('disconnect', () => {
      const token = resumeToken;
      const membership = memberships.get(token);
      if (!membership) return leaveCurrentRoom();
      if (membership.playerId !== socket.id) return;
      io.to(membership.code).emit('room:player-disconnected', { playerId: socket.id });
      membership.timer = setTimeout(() => {
        memberships.delete(token);
        removePlayer(membership.code, socket.id);
      }, 20000);
      membership.timer.unref();
    });
  });
}
