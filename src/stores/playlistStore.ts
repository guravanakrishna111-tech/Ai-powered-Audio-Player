import { create } from 'zustand';
import type { Playlist } from '../types/music';
import { api } from '../api/client';

interface PlaylistState {
  playlists: Playlist[];
  activePlaylist: Playlist | null;
  loading: boolean;
  error: string | null;

  fetchPlaylists: () => Promise<void>;
  fetchPlaylist: (playlistId: number) => Promise<Playlist | null>;
  clearActivePlaylist: () => void;
  createPlaylist: (payload: {
    name: string;
    description?: string | null;
    cover_image?: string | null;
  }) => Promise<Playlist>;
  updatePlaylist: (
    playlistId: number,
    payload: { name?: string; description?: string | null; cover_image?: string | null },
  ) => Promise<Playlist>;
  deletePlaylist: (playlistId: number) => Promise<void>;
  addSongToPlaylist: (playlistId: number, songId: number) => Promise<Playlist>;
  removeSongFromPlaylist: (playlistId: number, songId: number) => Promise<Playlist>;
}

function upsertPlaylist(list: Playlist[], updated: Playlist): Playlist[] {
  const exists = list.some((p) => p.id === updated.id);
  // Keep summary fields tidy without bloating list state with full song arrays
  const summary: Playlist = { ...updated, songs: undefined };
  if (!exists) return [summary, ...list];
  return list.map((p) => (p.id === updated.id ? summary : p));
}

export const usePlaylistStore = create<PlaylistState>((set) => ({
  playlists: [],
  activePlaylist: null,
  loading: false,
  error: null,

  fetchPlaylists: async () => {
    set({ loading: true, error: null });
    try {
      const res = await api.getPlaylists();
      set({ playlists: res.playlists, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load playlists',
      });
    }
  },

  fetchPlaylist: async (playlistId) => {
    set({ loading: true, error: null });
    try {
      const res = await api.getPlaylist(playlistId);
      set((state) => ({
        activePlaylist: res.playlist,
        playlists: upsertPlaylist(state.playlists, res.playlist),
        loading: false,
      }));
      return res.playlist;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load playlist',
      });
      return null;
    }
  },

  clearActivePlaylist: () => set({ activePlaylist: null }),

  createPlaylist: async (payload) => {
    const res = await api.createPlaylist(payload);
    set((state) => ({
      playlists: upsertPlaylist(state.playlists, res.playlist),
    }));
    return res.playlist;
  },

  updatePlaylist: async (playlistId, payload) => {
    const res = await api.updatePlaylist(playlistId, payload);
    set((state) => ({
      playlists: upsertPlaylist(state.playlists, res.playlist),
      activePlaylist:
        state.activePlaylist?.id === playlistId ? res.playlist : state.activePlaylist,
    }));
    return res.playlist;
  },

  deletePlaylist: async (playlistId) => {
    await api.deletePlaylist(playlistId);
    set((state) => ({
      playlists: state.playlists.filter((p) => p.id !== playlistId),
      activePlaylist:
        state.activePlaylist?.id === playlistId ? null : state.activePlaylist,
    }));
  },

  addSongToPlaylist: async (playlistId, songId) => {
    const res = await api.addSongToPlaylist(playlistId, songId);
    set((state) => ({
      playlists: upsertPlaylist(state.playlists, res.playlist),
      activePlaylist:
        state.activePlaylist?.id === playlistId ? res.playlist : state.activePlaylist,
    }));
    return res.playlist;
  },

  removeSongFromPlaylist: async (playlistId, songId) => {
    const res = await api.removeSongFromPlaylist(playlistId, songId);
    set((state) => ({
      playlists: upsertPlaylist(state.playlists, res.playlist),
      activePlaylist:
        state.activePlaylist?.id === playlistId ? res.playlist : state.activePlaylist,
    }));
    return res.playlist;
  },
}));
