import type { SessionState } from '../main';

export function filteredRows(session: SessionState) {
  const needle = session.search.trim().toLowerCase();
  if (!needle) {
    return session.themes;
  }

  return session.themes.filter((r) => r.name.toLowerCase()
    .includes(needle));
}