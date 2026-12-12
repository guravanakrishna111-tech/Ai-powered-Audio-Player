import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  FolderOpen,
  Sparkles,
  RefreshCw,
  Plus,
  Play,
  Pause,
  Music,
  Shuffle,
  Search,
  Heart,
  ListMusic,
  Pencil,
  Trash2,
  ArrowLeft,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  Playlist,
  ProcessingProgress,
  RecommendationItem,
  ScanProgress,
  Song,
} from '../types/music';
import { SongList } from '../components/SongList';
import { RecommendationRail } from '../components/RecommendationRail';
import { SongArtwork } from '../components/SongArtwork';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { PlaylistPickerMenu } from '../components/PlaylistPickerMenu';
import { formatTime } from '../components/AudioEngine';
import type { ViewId } from '../components/Sidebar';
import { usePlayerStore } from '../stores/playerStore';
import { usePlaylistStore } from '../stores/playlistStore';

interface NavProp {
  onNavigate?: (view: ViewId) => void;
}

export function HomePage({ onNavigate }: NavProp) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const { setQueue, playShuffled } = usePlayerStore();
  const playlists = usePlaylistStore((s) => s.playlists);

  const loadSongs = () => {
    void api.getSongs().then((res) => {
      setSongs(res.songs.slice(0, 16));
      setLoading(false);
    });
  };

  useEffect(() => {
    loadSongs();
  }, []);

  const handleQuickAdd = async () => {
    try {
      await api.scanWorkspace();
      loadSongs();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="page">
      <div className="page-header home-hero">
        <div>
          <h1>Home</h1>
          <p>Your local music library, analyzed with AI acoustic features & mood modeling.</p>
        </div>

        <div className="quick-flow-pills">
          <button type="button" className="btn secondary" onClick={() => onNavigate?.('library')}>
            Library
          </button>
          <button type="button" className="btn secondary" onClick={() => onNavigate?.('playlists')}>
            <ListMusic size={15} /> Playlists ({playlists.length})
          </button>
          <button type="button" className="btn secondary" onClick={() => onNavigate?.('favorites')}>
            <Heart size={15} /> Favourites
          </button>
        </div>
      </div>

      {songs.length > 0 ? (
        <div className="action-row">
          <button type="button" className="btn" onClick={() => void setQueue(songs, 0)}>
            <Play size={16} /> Play all songs
          </button>
          <button type="button" className="btn secondary" onClick={() => void playShuffled(songs)}>
            <Shuffle size={16} /> Shuffle
          </button>
        </div>
      ) : !loading ? (
        <div className="card" style={{ padding: 24, marginBottom: 24, maxWidth: 640 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={20} color="var(--accent)" /> Welcome to AI Audio Player
          </h3>
          <p className="muted" style={{ margin: '8px 0 16px' }}>
            No songs found in the player yet. Scan your music library or quickly import the workspace playlist.
          </p>
          <button type="button" className="btn" onClick={() => void handleQuickAdd()}>
            <FolderOpen size={16} /> Import "Audio folder"
          </button>
        </div>
      ) : null}

      <SongList songs={songs} onRefresh={loadSongs} />
    </div>
  );
}

export function LibraryPage() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [search, setSearch] = useState('');
  const [folderPathInput, setFolderPathInput] = useState('');
  const [showAddFolder, setShowAddFolder] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { setQueue, playShuffled } = usePlayerStore();

  const load = () => {
    void api.getSongs({ search: search || undefined }).then((res) => setSongs(res.songs));
  };

  useEffect(() => {
    load();
  }, [search]);

  const handleAddFolder = async () => {
    if (!folderPathInput.trim()) return;
    setBusy(true);
    setStatusMsg('Scanning folder...');
    try {
      await api.addFolder(folderPathInput.trim());
      await api.triggerScan();
      setStatusMsg('Folder added and scan initiated!');
      setFolderPathInput('');
      setShowAddFolder(false);
      setTimeout(load, 1000);
    } catch (e: any) {
      setStatusMsg(`Error: ${e?.message || 'Could not add folder'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAddWorkspace = async () => {
    setBusy(true);
    setStatusMsg('Scanning workspace "Audio folder"...');
    try {
      const res = await api.scanWorkspace();
      setStatusMsg(`Scan started for ${res.added.length ? res.added.join(', ') : 'Audio folder'}!`);
      setTimeout(load, 1200);
    } catch (e: any) {
      setStatusMsg(`Error: ${e?.message || 'Could not scan workspace'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTrainModel = async () => {
    setBusy(true);
    setStatusMsg('Training model on audio playlist...');
    try {
      await api.trainModel();
      setStatusMsg('AI Model training started in background! Check Settings for live progress.');
    } catch (e: any) {
      setStatusMsg(`Error: ${e?.message || 'Training failed'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header page-header-split">
        <div>
          <h1>Library</h1>
          <p className="muted">{songs.length} song{songs.length === 1 ? '' : 's'} available</p>
        </div>

        <div className="action-row" style={{ marginBottom: 0 }}>
          {songs.length > 0 && (
            <>
              <button type="button" className="btn" onClick={() => void setQueue(songs, 0)}>
                <Play size={16} /> Play All
              </button>
              <button type="button" className="btn secondary" onClick={() => void playShuffled(songs)}>
                <Shuffle size={16} /> Shuffle
              </button>
            </>
          )}
          <button type="button" className="btn secondary" onClick={() => setShowAddFolder(!showAddFolder)}>
            <Plus size={16} /> Add Folder
          </button>
          <button type="button" className="btn secondary" onClick={() => void handleQuickAddWorkspace()} disabled={busy}>
            <FolderOpen size={16} /> Import "Audio folder"
          </button>
          <button type="button" className="btn secondary" onClick={() => void handleTrainModel()} disabled={busy}>
            <Sparkles size={16} /> Train Model
          </button>
        </div>
      </div>

      {statusMsg && <div className="status-banner">{statusMsg}</div>}

      {showAddFolder && (
        <div className="card" style={{ padding: 16, marginBottom: 20, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            placeholder="Folder path (e.g. 'Audio folder' or C:\Music)..."
            value={folderPathInput}
            onChange={(e) => setFolderPathInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAddFolder();
            }}
            className="text-input"
            style={{ flex: 1, minWidth: 260 }}
          />
          <button type="button" className="btn" onClick={() => void handleAddFolder()} disabled={busy || !folderPathInput.trim()}>
            Add & Scan
          </button>
          <button type="button" className="btn secondary" onClick={() => setShowAddFolder(false)}>
            Cancel
          </button>
        </div>
      )}

      <div className="search-input-wrap">
        <Search size={16} className="search-input-icon" />
        <input
          placeholder="Search songs, artists, albums..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
          aria-label="Search library"
        />
      </div>

      {songs.length === 0 ? (
        <div className="card empty-state" style={{ padding: 40, textAlign: 'center' }}>
          <Music size={48} style={{ opacity: 0.4 }} />
          <h3>No songs found in your library</h3>
          <p className="muted">
            Click below to import the songs from your "Audio folder" or add your own music directory.
          </p>
          <button type="button" className="btn" onClick={() => void handleQuickAddWorkspace()} disabled={busy}>
            <FolderOpen size={16} /> Import "Audio folder" Now
          </button>
        </div>
      ) : (
        <SongList songs={songs} onRefresh={load} />
      )}
    </div>
  );
}

export function ArtistsPage() {
  const [artists, setArtists] = useState<{ id: number; name: string; song_count: number }[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<number | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);

  useEffect(() => {
    void api.getArtists().then((res) => setArtists(res.artists));
  }, []);

  useEffect(() => {
    if (selectedArtist) {
      void api.getSongs({ artist_id: selectedArtist }).then((res) => setSongs(res.songs));
    }
  }, [selectedArtist]);

  if (selectedArtist) {
    const artist = artists.find((a) => a.id === selectedArtist);
    return (
      <div className="page">
        <div className="page-header">
          <button type="button" className="btn secondary" onClick={() => setSelectedArtist(null)} style={{ marginBottom: 12 }}>
            <ArrowLeft size={16} /> Back
          </button>
          <h1>{artist?.name}</h1>
        </div>
        <SongList songs={songs} />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header"><h1>Artists</h1></div>
      {artists.length === 0 ? (
        <div className="card empty-state">
          <p>No artists found yet. Scan your music library to populate artists.</p>
        </div>
      ) : (
        <div className="card-grid">
          {artists.map((artist) => (
            <button type="button" key={artist.id} className="card" onClick={() => setSelectedArtist(artist.id)}>
              <strong>{artist.name}</strong>
              <div className="muted small">{artist.song_count} songs</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AlbumsPage() {
  const [albums, setAlbums] = useState<{ id: number; title: string; artist_name: string; song_count: number; artwork_path: string | null }[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<number | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);

  useEffect(() => {
    void api.getAlbums().then((res) => setAlbums(res.albums));
  }, []);

  useEffect(() => {
    if (selectedAlbum) {
      void api.getSongs({ album_id: selectedAlbum }).then((res) => setSongs(res.songs));
    }
  }, [selectedAlbum]);

  if (selectedAlbum) {
    const album = albums.find((a) => a.id === selectedAlbum);
    return (
      <div className="page">
        <div className="page-header">
          <button type="button" className="btn secondary" onClick={() => setSelectedAlbum(null)} style={{ marginBottom: 12 }}>
            <ArrowLeft size={16} /> Back
          </button>
          <h1>{album?.title}</h1>
          <p className="muted">{album?.artist_name}</p>
        </div>
        <SongList songs={songs} />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header"><h1>Albums</h1></div>
      {albums.length === 0 ? (
        <div className="card empty-state">
          <p>No albums found yet. Scan your music library to populate albums.</p>
        </div>
      ) : (
        <div className="card-grid">
          {albums.map((album) => (
            <button type="button" key={album.id} className="card album-card" onClick={() => setSelectedAlbum(album.id)}>
              <SongArtwork
                artworkPath={album.artwork_path}
                songId={null}
                alt={album.title}
                size={150}
                rounded={12}
                className="album-card-art"
              />
              <strong style={{ marginTop: 10, display: 'block' }}>{album.title}</strong>
              <div className="muted small">{album.artist_name} · {album.song_count} songs</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function FavoritesPage({ onNavigate }: NavProp) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const { favoriteOverrides, setQueue, playShuffled } = usePlayerStore();

  const load = () => {
    void api.getSongs({ favorites: true }).then((res) => {
      setSongs(res.songs);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
  }, []);

  // Immediately reflect optimistic unfavourite toggles from any view
  const visibleSongs = useMemo(
    () =>
      songs.filter((song) => {
        const override = favoriteOverrides[song.id];
        return override !== undefined ? Boolean(override) : Boolean(song.is_favorite);
      }),
    [songs, favoriteOverrides],
  );

  return (
    <div className="page">
      <div className="page-header page-header-split">
        <div>
          <h1>Favourites</h1>
          <p className="muted">
            {visibleSongs.length} favourite song{visibleSongs.length === 1 ? '' : 's'}
          </p>
        </div>
        {visibleSongs.length > 0 && (
          <div className="action-row" style={{ marginBottom: 0 }}>
            <button type="button" className="btn" onClick={() => void setQueue(visibleSongs, 0)}>
              <Play size={16} /> Play All
            </button>
            <button type="button" className="btn secondary" onClick={() => void playShuffled(visibleSongs)}>
              <Shuffle size={16} /> Shuffle
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="muted small">Loading favourites...</div>
      ) : visibleSongs.length === 0 ? (
        <div className="card empty-state">
          <Heart size={42} style={{ opacity: 0.45 }} />
          <h3>No favourite songs yet</h3>
          <p className="muted">Tap the heart icon on any song or in the player bar to save your favourites.</p>
          <button type="button" className="btn secondary" onClick={() => onNavigate?.('library')}>
            Browse Library
          </button>
        </div>
      ) : (
        <SongList songs={visibleSongs} onRefresh={load} />
      )}
    </div>
  );
}

interface PlaylistFormState {
  mode: 'create' | 'edit';
  playlistId?: number;
  name: string;
  description: string;
  coverImage: string;
}

export function PlaylistsPage({ onNavigate }: NavProp) {
  const {
    playlists,
    activePlaylist,
    loading,
    error,
    fetchPlaylists,
    fetchPlaylist,
    clearActivePlaylist,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    removeSongFromPlaylist,
  } = usePlaylistStore();
  const { setQueue, playShuffled } = usePlayerStore();

  const [form, setForm] = useState<PlaylistFormState | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  const openCreate = () => {
    setFormError(null);
    setForm({ mode: 'create', name: '', description: '', coverImage: '' });
  };

  const openEdit = (pl: Playlist) => {
    setFormError(null);
    setForm({
      mode: 'edit',
      playlistId: pl.id,
      name: pl.name,
      description: pl.description ?? '',
      coverImage: pl.cover_image ?? '',
    });
  };

  const handleCoverFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError('Cover image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => (prev ? { ...prev, coverImage: reader.result as string } : prev));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitForm = async () => {
    if (!form) return;
    const trimmed = form.name.trim();
    if (!trimmed) {
      setFormError('Playlist name is required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (form.mode === 'create') {
        const created = await createPlaylist({
          name: trimmed,
          description: form.description.trim() || null,
          cover_image: form.coverImage.trim() || null,
        });
        setForm(null);
        await fetchPlaylist(created.id);
      } else if (form.playlistId) {
        await updatePlaylist(form.playlistId, {
          name: trimmed,
          description: form.description.trim() || null,
          cover_image: form.coverImage.trim() || null,
        });
        setForm(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save playlist');
    } finally {
      setSaving(false);
    }
  };

  const handlePlayPlaylist = async (playlist: Playlist, shuffled: boolean) => {
    const full = playlist.songs ? playlist : await fetchPlaylist(playlist.id);
    const songs = full?.songs ?? [];
    if (songs.length === 0) return;
    if (shuffled) {
      await playShuffled(songs);
    } else {
      await setQueue(songs, 0);
    }
  };

  const handleConfirmDelete = async (playlistId: number) => {
    await deletePlaylist(playlistId);
    setConfirmDeleteId(null);
  };

  const renderModal = () =>
    form && (
      <div className="modal-backdrop" onClick={() => setForm(null)}>
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>{form.mode === 'create' ? 'Create Playlist' : 'Edit Playlist'}</h2>
            <button type="button" className="icon-btn" onClick={() => setForm(null)} aria-label="Close modal">
              <X size={18} />
            </button>
          </div>

          <div className="modal-body">
            <div className="playlist-cover-picker">
              <SongArtwork
                customCover={form.coverImage || null}
                size={84}
                rounded={14}
              />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label className="btn secondary" style={{ width: 'fit-content', fontSize: '0.85rem' }}>
                  <Upload size={14} /> Upload Cover Image
                  <input type="file" accept="image/*" hidden onChange={handleCoverFile} />
                </label>
                <input
                  type="text"
                  placeholder="Or paste an image URL (optional)"
                  value={form.coverImage.startsWith('data:') ? '' : form.coverImage}
                  onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                  className="text-input"
                />
                {form.coverImage && (
                  <button
                    type="button"
                    className="muted small"
                    style={{ textAlign: 'left' }}
                    onClick={() => setForm({ ...form, coverImage: '' })}
                  >
                    Remove cover
                  </button>
                )}
              </div>
            </div>

            <label className="field-label">
              Name *
              <input
                type="text"
                placeholder="e.g. Late Night Synthwave"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSubmitForm();
                }}
                className="text-input"
                autoFocus
              />
            </label>

            <label className="field-label">
              Description (optional)
              <textarea
                rows={3}
                placeholder="Mood, vibe, or notes..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="text-input"
              />
            </label>

            {formError && <div className="error-text small">{formError}</div>}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn secondary" onClick={() => setForm(null)}>
              Cancel
            </button>
            <button type="button" className="btn" disabled={saving} onClick={() => void handleSubmitForm()}>
              {saving ? 'Saving...' : form.mode === 'create' ? 'Create Playlist' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    );

  // ── Detail View ─────────────────────────────────────────────────────────────
  if (activePlaylist) {
    const playlistSongs = activePlaylist.songs ?? [];
    return (
      <div className="page">
        <button
          type="button"
          className="btn secondary"
          onClick={clearActivePlaylist}
          style={{ marginBottom: 20 }}
        >
          <ArrowLeft size={16} /> All Playlists
        </button>

        <div className="playlist-hero card">
          <SongArtwork
            customCover={activePlaylist.cover_image}
            songId={activePlaylist.preview_song_id}
            artworkPath={playlistSongs.find((s) => s.artwork_path)?.artwork_path ?? null}
            alt={activePlaylist.name}
            size={160}
            rounded={16}
          />
          <div className="playlist-hero-info">
            <span className="muted small" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Playlist
            </span>
            <h1 style={{ margin: '6px 0' }}>{activePlaylist.name}</h1>
            {activePlaylist.description && <p className="muted">{activePlaylist.description}</p>}
            <div className="muted small" style={{ marginTop: 8 }}>
              {playlistSongs.length} song{playlistSongs.length === 1 ? '' : 's'} ·{' '}
              {formatTime(activePlaylist.total_duration)}
            </div>

            <div className="action-row" style={{ marginTop: 16, marginBottom: 0 }}>
              <button
                type="button"
                className="btn"
                disabled={playlistSongs.length === 0}
                onClick={() => void setQueue(playlistSongs, 0)}
              >
                <Play size={16} /> Play All
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={playlistSongs.length === 0}
                onClick={() => void playShuffled(playlistSongs)}
              >
                <Shuffle size={16} /> Shuffle
              </button>
              <button type="button" className="btn secondary" onClick={() => openEdit(activePlaylist)}>
                <Pencil size={15} /> Rename / Edit
              </button>
              {confirmDeleteId === activePlaylist.id ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => void handleConfirmDelete(activePlaylist.id)}
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setConfirmDeleteId(activePlaylist.id)}
                >
                  <Trash2 size={15} /> Delete
                </button>
              )}
            </div>
          </div>
        </div>

        {playlistSongs.length === 0 ? (
          <div className="card empty-state" style={{ marginTop: 20 }}>
            <ListMusic size={40} style={{ opacity: 0.45 }} />
            <h3>This playlist is empty</h3>
            <p className="muted">Use the "Add to playlist" button on any song in your Library or Favourites.</p>
            <button type="button" className="btn secondary" onClick={() => onNavigate?.('library')}>
              Go to Library
            </button>
          </div>
        ) : (
          <div style={{ marginTop: 20 }}>
            <SongList
              songs={playlistSongs}
              onRemoveFromPlaylist={(song) => removeSongFromPlaylist(activePlaylist.id, song.id)}
            />
          </div>
        )}

        {renderModal()}
      </div>
    );
  }

  // ── Playlists Overview Grid ─────────────────────────────────────────────────
  return (
    <div className="page">
      <div className="page-header page-header-split">
        <div>
          <h1>Playlists</h1>
          <p className="muted">Organize your local tracks into custom collections.</p>
        </div>
        <button type="button" className="btn" onClick={openCreate}>
          <Plus size={16} /> New Playlist
        </button>
      </div>

      {error && <div className="status-banner">{error}</div>}

      {loading && playlists.length === 0 ? (
        <div className="muted small">Loading playlists...</div>
      ) : playlists.length === 0 ? (
        <div className="card empty-state">
          <ListMusic size={48} style={{ opacity: 0.45 }} />
          <h3>No playlists yet</h3>
          <p className="muted">Create your first playlist to group songs by mood, genre, or activity.</p>
          <button type="button" className="btn" onClick={openCreate}>
            <Plus size={16} /> Create Playlist
          </button>
        </div>
      ) : (
        <div className="playlist-grid">
          {playlists.map((pl) => (
            <div key={pl.id} className="card playlist-card" onClick={() => void fetchPlaylist(pl.id)}>
              <div className="playlist-card-cover">
                <SongArtwork
                  customCover={pl.cover_image}
                  songId={pl.preview_song_id}
                  artworkPath={pl.preview_song_id ? 'available' : null}
                  alt={pl.name}
                  size={170}
                  rounded={12}
                  className="playlist-card-art"
                />
                <button
                  type="button"
                  className="playlist-card-play"
                  title={`Play ${pl.name}`}
                  aria-label={`Play ${pl.name}`}
                  disabled={pl.song_count === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handlePlayPlaylist(pl, false);
                  }}
                >
                  <Play size={18} />
                </button>
              </div>

              <div className="playlist-card-body">
                <strong>{pl.name}</strong>
                {pl.description && <p className="muted small playlist-card-desc">{pl.description}</p>}
                <div className="muted small">
                  {pl.song_count} song{pl.song_count === 1 ? '' : 's'} · {formatTime(pl.total_duration)}
                </div>
              </div>

              <div className="playlist-card-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="icon-btn"
                  title="Rename / Edit playlist"
                  aria-label={`Edit ${pl.name}`}
                  onClick={() => openEdit(pl)}
                >
                  <Pencil size={15} />
                </button>
                {confirmDeleteId === pl.id ? (
                  <button
                    type="button"
                    className="btn danger"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={() => void handleConfirmDelete(pl.id)}
                  >
                    Delete?
                  </button>
                ) : (
                  <button
                    type="button"
                    className="icon-btn danger-hover"
                    title="Delete playlist"
                    aria-label={`Delete ${pl.name}`}
                    onClick={() => setConfirmDeleteId(pl.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {renderModal()}
    </div>
  );
}

export function NowPlayingPage({ onNavigate }: NavProp) {
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    playMode,
    favoriteOverrides,
    togglePlay,
    next,
    previous,
    seek,
    toggleShuffle,
    cycleRepeat,
    togglePlayMode,
    toggleFavorite,
    playSong,
  } = usePlayerStore();
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendationError, setRecommendationError] = useState<string | null>(null);
  const [candidateCount, setCandidateCount] = useState<number | undefined>(undefined);
  const [latencyMs, setLatencyMs] = useState<number | undefined>(undefined);
  const [popping, setPopping] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!currentSong) {
      setRecommendations([]);
      setRecommendationError(null);
      setCandidateCount(undefined);
      setLatencyMs(undefined);
      return;
    }

    setLoadingRecommendations(true);
    setRecommendationError(null);
    void api
      .getRecommendations(currentSong.id, 5)
      .then((response) => {
        if (cancelled) return;
        setRecommendations(response.recommendations);
        setCandidateCount(response.candidate_count);
        setLatencyMs(response.latency_ms);
      })
      .catch((error: Error) => {
        if (cancelled) return;
        setRecommendations([]);
        setRecommendationError(error.message);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRecommendations(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentSong?.id]);

  if (!currentSong) {
    return (
      <div className="page empty-state">
        <Music size={48} style={{ opacity: 0.4 }} />
        <h3>Nothing playing right now</h3>
        <p className="muted">Select a song from your Library, Playlists, or Favourites to start listening.</p>
        <button type="button" className="btn" onClick={() => onNavigate?.('library')}>
          Open Library
        </button>
      </div>
    );
  }

  const isFavorited = Boolean(
    favoriteOverrides[currentSong.id] !== undefined
      ? favoriteOverrides[currentSong.id]
      : currentSong.is_favorite,
  );
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleToggleFavorite = async () => {
    setPopping(true);
    setTimeout(() => setPopping(false), 320);
    await toggleFavorite(currentSong);
  };

  return (
    <div className="page now-playing-page">
      <div className="now-playing-stage card">
        <div className={`now-playing-art-wrap ${isPlaying ? 'playing' : ''}`}>
          <SongArtwork
            songId={currentSong.id}
            artworkPath={currentSong.artwork_path}
            alt={currentSong.title}
            size={240}
            rounded={20}
          />
        </div>

        <div className="now-playing-info">
          <div className="now-playing-title-row">
            <div>
              <h1>{currentSong.title}</h1>
              <p className="muted" style={{ fontSize: '1.05rem', margin: '4px 0 2px' }}>
                {currentSong.artist_name || 'Unknown Artist'}
              </p>
              <p className="muted small" style={{ margin: 0 }}>
                {currentSong.album_title || 'Unknown Album'}
                {currentSong.album_year ? ` · ${currentSong.album_year}` : ''}
              </p>
            </div>

            <div className="now-playing-quick-actions">
              <button
                type="button"
                className={`icon-btn heart-btn ${isFavorited ? 'favorited' : ''} ${popping ? 'pop' : ''}`}
                onClick={() => void handleToggleFavorite()}
                title={isFavorited ? 'Remove from Favourites' : 'Add to Favourites'}
                aria-label="Toggle favourite"
                aria-pressed={isFavorited}
              >
                <Heart size={20} fill={isFavorited ? 'currentColor' : 'none'} />
              </button>
              <PlaylistPickerMenu songId={currentSong.id} />
            </div>
          </div>

          <AudioVisualizer
            variant="spectrum"
            isPlaying={isPlaying}
            currentTime={currentTime}
            seed={currentSong.id}
          />

          <div className="now-playing-seek">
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
              aria-label="Track progress"
            />
            <span className="small muted time-label">{formatTime(duration)}</span>
          </div>

          <div className="now-playing-controls">
            <button
              type="button"
              className={`icon-btn ${shuffle ? 'active' : ''}`}
              onClick={toggleShuffle}
              title="Shuffle"
            >
              <Shuffle size={18} />
            </button>
            <button type="button" className="icon-btn" onClick={() => void previous()} title="Previous">
              <SkipBack size={22} />
            </button>
            <button type="button" className="play-btn" onClick={togglePlay} title={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={22} /> : <Play size={22} />}
            </button>
            <button type="button" className="icon-btn" onClick={() => void next()} title="Next">
              <SkipForward size={22} />
            </button>
            <button
              type="button"
              className={`icon-btn ${repeat !== 'off' ? 'active' : ''}`}
              onClick={cycleRepeat}
              title={`Repeat: ${repeat}`}
            >
              {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
            </button>
            <button
              type="button"
              className={`btn secondary`}
              style={{ marginLeft: 'auto', padding: '7px 14px', fontSize: '0.85rem' }}
              onClick={togglePlayMode}
            >
              <Sparkles size={14} /> {playMode === 'ai' ? 'AI Auto-Queue: On' : 'Sequential Mode'}
            </button>
          </div>
        </div>
      </div>

      <RecommendationRail
        recommendations={recommendations}
        loading={loadingRecommendations}
        error={recommendationError}
        candidateCount={candidateCount}
        latencyMs={latencyMs}
        onPlay={(song, queue) => {
          // Prepend the currently-playing song so "Previous" can go back to it
          const enrichedQueue =
            currentSong && !queue.some((s) => s.id === currentSong.id)
              ? [currentSong, ...queue]
              : queue;
          void playSong(song, enrichedQueue);
        }}
      />
    </div>
  );
}

export function SettingsPage() {
  const [folders, setFolders] = useState<{ id: number; path: string }[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [folderPathInput, setFolderPathInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { scan, processing } = useProgressPolling();

  const refresh = async () => {
    const [folderRes, settingsRes] = await Promise.all([api.getFolders(), api.getSettings()]);
    setFolders(folderRes.folders);
    setSettings(settingsRes);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleBrowseFolder = async () => {
    if (!window.electronAPI?.selectMusicFolders) {
      setStatusMessage('Desktop folder browser is available in the desktop app. Enter a folder path below.');
      return;
    }
    setBusy(true);
    try {
      const paths = await window.electronAPI.selectMusicFolders();
      for (const path of paths) {
        await api.addFolder(path);
      }
      await api.triggerScan();
      setStatusMessage(`Added and scanned ${paths.length} folder(s).`);
      await refresh();
    } catch (e: any) {
      setStatusMessage(`Error: ${e?.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomFolder = async () => {
    if (!folderPathInput.trim()) return;
    setBusy(true);
    setStatusMessage('Adding and scanning folder...');
    try {
      const res = await api.addFolder(folderPathInput.trim());
      await api.triggerScan();
      setStatusMessage(`Successfully added: ${res.added_path || folderPathInput.trim()}`);
      setFolderPathInput('');
      await refresh();
    } catch (e: any) {
      setStatusMessage(`Error: ${e?.message || 'Failed to add folder'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleScanWorkspace = async () => {
    setBusy(true);
    setStatusMessage('Scanning workspace "Audio folder"...');
    try {
      const res = await api.scanWorkspace();
      setStatusMessage(`Scanning workspace folder: ${res.added.join(', ') || 'Audio folder'}!`);
      await refresh();
    } catch (e: any) {
      setStatusMessage(`Error: ${e?.message || 'Failed to scan workspace'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTrainModel = async () => {
    setBusy(true);
    setStatusMessage('Training recommendation model and analyzing audio features...');
    try {
      await api.trainModel();
      setStatusMessage('AI Model training started! Features are being extracted and model updated.');
      await refresh();
    } catch (e: any) {
      setStatusMessage(`Error: ${e?.message || 'Training failed'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFolder = async (id: number) => {
    await api.removeFolder(id);
    await refresh();
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1>Settings</h1>
        <p>Manage music folders, AI audio feature extraction, privacy, and models.</p>
      </div>

      {statusMessage && <div className="status-banner">{statusMessage}</div>}

      <section style={{ marginBottom: 32 }}>
        <h2>Music folders</h2>
        <div className="action-row">
          <button type="button" className="btn" onClick={() => void handleBrowseFolder()} disabled={busy}>
            <FolderOpen size={16} /> Browse folder
          </button>
          <button type="button" className="btn secondary" onClick={() => void handleScanWorkspace()} disabled={busy}>
            <Sparkles size={16} /> Quick Add Workspace "Audio folder"
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, maxWidth: 540, marginBottom: 16 }}>
          <input
            placeholder="Or enter path (e.g. 'Audio folder' or C:\Music)..."
            value={folderPathInput}
            onChange={(e) => setFolderPathInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAddCustomFolder();
            }}
            className="text-input"
            style={{ flex: 1 }}
          />
          <button type="button" className="btn" onClick={() => void handleAddCustomFolder()} disabled={busy || !folderPathInput.trim()}>
            Add & Scan
          </button>
        </div>

        {folders.length > 0 && (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {folders.map((f) => (
              <li
                key={f.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  background: 'var(--bg-elevated)',
                  borderRadius: 6,
                  marginBottom: 6,
                }}
              >
                <span className="muted" style={{ wordBreak: 'break-all' }}>
                  {f.path}
                </span>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ fontSize: 12, padding: '4px 8px' }}
                  onClick={() => void handleRemoveFolder(f.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2>AI Model & Processing</h2>
        <p className="muted small" style={{ marginBottom: 16 }}>
          Extracts 13 MFCCs, Chroma harmony, BPM, loudness, spectral profiles, and estimates 9-dimensional mood distributions.
        </p>

        <div className="action-row">
          <button type="button" className="btn" onClick={() => void handleTrainModel()} disabled={busy}>
            <Sparkles size={16} /> Train & Update Model Now
          </button>
          <button type="button" className="btn secondary" onClick={() => void api.triggerScan().then(refresh)} disabled={busy}>
            <RefreshCw size={16} /> Re-scan library
          </button>
        </div>

        {scan && scan.is_scanning && (
          <div className="card" style={{ padding: 16, marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span>Scanning Folders:</span>
              <strong>
                {scan.scanned} / {scan.total_files} files
              </strong>
            </div>
            <div className="progress-bar" style={{ height: 8 }}>
              <span style={{ width: `${scan.total_files ? (scan.scanned / scan.total_files) * 100 : 0}%` }} />
            </div>
          </div>
        )}

        {processing && (
          <div className="card" style={{ padding: 16, marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span>Audio Analysis Coverage:</span>
              <strong>
                {processing.audio_analysis}% ({processing.total_songs} songs)
              </strong>
            </div>
            <div className="progress-bar" style={{ height: 8 }}>
              <span style={{ width: `${processing.audio_analysis}%` }} />
            </div>
          </div>
        )}

        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={Boolean(settings.background_analysis ?? true)}
            onChange={(e) => void api.updateSettings({ background_analysis: e.target.checked }).then(refresh)}
          />
          Automatic background audio feature extraction
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={Boolean(settings.enrichment_enabled ?? false)}
            onChange={(e) => void api.updateSettings({ enrichment_enabled: e.target.checked }).then(refresh)}
          />
          Online metadata enrichment (MusicBrainz)
        </label>
      </section>

      <section>
        <h2>Privacy & database</h2>
        <p className="muted small">All audio processing and model inference run completely offline on your device.</p>
        <div className="action-row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn secondary"
            onClick={() => void api.clearCache().then(() => setStatusMessage('Cache cleared.'))}
          >
            Clear cache
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() =>
              void api.resetDatabase().then(() => {
                setStatusMessage('Database reset.');
                void refresh();
              })
            }
          >
            Reset database
          </button>
        </div>
      </section>
    </div>
  );
}

export function useProgressPolling() {
  const [scan, setScan] = useState<ScanProgress | null>(null);
  const [processing, setProcessing] = useState<ProcessingProgress | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      void api.getScanProgress().then(setScan).catch(() => undefined);
      void api.getProcessingProgress().then(setProcessing).catch(() => undefined);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return { scan, processing };
}
