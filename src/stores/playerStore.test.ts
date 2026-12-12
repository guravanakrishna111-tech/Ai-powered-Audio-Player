import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecommendationResponse, Song } from '../types/music';

const mockGetRecommendations = vi.fn<(songId: number, limit?: number) => Promise<RecommendationResponse>>();
const mockRecordPlay = vi.fn<(songId: number) => Promise<{ ok: boolean }>>();
const mockToggleFavorite = vi.fn<(songId: number) => Promise<{ song_id: number; is_favorite: boolean }>>();

vi.mock('../api/client', () => ({
  api: {
    getRecommendations: (songId: number, limit?: number) => mockGetRecommendations(songId, limit),
    recordPlay: (songId: number) => mockRecordPlay(songId),
    toggleFavorite: (songId: number) => mockToggleFavorite(songId),
  },
  toPlayableUrl: vi.fn(async (_filePath: string, songId?: number) => `http://127.0.0.1:8765/api/songs/${songId}/stream`),
}));

import { usePlayerStore } from './playerStore';

function makeSong(id: number, title = `Song ${id}`): Song {
  return {
    id,
    file_path: `C:/music/song_${id}.mp3`,
    title,
    duration: 180,
    track_number: id,
    disc_number: 1,
    artwork_path: null,
    is_favorite: 0,
    play_count: 0,
    analysis_status: 'complete',
    artist_id: id,
    artist_name: `Artist ${id}`,
    album_id: id,
    album_title: `Album ${id}`,
    album_year: 2024,
  };
}

function makeRecResponse(source: Song, recs: Song[]): RecommendationResponse {
  return {
    song_id: source.id,
    source_song: source,
    recommendations: recs.map((song, idx) => ({
      rank: idx + 1,
      score: 0.9 - idx * 0.05,
      reasons: ['Similar mood'],
      breakdown: { audio: 0.9 },
      song,
    })),
    candidate_count: recs.length,
    latency_ms: 5,
    algorithm_version: 'test',
    config_version: 'test',
    weights: {},
  };
}

