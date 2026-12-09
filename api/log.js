// Client error sink. Writes to the function log (Vercel keeps these), so there
// is no new table and no key. shortcut: no auth on purpose, so a crash before
// login is still reported; add a rate limit if the log gets noisy.
const MAX_BYTES = 4096;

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

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }
  const raw = typeof req.body === 'string' ? req.body : req.body ? JSON.stringify(req.body) : await readBody(req);
  if (!raw || raw.length > MAX_BYTES) {
    res.statusCode = 413;
    return res.end();
  }
  console.error('[client-error]', raw);
  res.statusCode = 204;
  return res.end();
}
