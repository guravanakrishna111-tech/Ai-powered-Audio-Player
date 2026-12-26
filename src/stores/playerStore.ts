import { create } from 'zustand';
import type { RepeatMode, Song } from '../types/music';
import { api, toPlayableUrl } from '../api/client';

export type PlayMode = 'sequential' | 'ai';

export interface SeekRequest {
  time: number;
  seq: number;
}

interface PlayerState {
  queue: Song[];
  queueIndex: number;
  currentSong: Song | null;
  audioUrl: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Controls how the next song is chosen: by list order or by AI similarity */
  playMode: PlayMode;
  /** Ring buffer of recently-played song IDs (oldest -> newest) used to break AI loops */
  recentlyPlayedIds: number[];
  /** Incremented whenever a track starts or restarts so AudioEngine handles same-URL replays */
  trackSeq: number;
  /** Explicit seek target + sequence so AudioEngine seeks accurately without fighting timeupdate */
  seekRequest: SeekRequest;
  /** Consecutive playback errors since the last track started playing cleanly */
  consecutiveErrors: number;
  /** Human-readable error message from the most recent playback failure */
  lastPlaybackError: string | null;
  /** Live optimistic favourite map (songId -> 0 | 1) synced across all views */
  favoriteOverrides: Record<number, number>;

  setQueue: (songs: Song[], startIndex?: number) => Promise<void>;
  playShuffled: (songs: Song[]) => Promise<void>;
  playSong: (song: Song, queue?: Song[]) => Promise<void>;
  toggleFavorite: (song: Song) => Promise<boolean>;
  isSongFavorite: (song: Song) => boolean;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  togglePlayMode: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setIsPlaying: (playing: boolean) => void;
  resetPlaybackErrors: () => void;
  onTrackEnded: () => Promise<void>;
  onTrackError: () => Promise<void>;
}

/** Maximum number of recent song IDs tracked to prevent AI loops */
const RECENTLY_PLAYED_LIMIT = 15;
/** Maximum history prefix kept in queue during AI playback so Previous works */
const MAX_HISTORY_PREFIX = 50;
/** Stop advancing after this many consecutive audio element errors */
const MAX_CONSECUTIVE_ERRORS = 5;

let latestPlayRequestId = 0;

function addRecentlyPlayed(existing: number[], songId: number): number[] {
  const updated = existing.filter((id) => id !== songId);
  updated.push(songId);
  if (updated.length > RECENTLY_PLAYED_LIMIT) updated.shift();
  return updated;
}

/**
 * Pick the next AI-recommended song while avoiding loops:
 * 1. Prefer the highest-ranked recommendation not in `recentlyPlayedIds`.
 * 2. If all recommendations were played recently (small library), pick the one
 *    heard longest ago (lowest index in `recentlyPlayedIds`, excluding current).
 */
function pickNextRecommendedSong(
  recs: Song[],
  recentlyPlayedIds: number[],
  currentSongId: number,
): Song | null {
  const candidates = recs.filter((s) => s.id !== currentSongId);
  const pool = candidates.length > 0 ? candidates : recs;
  if (pool.length === 0) return null;

  const fresh = pool.find((s) => !recentlyPlayedIds.includes(s.id));
  if (fresh) return fresh;

  let best = pool[0];
  let bestRecency = recentlyPlayedIds.indexOf(best.id);
  for (const song of pool.slice(1)) {
    const idx = recentlyPlayedIds.indexOf(song.id);
    if (idx < bestRecency) {
      best = song;
      bestRecency = idx;
    }
  }
  return best;
}

