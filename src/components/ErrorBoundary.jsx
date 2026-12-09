import { Component } from 'react';
import { reportError } from '../lib/reportError';

// A render crash used to leave a blank page. Show a way out and send the report.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    reportError('render', error, { componentStack: String(info?.componentStack || '').slice(0, 600) });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="kv-canvas flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-kv border border-kv-line bg-kv-surface p-6 text-center">
          <h1 className="font-display text-lg leading-relaxed">Ada yang rusak</h1>
          <p className="mt-2 text-sm text-kv-ink-muted">
            Halaman ini berhenti karena error. Musik dan akunmu tidak terpengaruh.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 min-h-11 w-full rounded-full bg-kv-ink px-4 font-bold text-kv-panel"
          >
            Muat ulang
          </button>
        </div>
      </div>
    );
  }
}
