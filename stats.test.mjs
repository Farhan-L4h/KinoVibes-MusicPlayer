import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePlays } from './src/lib/stats.js';

const now = Date.UTC(2026, 11, 9);
const day = 86_400_000;

test('counts only the last seven days', () => {
  const s = summarizePlays(
    [
      { a: 'A', at: now - day },
      { a: 'A', at: now - 2 * day },
      { a: 'B', at: now - 30 * day },
    ],
    now
  );
  assert.equal(s.week, 2);
  assert.equal(s.total, 3);
});

test('ranks artists by plays and keeps five', () => {
  const plays = ['A', 'A', 'B', 'C', 'D', 'E', 'F'].map((a) => ({ a, at: now }));
  const s = summarizePlays(plays, now);
  assert.deepEqual(s.artists[0], { name: 'A', count: 2 });
  assert.equal(s.artists.length, 5);
});

test('handles an empty log and missing artist', () => {
  assert.deepEqual(summarizePlays([], now), { week: 0, total: 0, artists: [] });
  assert.equal(summarizePlays([{ at: now }], now).artists[0].name, 'Tanpa artis');
});