function applyFavoriteOverride(song: Song, overrides: Record<number, number>): Song {
  const override = overrides[song.id];
  return override !== undefined ? { ...song, is_favorite: override } : song;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  queueIndex: -1,
  currentSong: null,
  audioUrl: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.85,
  shuffle: false,
  repeat: 'off',
  playMode: 'sequential',
  recentlyPlayedIds: [],
  trackSeq: 0,
  seekRequest: { time: 0, seq: 0 },
  consecutiveErrors: 0,
  lastPlaybackError: null,
  favoriteOverrides: {},

  setQueue: async (songs, startIndex = 0) => {
    const reqId = ++latestPlayRequestId;
    const index = Math.max(0, Math.min(startIndex, songs.length - 1));
    if (songs.length === 0) {
      set({ queue: [], queueIndex: -1, currentSong: null, audioUrl: null, isPlaying: false });
      return;
    }
    const rawSong = songs[index];
    const url = await toPlayableUrl(rawSong.file_path, rawSong.id);
    if (reqId !== latestPlayRequestId) return;

    set((state) => {
      const syncedQueue = songs.map((s) => applyFavoriteOverride(s, state.favoriteOverrides));
      const song = syncedQueue[index];
      return {
        queue: syncedQueue,
        queueIndex: index,
        currentSong: song,
        audioUrl: url,
        isPlaying: true,
        currentTime: 0,
        duration: song.duration || 0,
        recentlyPlayedIds: addRecentlyPlayed(state.recentlyPlayedIds, song.id),
        trackSeq: state.trackSeq + 1,
        consecutiveErrors: 0,
        lastPlaybackError: null,
      };
    });
    void api.recordPlay(rawSong.id);
  },

  playShuffled: async (songs) => {
    if (songs.length === 0) return;
    const shuffled = [...songs];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    set({ shuffle: true });
    await get().setQueue(shuffled, 0);
  },

  playSong: async (song, queue) => {
    const songs = queue ?? get().queue;
    const index = songs.findIndex((s) => s.id === song.id);
    const activeQueue = queue ?? (index >= 0 ? songs : [...songs, song]);
    const activeIndex = index >= 0 ? index : activeQueue.length - 1;
    await get().setQueue(activeQueue, activeIndex);
  },

  isSongFavorite: (song) => {
    const override = get().favoriteOverrides[song.id];
    return Boolean(override !== undefined ? override : song.is_favorite);
  },

  /**
   * Optimistically toggles a song's favourite flag across currentSong, queue,
   * and favoriteOverrides, persists to SQLite via POST /api/songs/:id/favorite,
   * and reverts if the network call fails.
   */
  toggleFavorite: async (song) => {
    const prevValue = get().favoriteOverrides[song.id] ?? song.is_favorite ?? 0;
    const optimisticValue = prevValue ? 0 : 1;

    const applyValue = (value: number) => {
      set((state) => ({
        favoriteOverrides: { ...state.favoriteOverrides, [song.id]: value },
        currentSong:
          state.currentSong?.id === song.id
            ? { ...state.currentSong, is_favorite: value }
            : state.currentSong,
        queue: state.queue.map((item) =>
          item.id === song.id ? { ...item, is_favorite: value } : item,
        ),
      }));
    };

    applyValue(optimisticValue);

    try {
      const res = await api.toggleFavorite(song.id);
      const serverValue = res.is_favorite ? 1 : 0;
      applyValue(serverValue);
      return Boolean(serverValue);
    } catch (error) {
      applyValue(prevValue);
      throw error;
    }
  },

  togglePlay: () => {
    set((state) => ({ isPlaying: !state.isPlaying }));
  },

  pause: () => set({ isPlaying: false }),
  resume: () => set({ isPlaying: true }),

  /**
   * Advances to the next track.
   *
   * - In AI mode  -> fetch recommendations for the current song, skip recently
   *   played ones to break infinite loops, and keep the played history prefix
   *   in the queue so Previous still works.
   * - In sequential mode -> advance through the queue by index (or shuffle /
   *   repeat as configured).
   *
   * Falls back to sequential if the AI call fails or returns nothing usable.
   */
  next: async () => {
    const reqId = ++latestPlayRequestId;
    const { queue, queueIndex, playMode, currentSong, recentlyPlayedIds } = get();

    // ── AI mode ─────────────────────────────────────────────────────────────
    if (playMode === 'ai' && currentSong) {
      try {
        const response = await api.getRecommendations(currentSong.id, 10, recentlyPlayedIds);
        if (reqId !== latestPlayRequestId) return;

        const recs = response.recommendations.map((item) => item.song);
        const nextSong = pickNextRecommendedSong(recs, recentlyPlayedIds, currentSong.id);

        if (nextSong) {
          const historyStart = Math.max(0, queueIndex + 1 - MAX_HISTORY_PREFIX);
          const playedPrefix = queueIndex >= 0 ? queue.slice(historyStart, queueIndex + 1) : [currentSong];
          const prefixIds = new Set(playedPrefix.map((s) => s.id));
          const restOfRecs = recs.filter((s) => s.id !== nextSong.id && !prefixIds.has(s.id));
          const newQueue = [...playedPrefix, nextSong, ...restOfRecs];
          const newIndex = playedPrefix.length;

          const url = await toPlayableUrl(nextSong.file_path, nextSong.id);
          if (reqId !== latestPlayRequestId) return;

          set((state) => {
            const syncedQueue = newQueue.map((s) => applyFavoriteOverride(s, state.favoriteOverrides));
            const syncedSong = syncedQueue[newIndex];
            return {
              queue: syncedQueue,
              queueIndex: newIndex,
              currentSong: syncedSong,
              audioUrl: url,
              isPlaying: true,
              currentTime: 0,
              duration: syncedSong.duration || 0,
              recentlyPlayedIds: addRecentlyPlayed(state.recentlyPlayedIds, syncedSong.id),
              trackSeq: state.trackSeq + 1,
            };
          });
          void api.recordPlay(nextSong.id);
          return;
        }
      } catch {
        if (reqId !== latestPlayRequestId) return;
        console.warn('[PlayerStore] AI recommendation fetch failed; falling back to sequential.');
      }
    }

    // ── Sequential mode (also fallback for AI mode) ─────────────────────────
    const latest = get();
    if (latest.queue.length === 0) return;

    let nextIndex = latest.queueIndex;
    if (latest.shuffle) {
      let candidate = Math.floor(Math.random() * latest.queue.length);
      if (latest.queue.length > 1 && candidate === latest.queueIndex) {
        candidate = (candidate + 1) % latest.queue.length;
      }
      nextIndex = candidate;
    } else if (latest.queueIndex < latest.queue.length - 1) {
      nextIndex = latest.queueIndex + 1;
    } else if (latest.repeat === 'all') {
      nextIndex = 0;
    } else {
      set({ isPlaying: false });
      return;
    }

    const rawSong = latest.queue[nextIndex];
    const url = await toPlayableUrl(rawSong.file_path, rawSong.id);
    if (reqId !== latestPlayRequestId) return;

    set((state) => {
      const song = applyFavoriteOverride(rawSong, state.favoriteOverrides);
      return {
        queueIndex: nextIndex,
        currentSong: song,
        audioUrl: url,
        isPlaying: true,
        currentTime: 0,
        duration: song.duration || 0,
        recentlyPlayedIds: addRecentlyPlayed(state.recentlyPlayedIds, song.id),
        trackSeq: state.trackSeq + 1,
      };
    });
    void api.recordPlay(rawSong.id);
  },

  previous: async () => {
    const reqId = ++latestPlayRequestId;
    const { queue, queueIndex, currentTime } = get();
    if (queue.length === 0) return;

    // If more than 3 seconds in, restart the current song
    if (currentTime > 3 || queueIndex <= 0) {
      set((state) => ({
        currentTime: 0,
        isPlaying: true,
        seekRequest: { time: 0, seq: state.seekRequest.seq + 1 },
      }));
      return;
    }

    const prevIndex = queueIndex - 1;
    const rawSong = queue[prevIndex];
    const url = await toPlayableUrl(rawSong.file_path, rawSong.id);
    if (reqId !== latestPlayRequestId) return;

    set((state) => {
      const song = applyFavoriteOverride(rawSong, state.favoriteOverrides);
      return {
        queueIndex: prevIndex,
        currentSong: song,
        audioUrl: url,
        isPlaying: true,
        currentTime: 0,
        duration: song.duration || 0,
        recentlyPlayedIds: addRecentlyPlayed(state.recentlyPlayedIds, song.id),
        trackSeq: state.trackSeq + 1,
      };
    });
    void api.recordPlay(rawSong.id);
  },

  seek: (time) =>
    set((state) => ({
      currentTime: time,
      seekRequest: { time, seq: state.seekRequest.seq + 1 },
    })),

  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)) }),

  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),

  cycleRepeat: () =>
    set((state) => ({
      repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off',
    })),

  togglePlayMode: () =>
    set((state) => ({
      playMode: state.playMode === 'sequential' ? 'ai' : 'sequential',
    })),

  setCurrentTime: (time) => set({ currentTime: time }),
  setDuration: (duration) => set({ duration }),
  setIsPlaying: (playing) => set({ isPlaying: playing }),
  resetPlaybackErrors: () => {
    if (get().consecutiveErrors !== 0 || get().lastPlaybackError !== null) {
      set({ consecutiveErrors: 0, lastPlaybackError: null });
    }
  },

  /**
   * Called when the audio element fires its `ended` event.
   * Handles repeat='one' via trackSeq increment and otherwise delegates to `next()`.
   */
  onTrackEnded: async () => {
    const { repeat, currentSong } = get();

    if (repeat === 'one' && currentSong) {
      set((state) => ({
        currentTime: 0,
        isPlaying: true,
        trackSeq: state.trackSeq + 1,
        seekRequest: { time: 0, seq: state.seekRequest.seq + 1 },
      }));
      return;
    }

    await get().next();
  },

  /**
   * Called when the audio element fails to decode/stream the current track.
   * Advances to the next track unless too many consecutive tracks fail.
   */
  onTrackError: async () => {
    const { consecutiveErrors, queue, currentSong } = get();
    const nextErrorCount = consecutiveErrors + 1;
    const limit = Math.min(MAX_CONSECUTIVE_ERRORS, Math.max(1, queue.length));
    const title = currentSong?.title ? `"${currentSong.title}"` : 'Track';

    if (nextErrorCount >= limit) {
      set({
        isPlaying: false,
        consecutiveErrors: nextErrorCount,
        lastPlaybackError: `Unable to play ${title} (missing, corrupted, or unsupported file).`,
      });
      return;
    }

    set({
      consecutiveErrors: nextErrorCount,
      lastPlaybackError: `Skipped ${title} due to a playback error.`,
    });
    await get().next();
  },
}));
