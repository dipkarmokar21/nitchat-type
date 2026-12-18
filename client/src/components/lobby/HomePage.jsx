// ═══════════════════════════════════════════════════════════════
// HomePage — YouTube Search, Mode Cards, Profile, Track Picker, Friend Room
// ═══════════════════════════════════════════════════════════════
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useGameStore from '@/stores/gameStore';
import api from '@/services/api';
import SongSearchBar from './SongSearchBar';
import ModeSelector from './ModeSelector';
import TrackPicker from './TrackPicker';
import FriendPanel from './FriendPanel';
import CustomTrackModal from '../ui/CustomTrackModal';
import { TypingGuide, TypingHeroCopy } from '../../seo/publicContent';
import './HomePage.css';

export default function HomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const store = useGameStore();
  const {
    mode, romanizeEnabled, syncMode,
    setRomanizeEnabled, setSyncMode,
    prepareRace, setOpponents, getSelectedTrack,
  } = store;

  useEffect(() => {
    const game = useGameStore.getState();
    if (game.mode !== 'friend' && game.roomCode && (game.raceActive || game.countdownNum !== null || game.result)) game.resetToLobby();
  }, []);


  useEffect(() => {
    const controller = new AbortController();
    api.getTracks(controller.signal).then(store.loadTracks).catch(() => {
      if (!controller.signal.aborted) store.showToast('Could not load shared tracks');
    });
    return () => controller.abort();
  }, []);

  // Auto-switch to friend mode if URL has ?room=
  useEffect(() => {
    const roomParam = searchParams.get('room');
    if (roomParam) {
      store.setMode('friend');
    }
  }, []);

  const handleStartSolo = () => {
    setOpponents([]);
    prepareRace();
    navigate('/race');
  };

  const selectedTrack = getSelectedTrack();

  return (
    <div className="home-page animate-fadeUp">
      {/* Hero + YouTube Song Search */}
      <div className="hero-section">
        <div className="hero-copy">
          <TypingHeroCopy />
          <div className="hero-play-actions">
            {mode === 'solo' && selectedTrack?.lines?.length > 0 && (
              <button type="button" className="btn-primary" onClick={handleStartSolo}>Play solo</button>
            )}
          </div>
          <SongSearchBar />
        </div>
        <a className="hero-deck" href="#race-tracks" aria-label={`Browse tracks. Selected: ${selectedTrack?.title}`}>
          <div className="hero-record" aria-hidden="true">
            <div className="hero-equalizer">
              {[18, 36, 53, 30, 42, 21].map((height, index) => (
                <i key={index} style={{ '--bar-height': `${height}px`, '--bar-delay': `${index * -110}ms` }} />
              ))}
            </div>
          </div>
          <div className="hero-deck-caption">
            <div><small>Selected track</small><strong>{selectedTrack?.title}</strong></div>
          </div>
        </a>
      </div>

      {/* Mode Selector */}
      <ModeSelector />

      {/* Private Friend Room Panel (when mode === 'friend') */}
      {mode === 'friend' && <FriendPanel />}

      {/* Song Grid */}
      <div className="song-section" id="race-tracks">
        <div className="song-header">
          <div>
            <h2>Choose a Race Track</h2>
            <p className="song-sub">Pick an English favorite or search YouTube to add a song.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`pill-btn ${romanizeEnabled ? 'active' : ''}`}
              onClick={() => setRomanizeEnabled(!romanizeEnabled)}
              title="Convert Bangla/Hindi/Korean/etc. into English-keyboard phonetics (Banglish/Hinglish)"
            >
              Banglish / Romanize: {romanizeEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`pill-btn ${syncMode === 'synced' ? 'active' : ''}`}
              onClick={() => setSyncMode(syncMode === 'synced' ? 'unsynced' : 'synced')}
              title="Sync lyrics line with YouTube playback or type freely"
            >
              Lyrics: {syncMode === 'synced' ? 'Synced' : 'Unsynced'}
            </button>
          </div>
        </div>
        <TrackPicker onPlay={mode === 'solo' ? handleStartSolo : undefined} />
      </div>

      <TypingGuide />
      <CustomTrackModal />
    </div>
  );
}
