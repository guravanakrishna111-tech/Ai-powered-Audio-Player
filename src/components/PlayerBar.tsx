import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  Heart,
  Sparkles,
  List,
  Maximize2,
  AlertCircle,
  RotateCcw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePlayerStore } from '../stores/playerStore';
import { formatTime } from './AudioEngine';
import { SongArtwork } from './SongArtwork';
import { AudioVisualizer } from './AudioVisualizer';
import { PlaylistPickerMenu } from './PlaylistPickerMenu';
import type { ViewId } from './Sidebar';
import './PlayerBar.css';

interface PlayerBarProps {
  onNavigate?: (view: ViewId) => void;
}

export function PlayerBar({ onNavigate }: PlayerBarProps) {
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    shuffle,
    repeat,
    playMode,
    favoriteOverrides,
    lastPlaybackError,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    togglePlayMode,
    toggleFavorite,
    playSong,
    resetPlaybackErrors,
  } = usePlayerStore();
  const [popping, setPopping] = useState(false);

  const isAiMode = playMode === 'ai';
  const isFavorited = currentSong
    ? Boolean(
        favoriteOverrides[currentSong.id] !== undefined
          ? favoriteOverrides[currentSong.id]
          : currentSong.is_favorite,
      )
    : false;

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleToggleFavorite = async () => {
    if (!currentSong) return;
    setPopping(true);
    setTimeout(() => setPopping(false), 320);
    try {
      await toggleFavorite(currentSong);
    } catch (err) {
      console.error('Failed to toggle favorite from PlayerBar:', err);
    }
  };

  return (
    <footer className="player-bar">
      {lastPlaybackError && (
        <div className="player-error-banner" role="alert">
          <AlertCircle size={15} className="player-error-icon" />
          <span className="player-error-text">{lastPlaybackError}</span>
          {currentSong && (
            <button
              type="button"
              className="player-error-btn"
              onClick={() => {
                resetPlaybackErrors();
                void playSong(currentSong);
              }}
              title="Retry playing this track"
            >
              <RotateCcw size={13} />
              <span>Retry</span>
            </button>
          )}
          <button
            type="button"
            className="player-error-close"
            onClick={resetPlaybackErrors}
            aria-label="Dismiss playback error"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className="player-track">
        {currentSong ? (
          <>
            <button
              type="button"
              className="player-track-link"
              onClick={() => onNavigate?.('now-playing')}
              title="Open Now Playing"
            >
              <SongArtwork
                songId={currentSong.id}
                artworkPath={currentSong.artwork_path}
                alt={currentSong.title}
                size={52}
                rounded={10}
              />
              <div className="player-track-meta">
                <div className="player-track-title-row">
                  <strong>{currentSong.title}</strong>
                  <AudioVisualizer isPlaying={isPlaying} variant="bars" />
                </div>
                <div className="muted small player-track-sub">
                  {currentSong.artist_name || 'Unknown Artist'} · {currentSong.album_title || 'Unknown Album'}
                </div>
              </div>
            </button>

            <div className="player-track-actions">
              <button
                type="button"
                className={`icon-btn heart-btn ${isFavorited ? 'favorited' : ''} ${popping ? 'pop' : ''}`}
                onClick={() => void handleToggleFavorite()}
                title={isFavorited ? 'Remove from Favourites' : 'Add to Favourites'}
                aria-label={isFavorited ? 'Remove from Favourites' : 'Add to Favourites'}
                aria-pressed={isFavorited}
              >
                <Heart size={18} fill={isFavorited ? 'currentColor' : 'none'} />
              </button>

              <PlaylistPickerMenu songId={currentSong.id} align="left" direction="up" />

              <button
                type="button"
                className="icon-btn hide-mobile"
                onClick={() => onNavigate?.('now-playing')}
                title="Now Playing view"
                aria-label="Open Now Playing view"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          </>
        ) : (
          <span className="muted small">Select a song to start listening</span>
        )}
      </div>

      <div className="player-controls">
        <div className="control-buttons">
          <button
            type="button"
            className={`icon-btn ${shuffle ? 'active' : ''}`}
            onClick={toggleShuffle}
            title="Shuffle"
            aria-label="Toggle shuffle"
            aria-pressed={shuffle}
          >
            <Shuffle size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void previous()}
            title="Previous"
            aria-label="Previous track"
          >
            <SkipBack size={20} />
          </button>
          <button
            type="button"
            className="play-btn"
            onClick={togglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            disabled={!currentSong}
          >
            {isPlaying ? <Pause size={22} /> : <Play size={22} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void next()}
            title="Next"
            aria-label="Next track"
          >
            <SkipForward size={20} />
          </button>
          <button
            type="button"
            className={`icon-btn ${repeat !== 'off' ? 'active' : ''}`}
            onClick={cycleRepeat}
            title={`Repeat: ${repeat}`}
            aria-label={`Repeat mode: ${repeat}`}
          >
            {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        </div>

        <div className="seek-row">
          <span className="small muted time-label">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(e) => seek(Number(e.target.value))}
            className="seek-slider"
            style={{
              background: `linear-gradient(to right, var(--accent) ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
            }}
            aria-label="Seek progress"
          />
          <span className="small muted time-label">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="player-volume">
        <button
          type="button"
          className={`icon-btn play-mode-btn ${isAiMode ? 'active' : ''}`}
          onClick={togglePlayMode}
          title={
            isAiMode
              ? 'AI mode: next song chosen by AI similarity — click to switch to Sequential'
              : 'Sequential mode: plays in list order — click to switch to AI mode'
          }
          aria-label="Toggle AI or Sequential playback mode"
        >
          {isAiMode ? <Sparkles size={16} /> : <List size={16} />}
          <span className="play-mode-label">{isAiMode ? 'AI' : 'Seq'}</span>
        </button>

        <Volume2 size={18} className="hide-mobile" />
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="volume-slider hide-mobile"
          aria-label="Volume"
        />
      </div>
    </footer>
  );
}
