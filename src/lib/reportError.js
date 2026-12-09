// One place for client errors: keep them small, never block the UI.
const clip = (value, max) => String(value ?? '').slice(0, max);

export const reportError = (kind, error, extra = {}) => {
  const body = JSON.stringify({
    kind,
    message: clip(error?.message || error, 300),
    stack: clip(error?.stack, 800),
    route: clip(typeof location !== 'undefined' ? location.pathname : '', 120),
    ...extra,
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/log', new Blob([body], { type: 'application/json' }));
    } else {
      fetch('/api/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
    }
  } catch {
    /* never throw from error reporting */
  }
};
