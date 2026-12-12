import { useEffect, useState } from 'react';
import { Music } from 'lucide-react';
import { toArtworkUrl } from '../api/client';

interface SongArtworkProps {
  songId?: number | null;
  artworkPath?: string | null;
  customCover?: string | null;
  alt?: string;
  size?: number;
  className?: string;
  rounded?: number;
}

export function SongArtwork({
  songId,
  artworkPath,
  customCover,
  alt = '',
  size = 44,
  className = '',
  rounded = 10,
}: SongArtworkProps) {
  const [src, setSrc] = useState<string | null>(customCover ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (customCover) {
      setSrc(customCover);
      return;
    }

    if (!artworkPath && !songId) {
      setSrc(null);
      return;
    }

    // Only request artwork endpoint if the song has artwork_path or an explicit preview songId
    if (!artworkPath && songId) {
      // Avoid 404 console spam when a song is known to have no artwork_path
      setSrc(null);
      return;
    }

    void (async () => {
      try {
        const url = await toArtworkUrl(artworkPath, songId ?? undefined);
        if (active) setSrc(url || null);
      } catch {
        if (active) setSrc(null);
      }
    })();

    return () => {
      active = false;
    };
  }, [artworkPath, songId, customCover]);

  const style = {
    width: size,
    height: size,
    borderRadius: rounded,
    flexShrink: 0,
  };

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        className={`artwork ${className}`}
        style={style}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className={`artwork artwork-placeholder ${className}`}
      style={style}
      aria-hidden="true"
    >
      <Music size={Math.max(14, Math.round(size * 0.42))} />
    </div>
  );
}
