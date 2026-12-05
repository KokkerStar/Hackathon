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

/** True when availableTo ("YYYY-MM-DD" or datetime string) is a calendar day before today (local time). Null/invalid -> false. */
export function isExpired(availableTo, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(availableTo ?? ''));
  if (!m) return false;
  const pad = (n) => String(n).padStart(2, '0');
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  return `${m[1]}-${m[2]}-${m[3]}` < todayKey;
}
