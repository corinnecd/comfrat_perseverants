/**
 * Assiduité : 1 point par présence, pour chaque activité (Com’Frat du dimanche, enseignement du lundi,
 * prière et intercession du samedi). Une saison = une année civile : la saison 2027 commence avec la
 * prière du samedi 2 janvier 2027 ; la saison 2026 compte toutes les présences depuis l’ouverture de l’application.
 * Classements séparés : membres (tous les adultes sauf piliers et pasteurs) et piliers. Pasteurs et enfants exclus.
 */
export type Activity = 'dimanche' | 'lundi' | 'samedi';
export type ActivityFilter = Activity | 'tout';
export type Presence = {person: string; day: string; activity: Activity};
export type Occurrence = {day: string; activity: Activity};
export type Group = 'membres' | 'piliers';
export type PeriodKind = 'mois' | 'trimestre' | 'semestre' | 'annee';

export const ACTIVITIES: {key: ActivityFilter; label: string; short: string; emoji: string}[] = [
  {key: 'tout', label: 'Toutes les activités', short: 'Total', emoji: '⭐'},
  {key: 'dimanche', label: 'Com’Frat du dimanche', short: 'Dimanche', emoji: '⛪'},
  {key: 'lundi', label: 'Enseignement du lundi', short: 'Lundi', emoji: '📖'},
  {key: 'samedi', label: 'Prière du samedi', short: 'Samedi', emoji: '🙏'},
];
export const PERIOD_KINDS: {key: PeriodKind; label: string; size: number}[] = [
  {key: 'mois', label: 'Mois', size: 1}, {key: 'trimestre', label: 'Trimestre', size: 3},
  {key: 'semestre', label: 'Semestre', size: 6}, {key: 'annee', label: 'Année', size: 12},
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Activité correspondant au type d’une rencontre en ligne. */
export const onlineActivity = (kind: string | null | undefined): Activity | null =>
  kind === 'enseignement' ? 'lundi' : kind === 'intercession' ? 'samedi' : null;

/** Classement auquel appartient une fiche (null : hors classement). */
export function groupOf(status: string): Group | null {
  if (status === 'Pilier') return 'piliers';
  if (status === 'Pasteur' || status === 'Enfant') return null;
  return 'membres';
}

export const seasonOf = (day: string) => Number(day.slice(0, 4));

/** Période n° `index` (0 = la première de l’année) d’une saison. */
export function period(kind: PeriodKind, season: number, index: number) {
  const size = PERIOD_KINDS.find((p) => p.key === kind)!.size;
  const m = index * size, em = m + size - 1;
  const last = new Date(Date.UTC(season, em + 1, 0)).getUTCDate();
  const label = kind === 'mois' ? `${MONTHS[m]} ${season}`
    : kind === 'annee' ? `saison ${season}`
    : kind === 'trimestre' ? `${index + 1}${index ? 'e' : 'er'} trimestre ${season}`
    : `${index + 1}${index ? 'nd' : 'er'} semestre ${season}`;
  return {start: `${season}-${pad(m + 1)}-01`, end: `${season}-${pad(em + 1)}-${pad(last)}`, label, count: 12 / size};
}
/** Période qui contient `day`. */
export function periodIndexOf(kind: PeriodKind, day: string) {
  const size = PERIOD_KINDS.find((p) => p.key === kind)!.size;
  return Math.floor((Number(day.slice(5, 7)) - 1) / size);
}
/** Période précédente (peut tomber dans la saison d’avant). */
export function previousPeriod(kind: PeriodKind, season: number, index: number) {
  if (index > 0) return period(kind, season, index - 1);
  const p = period(kind, season - 1, 0);
  return period(kind, season - 1, p.count - 1);
}

const matches = (a: Activity, f: ActivityFilter) => f === 'tout' || a === f;
const unique = (o: Occurrence[]) => {
  const seen = new Set<string>();
  return o.filter((x) => { const k = x.activity + x.day; if (seen.has(k)) return false; seen.add(k); return true; });
};

export type RankRow = {id: string; points: number; possible: number; recent: number; total: number; rank: number; tied: boolean; by: Record<Activity, number>};

/**
 * Classement d’un groupe sur une période et une activité.
 * Ordre : points de la période, puis (à égalité) présences depuis le début de la saison, puis régularité récente.
 * Deux personnes à égalité sur les points ET les présences depuis le début partagent le même rang (ex æquo).
 */
export function ranking(opts: {
  people: {id: string; status: string; first: string; last: string}[];
  presences: Presence[]; occurrences: Occurrence[];
  start: string; end: string; activity: ActivityFilter; group: Group;
}): RankRow[] {
  const {people, presences, start, end, activity, group} = opts;
  const occ = unique(opts.occurrences).filter((o) => o.day >= start && o.day <= end && matches(o.activity, activity));
  const possible = occ.length;
  const lastDays = [...occ].map((o) => o.day).sort().slice(-4);
  const recentFrom = lastDays[0] || end;
  const ids = new Set(people.filter((p) => groupOf(p.status) === group).map((p) => p.id));
  const rows = new Map<string, RankRow>();
  for (const id of ids) rows.set(id, {id, points: 0, possible, recent: 0, total: 0, rank: 0, tied: false, by: {dimanche: 0, lundi: 0, samedi: 0}});
  // Présences depuis le début de la saison jusqu’à la fin de la période (même activité).
  const seasonStart = `${start.slice(0, 4)}-01-01`;
  const seen = new Set<string>();
  for (const pr of presences) {
    if (!ids.has(pr.person) || pr.day < seasonStart || pr.day > end || !matches(pr.activity, activity)) continue;
    const k = pr.person + pr.activity + pr.day;
    if (seen.has(k)) continue;
    seen.add(k); rows.get(pr.person)!.total++;
  }
  const counted = new Set<string>();
  for (const pr of presences) {
    if (!ids.has(pr.person) || pr.day < start || pr.day > end || !matches(pr.activity, activity)) continue;
    const k = pr.person + pr.activity + pr.day;
    if (counted.has(k)) continue;
    counted.add(k);
    const r = rows.get(pr.person)!;
    r.points++; r.by[pr.activity]++;
    if (pr.day >= recentFrom) r.recent++;
  }
  const name = new Map(people.map((p) => [p.id, `${p.first} ${p.last}`]));
  const sorted = [...rows.values()].sort((a, b) => b.points - a.points || b.total - a.total || b.recent - a.recent || (name.get(a.id) || '').localeCompare(name.get(b.id) || '', 'fr'));
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    r.rank = prev && prev.points === r.points && prev.total === r.total ? prev.rank : i + 1;
  });
  sorted.forEach((r, i) => { r.tied = !!r.points && ((sorted[i - 1]?.rank === r.rank) || (sorted[i + 1]?.rank === r.rank)); });
  return sorted;
}

