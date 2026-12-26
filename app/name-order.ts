type Named = {first: string; last: string};
/** Ordre de toutes les listes de personnes : prénom, puis nom, sans tenir compte des majuscules ni des accents. */
export const byFirstName = (a: Named, b: Named) => {
  const o = {sensitivity: 'base', numeric: true} as const;
  return a.first.trim().localeCompare(b.first.trim(), 'fr', o) || a.last.trim().localeCompare(b.last.trim(), 'fr', o);
};
