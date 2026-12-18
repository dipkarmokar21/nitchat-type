// ═══════════════════════════════════════════════════════════════
// ResultPage — Post-race stats & Friend room chat panel
// ═══════════════════════════════════════════════════════════════
import { useNavigate } from 'react-router-dom';
import { getSocket } from '@/services/socket';
import { useEffect, useState } from 'react';
import useGameStore from '@/stores/gameStore';
import { AVATARS } from '@/utils/constants';
import { calcWpm, formatTime } from '@/utils/helpers';
import './ResultPage.css';

export default function ResultPage() {
  const navigate = useNavigate();
  const store = useGameStore();
  const [chatInput, setChatInput] = useState('');
  const [showChat, setShowChat] = useState(false);

  const {
    correctKeystrokes, totalKeystrokes, maxCombo, score, startTime,
    handle, avatarIdx, opponents, mode, personalBest, roomCode, isHost, getSelectedTrack,
    prepareRace, chatMessages, addChatMessage,
  } = store;

  const track = getSelectedTrack();
  const finalWpm = store.result?.wpm ?? calcWpm(correctKeystrokes, startTime);
  const finalAcc = totalKeystrokes === 0 ? 100 : Math.round((correctKeystrokes / totalKeystrokes) * 100);
  const elapsedSec = store.result?.elapsed ?? (startTime ? Math.floor((Date.now() - startTime) / 1000) : 0);
  const activeOpponents = opponents.filter(player => !player.departed);
  const chatPeer = activeOpponents[0];
  const groupChat = mode === 'friend' && opponents.length > 1;
  const awaitingFriend = mode === 'friend' && activeOpponents.some(player => !player.finished);
  const completedOpponents = opponents.filter(player => player.finished);
  const winningWpm = Math.max(finalWpm, ...completedOpponents.map(player => player.wpm ?? 0));
  const isWinner = finalWpm === winningWpm;
  const tied = completedOpponents.filter(player => player.wpm === winningWpm).length + Number(isWinner) > 1;
  const winnerLabel = tied ? 'Tied' : 'Winner';
  const isPB = finalWpm >= personalBest;

  const handlePlayAgain = () => {
    if (mode === 'friend' && roomCode) {
      if (isHost) {
        getSocket().emit('room:rematch', { code: roomCode });
      } else {
        useGameStore.setState({ result: null, roomRace: null });
        navigate('/');
      }
      return;
    }
    prepareRace();
    navigate('/race');
  };

  const handleBackToLobby = () => {
    store.resetToLobby();
    navigate('/');
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    addChatMessage({ text: chatInput.trim(), who: 'me' });
    setChatInput('');

    if (store.roomCode) getSocket().emit('chat:message', { code: store.roomCode, text: chatInput.trim() });
  };

  useEffect(() => {
    if (!store.roomCode) return;
    const socket = getSocket();
    const code = store.roomCode;
    let active = true;
    const receive = ({ text, name, playerId }) => {
      const sender = name || useGameStore.getState().opponents.find(player => player.id === playerId)?.name;
      addChatMessage({ text, who: 'them', sender });
    };
    const receiveStats = (payload) => {
      if (!active || !payload) return;
      const { playerId, ...stats } = payload;
      const game = useGameStore.getState();
      if (game.roomCode === code && playerId && playerId !== socket.id) game.updateOpponentProgress(stats, playerId);
    };
    const playerLeft = ({ playerId }) => receiveStats({ playerId, departed: true });
    const onRoomRematched = (room) => {
      if (!active || !room) return;
      const peers = Object.entries(room.players || {})
        .filter(([id]) => id !== socket.id)
        .map(([id, player]) => ({ ...player, id, charIndex: player.progress ?? 0 }));
      useGameStore.setState({
        result: null,
        roomRace: null,
        raceActive: false,
        isHost: room.hostId === socket.id,
        opponents: peers,
      });
      navigate('/');
    };
    const refreshResults = () => socket.timeout(5000).emit('race:results', { code }, (error, results) => {
      if (error || !results) return;
      if (results.players) {
        for (const [playerId, player] of Object.entries(results.players)) {
          receiveStats({ playerId, ...player, charIndex: player.progress });
        }
      } else {
        receiveStats(results);
      }
    });
    socket.on('chat:message', receive);
    socket.on('race:opponent-progress', receiveStats);
    socket.on('room:player-left', playerLeft);
    socket.on('room:rematched', onRoomRematched);
    socket.on('connect', refreshResults);
    refreshResults();
    return () => {
      active = false;
      socket.off('chat:message', receive);
      socket.off('race:opponent-progress', receiveStats);
      socket.off('room:player-left', playerLeft);
      socket.off('room:rematched', onRoomRematched);
      socket.off('connect', refreshResults);
    };
  }, [store.roomCode, addChatMessage, navigate]);

  return (
    <div className="result-page animate-fadeUp">
      <div className="glass-card result-card">
        <header className="result-header">
          <div className="result-record" aria-hidden="true"><span>♪</span></div>
          <div className="result-heading">
            <p className="result-edition">{mode === 'solo' ? 'Solo session' : 'Friend race results'}</p>
            <h2 className="result-title">{track?.title}</h2>
            <p className="result-subtitle">{track?.artist}</p>
            <p className="result-outcome">
              {mode === 'solo'
                ? (isPB && finalWpm > 0 ? 'Personal best' : 'Session complete')
                : (awaitingFriend ? 'Waiting for final scores' : isWinner && tied ? 'Race tied' : isWinner ? 'Match won' : 'Match complete')}
            </p>
          </div>
        </header>

        <div className={`result-grid ${mode === 'solo' ? 'solo-only' : ''}`}>
          <div className="stat-card player-card">
            {isWinner && mode !== 'solo' && !awaitingFriend && <div className="winner-crown">{winnerLabel}</div>}
            <div className="stat-card-header">
              <div className="stat-avatar" dangerouslySetInnerHTML={{ __html: AVATARS[avatarIdx] }} />
              <div>
                <div className="stat-name">{handle} <span className="you-tag">YOU</span></div>
                <div className="stat-time">Time: {formatTime(elapsedSec)}</div>
              </div>
            </div>
            <div className="stat-grid">
              <div className="stat-box"><div className="stat-val wpm-color">{finalWpm}</div><div className="stat-label">WPM</div></div>
              <div className="stat-box"><div className="stat-val">{totalKeystrokes ? `${finalAcc}%` : '–'}</div><div className="stat-label">Accuracy</div></div>
              <div className="stat-box"><div className="stat-val combo-color">{maxCombo}x</div><div className="stat-label">Best combo</div></div>
              <div className="stat-box"><div className="stat-val">{score}</div><div className="stat-label">SCORE</div></div>
            </div>
          </div>

          {opponents.map((opponent) => (
            <div className="stat-card opp-card" key={opponent.id}>
              {!awaitingFriend && opponent.finished && opponent.wpm === winningWpm && <div className="winner-crown">{winnerLabel}</div>}
              <div className="stat-card-header">
                <div className="stat-avatar" dangerouslySetInnerHTML={{ __html: AVATARS[opponent.avatarIdx ?? 1] }} />
                <div>
                  <div className="stat-name">
                    {opponent.name} <span className="opp-tag">{opponent.departed ? 'LEFT' : 'FRIEND'}</span>
                  </div>
                  <div className="stat-time">{opponent.elapsed == null ? 'Opponent' : `Time: ${formatTime(opponent.elapsed)}`}</div>
                </div>
              </div>
              <div className="stat-grid">
                <div className="stat-box"><div className="stat-val opp-wpm-color">{opponent.wpm || 0}</div><div className="stat-label">WPM</div></div>
                <div className="stat-box"><div className="stat-val">{opponent.accuracy == null ? '–' : `${opponent.accuracy}%`}</div><div className="stat-label">Accuracy</div></div>
                <div className="stat-box"><div className="stat-val combo-color">{opponent.bestCombo == null ? '–' : `${opponent.bestCombo}x`}</div><div className="stat-label">Best combo</div></div>
                <div className="stat-box"><div className="stat-val">{opponent.score ?? '–'}</div><div className="stat-label">SCORE</div></div>
              </div>
            </div>
          ))}
        </div>

        {/* Room Chat Panel */}
        <div className="nitchat-funnel">
          <div className="funnel-left">
            <div className="funnel-pill"><span className="online-dot" /> Private Room Chat</div>
            <h3>{groupChat && chatPeer ? 'Keep chatting with your friends' : chatPeer ? `Chat with ${chatPeer.name}` : 'Want to race with a friend?'}</h3>
            <p>
              {chatPeer
                ? groupChat
                  ? <>Chat with the friends still in this room.</>
                  : <>{chatPeer.name} is still in the room on <span className="tag-highlight">{track?.title}</span></>
                : <>Pick another song or create a private room to race a friend!</>}
            </p>
          </div>
          {chatPeer ? (
            <button className="btn-primary funnel-btn" onClick={() => setShowChat(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              Open Room Chat
            </button>
          ) : (
            <button type="button" onClick={handleBackToLobby} className="btn-primary funnel-btn">
              Browse Tracks →
            </button>
          )}
        </div>

        <div className="result-actions">
          <button className="btn-primary" style={{ flex: 1 }} onClick={handlePlayAgain}>
            {mode === 'friend' && roomCode ? (isHost ? 'Rematch in Room' : 'Back to Room') : 'Rematch Same Track'}
          </button>
          <button className="btn-secondary" onClick={handleBackToLobby}>Back to Songs</button>
        </div>
      </div>

      {chatPeer && showChat && (
        <div className="glass-card chat-panel">
          <div className="chat-header">
            <div className="chat-header-left">
              <div className="chat-avatars">
                <span className="chat-av" dangerouslySetInnerHTML={{ __html: AVATARS[avatarIdx] }} />
                {activeOpponents.map(player => (
                  <span key={player.id} className="chat-av opp-av" dangerouslySetInnerHTML={{ __html: AVATARS[player.avatarIdx ?? 1] }} />
                ))}
              </div>
              <div>
                <div className="chat-opp-name">{groupChat ? 'Room chat' : chatPeer.name}</div>
                <div className="chat-status"><span className="online-dot-sm" /> {groupChat ? `${activeOpponents.length + 1} online` : 'Online'}</div>
              </div>
            </div>
            <button type="button" onClick={handleBackToLobby} className="pill-btn">Back to Lobby →</button>
          </div>

          <div className="chat-messages">
            <div className="chat-msg sys">{groupChat ? 'You played' : `You and ${chatPeer.name} both vibed to`} "{track?.title}".</div>
            {chatMessages.map((msg, i) => (
              <div key={i} className={`chat-msg ${msg.who}`}>
                {groupChat && msg.sender && <strong className="chat-sender">{msg.sender}</strong>}
                {msg.text}
              </div>
            ))}
          </div>

          <form className="chat-form" onSubmit={handleSendChat}>
            <input
              className="field"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say hi or talk about this track..."
              autoComplete="off"
            />
            <button className="btn-secondary" type="submit">Send</button>
          </form>
        </div>
      )}
    </div>
  );
}

