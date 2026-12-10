// Client error sink. Keeps the Vercel log and, when the service key is set, one
// row per error so the admin panel can show what broke. shortcut: no auth on
// purpose, so a crash before login is still reported; the limit keeps it cheap.
import { limited } from './_limit.js';

const MAX_BYTES = 4096;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Vercel parses JSON into req.body; the dev middleware gives a raw stream.
const readBody = (req) =>
  new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk) => {
      if (text.length <= MAX_BYTES) text += chunk;
    });
    req.on('end', () => resolve(text));
    req.on('error', () => resolve(''));
  });

// A failed insert must never break the sink, so the request result is ignored.
const store = async (text) => {
  if (!SUPABASE_URL || !SERVICE_KEY) return;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return;
  }
  const row = {
    kind: String(body.kind || '').slice(0, 60),
    message: String(body.message || '').slice(0, 300),
    route: String(body.route || '').slice(0, 120),
    detail: text.slice(0, 1000),
  };
  await fetch(`${SUPABASE_URL}/rest/v1/client_errors`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(row),
  }).catch(() => {});
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }
  if (limited(req, res, 60)) return;
  const raw = typeof req.body === 'string' ? req.body : req.body ? JSON.stringify(req.body) : await readBody(req);
  if (!raw || raw.length > MAX_BYTES) {
    res.statusCode = 413;
    return res.end();
  }
  console.error('[client-error]', raw);
  await store(raw);
  res.statusCode = 204;
  return res.end();
}
