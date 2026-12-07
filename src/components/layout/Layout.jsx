import { lazy, Suspense, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth';
import { useMusicStore } from '../../stores/music';
import { useFavoritesStore } from '../../stores/favorites';
import { usePlaylistStore } from '../../stores/playlist';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useModalStore } from '../../stores/modals';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import MobileNav from './MobileNav';
import MiniPlayer from '../player/MiniPlayer';
const NowPlaying = lazy(() => import('../player/NowPlaying'));
const VideoDock = lazy(() => import('../player/VideoDock'));
const AddToPlaylistModal = lazy(() => import('../AddToPlaylistModal'));
const EditTrackModal = lazy(() => import('../EditTrackModal'));
import PageTransition from '../PageTransition';
import Toaster from '../ui/Toaster';
import GlobalAmbient from '../GlobalAmbient';

const Layout = () => {
  const user = useAuthStore((s) => s.user);
  const nowPlayingOpen = useMusicStore((s) => s.nowPlayingOpen);
  const isYt = useMusicStore((s) => s.currentTrack?.source === 'youtube');
  const hasAddModal = useModalStore((s) => !!s.addToPlaylistTrack);
  const hasEditModal = useModalStore((s) => !!s.editTrack);
  useKeyboardShortcuts();

  useEffect(() => {
    useMusicStore.getState().restoreSession();
  }, []);

  useEffect(() => {
    if (!user) return;
    useFavoritesStore.getState().load(user.id);
    usePlaylistStore.getState().loadUserPlaylists(user.id).catch(() => {});
  }, [user?.id]);

  return (
    <div className="kv-canvas fixed inset-0 flex p-0 sm:p-4 lg:p-6">
      <GlobalAmbient />
      <div className="kv-panel relative flex min-h-0 w-full flex-col overflow-hidden sm:rounded-kv-panel" inert={nowPlayingOpen}>
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main data-kv-main className="kv-scroll min-w-0 flex-1 overflow-y-auto px-4 pb-8 pt-2 sm:px-7 sm:pt-3">
            <PageTransition>
              <Suspense fallback={<p role="status" className="py-12 text-center">Memuat halaman…</p>}><Outlet /></Suspense>
            </PageTransition>
          </main>
        </div>
        <MiniPlayer />
        <MobileNav />
      </div>
      {nowPlayingOpen && <Suspense fallback={null}><NowPlaying /></Suspense>}
      {isYt && <Suspense fallback={null}><VideoDock /></Suspense>}
      {hasAddModal && <Suspense fallback={null}><AddToPlaylistModal /></Suspense>}
      {hasEditModal && <Suspense fallback={null}><EditTrackModal /></Suspense>}
      <Toaster />
    </div>
  );
};

export default Layout;