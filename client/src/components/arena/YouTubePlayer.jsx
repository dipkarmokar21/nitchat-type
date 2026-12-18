// ═══════════════════════════════════════════════════════════════
// YouTubePlayer — Embedded YouTube IFrame API with Lock & Sync Seek
// ═══════════════════════════════════════════════════════════════
import { useCallback, useEffect, useRef, useState } from 'react';
import './YouTubePlayer.css';

const DEFAULT_VOLUME = 60;

export default function YouTubePlayer({
  videoId,
  isPlaying,
  raceStartTime = null,
  locked = false,
  shared = false,
  friendRace = false,
  isHost = false,
  remoteMediaSync = null,
  onTimeUpdate,
  onMediaAction,
  onHeartbeat,
  onEnded,
  onAudioActivated,
}) {
  const mountRef = useRef(null);
  const playerRef = useRef(null);
  const timeLoopRef = useRef(null);
  const lastTimeRef = useRef(0);
  const lastHeartbeatRef = useRef(0);
  const suppressSyncUntilRef = useRef(0);
  const didInitialSyncRef = useRef(false);
  const audioSettingsRef = useRef(null);
  const temporarilyMutedRef = useRef(false);
  const audioRequestedRef = useRef(false);
  const raceStartTimeRef = useRef(raceStartTime);
  raceStartTimeRef.current = raceStartTime;
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;
  const remoteRef = useRef(remoteMediaSync);
  remoteRef.current = remoteMediaSync;

  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onMediaActionRef = useRef(onMediaAction);
  onMediaActionRef.current = onMediaAction;
  const onHeartbeatRef = useRef(onHeartbeat);
  onHeartbeatRef.current = onHeartbeat;
  const onAudioActivatedRef = useRef(onAudioActivated);
  onAudioActivatedRef.current = onAudioActivated;

  const [statusText, setStatusText] = useState('YouTube Sync Ready');
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [volumeReady, setVolumeReady] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [audioNeedsGesture, setAudioNeedsGesture] = useState(false);

  useEffect(() => {
    setVolumeReady(false);
    setAutoplayBlocked(false);
    setAudioNeedsGesture(false);
    temporarilyMutedRef.current = false;
    audioRequestedRef.current = false;
    if (!videoId) {
      setUnavailable(true);
      setStatusText('Focus Audio Mode (No YouTube ID)');
      return;
    }

    setUnavailable(false);
    setStatusText('Connecting YouTube audio...');
    lastTimeRef.current = 0;

    let destroyed = false;
    let triedMutedAutoplay = false;
    let awaitingPlaybackPermission = false;

    const confirmAudio = (player) => {
      if (!awaitingPlaybackPermission && !audioRequestedRef.current && !temporarilyMutedRef.current) return;
      if (player.isMuted?.() !== false) return;
      awaitingPlaybackPermission = false;
      audioRequestedRef.current = false;
      temporarilyMutedRef.current = false;
      setAudioNeedsGesture(false);
      setAutoplayBlocked(false);
      if (mountRef.current?.contains(document.activeElement)) onAudioActivatedRef.current?.();
    };

    const initPlayer = () => {
      if (destroyed || !mountRef.current || !window.YT?.Player) return;

      if (playerRef.current?.destroy) {
        try { playerRef.current.destroy(); } catch {}
      }

      const playerVars = {
        enablejsapi: 1,
        autoplay: 0,
        controls: locked ? 0 : 1,
        disablekb: locked ? 1 : 0,
        rel: 0,
        playsinline: 1,
        origin: window.location.origin,
      };
      const iframe = document.createElement('iframe');
      iframe.title = 'YouTube song player';
      iframe.width = '100%';
      iframe.height = '100%';
      iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${new URLSearchParams(playerVars)}`;
      mountRef.current.replaceChildren(iframe);

      playerRef.current = new window.YT.Player(iframe, {
        events: {
          onReady: (ev) => {
            if (destroyed) return;
            setStatusText(locked ? 'YouTube Synced • 🔒 Locked' : 'YouTube Synced • Ready');
            const syncVolume = () => {
              const currentVolume = ev.target.getVolume?.();
              const currentMuted = ev.target.isMuted?.();
              if (Number.isFinite(currentVolume) && typeof currentMuted === 'boolean') {
                if (ev.target.getPlayerState?.() === window.YT.PlayerState.PLAYING || remoteRef.current?.isPlaying === false) {
                  confirmAudio(ev.target);
                }
                audioSettingsRef.current = { volume: currentVolume, muted: currentMuted && !temporarilyMutedRef.current };
                setVolume(currentVolume);
                setMuted(currentMuted);
              }
            };
            const previousAudio = audioSettingsRef.current;
            ev.target.setVolume?.(previousAudio?.volume ?? DEFAULT_VOLUME);
            if (previousAudio?.muted) ev.target.mute?.();
            else if (friendRace) ev.target.unMute?.();
            setVolumeReady(typeof ev.target.setVolume === 'function');
            if (playingRef.current) {
              try {
                suppressSyncUntilRef.current = Date.now() + 1200;
                const offset = raceStartTimeRef.current
                  ? Math.max(0, (Date.now() - raceStartTimeRef.current) / 1000)
                  : 0;
                const remote = !isHost && remoteRef.current;
                ev.target.seekTo(remote ? remote.time : offset, true);
                if (!remote || remote.isPlaying) ev.target.playVideo();
              } catch {}
            }
            clearInterval(timeLoopRef.current);
            timeLoopRef.current = setInterval(() => {
              try {
                syncVolume();
                if (typeof ev.target?.getCurrentTime !== 'function') return;
                const t = ev.target.getCurrentTime();
                onTimeUpdate?.(t);

                // Detect manual seek when unlocked
                if (!awaitingPlaybackPermission && !locked && Date.now() > suppressSyncUntilRef.current) {
                  const delta = Math.abs(t - lastTimeRef.current);
                  if (delta > 1.35) {
                    const playingNow = ev.target.getPlayerState?.() === window.YT?.PlayerState?.PLAYING;
                    onMediaActionRef.current?.({ time: t, isPlaying: playingNow });
                  }
                }

                // Host heartbeat every 1.5s to keep guest at exact same second
                const state = ev.target.getPlayerState?.();
                const states = window.YT?.PlayerState;
                if (isHost && !awaitingPlaybackPermission && Date.now() > suppressSyncUntilRef.current &&
                    (state === states?.PLAYING || state === states?.PAUSED) && Date.now() - lastHeartbeatRef.current > 1500) {
                  lastHeartbeatRef.current = Date.now();
                  const playingNow = ev.target.getPlayerState?.() === window.YT?.PlayerState?.PLAYING;
                  onHeartbeatRef.current?.({ time: t, isPlaying: playingNow });
                }
                lastTimeRef.current = t;
              } catch {}
            }, 200);
          },
          onStateChange: (ev) => {
            if (destroyed) return;
            if (ev.data === window.YT.PlayerState.PLAYING) {
              confirmAudio(ev.target);
              awaitingPlaybackPermission = false;
              setAutoplayBlocked(false);
              setStatusText(locked ? 'Playing • 🔒 Locked' : 'Playing Synced Track');
              // Catch up if buffering delayed one tab at match start
              if (!didInitialSyncRef.current && raceStartTimeRef.current) {
                didInitialSyncRef.current = true;
                const expectedSec = Math.max(0, (Date.now() - raceStartTimeRef.current) / 1000);
                const actualSec = ev.target.getCurrentTime?.() || 0;
                if (expectedSec < 15 && Math.abs(actualSec - expectedSec) > 0.8) {
                  suppressSyncUntilRef.current = Date.now() + 1200;
                  ev.target.seekTo(expectedSec, true);
                  lastTimeRef.current = expectedSec;
                  return;
                }
              }
              if (!locked && Date.now() > suppressSyncUntilRef.current) {
                const t = ev.target.getCurrentTime?.() || 0;
                onMediaActionRef.current?.({ time: t, isPlaying: true });
              }
            } else if (ev.data === window.YT.PlayerState.PAUSED) {
              setStatusText(locked ? 'Paused • 🔒 Locked' : 'Track Paused');
              if (!awaitingPlaybackPermission && !locked && Date.now() > suppressSyncUntilRef.current) {
                const t = ev.target.getCurrentTime?.() || 0;
                onMediaActionRef.current?.({ time: t, isPlaying: false });
              }
            } else if (ev.data === window.YT.PlayerState.ENDED) {
              setStatusText('Track Finished');
              onEndedRef.current?.();
            }
          },
          onAutoplayBlocked: ({ target }) => {
            if (!shared || destroyed || !playingRef.current) return;
            awaitingPlaybackPermission = true;
            setAudioNeedsGesture(true);
            if (!friendRace && !triedMutedAutoplay && (isHost || remoteRef.current?.isPlaying !== false)) {
              triedMutedAutoplay = true;
              temporarilyMutedRef.current = true;
              target.mute();
              target.playVideo();
            } else {
              setAutoplayBlocked(true);
            }
          },
          onError: () => {
            setUnavailable(true);
            setStatusText('Embed restricted — Focus Audio Active');
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        tag.onerror = () => {
          setUnavailable(true);
          setStatusText('Focus Audio Mode');
        };
        document.head.appendChild(tag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        initPlayer();
      };
    }

    return () => {
      destroyed = true;
      clearInterval(timeLoopRef.current);
      try { playerRef.current?.destroy(); } catch {}
      playerRef.current = null;
    };
  }, [videoId, locked, isHost, shared, friendRace]);

  // Auto-play at exact match start (0s or elapsed offset) when race starts
  useEffect(() => {
    if (!isPlaying && playerRef.current?.getPlayerState?.() === window.YT?.PlayerState?.PLAYING) {
      playerRef.current?.pauseVideo?.();
      return;
    }
    if (isPlaying && playerRef.current) {
      try {
        if (typeof playerRef.current.playVideo === 'function') {
          didInitialSyncRef.current = false;
          suppressSyncUntilRef.current = Date.now() + 1200;
          const offset = raceStartTime ? Math.max(0, (Date.now() - raceStartTime) / 1000) : 0;
          playerRef.current.seekTo?.(offset, true);
          lastTimeRef.current = offset;
          playerRef.current.playVideo();
        }
      } catch {}
    }
  }, [isPlaying]);

  // The host sends heartbeats. Either player can send controls when unlocked.
  useEffect(() => {
    if (!isPlaying || !remoteMediaSync || !playerRef.current || (isHost && remoteMediaSync.heartbeat)) return;
    try {
      const { time, isPlaying: remotePlaying, heartbeat } = remoteMediaSync;
      const current = playerRef.current.getCurrentTime?.() || 0;

      // For periodic heartbeats, only seek if drift > 1.1s
      if (heartbeat) {
        if (typeof time === 'number' && Math.abs(current - time) > 1.1) {
          suppressSyncUntilRef.current = Date.now() + 1000;
          playerRef.current.seekTo?.(time, true);
          lastTimeRef.current = time;
        }
      } else if (typeof time === 'number' && typeof playerRef.current.seekTo === 'function') {
        suppressSyncUntilRef.current = Date.now() + 1200;
        playerRef.current.seekTo(time, true);
        lastTimeRef.current = time;
      }
      const playing = playerRef.current.getPlayerState?.() === window.YT.PlayerState.PLAYING;
      if (remotePlaying && !playing && !autoplayBlocked && typeof playerRef.current.playVideo === 'function') {
        suppressSyncUntilRef.current = Date.now() + 1200;
        playerRef.current.playVideo();
      } else if (!remotePlaying && playing && typeof playerRef.current.pauseVideo === 'function') {
        suppressSyncUntilRef.current = Date.now() + 1200;
        playerRef.current.pauseVideo();
      }
    } catch {}
  }, [remoteMediaSync, isHost, isPlaying, autoplayBlocked]);

  const enableAudio = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    audioRequestedRef.current = true;
    player.unMute?.();
    if (remoteRef.current?.isPlaying !== false) player.playVideo?.();
  }, []);

  useEffect(() => {
    if (!audioNeedsGesture || !isPlaying) return;
    const onRaceGesture = (event) => {
      if (!event.isTrusted) return;
      if (event.type === 'keydown') {
        if (event.repeat || event.isComposing || event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey) return;
      } else {
        if (event.button !== 0 || (event.type === 'pointerdown') !== (event.pointerType === 'mouse')) return;
        if (!event.target.closest?.('.arena-page') || event.target.closest('.yt-controls, .yt-volume, button, a')) return;
      }
      enableAudio();
    };
    document.addEventListener('keydown', onRaceGesture, true);
    document.addEventListener('pointerdown', onRaceGesture, true);
    document.addEventListener('pointerup', onRaceGesture, true);
    return () => {
      document.removeEventListener('keydown', onRaceGesture, true);
      document.removeEventListener('pointerdown', onRaceGesture, true);
      document.removeEventListener('pointerup', onRaceGesture, true);
    };
  }, [audioNeedsGesture, isPlaying, enableAudio]);

  const handleTogglePlay = () => {
    if (locked) return;
    const p = playerRef.current;
    if (!p || typeof p.getPlayerState !== 'function') return;
    try {
      const t = p.getCurrentTime?.() || 0;
      if (p.getPlayerState() === window.YT.PlayerState.PLAYING) {
        p.pauseVideo();
        onMediaActionRef.current?.({ time: t, isPlaying: false });
      } else {
        p.playVideo();
        onMediaActionRef.current?.({ time: t, isPlaying: true });
      }
    } catch {}
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      if (playerRef.current) {
        next ? playerRef.current.mute() : playerRef.current.unMute();
      }
    } catch {}
  };

  const handleVolumeChange = (event) => {
    const nextVolume = Number(event.target.value);
    const player = playerRef.current;
    player?.setVolume?.(nextVolume);
    if (nextVolume > 0 && audioNeedsGesture) enableAudio();
    else if (nextVolume > 0 && muted) {
      player?.unMute?.();
      setMuted(false);
    }
    setVolume(nextVolume);
  };

  if (!videoId) return null;

  return (
    <div className="glass-card yt-card">
      <div className="yt-header">
        <div className="yt-status-left">
          <div className="yt-bars" aria-hidden="true">
            <span className="yt-bar b1" />
            <span className="yt-bar b2" />
            <span className="yt-bar b3" />
          </div>
          <span className="yt-status-text">{statusText}</span>
        </div>

        <div className="yt-controls">
          {locked ? (
            <span className="yt-lock-badge">Playback locked</span>
          ) : (
            <button type="button" className="yt-btn" onClick={handleTogglePlay}>
              Play / Pause
            </button>
          )}
          <button type="button" className="yt-btn" disabled={!volumeReady || unavailable}
            onPointerDown={(event) => { if (audioNeedsGesture && event.pointerType === 'mouse') enableAudio(); }}
            onPointerUp={(event) => { if (audioNeedsGesture && event.pointerType !== 'mouse') enableAudio(); }}
            onClick={audioNeedsGesture ? enableAudio : handleToggleMute}>
            {audioNeedsGesture ? 'Play with sound' : muted ? 'Unmute' : 'Mute'}
          </button>
          <button type="button" className="yt-btn" onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? 'Show Video' : 'Audio Only'}
          </button>
        </div>
      </div>

      <label className="yt-volume">
        <span>Volume</span>
        <input
          type="range"
          min="0"
          max="100"
        value={volume}
          disabled={!volumeReady || unavailable}
          onChange={handleVolumeChange}
        />
        <span aria-hidden="true">{volume}%</span>
      </label>

      {friendRace && audioNeedsGesture && (
        <p className="yt-audio-prompt" role="status">If sound doesn’t start, tap Play inside the YouTube player.</p>
      )}
      <div className={`yt-frame-wrap ${collapsed && !(friendRace && audioNeedsGesture) ? 'collapsed' : ''}`}>
        <div ref={mountRef} className="yt-mount" />
        {locked && !(friendRace && audioNeedsGesture) && <div className="yt-lock-shield" title="Playback is synchronized for this match" />}
        {unavailable && (
          <div className="yt-fallback">
            <p>YouTube embed unavailable for this video — racing in Focus Audio mode.</p>
          </div>
        )}
      </div>
    </div>
  );
}
