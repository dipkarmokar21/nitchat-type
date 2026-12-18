// ═══════════════════════════════════════════════════════════════
// ArenaPage — Live typing race (Synced/Unsynced + Romanize + Friend Room)
// ═══════════════════════════════════════════════════════════════
import { useEffect, useRef, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useGameStore, { readFriendRoom } from '@/stores/gameStore';
import { getSocket } from '@/services/socket';
import { AVATARS } from '@/utils/constants';
import { calcWpm, formatTime } from '@/utils/helpers';
import { playCorrectKey, playErrorKey, playFinishFanfare, playCountdownBeep, playGoBeep } from '@/utils/sound';
import api from '@/services/api';
import YouTubePlayer from './YouTubePlayer';
import './ArenaPage.css';

export default function ArenaPage() {
  const navigate = useNavigate();
  const store = useGameStore();
  const restoringAccount = false;
  const arenaRef = useRef(null);
  const activeLineRef = useRef(null);
  const hiddenInputRef = useRef(null);
  const timerRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const ghostRef = useRef(null);
  const lastEmitRef = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const [wrongCharIdx, setWrongCharIdx] = useState(null);
  const [floats, setFloats] = useState([]);
  const [remoteMediaSync, setRemoteMediaSync] = useState(null);

  const {
    raceActive, lines, syncedTimestamps, lineIdx, charIdx, globalTypedChars, totalChars,
    correctKeystrokes, totalKeystrokes, combo, score, startTime,
    soundOn, mode, roomCode, roomSongLocked, isHost, romanizeEnabled, syncMode,
    opponents, handle, avatarIdx, getSelectedTrack,
    prepareRace, startRace, endRace, advanceChar, handleMistake,
    incrementKeystrokes, updatePersonalBest, setCountdown, countdownNum,
    updateOpponentProgress, setRomanizeEnabled, setSyncMode, jumpToLine,
  } = store;

  const track = getSelectedTrack();
  const restoringRoom = !roomCode && Boolean(readFriendRoom(store.accountId));
  const currentLine = lines[lineIdx] || '';
  const nextLine = lines[lineIdx + 1] || '';

  const keepLyricsVisible = useCallback(() => {
    const viewport = window.visualViewport;
    const arena = arenaRef.current;
    const activeLine = activeLineRef.current;
    if (!viewport || !arena || !activeLine) return;

    const coveredHeight = document.documentElement.clientHeight - viewport.height;
    if (document.activeElement !== hiddenInputRef.current || coveredHeight < 100 || viewport.scale !== 1) {
      arena.style.removeProperty('--keyboard-inset');
      return;
    }

    arena.style.setProperty('--keyboard-inset', `${coveredHeight}px`);
    const top = viewport.offsetTop + 12;
    const bottom = viewport.offsetTop + viewport.height - 12;
    const line = activeLine.getBoundingClientRect();
    const target = line.height <= bottom - top
      ? line
      : activeLine.querySelector('.caret-player')?.getBoundingClientRect() ?? line;

    if (target.bottom > bottom) {
      window.scrollBy({ top: target.bottom - bottom, behavior: 'instant' });
    } else if (target.top < top) {
      window.scrollBy({ top: target.top - top, behavior: 'instant' });
    }
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', keepLyricsVisible);
    return () => viewport?.removeEventListener('resize', keepLyricsVisible);
  }, [keepLyricsVisible]);

  useEffect(() => {
    keepLyricsVisible();
  }, [lineIdx, charIdx, keepLyricsVisible]);

  const elapsed = raceActive && startTime ? Math.max(0, Math.floor((now - startTime) / 1000)) : 0;
  const wpm = raceActive ? calcWpm(correctKeystrokes, startTime, now) : calcWpm(correctKeystrokes, startTime);
  const acc = totalKeystrokes === 0 ? 100 : Math.round((correctKeystrokes / totalKeystrokes) * 100);
  const progress = totalChars ? Math.min(100, (globalTypedChars / totalChars) * 100) : 0;

  useEffect(() => {
    if (!lines.length && !restoringAccount && !restoringRoom) {
      prepareRace({ restore: true });
    }
  }, [restoringAccount, restoringRoom]);

  useEffect(() => {
    if (lines.length && !raceActive && countdownNum === null) {
      runCountdown();
    }
    return () => {
      clearInterval(countdownTimerRef.current);
      clearTimeout(countdownTimerRef.current);
    };
  }, [lines.length]);

  // Listen for real-time friend progress & media sync over Socket.IO
  useEffect(() => {
    if (mode === 'solo' || !roomCode) return;
    const socket = getSocket();
    const onOppProgress = ({ playerId, ...progress }) => {
      if (playerId) updateOpponentProgress(progress, playerId);
    };
    const onMediaSync = ({ time, isPlaying, heartbeat }) => {
      setRemoteMediaSync({ time, isPlaying, heartbeat: Boolean(heartbeat), seq: Date.now() });
    };
    const onPlayerLeft = ({ playerId, hostId }) => {
      if (playerId) updateOpponentProgress({ departed: true }, playerId);
      if (hostId === socket.id) {
        setRemoteMediaSync(null);
        useGameStore.setState({ isHost: true });
      }
    };
    socket.on('race:opponent-progress', onOppProgress);
    socket.on('race:media-sync', onMediaSync);
    socket.on('room:player-left', onPlayerLeft);
    return () => {
      socket.off('race:opponent-progress', onOppProgress);
      socket.off('race:media-sync', onMediaSync);
      socket.off('room:player-left', onPlayerLeft);
    };
  }, [mode, roomCode]);

  const handleMediaAction = useCallback(({ time, isPlaying }) => {
    const s = useGameStore.getState();
    if (s.mode === 'solo' || !s.roomCode || s.roomSongLocked || !s.raceActive) return;
    getSocket().emit('race:media-sync', { code: s.roomCode, time, isPlaying });
  }, []);

  const handleHostHeartbeat = useCallback(({ time, isPlaying }) => {
    const s = useGameStore.getState();
    if (s.mode === 'solo' || !s.roomCode || !s.isHost || !s.raceActive) return;
    getSocket().emit('race:host-heartbeat', { code: s.roomCode, time, isPlaying });
  }, []);

  const emitFriendProgress = (final = null) => {
    const s = useGameStore.getState();
    if (s.mode === 'solo' || !s.roomCode) return;
    const now = Date.now();
    if (!final && now - lastEmitRef.current < 100) return;
    lastEmitRef.current = now;
    const socket = getSocket();
    (final ? socket : socket.volatile).emit('race:progress', {
      code: s.roomCode,
      charIndex: s.globalTypedChars,
      wpm: final?.wpm ?? calcWpm(s.correctKeystrokes, s.startTime),
      finished: Boolean(final),
      accuracy: final?.accuracy ?? (s.totalKeystrokes ? Math.round(100 * s.correctKeystrokes / s.totalKeystrokes) : 100),
      score: s.score,
      combo: s.combo,
      bestCombo: s.maxCombo,
      elapsed: final?.elapsed ?? (s.startTime ? Math.floor((now - s.startTime) / 1000) : 0),
    });
  };

  const runCountdown = () => {
    let count = 3;
    setCountdown(count);
    if (soundOn) playCountdownBeep();

    countdownTimerRef.current = setInterval(() => {
      count--;
      if (count > 0) {
        setCountdown(count);
        if (soundOn) playCountdownBeep();
      } else {
        setCountdown(0);
        if (soundOn) playGoBeep();
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = setTimeout(() => {
          startRace();
        }, 300);
      }
    }, 850);
  };

  useEffect(() => {
    if (raceActive) {
      setNow(Date.now());
      timerRef.current = setInterval(() => {
        const s = useGameStore.getState();
        if (s.startTime) {
          setNow(Date.now());
          emitFriendProgress();
        }
      }, 250);
    }
    return () => clearInterval(timerRef.current);
  }, [raceActive]);

  useEffect(() => {
    if (!raceActive) return;
    const focusTyping = () => {
      if (document.hidden) return;
      const focused = document.activeElement;
      if (!focused || focused === document.body || focused.tagName === 'IFRAME') {
        hiddenInputRef.current?.focus({ preventScroll: true });
      }
    };
    focusTyping();
    window.addEventListener('focus', focusTyping);
    document.addEventListener('visibilitychange', focusTyping);
    return () => {
      window.removeEventListener('focus', focusTyping);
      document.removeEventListener('visibilitychange', focusTyping);
    };
  }, [raceActive]);

  // Synced lyrics follower based on YouTube playback seconds
  const handleYtTimeUpdate = useCallback((currentSec) => {
    const s = useGameStore.getState();
    if (s.syncMode !== 'synced' || !s.syncedTimestamps?.length || !s.raceActive) return;

    let targetIdx = 0;
    for (let i = 0; i < s.syncedTimestamps.length; i++) {
      if (currentSec >= s.syncedTimestamps[i]) targetIdx = i;
      else break;
    }
    if (targetIdx > s.lineIdx) {
      jumpToLine(targetIdx);
    }
  }, []);

  const finishMatch = useCallback((endedByRoom = false) => {
    const s = useGameStore.getState();
    if (s.result || (!s.startTime && !endedByRoom)) return;
    const elapsed = s.startTime ? Math.floor((Date.now() - s.startTime) / 1000) : 0;
    const result = {
      id: crypto.randomUUID(), player_name: s.handle.trim() || 'Anonymous',
      track_title: s.getSelectedTrack().title, wpm: calcWpm(s.correctKeystrokes, s.startTime),
      accuracy: s.totalKeystrokes ? Math.round(100 * s.correctKeystrokes / s.totalKeystrokes) : 100,
      score: s.score, max_combo: s.maxCombo, mode: s.mode,
    };
    const final = { ...result, elapsed };
    endRace(final);
    api.saveScore(result).catch(() => s.showToast('Could not save this score'));
    emitFriendProgress(final);
    clearInterval(countdownTimerRef.current);
    clearTimeout(countdownTimerRef.current);
    s.setCountdown(null);
    clearInterval(timerRef.current);
    clearInterval(ghostRef.current);
    if (s.soundOn) playFinishFanfare();
    const finalWpm = calcWpm(s.correctKeystrokes, s.startTime);
    updatePersonalBest(finalWpm);
    setTimeout(() => navigate('/result'), 500);
  }, [navigate]);

  useEffect(() => {
    if (mode !== 'friend' || !roomCode) return;
    const socket = getSocket();
    const onRaceEnd = ({ code }) => {
      if (code === roomCode) finishMatch(true);
    };
    socket.on('race:end', onRaceEnd);
    return () => socket.off('race:end', onRaceEnd);
  }, [mode, roomCode, finishMatch]);

  const spawnFloat = (text = '+10', type = 'hit', atLineIdx = 0, atCharIdx = 0) => {
    const id = Date.now() + Math.random();
    setFloats((prev) => [...prev.slice(-10), { id, text, type, lineIdx: atLineIdx, charIdx: atCharIdx }]);
    setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== id));
    }, 1400);
  };

  const handleKeyDown = useCallback((e) => {
    const s = useGameStore.getState();
    if (!s.raceActive || e.isComposing || e.defaultPrevented) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' && document.activeElement.id !== 'hiddenTypingInput') return;
    if (tag === 'TEXTAREA') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === ' ' || e.key === 'Backspace' || e.key.length === 1) {
      e.preventDefault?.();
    }

    if (e.key === 'Backspace') {
      setWrongCharIdx(null);
      return;
    }

    if (e.key.length !== 1) return;

    incrementKeystrokes();
    const activeLine = s.lines[s.lineIdx];
    const expected = activeLine?.[s.charIdx];

    if (e.key === expected) {
      setWrongCharIdx(null);
      const pts = 10 + Math.min(20, Math.floor(s.combo / 5) * 2);
      spawnFloat(`+${pts}`, pts > 10 ? 'gold' : 'hit', s.lineIdx, s.charIdx);
      const result = advanceChar();
      if (s.soundOn) playCorrectKey(s.combo);

      if (result === 'finished') {
        finishMatch();
      } else {
        emitFriendProgress();
      }
    } else {
      setWrongCharIdx(s.charIdx);
      spawnFloat('MISS', 'miss', s.lineIdx, s.charIdx);
      handleMistake();
      if (s.soundOn) playErrorKey();
    }
  }, [navigate]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleMobileInput = (e) => {
    if (e.nativeEvent.isComposing) return;
    const val = e.target.value;
    if (val) {
      for (const ch of val) {
        handleKeyDown({ key: ch, preventDefault: () => {} });
      }
      e.target.value = '';
    }
  };

  const handleExit = () => {
    clearInterval(timerRef.current);
    clearInterval(ghostRef.current);
    store.resetToLobby();
    navigate('/');
  };

  const handleToggleRomanize = () => {
    if (mode !== 'solo') return;
    const next = !romanizeEnabled;
    setRomanizeEnabled(next);
    prepareRace();
    setNow(Date.now());
    startRace();
  };

  const handleToggleSync = () => {
    if (mode !== 'solo') return;
    setSyncMode(syncMode === 'synced' ? 'unsynced' : 'synced');
  };

  const renderChars = () => {
    const tokens = currentLine.split(/(\s+)/);
    let globalIdx = 0;

    return tokens.map((token, tIdx) => {
      if (!token) return null;
      const isSpace = /^\s+$/.test(token);

      const chars = token.split('').map((ch) => {
        const i = globalIdx++;
        let cls = 'lyric-char untyped';
        if (i < charIdx) cls = 'lyric-char correct';
        else if (i === charIdx) cls = wrongCharIdx === i ? 'lyric-char incorrect caret-player' : 'lyric-char caret-player';

        const charFloats = floats.filter((f) => f.lineIdx === lineIdx && f.charIdx === i);
        const display = ch === ' ' ? '\u00A0' : ch;
        return (
          <span key={i} className={cls}>
            {display}
            {charFloats.map((f) => (
              <span key={f.id} className={`score-float ${f.type}`}>
                {f.text}
              </span>
            ))}
          </span>
        );
      });

      if (isSpace) return <span key={`sp-${tIdx}`}>{chars}</span>;
      return (
        <span key={`w-${tIdx}`} className="lyric-word">
          {chars}
        </span>
      );
    });
  };

  return (
    <div ref={arenaRef} className="arena-page animate-fadeUp">
      <div className="arena-top">
        <div className="arena-top-left">
          <button type="button" className="pill-btn" onClick={handleExit}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
            Lobby
          </button>
          <div>
            <h2 className="arena-track-title">{track?.title}</h2>
            <p className="arena-track-artist">{track?.artist}</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pill-btn ${romanizeEnabled ? 'active' : ''}`}
            disabled={mode !== 'solo'}
            style={mode !== 'solo' ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}
            title={mode !== 'solo' ? 'Locked during multiplayer races' : 'Toggle Banglish / Romanize'}
            onClick={handleToggleRomanize}
          >
            Romanize: {romanizeEnabled ? 'ON' : 'OFF'}
          </button>
          {syncedTimestamps?.length > 0 && (
            <button
              type="button"
              className={`pill-btn ${syncMode === 'synced' ? 'active' : ''}`}
              disabled={mode !== 'solo'}
              style={mode !== 'solo' ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}
              title={mode !== 'solo' ? 'Locked during multiplayer races' : 'Toggle Synced / Unsynced'}
              onClick={handleToggleSync}
            >
              {syncMode === 'synced' ? 'Synced' : 'Unsynced'}
            </button>
          )}
          <button type="button" className="pill-btn" onClick={handleExit}>Exit</button>
        </div>
      </div>

      <div className="glass-card race-card">
        <div className="race-label">
          <span className="live-dot" />
          Live {mode === 'solo' ? 'Solo' : `Friend Room • ${roomCode}`} Race Track
        </div>

        <div className="lane">
          <div className="lane-info">
            <span className="lane-avatar" dangerouslySetInnerHTML={{ __html: AVATARS[avatarIdx] }} />
            <span className="lane-name">{handle}</span>
            <span className="lane-you-badge">YOU</span>
          </div>
          <div className="lane-bar">
            <div className="lane-fill player-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="lane-wpm">{wpm} WPM</span>
        </div>

        {opponents.map((opponent) => {
          const peerProgress = totalChars ? Math.min(100, ((opponent.charIndex ?? 0) / totalChars) * 100) : 0;
          return (
            <div className="race-peer" key={opponent.id}>
              <div className="lane">
                <div className="lane-info">
                  <span className="lane-avatar" dangerouslySetInnerHTML={{ __html: AVATARS[opponent.avatarIdx ?? 1] }} />
                  <span className="lane-name" title={opponent.name}>{opponent.name}</span>
                  <span className="lane-opp-badge">{opponent.departed ? 'LEFT' : 'FRIEND'}</span>
                </div>
                <div className="lane-bar">
                  <div className="lane-fill opp-fill" style={{ width: `${peerProgress}%` }} />
                </div>
                <span className="lane-wpm">{opponent.wpm || 0} WPM</span>
              </div>
              {mode === 'friend' && (
                <dl className="race-peer-stats" aria-label={`${opponent.name}'s race stats`}>
                  <div><dt>Accuracy</dt><dd>{opponent.accuracy ?? 100}%</dd></div>
                  <div><dt>Score</dt><dd>{opponent.score ?? 0}</dd></div>
                  <div><dt>Combo</dt><dd>{opponent.combo ?? 0}</dd></div>
                  <div><dt>Time</dt><dd>{formatTime(opponent.elapsed ?? 0)}</dd></div>
                </dl>
              )}
              {opponent.departed && (
                <p className="race-departure" role="status">{opponent.name} left the race. You can keep typing.</p>
              )}
            </div>
          );
        })}
      </div>

      <YouTubePlayer
        videoId={lines.length ? track?.youtubeId : undefined}
        isPlaying={raceActive}
        raceStartTime={startTime}
        locked={mode !== 'solo' && roomSongLocked}
        shared={mode !== 'solo'}
        friendRace={mode === 'friend'}
        isHost={mode !== 'solo' && isHost}
        remoteMediaSync={remoteMediaSync}
        onTimeUpdate={handleYtTimeUpdate}
        onMediaAction={handleMediaAction}
        onHeartbeat={handleHostHeartbeat}
        onEnded={finishMatch}
        onAudioActivated={() => hiddenInputRef.current?.focus({ preventScroll: true })}
      />

      <div
        className="glass-card typing-stage"
        onClick={() => hiddenInputRef.current?.focus({ preventScroll: true })}
      >
        <div className="line-progress-bar">
          <div className="line-progress-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className="hud-grid">
          <div className="hud-item">
            <div className="hud-val">{wpm}</div>
            <div className="hud-label">WPM</div>
          </div>
          <div className="hud-item">
            <div className="hud-val hud-acc">{acc}%</div>
            <div className="hud-label">ACC</div>
          </div>
          <div className="hud-item">
            <div className="hud-val">{score}</div>
            <div className="hud-label">SCORE</div>
          </div>
          <div className="hud-item">
            <div className="hud-val hud-combo">{combo}</div>
            <div className="hud-label">COMBO</div>
          </div>
          <div className="hud-item">
            <div className="hud-val">{formatTime(elapsed)}</div>
            <div className="hud-label">TIME</div>
          </div>
        </div>

        <div className="line-counter">
          Line {Math.min(lineIdx + 1, lines.length)} / {lines.length}
        </div>

        <div className="lyric-display">
          <div ref={activeLineRef} className="active-line">{renderChars()}</div>
          <input
            ref={hiddenInputRef}
            id="hiddenTypingInput"
            className="hidden-input"
            type="text"
            aria-label="Type the lyrics"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            onBlur={() => arenaRef.current?.style.removeProperty('--keyboard-inset')}
            onInput={handleMobileInput}
          />
          <div className="next-line">{nextLine}</div>
        </div>

        {countdownNum !== null && countdownNum > 0 && (
          <div className="countdown-overlay">
            <div className="countdown-num">{countdownNum}</div>
          </div>
        )}
        {countdownNum === 0 && (
          <div className="countdown-overlay go-overlay">
            <div className="countdown-num go-text">GO!</div>
          </div>
        )}
      </div>
    </div>
  );
}
