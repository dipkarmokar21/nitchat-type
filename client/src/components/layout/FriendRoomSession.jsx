import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useGameStore, { getRoomOpponents, readFriendRoom } from '@/stores/gameStore';
import { getSocket } from '@/services/socket';

export default function FriendRoomSession() {
  const accountId = useGameStore(state => state.accountId);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    const socket = getSocket();
    let active = true;
    let pending = false;

    const reconcile = () => {
      const saved = readFriendRoom(accountId);
      if (!saved || pending) return;
      const { roomCode, mode } = useGameStore.getState();
      if (roomCode && mode !== 'friend') return;
      if (!socket.connected) {
        socket.connect();
        return;
      }
      pending = true;
      socket.timeout(6000).emit('room:resume', { token: saved.token }, (error, response) => {
        pending = false;
        if (!active || error || readFriendRoom(accountId)?.token !== saved.token) return;
        const game = useGameStore.getState();
        const room = response?.room;
        if (!room) {
          game.clearRoom();
          game.showToast('Friend room expired');
          return;
        }
        const alreadyInRoom = game.roomCode === room.code;
        const peers = getRoomOpponents(room.players, socket.id);
        game.setMode('friend');
        const racing = room.state === 'racing';
        const { track, songLocked, syncMode, romanizeEnabled } = room;
        const roomRace = racing ? { track, songLocked, syncMode, romanizeEnabled } : null;
        game.setRoom({ code: room.code, password: saved.password, isHost: room.hostId === socket.id, songLocked, roomRace });
        const departed = alreadyInRoom && room.state !== 'waiting' ? game.opponents.filter(player => player.departed) : [];
        game.setOpponents([...peers, ...departed.filter(player => !peers.some(peer => peer.id === player.id))]);

        if (!alreadyInRoom || (racing && !game.roomRace)) {
          game.addTrack(room.track);
          game.setSyncMode(room.syncMode);
          game.setRomanizeEnabled(room.romanizeEnabled);
          if (/^\/race\/?$/.test(pathnameRef.current)) {
            if (racing) game.prepareRace();
            else if (!alreadyInRoom) navigateRef.current('/', { replace: true });
          }
        }
      });
    };

    const onVisible = () => { if (!document.hidden) reconcile(); };
    const onPeerReconnected = ({ oldId, playerId }) => {
      const game = useGameStore.getState();
      if (game.opponents.some(player => player.id === oldId)) {
        game.updateOpponentProgress({ id: playerId, connected: true, departed: false }, oldId);
      }
      else reconcile();
    };
    const onPeerDisconnected = ({ playerId }) => {
      const game = useGameStore.getState();
      if (game.mode === 'friend') game.updateOpponentProgress({ connected: false }, playerId);
    };
    socket.on('connect', reconcile);
    socket.on('room:player-reconnected', onPeerReconnected);
    socket.on('room:player-disconnected', onPeerDisconnected);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    reconcile();

    return () => {
      active = false;
      socket.off('connect', reconcile);
      socket.off('room:player-reconnected', onPeerReconnected);
      socket.off('room:player-disconnected', onPeerDisconnected);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, [accountId]);

  return null;
}
