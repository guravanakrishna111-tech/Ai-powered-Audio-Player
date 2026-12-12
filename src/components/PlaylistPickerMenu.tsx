import { useEffect, useRef, useState } from 'react';
import { Check, ListPlus, Plus } from 'lucide-react';
import { usePlaylistStore } from '../stores/playlistStore';
import './PlaylistPickerMenu.css';

interface PlaylistPickerMenuProps {
  songId: number;
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
}

export function PlaylistPickerMenu({
  songId,
  align = 'right',
  direction = 'down',
}: PlaylistPickerMenuProps) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    playlists,
    fetchPlaylists,
    createPlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
  } = usePlaylistStore();

  useEffect(() => {
    if (!open) return;
    if (playlists.length === 0) {
      void fetchPlaylists();
    }

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, playlists.length, fetchPlaylists]);

  const handleTogglePlaylist = async (playlistId: number, contains: boolean) => {
    setBusyId(playlistId);
    try {
      if (contains) {
        await removeSongFromPlaylist(playlistId, songId);
      } else {
        await addSongToPlaylist(playlistId, songId);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const created = await createPlaylist({ name: trimmed });
      await addSongToPlaylist(created.id, songId);
      setNewName('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="playlist-picker"
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`icon-btn ${open ? 'active' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        title="Add to playlist"
        aria-label="Add to playlist"
      >
        <ListPlus size={16} />
      </button>

      {open && (
        <div className={`playlist-popover align-${align} dir-${direction}`}>
          <div className="playlist-popover-title">Add to playlist</div>

          <div className="playlist-popover-list">
            {playlists.length === 0 ? (
              <div className="muted small" style={{ padding: '6px 8px' }}>
                No playlists yet. Create one below.
              </div>
            ) : (
              playlists.map((pl) => {
                const contains = pl.song_ids?.includes(songId) ?? false;
                return (
                  <button
                    type="button"
                    key={pl.id}
                    className={`playlist-popover-item ${contains ? 'checked' : ''}`}
                    disabled={busyId === pl.id}
                    onClick={() => void handleTogglePlaylist(pl.id, contains)}
                  >
                    <span className="playlist-popover-name">{pl.name}</span>
                    <span className="playlist-popover-check">
                      {contains ? <Check size={14} /> : <Plus size={14} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="playlist-popover-create">
            <input
              type="text"
              placeholder="New playlist name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleQuickCreate();
                }
              }}
            />
            <button
              type="button"
              className="playlist-popover-add-btn"
              disabled={!newName.trim() || creating}
              onClick={() => void handleQuickCreate()}
              title="Create and add"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