export type Badge = {emoji: string; label: string; description: string};

/** Badges d’encouragement d’une personne pour une saison (jusqu’à `today`). */
export function badgesFor(personId: string, presences: Presence[], occurrences: Occurrence[], season: number): Badge[] {
  const mine = presences.filter((p) => p.person === personId && seasonOf(p.day) === season);
  const has = new Set(mine.map((p) => p.activity + p.day));
  const points = has.size;
  const count = (a: Activity) => [...has].filter((k) => k.startsWith(a)).length;
  const sundays = unique(occurrences).filter((o) => o.activity === 'dimanche' && seasonOf(o.day) === season).map((o) => o.day).sort();
  const out: Badge[] = [];
  if (points >= 1) out.push({emoji: '🌱', label: 'Premiers pas', description: 'Premier point de la saison'});
  const streak = sundayStreak(personId, presences, occurrences, season);
  if (streak >= 3) out.push({emoji: '🔥', label: `Série de ${streak} dimanches`, description: `${streak} Com’Frat d’affilée sans manquer`});
  const months = new Map<string, string[]>();
  for (const d of sundays) { const m = d.slice(0, 7); if (!months.has(m)) months.set(m, []); months.get(m)!.push(d); }
  const faithful = [...months.entries()].filter(([, days]) => days.length >= 2 && days.every((d) => has.has('dimanche' + d))).map(([m]) => MONTHS[Number(m.slice(5, 7)) - 1]);
  if (faithful.length) out.push({emoji: '🌟', label: faithful.length > 1 ? `Fidèle du mois ×${faithful.length}` : 'Fidèle du mois', description: `Présent·e à toutes les Com’Frat de ${faithful.join(', ')}`});
  if (count('samedi') >= 10) out.push({emoji: '🙏', label: 'Cœur de prière', description: '10 samedis de prière et d’intercession'});
  if (count('lundi') >= 10) out.push({emoji: '📖', label: 'Disciple assidu·e', description: '10 lundis d’enseignement'});
  const level = [50, 25, 10].find((n) => points >= n);
  if (level) out.push({emoji: '🎉', label: `Palier ${level} points`, description: `${level} points atteints cette saison`});
  return out;
}

/** Nombre de Com’Frat consécutives (en partant de la plus récente) où la personne était présente. */
export function sundayStreak(personId: string, presences: Presence[], occurrences: Occurrence[], season: number) {
  const mine = new Set(presences.filter((p) => p.person === personId && p.activity === 'dimanche').map((p) => p.day));
  const sundays = unique(occurrences).filter((o) => o.activity === 'dimanche' && seasonOf(o.day) === season).map((o) => o.day).sort().reverse();
  let n = 0;
  for (const d of sundays) { if (!mine.has(d)) break; n++; }
  return n;
}

/** Résumé d’une personne pour son encart « Mes points ». */
export function personSummary(personId: string, presences: Presence[], occurrences: Occurrence[], season: number) {
  const occ = unique(occurrences).filter((o) => seasonOf(o.day) === season);
  const mine = new Set(presences.filter((p) => p.person === personId && seasonOf(p.day) === season).map((p) => p.activity + '|' + p.day));
  const by = Object.fromEntries((['dimanche', 'lundi', 'samedi'] as Activity[]).map((a) => [a, {
    points: [...mine].filter((k) => k.startsWith(a + '|')).length,
    possible: occ.filter((o) => o.activity === a).length,
  }])) as Record<Activity, {points: number; possible: number}>;
  return {
    season, points: mine.size, possible: occ.length, by,
    streak: sundayStreak(personId, presences, occurrences, season),
    badges: badgesFor(personId, presences, occurrences, season),
  };
}
export type PersonSummary = ReturnType<typeof personSummary>;
