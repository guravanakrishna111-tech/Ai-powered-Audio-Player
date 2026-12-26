import { useEffect, useRef } from 'react';
import { usePlayerStore } from '../stores/playerStore';

export function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const prevUrlRef = useRef<string | null>(null);
  const prevTrackSeqRef = useRef<number>(0);
  const prevSeekSeqRef = useRef<number>(0);
  const isSwitchingTrackRef = useRef(false);
  const loadGenRef = useRef<number>(0);
  // Guard against onTrackEnded firing multiple times for the same end event
  const isHandlingEndRef = useRef(false);

  const {
    audioUrl,
    trackSeq,
    seekRequest,
    isPlaying,
    volume,
    setCurrentTime,
    setDuration,
    setIsPlaying,
    resetPlaybackErrors,
    onTrackEnded,
    onTrackError,
  } = usePlayerStore();

  // ── Track load / restart (handles both new URLs and same-URL replays) ────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audioUrl === prevUrlRef.current && trackSeq === prevTrackSeqRef.current) return;

    const isSameUrl = audioUrl === prevUrlRef.current;
    const gen = ++loadGenRef.current;
    prevUrlRef.current = audioUrl;
    prevTrackSeqRef.current = trackSeq;
    isHandlingEndRef.current = false;

    if (!audioUrl) {
      isSwitchingTrackRef.current = false;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }

    isSwitchingTrackRef.current = true;
    if (isSameUrl) {
      audio.currentTime = 0;
    } else {
      audio.src = audioUrl;
      audio.load();
    }

    if (isPlaying) {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (gen === loadGenRef.current) {
              isSwitchingTrackRef.current = false;
            }
          })
          .catch((err: unknown) => {
            if (gen !== loadGenRef.current) return;
            isSwitchingTrackRef.current = false;
            const name = err instanceof Error ? err.name : '';
            if (name !== 'AbortError') {
              console.error('Audio playback failed:', err, 'URL:', audioUrl);
              setIsPlaying(false);
            }
          });
      }
    } else {
      isSwitchingTrackRef.current = false;
    }
  // isPlaying intentionally omitted: play/pause toggles on an existing track
  // are handled by the separate effect below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl, trackSeq]);

  // ── Play / pause toggle for the same track ───────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (isSwitchingTrackRef.current) return;

    if (isPlaying) {
      if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            if (name !== 'AbortError') {
              console.warn('Playback toggle error:', err);
              setIsPlaying(false);
            }
          });
        }
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  }, [isPlaying, setIsPlaying, audioUrl]);

  // ── Volume ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = Math.max(0, Math.min(1, volume));
  }, [volume]);

  // ── Explicit Seeking ──────────────────────────────────────────────────────
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || seekRequest.seq === prevSeekSeqRef.current) return;
    prevSeekSeqRef.current = seekRequest.seq;
    if (Number.isFinite(seekRequest.time)) {
      const maxTime = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seekRequest.time;
      audio.currentTime = Math.max(0, Math.min(seekRequest.time, maxTime));
    }
  }, [seekRequest]);

  return (
    <audio
      ref={audioRef}
      preload="auto"
      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      onEnded={() => {
        if (isHandlingEndRef.current) return;
        isHandlingEndRef.current = true;
        void onTrackEnded().finally(() => {
          setTimeout(() => {
            isHandlingEndRef.current = false;
          }, 300);
        });
      }}
      onPlay={() => {
        isSwitchingTrackRef.current = false;
        resetPlaybackErrors();
        setIsPlaying(true);
      }}
      onPause={() => {
        if (!isSwitchingTrackRef.current) {
          setIsPlaying(false);
        }
      }}
      onError={(e) => {
        isSwitchingTrackRef.current = false;
        isHandlingEndRef.current = false;
        const err = e.currentTarget.error;
        const src = e.currentTarget.src;
        if (err && src) {
          console.error('Audio element error:', err.code, '-', err.message, '| URL:', src);
          void onTrackError();
        }
      }}
    />
  );
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
