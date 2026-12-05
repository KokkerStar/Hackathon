// Pure vote logic shared by the board and the listing page (no DOM – unit-tested in tests/js).

/**
 * Mirrors VoteService::transition on the server: clicking the active thumb undoes the vote,
 * clicking the other thumb switches it. Returns a new object; other fields of `state` are kept.
 * @param {{upvotes:number, downvotes:number, my_vote:number}} state
 * @param {-1|1} clicked
 */
export function applyVote(state, clicked) {
  const current = state.my_vote || 0;
  const next = clicked === current ? 0 : clicked;
  return {
    ...state,
    upvotes: state.upvotes + (next === 1 ? 1 : 0) - (current === 1 ? 1 : 0),
    downvotes: state.downvotes + (next === -1 ? 1 : 0) - (current === -1 ? 1 : 0),
    my_vote: next,
  };
}

/** Same order as the API's "popular" sort: score DESC, created_at DESC, id DESC. */
export function comparePopular(a, b) {
  return (b.score - a.score) || String(b.created_at).localeCompare(String(a.created_at)) || (b.id - a.id);
}

/**
 * After a vote, put the changed item where the "popular" sort would place it.
 * Other sorts do not depend on votes, so the list is returned unchanged.
 * @returns a new array (or `items` itself when nothing changes)
 */
export function reorderAfterVote(items, changed, sort) {
  if (sort !== 'popular') return items;
  const from = items.findIndex((i) => i.id === changed.id);
  if (from === -1) return items;
  const rest = items.filter((_, i) => i !== from);
  let to = rest.findIndex((other) => comparePopular(changed, other) < 0);
  if (to === -1) to = rest.length;
  rest.splice(to, 0, { ...items[from], ...changed });
  return rest;
}
