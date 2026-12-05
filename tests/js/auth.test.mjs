import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNext } from '../../public/assets/js/lib/auth.js';

test('safeNext accepts same-origin relative paths', () => {
  assert.equal(safeNext('listing.html?id=3'), 'listing.html?id=3');
  assert.equal(safeNext('/index.html?q=a#x'), '/index.html?q=a#x');
});

test('safeNext rejects open-redirect shapes', () => {
  for (const bad of ['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/\\evil.com', '\\\\evil.com', 'http:evil.com', '', null, undefined, '\n//evil.com']) {
    assert.equal(safeNext(bad), 'index.html', String(bad));
  }
});
