import { useEffect, useState } from 'react';
import { Sidebar, type ViewId } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { AudioEngine } from './components/AudioEngine';
import { ProcessingBanner } from './components/ProcessingBanner';
import {
  HomePage,
  LibraryPage,
  ArtistsPage,
  AlbumsPage,
  PlaylistsPage,
  FavoritesPage,
  NowPlayingPage,
  SettingsPage,
  useProgressPolling,
} from './pages';
import { initApi } from './api/client';
import { usePlaylistStore } from './stores/playlistStore';

function renderView(view: ViewId, onNavigate: (v: ViewId) => void) {
  switch (view) {
    case 'home':
      return <HomePage onNavigate={onNavigate} />;
    case 'library':
      return <LibraryPage />;
    case 'artists':
      return <ArtistsPage />;
    case 'albums':
      return <AlbumsPage />;
    case 'playlists':
      return <PlaylistsPage onNavigate={onNavigate} />;
    case 'favorites':
      return <FavoritesPage onNavigate={onNavigate} />;
    case 'now-playing':
      return <NowPlayingPage onNavigate={onNavigate} />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <HomePage onNavigate={onNavigate} />;
  }
}

export default function App() {
  const [view, setView] = useState<ViewId>('home');
  const [ready, setReady] = useState(false);
  const { scan, processing } = useProgressPolling();
  const fetchPlaylists = usePlaylistStore((s) => s.fetchPlaylists);

  useEffect(() => {
    void initApi().then(() => {
      setReady(true);
      void fetchPlaylists();
    });
  }, [fetchPlaylists]);

  if (!ready) {
    return (
      <div className="empty-state" style={{ height: '100vh' }}>
        <p>Starting AI Audio Player...</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar activeView={view} onNavigate={setView} />
      <div className="main-content">
        <ProcessingBanner scan={scan} processing={processing} />
        <div key={view} className="page-transition">
          {renderView(view, setView)}
        </div>
      </div>
      <PlayerBar onNavigate={setView} />
      <AudioEngine />
    </div>
  );
}
