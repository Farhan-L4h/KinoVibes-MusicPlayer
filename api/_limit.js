// Per-IP counter for the public proxies, so one busy client cannot get the
// shared server IP blocked. shortcut: every serverless instance counts alone,
// so the ceiling is per instance; move to a shared store if abuse gets real.
const hits = new Map();
const MAX_ENTRIES = 5000;

export const limited = (req, res, max = 120, windowMs = 60_000) => {
  const ip =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset <= now) {
    if (hits.size >= MAX_ENTRIES) hits.clear();
    hits.set(ip, { count: 1, reset: now + windowMs });
    return false;
  }
  entry.count += 1;
  if (entry.count <= max) return false;
  res.statusCode = 429;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
  res.end(JSON.stringify({ error: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.' }));
  return true;
};
