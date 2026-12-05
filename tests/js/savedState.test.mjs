import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggleSaved, saveLabel, saveVisibleLabel } from '../../public/assets/js/lib/savedState.js';

test('toggleSaved: flips is_saved both ways', () => {
  assert.deepEqual(toggleSaved({ is_saved: false }), { is_saved: true });
  assert.deepEqual(toggleSaved({ is_saved: true }), { is_saved: false });
});

test('toggleSaved: missing flag counts as not saved, other fields kept', () => {
  assert.deepEqual(toggleSaved({ id: 3 }), { id: 3, is_saved: true });
});

test('toggleSaved: does not mutate the input', () => {
  const s = { id: 1, is_saved: false };
  toggleSaved(s);
  assert.deepEqual(s, { id: 1, is_saved: false });
});

test('saveLabel: exact copy', () => {
  assert.equal(saveLabel('Rower', false), 'Zapisz ogłoszenie: Rower');
  assert.equal(saveLabel('Rower', true), 'Usuń z zapisanych: Rower');
});

test('saveVisibleLabel: Zapisz / Zapisane', () => {
  assert.equal(saveVisibleLabel(false), 'Zapisz');
  assert.equal(saveVisibleLabel(true), 'Zapisane');
});
