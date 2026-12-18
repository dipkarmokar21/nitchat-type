// ═══════════════════════════════════════════════════════════════
// Topbar — Sticky header with brand, sound toggle, avatar pill
// ═══════════════════════════════════════════════════════════════
import { useLocation } from 'react-router-dom';
import useGameStore from '@/stores/gameStore';
import { AVATARS } from '@/utils/constants';
import { playCorrectKey } from '@/utils/sound';
import './Topbar.css';

export default function Topbar() {
  const { pathname } = useLocation();
  const isArena = pathname.includes('/race');
  const { accountId, handle, avatarIdx, soundOn, toggleSound, setCustomModalOpen } = useGameStore();

  const handleToggleSfx = () => {
    const next = !soundOn;
    toggleSound();
    if (next) playCorrectKey(8);
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        {/* Brand */}
        <a className="brand" href="/">
          <div className="brand-dot">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </div>
          <div className="brand-text">
            Lyrics Typing<small>Powered by NitChat</small>
          </div>
        </a>

        {/* Controls */}
        <div className="top-actions">
          {!isArena && (
            <button className="pill-btn top-custom" aria-label="Custom Track" onClick={() => setCustomModalOpen(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span className="top-action-label">Custom Track</span>
            </button>
          )}

          <button className={`pill-btn ${soundOn ? 'active' : ''}`} onClick={handleToggleSfx} aria-label="Keystroke sound" aria-pressed={soundOn} title={soundOn ? 'Keystroke SFX: ON' : 'Keystroke SFX: OFF'}>
            {soundOn ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </svg>
            )}
            <span className="top-action-label">SFX</span>
          </button>

          {accountId && <div className="avatar-pill" title="Current player">
            <span className="avatar-mini" dangerouslySetInnerHTML={{ __html: AVATARS[avatarIdx] }} />
            <span className="avatar-name">{handle}</span>
          </div>}
        </div>
      </div>
    </header>
  );
}

