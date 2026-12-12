import { useState } from 'react';
import { Play, Pause, Heart, Trash2, Clock } from 'lucide-react';
import type { Song } from '../types/music';
import { usePlayerStore } from '../stores/playerStore';
import { formatTime } from './AudioEngine';
import { SongArtwork } from './SongArtwork';
import { AudioVisualizer } from './AudioVisualizer';
import { PlaylistPickerMenu } from './PlaylistPickerMenu';

interface SongListProps {
  songs: Song[];
  onRefresh?: () => void;
  onRemoveFromPlaylist?: (song: Song) => Promise<unknown> | void;
  emptyMessage?: string;
}

export function SongList({
  songs,
  onRefresh,
  onRemoveFromPlaylist,
  emptyMessage = 'No songs found. Add a music folder in Settings and scan your library.',
}: SongListProps) {
  const {
    currentSong,
    isPlaying,
    favoriteOverrides,
    playSong,
    togglePlay,
    toggleFavorite,
  } = usePlayerStore();
  const [poppingId, setPoppingId] = useState<number | null>(null);

  const handleRowPlayClick = (song: Song) => {
    if (currentSong?.id === song.id) {
      togglePlay();
    } else {
      void playSong(song, songs);
    }
  };

  const handleFavorite = async (song: Song) => {
    setPoppingId(song.id);
    setTimeout(() => setPoppingId((prev) => (prev === song.id ? null : prev)), 320);
    try {
      await toggleFavorite(song);
      onRefresh?.();
    } catch (err) {
      console.error('Failed to toggle favorite:', err);
    }
  };

  if (songs.length === 0) {
    return (
      <div className="empty-state">
        <p>{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="song-list">
      <div className="song-row header muted small">
        <span className="col-index">#</span>
        <span>Title</span>
        <span className="col-album">Album</span>
        <span className="col-duration" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Clock size={13} />
        </span>
        <span style={{ textAlign: 'right' }}>Actions</span>
      </div>
      {songs.map((song, idx) => {
        const isCurrent = currentSong?.id === song.id;
        const favorited = Boolean(
          favoriteOverrides[song.id] !== undefined
            ? favoriteOverrides[song.id]
            : song.is_favorite,
        );

        return (
          <div
            key={song.id}
            className={`song-row ${isCurrent ? 'active' : ''}`}
            onDoubleClick={() => void playSong(song, songs)}
          >
            <button
              type="button"
              className={`icon-btn song-play-trigger ${isCurrent ? 'active' : ''}`}
              onClick={() => handleRowPlayClick(song)}
              title={isCurrent && isPlaying ? 'Pause' : 'Play'}
              aria-label={isCurrent && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
            >
              {isCurrent ? (
                <span className="song-eq-wrap">
                  <span className="eq-idle">
                    <AudioVisualizer isPlaying={isPlaying} variant="bars" />
                  </span>
                  <span className="eq-hover">
                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                  </span>
                </span>
              ) : (
                <span className="song-index-wrap">
                  <span className="song-index-num muted small">{idx + 1}</span>
                  <span className="song-index-play">
                    <Play size={15} />
                  </span>
                </span>
              )}
            </button>

            <div className="song-title-cell">
              <SongArtwork
                songId={song.id}
                artworkPath={song.artwork_path}
                alt={song.title}
                size={42}
                rounded={8}
              />
              <div className="song-title-text">
                <strong className={isCurrent ? 'accent-text' : ''}>{song.title}</strong>
                <div className="muted small song-sub">{song.artist_name || 'Unknown Artist'}</div>
              </div>
            </div>

            <div className="muted small col-album song-album-cell">
              {song.album_title || 'Unknown Album'}
            </div>

            <div className="muted small col-duration" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatTime(song.duration ?? 0)}
            </div>

            <div className="song-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={`icon-btn heart-btn ${favorited ? 'favorited' : ''} ${
                  poppingId === song.id ? 'pop' : ''
                }`}
                onClick={() => void handleFavorite(song)}
                title={favorited ? 'Remove from Favourites' : 'Add to Favourites'}
                aria-label={favorited ? 'Remove from Favourites' : 'Add to Favourites'}
                aria-pressed={favorited}
              >
                <Heart size={16} fill={favorited ? 'currentColor' : 'none'} />
              </button>

              <PlaylistPickerMenu songId={song.id} />

              {onRemoveFromPlaylist && (
                <button
                  type="button"
                  className="icon-btn danger-hover"
                  onClick={() => void onRemoveFromPlaylist(song)}
                  title="Remove from this playlist"
                  aria-label="Remove from this playlist"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
