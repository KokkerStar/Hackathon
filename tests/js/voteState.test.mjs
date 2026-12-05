import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyVote, reorderAfterVote } from '../../public/assets/js/lib/voteState.js';

test('applyVote: new upvote', () => {
  assert.deepEqual(applyVote({ upvotes: 3, downvotes: 1, my_vote: 0 }, 1), { upvotes: 4, downvotes: 1, my_vote: 1 });
});

test('applyVote: clicking the active thumb undoes the vote', () => {
  assert.deepEqual(applyVote({ upvotes: 4, downvotes: 1, my_vote: 1 }, 1), { upvotes: 3, downvotes: 1, my_vote: 0 });
  assert.deepEqual(applyVote({ upvotes: 4, downvotes: 2, my_vote: -1 }, -1), { upvotes: 4, downvotes: 1, my_vote: 0 });
});

test('applyVote: switching from up to down moves one vote', () => {
  assert.deepEqual(applyVote({ upvotes: 3, downvotes: 1, my_vote: 1 }, -1), { upvotes: 2, downvotes: 2, my_vote: -1 });
  assert.deepEqual(applyVote({ upvotes: 2, downvotes: 2, my_vote: -1 }, 1), { upvotes: 3, downvotes: 1, my_vote: 1 });
});

test('applyVote: new downvote and other fields kept', () => {
  assert.deepEqual(applyVote({ upvotes: 0, downvotes: 0, my_vote: 0, id: 7 }, -1), { upvotes: 0, downvotes: 1, my_vote: -1, id: 7 });
});

test('applyVote: does not mutate the input', () => {
  const s = { upvotes: 1, downvotes: 0, my_vote: 0 };
  applyVote(s, 1);
  assert.deepEqual(s, { upvotes: 1, downvotes: 0, my_vote: 0 });
});

const a = { id: 1, score: 4, created_at: '2026-12-01 10:00:00' };
const b = { id: 2, score: 4, created_at: '2026-12-02 10:00:00' };
const c = { id: 3, score: 1, created_at: '2026-12-03 10:00:00' };

test('reorderAfterVote: popular moves the score-5 card above the score-4 card', () => {
  const items = [a, b, c];
  const changed = { ...b, score: 5 };
  const out = reorderAfterVote(items, changed, 'popular');
  assert.deepEqual(out.map((i) => i.id), [2, 1, 3]);
  assert.equal(out[0].score, 5);
  assert.deepEqual(items.map((i) => i.id), [1, 2, 3], 'input not mutated');
});

test('reorderAfterVote: popular moves a downvoted card down, ties broken by created_at DESC', () => {
  const out = reorderAfterVote([a, b, c], { ...a, score: 1 }, 'popular');
  // a (score 1, 12-01) is older than c (score 1, 12-03) → after c
  assert.deepEqual(out.map((i) => i.id), [2, 3, 1]);
});

test('reorderAfterVote: newest keeps the order', () => {
  const items = [a, b, c];
  const out = reorderAfterVote(items, { ...b, score: 5 }, 'newest');
  assert.deepEqual(out.map((i) => i.id), [1, 2, 3]);
});

test('reorderAfterVote: unknown item leaves the list alone', () => {
  const out = reorderAfterVote([a, b], { id: 99, score: 10, created_at: '2026-12-05 00:00:00' }, 'popular');
  assert.deepEqual(out.map((i) => i.id), [1, 2]);
});
