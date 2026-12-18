// ═══════════════════════════════════════════════════════════════
// FriendPanel — Private Room (Auto Room ID + Password + Share Link)
// ═══════════════════════════════════════════════════════════════
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useGameStore, { getRoomOpponents } from '@/stores/gameStore';
import { connectSocket } from '@/services/socket';
import { AVATARS } from '@/utils/constants';
import './FriendPanel.css';

const ROOM_CAPACITY = 4;

export default function FriendPanel() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const store = useGameStore();
  const {
    handle, avatarIdx, roomCode, roomPassword, roomSongLocked, roomRace, syncMode, romanizeEnabled, isHost, opponents,
    getSelectedTrack, setRoom, setRoomSongLocked, setSyncMode, setRomanizeEnabled, clearRoom, setOpponents, addTrack, prepareRace, showToast,
  } = store;
  const roomPeers = opponents.filter(player => !player.departed);
  const connectedCount = 1 + roomPeers.filter(player => player.connected !== false).length;

  const [joinCode, setJoinCode] = useState(searchParams.get('room') || '');
  const [joinPass, setJoinPass] = useState(searchParams.get('pass') || '');
  const [lockOnCreate, setLockOnCreate] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const inviteCode = searchParams.get('room');
  const invitePassword = searchParams.get('pass');

  // Listen for Socket.IO room events
  useEffect(() => {
    const socket = connectSocket();

    const onPlayerJoined = ({ playerId, playerData }) => {
      const game = useGameStore.getState();
      if (!game.roomCode || game.opponents.some(player => player.id === playerId)) return;
      setOpponents([...game.opponents, {
        id: playerId,
        name: playerData?.name || 'Friend',
        avatarIdx: playerData?.avatarIdx ?? 1,
        charIndex: 0,
        wpm: 0,
        finished: false,
        connected: true,
      }]);
      showToast(`${playerData?.name || 'Friend'} joined the room!`);
    };

    const onTrackUpdated = ({ track }) => {
      if (track) addTrack(track);
    };

    const onLockUpdated = ({ songLocked }) => {
      setRoomSongLocked(Boolean(songLocked));
    };

    const onSettingsUpdated = ({ syncMode: sMode, romanizeEnabled: rom }) => {
      if (sMode) setSyncMode(sMode);
      if (typeof rom === 'boolean') setRomanizeEnabled(rom);
    };

    const onPlayerLeft = ({ playerId, hostId }) => {
      const game = useGameStore.getState();
      const player = game.opponents.find(player => player.id === playerId);
      if (!player) return;
      if (game.roomRace) game.updateOpponentProgress({ departed: true }, playerId);
      else setOpponents(game.opponents.filter(peer => peer.id !== playerId));
      if (hostId) useGameStore.setState({ isHost: hostId === socket.id });
      showToast(`${player.name} left the room`);
    };

    socket.on('room:player-joined', onPlayerJoined);
    socket.on('room:track-updated', onTrackUpdated);
    socket.on('room:lock-updated', onLockUpdated);
    socket.on('room:settings-updated', onSettingsUpdated);
    const onRaceGo = (settings) => {
      if (settings.players) setOpponents(getRoomOpponents(settings.players, socket.id));
      openRace(settings);
    };
    const onRoomRematched = (room) => {
      if (!room) return;
      useGameStore.setState({
        result: null,
        roomRace: null,
        raceActive: false,
        isHost: room.hostId === socket.id,
      });
      if (room.players) setOpponents(getRoomOpponents(room.players, socket.id));
    };
    socket.on('race:go', onRaceGo);
    socket.on('room:player-left', onPlayerLeft);
    socket.on('room:rematched', onRoomRematched);

    return () => {
      socket.off('room:player-joined', onPlayerJoined);
      socket.off('room:track-updated', onTrackUpdated);
      socket.off('room:lock-updated', onLockUpdated);
      socket.off('room:settings-updated', onSettingsUpdated);
      socket.off('race:go', onRaceGo);
      socket.off('room:player-left', onPlayerLeft);
      socket.off('room:rematched', onRoomRematched);
    };
  }, [navigate]);

  function openRace(settings) {
    const { track, songLocked, syncMode: sMode, romanizeEnabled: rom } = settings;
    useGameStore.setState({ roomRace: { track, songLocked, syncMode: sMode, romanizeEnabled: rom } });
    if (track) addTrack(track);
    if (typeof songLocked === 'boolean') setRoomSongLocked(songLocked);
    if (sMode) setSyncMode(sMode);
    if (typeof rom === 'boolean') setRomanizeEnabled(rom);
    prepareRace();
    navigate('/race');
  }

  const handleCreateRoom = () => {
    setConnecting(true);
    const socket = connectSocket();
    const track = getSelectedTrack();

    socket.emit(
      'room:create',
      { playerData: { name: handle, avatarIdx }, track, songLocked: lockOnCreate, syncMode, romanizeEnabled },
      (res) => {
        setConnecting(false);
        if (res?.code) {
          setRoom({ code: res.code, password: res.password, isHost: true, songLocked: res.songLocked });
          setOpponents(getRoomOpponents(res.room?.players, socket.id));
          store.rememberFriendRoom(res.resumeToken, res.password);
          showToast(`Room ${res.code} created!`);
        } else {
          showToast('Could not create room — check server connection');
        }
      }
    );
  };

  const handleJoinRoom = () => {
    const c = joinCode.trim().toUpperCase();
    const p = joinPass.trim();
    if (!c || !p) {
      showToast('Enter both Room ID and Password');
      return;
    }

    setConnecting(true);
    const socket = connectSocket();
    socket.emit(
      'room:join',
      { code: c, password: p, playerData: { name: handle, avatarIdx } },
      (res) => {
        setConnecting(false);
        if (res?.error) {
          showToast(res.error);
          return;
        }
        const room = res.room;
        if (room.track) addTrack(room.track);
        if (room.syncMode) setSyncMode(room.syncMode);
        if (typeof room.romanizeEnabled === 'boolean') setRomanizeEnabled(room.romanizeEnabled);
        setRoom({ code: room.code, password: p, isHost: room.hostId === socket.id, songLocked: Boolean(room.songLocked) });
        store.rememberFriendRoom(res.resumeToken, p);

        setOpponents(getRoomOpponents(room.players, socket.id));
        showToast(`Joined room ${room.code}! Waiting for host to start.`);
      }
    );
  };

  const handleStartFriendRace = () => {
    const socket = connectSocket();
    const track = getSelectedTrack();
    socket.timeout(6000).emit('race:start', { code: roomCode, track, songLocked: roomSongLocked, syncMode, romanizeEnabled }, (error, result) => {
      if (error) showToast('Could not reach the room. Try starting again.');
      else if (result?.error) showToast(result.error);
    });
  };

  const handleToggleRoomLock = () => {
    const next = !roomSongLocked;
    setRoomSongLocked(next);
    connectSocket().emit('room:set-lock', { code: roomCode, songLocked: next });
  };

  const handleToggleRoomSync = () => {
    if (!isHost) return;
    const next = syncMode === 'synced' ? 'unsynced' : 'synced';
    setSyncMode(next);
    connectSocket().emit('room:set-settings', { code: roomCode, syncMode: next, romanizeEnabled });
  };

  const handleToggleRoomRomanize = () => {
    if (!isHost) return;
    const next = !romanizeEnabled;
    setRomanizeEnabled(next);
    connectSocket().emit('room:set-settings', { code: roomCode, syncMode, romanizeEnabled: next });
  };

  const handleLeaveRoom = () => {
    const socket = connectSocket();
    socket.emit('room:leave');
    clearRoom();
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/?room=${roomCode}&pass=${roomPassword}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Copied invite link with Room ID & Password!');
  };

  if (roomCode) {
    return (
      <div className="glass-card friend-room-card">
        <div className="fr-top">
          <div>
            <span className="fr-badge">PRIVATE FRIEND ROOM · {connectedCount}/{ROOM_CAPACITY}</span>
            <h3 className="fr-title">
              {isHost ? 'Share Room ID, Password or Link' : `Connected to ${roomCode}`}
            </h3>
          </div>
          <button type="button" className="pill-btn" onClick={handleLeaveRoom}>Leave Room</button>
        </div>

        <div className="fr-creds">
          <div className="fr-cred-box">
            <span className="fr-cred-label">ROOM ID</span>
            <span className="fr-cred-val">{roomCode}</span>
          </div>
          <div className="fr-cred-box">
            <span className="fr-cred-label">PASSWORD</span>
            <span className="fr-cred-val pass">{roomPassword}</span>
          </div>
          <button type="button" className="pill-btn active" onClick={copyInviteLink}>
            Copy Invite Link
          </button>
          {isHost ? (
            <>
              <button
                type="button"
                className={`pill-btn ${roomSongLocked ? 'active' : ''}`}
                onClick={handleToggleRoomLock}
                disabled={Boolean(roomRace)}
                title="Lock song seeking during match"
              >
                {roomSongLocked ? '🔒 Song Locked' : '🔓 Song Unlocked'}
              </button>
              <button
                type="button"
                className={`pill-btn ${syncMode === 'synced' ? 'active' : ''}`}
                onClick={handleToggleRoomSync}
                disabled={Boolean(roomRace)}
                title="Host sets lyrics sync for everyone"
              >
                Lyrics: {syncMode === 'synced' ? 'Synced' : 'Unsynced'}
              </button>
              <button
                type="button"
                className={`pill-btn ${romanizeEnabled ? 'active' : ''}`}
                onClick={handleToggleRoomRomanize}
                disabled={Boolean(roomRace)}
                title="Host sets romanization for everyone"
              >
                Romanize: {romanizeEnabled ? 'ON' : 'OFF'}
              </button>
            </>
          ) : (
            <>
              <span className="pill-btn">{roomSongLocked ? '🔒 Song Locked' : '🔓 Song Unlocked'}</span>
              <span className="pill-btn">Lyrics: {syncMode === 'synced' ? 'Synced' : 'Unsynced'}</span>
              <span className="pill-btn">Romanize: {romanizeEnabled ? 'ON' : 'OFF'}</span>
            </>
          )}
        </div>

        <div className="fr-roster" aria-label={`${connectedCount} of ${ROOM_CAPACITY} players connected`}>
          <div className="fr-slot ready">
            <div className="fr-av" dangerouslySetInnerHTML={{ __html: AVATARS[avatarIdx] }} />
            <div className="fr-name">{handle}</div>
            <div className="fr-status ok">{isHost ? 'Host • Ready' : 'Guest • Ready'}</div>
          </div>

          {roomPeers.map(player => (
            <div className={`fr-slot${player.connected !== false ? ' ready' : ''}`} key={player.id}>
              <div className="fr-av" dangerouslySetInnerHTML={{ __html: AVATARS[player.avatarIdx ?? 1] }} />
              <div className="fr-name">{player.name}</div>
              <div className={`fr-status${player.connected !== false ? ' ok' : ''}`}>
                {player.connected !== false ? 'Connected' : 'Reconnecting…'}
              </div>
            </div>
          ))}

          {!roomRace && Array.from({ length: ROOM_CAPACITY - roomPeers.length - 1 }, (_, index) => (
            <div className="fr-slot fr-empty-slot" key={`open-${index}`}>
              <div className="fr-name muted">Open spot</div>
            </div>
          ))}
        </div>

        {roomRace ? (
          <button type="button" className="btn-primary" onClick={() => openRace(roomRace)}>
            Return to race
          </button>
        ) : isHost ? (
          <button
            type="button"
            className="btn-primary"
            disabled={connectedCount < 2 || roomPeers.some(player => player.connected === false)}
            onClick={handleStartFriendRace}
          >
            {connectedCount < 2 ? 'Waiting for a friend to join…' : `Start race with ${connectedCount} players`}
          </button>
        ) : (
          <div className="fr-guest-wait">Waiting for host to start the race...</div>
        )}
      </div>
    );
  }

  return (
    <div className="glass-card friend-lobby-card">
      <div className="fl-col">
        <h4>Create Private Room</h4>
        <p>Up to 4 players. Share a room ID and password or send an invite link.</p>
        <label className="fl-lock-toggle">
          <input
            type="checkbox"
            checked={lockOnCreate}
            onChange={(e) => setLockOnCreate(e.target.checked)}
          />
          <span>🔒 Lock Song Seeking during match</span>
        </label>
        <button
          type="button"
          className="btn-primary"
          disabled={connecting}
          onClick={handleCreateRoom}
        >
          {connecting ? 'Creating...' : 'Create Room & Get ID + Pass'}
        </button>
      </div>

      <div className="fl-divider" />

      <div className="fl-col">
        <h4>Join Friend&apos;s Room</h4>
        <div className="fl-join-inputs">
          <input
            className="field"
            placeholder="Room ID (e.g. NIT-4K8X)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          />
          <input
            className="field"
            placeholder="Password (4-digit)"
            maxLength={6}
            value={joinPass}
            onChange={(e) => setJoinPass(e.target.value)}
          />
          <button
            type="button"
            className="btn-secondary"
            disabled={connecting}
            onClick={handleJoinRoom}
          >
            {inviteCode && invitePassword ? 'Join room with sound' : 'Join'}
          </button>
        </div>
      </div>
    </div>
  );
}
