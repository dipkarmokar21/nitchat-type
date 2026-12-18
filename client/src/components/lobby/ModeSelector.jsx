// ═══════════════════════════════════════════════════════════════
// ModeSelector — Solo / Friend mode cards
// ═══════════════════════════════════════════════════════════════
import useGameStore from '@/stores/gameStore';
import './ModeSelector.css';

const MODES = [
  {
    key: 'solo',
    badge: 'SOLO CHILL',
    title: 'Single Player',
    desc: 'Zero pressure. Type at your own pace, track WPM, combo & beat your personal best.',
  },
  {
    key: 'friend',
    badge: 'PRIVATE ROOM',
    title: 'Chill with Friend',
    desc: 'Share a private invite link, race with up to four players, and chat after the race.',
  },
];

export default function ModeSelector() {
  const { mode, setMode } = useGameStore();

  return (
    <div className="mode-grid">
      {MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          aria-pressed={mode === m.key}
          className={`mode-card ${mode === m.key ? 'selected' : ''}`}
          onClick={() => setMode(m.key)}
        >
          <span className="mode-badge">{m.badge}</span>
          <h3>{m.title}</h3>
          <p>{m.desc}</p>
        </button>
      ))}
    </div>
  );
}