describe('usePlayerStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordPlay.mockResolvedValue({ ok: true });
    usePlayerStore.setState({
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
      favoriteOverrides: {},
    });
  });

  it('toggles between sequential and ai playback modes', () => {
    expect(usePlayerStore.getState().playMode).toBe('sequential');
    usePlayerStore.getState().togglePlayMode();
    expect(usePlayerStore.getState().playMode).toBe('ai');
    usePlayerStore.getState().togglePlayMode();
    expect(usePlayerStore.getState().playMode).toBe('sequential');
  });

  it('plays in relative list order in sequential mode and stops at the end when repeat is off', async () => {
    const songs = [makeSong(1), makeSong(2), makeSong(3)];
    await usePlayerStore.getState().setQueue(songs, 0);

    expect(usePlayerStore.getState().currentSong?.id).toBe(1);

    await usePlayerStore.getState().next();
    expect(usePlayerStore.getState().currentSong?.id).toBe(2);
    expect(mockGetRecommendations).not.toHaveBeenCalled();

    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);

    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);
  });

  it('wraps in sequential mode when repeat is all, and increments trackSeq for repeat one', async () => {
    const songs = [makeSong(1), makeSong(2)];
    await usePlayerStore.getState().setQueue(songs, 1);
    usePlayerStore.setState({ repeat: 'all' });

    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(1);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    usePlayerStore.setState({ repeat: 'one' });
    const prevTrackSeq = usePlayerStore.getState().trackSeq;
    const prevSeekSeq = usePlayerStore.getState().seekRequest.seq;
    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(1);
    expect(usePlayerStore.getState().isPlaying).toBe(true);
    expect(usePlayerStore.getState().trackSeq).toBe(prevTrackSeq + 1);
    expect(usePlayerStore.getState().seekRequest.seq).toBe(prevSeekSeq + 1);
  });

  it('plays AI-recommended song in ai mode and avoids two-song loops', async () => {
    const s1 = makeSong(1);
    const s2 = makeSong(2);
    const s3 = makeSong(3);
    const s4 = makeSong(4);

    // s1's best match is s2; s2's #1 best match is s1 again (classic 2-song loop), #2 is s3
    mockGetRecommendations.mockImplementation(async (songId) => {
      if (songId === 1) return makeRecResponse(s1, [s2, s3, s4]);
      if (songId === 2) return makeRecResponse(s2, [s1, s3, s4]);
      if (songId === 3) return makeRecResponse(s3, [s2, s1, s4]);
      return makeRecResponse(s4, [s1, s2, s3]);
    });

    await usePlayerStore.getState().setQueue([s1, s2, s3, s4], 0);
    usePlayerStore.getState().togglePlayMode(); // switch to 'ai'

    await usePlayerStore.getState().next();
    expect(usePlayerStore.getState().currentSong?.id).toBe(2);

    // Should NOT loop back to s1; must skip s1 and pick s3
    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);

    // Should skip both s2 and s1 and pick s4
    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(4);
  });

  it('uses least-recently-played fallback when all songs in a small library were played', async () => {
    const s1 = makeSong(1);
    const s2 = makeSong(2);
    const s3 = makeSong(3);

    mockGetRecommendations.mockImplementation(async (songId) => {
      if (songId === 1) return makeRecResponse(s1, [s2, s3]);
      if (songId === 2) return makeRecResponse(s2, [s1, s3]);
      // From s3, s2 is ranked above s1, but s1 was heard longer ago than s2!
      return makeRecResponse(s3, [s2, s1]);
    });

    await usePlayerStore.getState().setQueue([s1, s2, s3], 0);
    usePlayerStore.getState().togglePlayMode();

    await usePlayerStore.getState().next(); // s1 -> s2
    await usePlayerStore.getState().next(); // s2 -> s3
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);

    // All 3 played ([1, 2, 3]); must pick s1 (oldest), not s2 (which would ping-pong 3<->2)
    await usePlayerStore.getState().next();
    expect(usePlayerStore.getState().currentSong?.id).toBe(1);
  });

  it('preserves history in queue during AI mode so previous() returns to earlier songs', async () => {
    const s1 = makeSong(1);
    const s2 = makeSong(2);
    const s3 = makeSong(3);

    mockGetRecommendations.mockImplementation(async (songId) => {
      if (songId === 1) return makeRecResponse(s1, [s2, s3]);
      return makeRecResponse(s2, [s1, s3]);
    });

    await usePlayerStore.getState().setQueue([s1, s2, s3], 0);
    usePlayerStore.getState().togglePlayMode();

    await usePlayerStore.getState().next(); // s1 -> s2
    await usePlayerStore.getState().next(); // s2 -> s3
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);

    await usePlayerStore.getState().previous();
    expect(usePlayerStore.getState().currentSong?.id).toBe(2);

    await usePlayerStore.getState().previous();
    expect(usePlayerStore.getState().currentSong?.id).toBe(1);

    // At index 0, previous() restarts song 1 instead of wrapping to end
    await usePlayerStore.getState().previous();
    expect(usePlayerStore.getState().currentSong?.id).toBe(1);
  });

  it('falls back to sequential queue when AI recommendations fail', async () => {
    const songs = [makeSong(1), makeSong(2)];
    mockGetRecommendations.mockRejectedValueOnce(new Error('Backend offline'));

    await usePlayerStore.getState().setQueue(songs, 0);
    usePlayerStore.getState().togglePlayMode();

    await usePlayerStore.getState().onTrackEnded();
    expect(usePlayerStore.getState().currentSong?.id).toBe(2);
    expect(usePlayerStore.getState().isPlaying).toBe(true);
  });

  it('advances on track error and stops instead of looping infinitely if all tracks fail', async () => {
    const songs = [makeSong(1), makeSong(2)];
    await usePlayerStore.getState().setQueue(songs, 0);
    usePlayerStore.setState({ repeat: 'one' });

    // First error skips broken song 1 -> song 2 even with repeat='one'
    await usePlayerStore.getState().onTrackError();
    expect(usePlayerStore.getState().currentSong?.id).toBe(2);

    // Second consecutive error reaches queue length limit (2) and stops cleanly
    await usePlayerStore.getState().onTrackError();
    expect(usePlayerStore.getState().isPlaying).toBe(false);
  });

  it('ignores stale async recommendation responses when user skips rapidly', async () => {
    const s1 = makeSong(1);
    const s2 = makeSong(2);
    const s3 = makeSong(3);

    let resolveFirst!: (val: RecommendationResponse) => void;
    const firstPromise = new Promise<RecommendationResponse>((res) => {
      resolveFirst = res;
    });

    mockGetRecommendations
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(makeRecResponse(s1, [s3]));

    await usePlayerStore.getState().setQueue([s1, s2, s3], 0);
    usePlayerStore.getState().togglePlayMode();

    const firstNext = usePlayerStore.getState().next();
    const secondNext = usePlayerStore.getState().next();
    await secondNext;
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);

    // Late resolution of first call must NOT overwrite s3 with s2
    resolveFirst(makeRecResponse(s1, [s2]));
    await firstNext;
    expect(usePlayerStore.getState().currentSong?.id).toBe(3);
  });

  it('optimistically toggles favourite across currentSong and queue and rolls back on failure', async () => {
    const s1 = makeSong(1);
    await usePlayerStore.getState().setQueue([s1], 0);
    mockToggleFavorite.mockResolvedValueOnce({ song_id: 1, is_favorite: true });

    const nextState = await usePlayerStore.getState().toggleFavorite(s1);
    expect(nextState).toBe(true);
    expect(usePlayerStore.getState().currentSong?.is_favorite).toBe(1);
    expect(usePlayerStore.getState().queue[0].is_favorite).toBe(1);
    expect(usePlayerStore.getState().favoriteOverrides[1]).toBe(1);

    // Failure should revert optimistic change
    mockToggleFavorite.mockRejectedValueOnce(new Error('Network error'));
    await expect(usePlayerStore.getState().toggleFavorite(usePlayerStore.getState().currentSong!)).rejects.toThrow();
    expect(usePlayerStore.getState().currentSong?.is_favorite).toBe(1);
    expect(usePlayerStore.getState().favoriteOverrides[1]).toBe(1);
  });
});
