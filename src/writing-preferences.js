// Each window has its own view of the sidebar. Serialize only writes to the
// same preference and merge the changed entry with the latest stored value.
export function readPreference(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

export function updatePreference(key, merge) {
  const write = () => {
    try { localStorage.setItem(key, JSON.stringify(merge(readPreference(key)))); }
    catch { /* Preferences are optional when storage is unavailable. */ }
  };
  if (!navigator.locks) return write();
  navigator.locks.request(key, write).catch(() => {});
}
