// ═══════════════════════════════════════════════════════════════
// CustomTrackModal — Add custom lyrics / YouTube tracks
// ═══════════════════════════════════════════════════════════════
import { useLayoutEffect, useRef, useState } from 'react';
import useGameStore from '@/stores/gameStore';
import { extractYoutubeId } from '@/utils/helpers';
import './Modal.css';

export default function CustomTrackModal() {
  const { customModalOpen, setCustomModalOpen, saveTrack, showToast } = useGameStore();
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [ytLink, setYtLink] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [error, setError] = useState('');

  const dialog = useRef(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!customModalOpen) return;
    element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [customModalOpen]);

  if (!customModalOpen) return null;

  const handleSave = (event) => {
    event.preventDefault();
    const lines = lyrics.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 1) {
      setError('Paste at least one line of lyrics.');
      return;
    }
    const ytId = extractYoutubeId(ytLink);
    if (ytLink.trim() && !ytId) {
      setError('Enter a valid YouTube link or video ID.');
      return;
    }
    if (lines.length > 300 || lines.some(line => line.length > 500)) {
      setError('Use up to 300 lyric lines, with at most 500 characters each.');
      return;
    }
    const track = {
      id: 'custom-' + crypto.randomUUID(),
      title: title.trim() || 'Custom Track',
      artist: artist.trim() || 'User Upload',
      youtubeId: ytId,
      tag: 'Custom',
      lines,
    };
    const saved = saveTrack(track);
    setCustomModalOpen(false);
    setTitle('');
    setArtist('');
    setYtLink('');
    setLyrics('');
    setError('');
    if (saved) showToast(`Added "${track.title}"`);
  };

  return (
    <dialog ref={dialog} className="custom-track-dialog modal-box" aria-labelledby="custom-track-title"
      onCancel={(event) => { event.preventDefault(); setCustomModalOpen(false); }}
      onClick={(event) => { if (event.target === event.currentTarget) setCustomModalOpen(false); }}>
      <form onSubmit={handleSave}>
        <div className="modal-header">
          <h3 id="custom-track-title">Add Custom Track</h3>
          <button type="button" aria-label="Close custom track" className="pill-btn" onClick={() => setCustomModalOpen(false)}>✕</button>
        </div>

        <div className="input-group">
          <label htmlFor="custom-title">Track Title</label>
          <input id="custom-title" maxLength={200} className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Late Night Acoustic" />
        </div>

        <div className="input-group">
          <label htmlFor="custom-artist">Artist / Creator</label>
          <input id="custom-artist" maxLength={200} className="field" value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="e.g. Indie Session" />
        </div>

        <div className="input-group">
          <label htmlFor="custom-video">YouTube Link or Video ID (Optional)</label>
          <input id="custom-video" className="field" value={ytLink} onChange={(e) => setYtLink(e.target.value)} placeholder="https://youtube.com/watch?v=... or 11-char ID" />
        </div>

        <div className="input-group">
          <label htmlFor="custom-lyrics">Lyrics (one line per verse)</label>
          <textarea id="custom-lyrics" className="field textarea" value={lyrics} onChange={(e) => setLyrics(e.target.value)} rows={5} placeholder="Paste your lyrics lines here..." />
        </div>

        {error && <p role="alert">{error}</p>}
        <button type="submit" className="btn-primary">Save & Select Track</button>
      </form>
    </dialog>
  );
}

