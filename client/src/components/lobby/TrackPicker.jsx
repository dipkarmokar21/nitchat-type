// ═══════════════════════════════════════════════════════════════
// TrackPicker — Song card grid with cover art, vibe badge, & BPM
// ═══════════════════════════════════════════════════════════════
import { useState } from 'react';
import { X } from 'lucide-react';
import api from '@/services/api';
import useGameStore from '@/stores/gameStore';
import './TrackPicker.css';

const DEFAULT_COVER = `<svg viewBox="0 0 120 120" style="width:100%;height:100%"><defs><linearGradient id="cCustom" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#A78BFA"/><stop offset="100%" stop-color="#0EA5E9"/></linearGradient></defs><rect width="120" height="120" fill="url(#cCustom)"/><circle cx="60" cy="60" r="24" fill="none" stroke="#FFF" stroke-width="2.5" stroke-dasharray="6 4"/><polygon points="55,48 74,60 55,72" fill="#FFF"/></svg>`;

export default function TrackPicker({ onPlay }) {
  const { tracks, savedIds, removeTrack, selectedTrackId, setSelectedTrack, saveTrack, showToast, setSyncMode } = useGameStore();

  const [loadingId, setLoadingId] = useState(null);

  async function selectTrack(track) {
    if (track.lines.length) {
      setSelectedTrack(track.id);
      onPlay?.();
      return;
    }
    setLoadingId(track.id);
    try {
      const lyrics = await api.fetchLyrics({ q: `${track.title} ${track.artist}`, title: track.title, artist: track.artist });
      if (!lyrics?.lines?.length) {
        showToast('Lyrics are unavailable for this song. Try another track or add your own lyrics.');
        return;
      }
      setSyncMode('unsynced');
      saveTrack({ ...track, lines: lyrics.lines, synced: lyrics.synced || [] });
      if (useGameStore.getState().mode === 'solo') onPlay?.();
    } catch {
      showToast('Could not load lyrics. Try again in a moment.');
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className={`track-grid${onPlay ? ' track-grid-playable' : ''}`}>
      {tracks.map((track) => {
        const isSelected = selectedTrackId === track.id;
        return (
          <div className="song-card-wrap" key={track.id}>
          <button
            aria-pressed={onPlay ? undefined : isSelected}
            aria-label={onPlay ? `Play ${track.title} by ${track.artist}` : undefined}
            type="button"
            className={`song-card ${isSelected ? 'selected' : ''}`}
            disabled={loadingId !== null}
            aria-busy={loadingId === track.id}
            onClick={() => selectTrack(track)}
          >
            <div className="song-cover-wrap">
              <div
                className="song-cover-svg"
                dangerouslySetInnerHTML={{ __html: track.coverSvg || DEFAULT_COVER }}
              />
              {/^[\w-]{11}$/.test(track.youtubeId || '') && (
                <img className="song-thumbnail" alt="" loading="lazy" decoding="async"
                  src={`https://i.ytimg.com/vi/${track.youtubeId}/mqdefault.jpg`}
                  onError={(event) => { event.currentTarget.hidden = true; }} />
              )}
              {onPlay && (
                <span className="song-play-overlay" aria-hidden="true">
                  <span className="song-play-icon">
                    {loadingId === track.id ? (
                      <span className="song-play-spinner" />
                    ) : (
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                        <path d="M8 4.8a.8.8 0 0 0-1.2.7v13a.8.8 0 0 0 1.2.7l10.5-6.5a.8.8 0 0 0 0-1.4Z" />
                      </svg>
                    )}
                  </span>
                </span>
              )}
              {!onPlay && <span className="song-vibe-badge">{loadingId === track.id ? 'Loading lyrics' : track.tag}</span>}
              {!onPlay && isSelected && (
                <span className="song-check-badge">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
              )}
            </div>

            <div className="song-info">
              <h4>{track.title}</h4>
              <span className="song-artist">{track.artist}</span>
            </div>

            {!onPlay && (
              <div className="song-footer">
                <span className="song-bpm">{track.bpm || (track.youtubeId ? 'YouTube' : 'Custom')}</span>
                <span className="song-lines">{track.lines.length ? `${track.lines.length} lines` : 'Load lyrics'}</span>
              </div>
            )}
          </button>
          {savedIds.has(track.id) && (
            <button type="button" className="track-remove" aria-label={`Remove ${track.title} from saved tracks`}
              title="Remove from saved tracks" onClick={() => removeTrack(track.id)}><X size={18} /></button>
          )}
          </div>
        );
      })}
    </div>
  );
}
