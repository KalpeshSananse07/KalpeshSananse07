import assert from 'node:assert/strict';
import { test } from 'node:test';
import { card, streaks } from './profile-stats.mjs';

const days = counts => counts.map((contributionCount, i) => ({
  date: `2026-11-${String(i + 1).padStart(2, '0')}`,
  contributionCount,
}));

test('an unfinished UTC day preserves the current streak', () => {
  assert.deepEqual(streaks(days([1, 2, 0]), '2026-11-03'), { current: 2, longest: 2 });
});

test('a completed inactive day breaks the streak', () => {
  assert.deepEqual(streaks(days([1, 2, 0, 0]), '2026-11-04'), { current: 0, longest: 2 });
});

test('active today extends the streak and future dates are ignored', () => {
  assert.deepEqual(streaks(days([0, 1, 1, 1]), '2026-11-03'), { current: 2, longest: 2 });
});

test('empty activity has no streak', () => {
  assert.deepEqual(streaks([], '2026-11-03'), { current: 0, longest: 0 });
});

test('SVG escapes text from GitHub', () => {
  const svg = card('A & B', [['<language>', '"value"']], '2026-11-03');
  assert.ok(svg.includes('A &amp; B'));
  assert.ok(svg.includes('&lt;language&gt;'));
  assert.ok(svg.includes('&quot;value&quot;'));
  assert.ok(!svg.includes('<language>'));
});
