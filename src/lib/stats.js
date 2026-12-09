const WEEK_MS = 7 * 86_400_000;

export const summarizePlays = (plays = [], now = Date.now()) => {
  const week = plays.filter((p) => now - (p?.at || 0) < WEEK_MS);
  const counts = new Map();
  for (const p of week) {
    const name = String(p?.a || '').trim() || 'Tanpa artis';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const artists = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));
  return { week: week.length, total: plays.length, artists };
};
