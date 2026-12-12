import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Playlist } from '../types/music';

const mockGetPlaylists = vi.fn<() => Promise<{ playlists: Playlist[] }>>();
const mockGetPlaylist = vi.fn<(id: number) => Promise<{ playlist: Playlist }>>();
const mockCreatePlaylist = vi.fn();
const mockUpdatePlaylist = vi.fn();
const mockDeletePlaylist = vi.fn();
const mockAddSongToPlaylist = vi.fn();
const mockRemoveSongFromPlaylist = vi.fn();

vi.mock('../api/client', () => ({
  api: {
    getPlaylists: () => mockGetPlaylists(),
    getPlaylist: (id: number) => mockGetPlaylist(id),
    createPlaylist: (payload: unknown) => mockCreatePlaylist(payload),
    updatePlaylist: (id: number, payload: unknown) => mockUpdatePlaylist(id, payload),
    deletePlaylist: (id: number) => mockDeletePlaylist(id),
    addSongToPlaylist: (pid: number, sid: number) => mockAddSongToPlaylist(pid, sid),
    removeSongFromPlaylist: (pid: number, sid: number) => mockRemoveSongFromPlaylist(pid, sid),
  },
}));

import { usePlaylistStore } from './playlistStore';

function makePlaylist(id: number, name: string, songIds: number[] = []): Playlist {
  return {
    id,
    name,
    description: null,
    cover_image: null,
    is_smart: 0,
    created_at: 1000,
    updated_at: 1000,
    song_count: songIds.length,
    total_duration: songIds.length * 180,
    song_ids: songIds,
    preview_song_id: songIds[0] ?? null,
    songs: [],
  };
}

describe('usePlaylistStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlaylistStore.setState({
      playlists: [],
      activePlaylist: null,
      loading: false,
      error: null,
    });
  });

  it('creates, renames, adds/removes songs, and deletes playlists', async () => {
    const created = makePlaylist(1, 'Focus');
    mockCreatePlaylist.mockResolvedValueOnce({ playlist: created });

    await usePlaylistStore.getState().createPlaylist({ name: 'Focus' });
    expect(usePlaylistStore.getState().playlists).toHaveLength(1);
    expect(usePlaylistStore.getState().playlists[0].name).toBe('Focus');

    const withSong = makePlaylist(1, 'Focus', [42]);
    mockAddSongToPlaylist.mockResolvedValueOnce({ playlist: withSong });
    await usePlaylistStore.getState().addSongToPlaylist(1, 42);
    expect(usePlaylistStore.getState().playlists[0].song_ids).toEqual([42]);

    const renamed = makePlaylist(1, 'Deep Focus', [42]);
    mockUpdatePlaylist.mockResolvedValueOnce({ playlist: renamed });
    await usePlaylistStore.getState().updatePlaylist(1, { name: 'Deep Focus' });
    expect(usePlaylistStore.getState().playlists[0].name).toBe('Deep Focus');

    const withoutSong = makePlaylist(1, 'Deep Focus', []);
    mockRemoveSongFromPlaylist.mockResolvedValueOnce({ playlist: withoutSong });
    await usePlaylistStore.getState().removeSongFromPlaylist(1, 42);
    expect(usePlaylistStore.getState().playlists[0].song_ids).toEqual([]);

    mockDeletePlaylist.mockResolvedValueOnce({ ok: true, playlist_id: 1 });
    await usePlaylistStore.getState().deletePlaylist(1);
    expect(usePlaylistStore.getState().playlists).toHaveLength(0);
  });
});
