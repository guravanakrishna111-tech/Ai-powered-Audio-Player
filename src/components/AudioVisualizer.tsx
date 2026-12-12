import { useMemo } from 'react';
import './AudioVisualizer.css';

interface AudioVisualizerProps {
  isPlaying: boolean;
  variant?: 'bars' | 'spectrum';
  barCount?: number;
  currentTime?: number;
  seed?: number;
}

export function AudioVisualizer({
  isPlaying,
  variant = 'bars',
  barCount,
  currentTime = 0,
  seed = 1,
}: AudioVisualizerProps) {
  const count = barCount ?? (variant === 'bars' ? 4 : 28);

  const bars = useMemo(() => {
    return Array.from({ length: count }, (_, idx) => {
      const phase = ((idx * 17 + seed * 13) % 100) / 100;
      const delay = -((idx % 7) * 0.14).toFixed(2);
      const duration = (0.55 + (idx % 5) * 0.11).toFixed(2);
      // Dynamic height envelope for spectrum when playing
      const wave =
        0.35 +
        0.55 *
          Math.abs(
            Math.sin((currentTime * 3.2 + idx * 0.55 + seed) * 0.9) *
              Math.cos(idx * 0.35 + phase * Math.PI),
          );
      return {
        idx,
        delay: `${delay}s`,
        duration: `${duration}s`,
        heightPct: isPlaying ? Math.round(wave * 100) : 16 + (idx % 4) * 6,
      };
    });
  }, [count, currentTime, isPlaying, seed]);

  if (variant === 'bars') {
    return (
      <div
        className={`eq-bars ${isPlaying ? 'playing' : 'paused'}`}
        aria-label={isPlaying ? 'Playing' : 'Paused'}
      >
        {bars.map((bar) => (
          <span
            key={bar.idx}
            className="eq-bar"
            style={{
              animationDelay: bar.delay,
              animationDuration: bar.duration,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={`spectrum-visualizer ${isPlaying ? 'playing' : 'paused'}`}
      aria-label="Audio visualizer"
    >
      {bars.map((bar) => (
        <span
          key={bar.idx}
          className="spectrum-bar"
          style={{
            height: `${bar.heightPct}%`,
            transitionDelay: `${(bar.idx % 4) * 12}ms`,
          }}
        />
      ))}
    </div>
  );
}
