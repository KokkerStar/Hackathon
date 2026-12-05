// Pure helpers for the save (bookmark) toggle.

/** New state with is_saved flipped; input untouched. */
export function toggleSaved(state) {
  return { ...state, is_saved: !state.is_saved };
}

/** Accessible name of the icon-only (card) button. */
export function saveLabel(title, saved) {
  return saved ? `Usuń z zapisanych: ${title}` : `Zapisz ogłoszenie: ${title}`;
}

/** Visible text of the large (listing page) button. */
export function saveVisibleLabel(saved) {
  return saved ? 'Zapisane' : 'Zapisz';
}
