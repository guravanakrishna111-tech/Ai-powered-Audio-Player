import {
  Home,
  Library,
  Users,
  Disc3,
  ListMusic,
  Heart,
  PlayCircle,
  Settings,
} from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';
import { usePlaylistStore } from '../stores/playlistStore';
import './Sidebar.css';

export type ViewId =
  | 'home'
  | 'library'
  | 'artists'
  | 'albums'
  | 'playlists'
  | 'favorites'
  | 'now-playing'
  | 'settings';

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
}

// Primary intuitive flow: Home -> Library -> Playlists -> Favourites -> Now Playing
const PRIMARY_NAV: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'favorites', label: 'Favourites', icon: Heart },
  { id: 'now-playing', label: 'Now Playing', icon: PlayCircle },
];

const SECONDARY_NAV: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'albums', label: 'Albums', icon: Disc3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ activeView, onNavigate }: SidebarProps) {
  const { currentSong, isPlaying } = usePlayerStore();
  const playlists = usePlaylistStore((s) => s.playlists);

  const renderItem = ({ id, label, icon: Icon }: { id: ViewId; label: string; icon: typeof Home }) => (
    <button
      type="button"
      key={id}
      className={`nav-item ${activeView === id ? 'active' : ''}`}
      onClick={() => onNavigate(id)}
    >
      <Icon size={18} />
      <span className="nav-label">{label}</span>
      {id === 'playlists' && playlists.length > 0 && (
        <span className="nav-badge">{playlists.length}</span>
      )}
      {id === 'now-playing' && currentSong && (
        <span className={`nav-live-dot ${isPlaying ? 'playing' : ''}`} aria-hidden="true" />
      )}
    </button>
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">♪</div>
        <div>
          <strong>AI Audio Player</strong>
          <span>Local-first music</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {PRIMARY_NAV.map(renderItem)}
        <div className="nav-divider" />
        {SECONDARY_NAV.map(renderItem)}
      </nav>
    </aside>
  );
}
