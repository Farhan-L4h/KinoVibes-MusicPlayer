import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Clock, LogOut } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { signOut } from '../services/supabaseAuth';
import Button from './ui/Button';
import LoadingSpinner from './LoadingSpinner';

// Approval is manual, so the gate re-checks the own profile until it is approved.
// shortcut: a 15s poll; switch to Supabase Realtime if the wait must feel instant.
const PendingGate = ({ notice }) => {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = async () => {
      const profile = await useAuthStore.getState().refreshProfile();
      if (profile && (profile.status || 'approved') === 'approved') {
        useAuthStore.getState().clearGateNotice();
      }
    };
    const id = setInterval(check, 15_000);
    return () => clearInterval(id);
  }, []);

  const leave = async () => {
    setBusy(true);
    await signOut().catch(() => {});
    useAuthStore.getState().logout();
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-kv-lg border border-kv-line bg-kv-surface p-6 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-kv-line-strong bg-kv-panel">
          <Clock size={20} />
        </span>
        <h1 className="mt-4 font-display text-xl leading-relaxed">Menunggu persetujuan</h1>
        <p className="mt-2 text-sm text-kv-ink-muted">{notice}</p>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.2em] text-kv-ink-muted">
          Halaman terbuka sendiri setelah disetujui
        </p>
        <Button variant="ghost" className="mt-5 w-full" onClick={leave} disabled={busy}>
          <LogOut size={16} /> Keluar
        </Button>
      </div>
    </div>
  );
};

const PrivateRoute = ({ children }) => {
  const { user, loading, gateNotice } = useAuthStore();

  if (loading) {
    return <LoadingSpinner />;
  }
  if (!user) {
    return <Navigate to="/login" />;
  }
  if (gateNotice) {
    return <PendingGate notice={gateNotice} />;
  }

  return children;
};

export default PrivateRoute;
