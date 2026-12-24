/** Département d'habitation (déduit du code postal) et ville d'habitation (orthographes regroupées). Lecture seule : aucune fiche n'est modifiée. */
const NAMES = 'Ain|Aisne|Allier|Alpes-de-Haute-Provence|Hautes-Alpes|Alpes-Maritimes|Ardèche|Ardennes|Ariège|Aube|Aude|Aveyron|Bouches-du-Rhône|Calvados|Cantal|Charente|Charente-Maritime|Cher|Corrèze||Côte-d’Or|Côtes-d’Armor|Creuse|Dordogne|Doubs|Drôme|Eure|Eure-et-Loir|Finistère|Gard|Haute-Garonne|Gers|Gironde|Hérault|Ille-et-Vilaine|Indre|Indre-et-Loire|Isère|Jura|Landes|Loir-et-Cher|Loire|Haute-Loire|Loire-Atlantique|Loiret|Lot|Lot-et-Garonne|Lozère|Maine-et-Loire|Manche|Marne|Haute-Marne|Mayenne|Meurthe-et-Moselle|Meuse|Morbihan|Moselle|Nièvre|Nord|Oise|Orne|Pas-de-Calais|Puy-de-Dôme|Pyrénées-Atlantiques|Hautes-Pyrénées|Pyrénées-Orientales|Bas-Rhin|Haut-Rhin|Rhône|Haute-Saône|Saône-et-Loire|Sarthe|Savoie|Haute-Savoie|Paris|Seine-Maritime|Seine-et-Marne|Yvelines|Deux-Sèvres|Somme|Tarn|Tarn-et-Garonne|Var|Vaucluse|Vendée|Vienne|Haute-Vienne|Vosges|Yonne|Territoire de Belfort|Essonne|Hauts-de-Seine|Seine-Saint-Denis|Val-de-Marne|Val-d’Oise'.split('|');
const DEPARTMENTS = new Map<string, string>([...NAMES.flatMap((n, i): [string, string][] => (n ? [[String(i + 1).padStart(2, '0'), n]] : [])), ['2A', 'Corse-du-Sud'], ['2B', 'Haute-Corse'], ['971', 'Guadeloupe'], ['972', 'Martinique'], ['973', 'Guyane'], ['974', 'La Réunion'], ['975', 'Saint-Pierre-et-Miquelon'], ['976', 'Mayotte'], ['977', 'Saint-Barthélemy'], ['978', 'Saint-Martin']]);
const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Code du département à partir d'un code postal, d'un numéro ou d'un nom de département ; '' si ce n'est pas reconnaissable. */
export function departmentCode(postal: string): string {
  const v = postal.replace(/[\s.-]/g, '').toUpperCase();
  let code = '';
  if (/^\d{5}$/.test(v)) code = /^9[78]/.test(v) ? v.slice(0, 3) : v.startsWith('20') ? (Number(v) < 20200 ? '2A' : '2B') : v.slice(0, 2);
  else if (/^(\d{1,3}|2[AB])$/.test(v)) code = v.length === 1 ? '0' + v : v;
  if (DEPARTMENTS.has(code)) return code;
  const name = plain(postal);
  return name ? [...DEPARTMENTS].find(([, n]) => plain(n) === name)?.[0] || '' : '';
}
export const departmentLabel = (code: string) => (DEPARTMENTS.has(code) ? `${code} ${DEPARTMENTS.get(code)}` : '');

/** Clé commune aux différentes écritures d'une ville : « PARIS 12e », « Paris » ; « St-Denis », « Saint Denis ». '' si absente. */
export function cityKey(city: string): string {
  const words = plain(city).replace(/\bcedex\b.*$/, '').split(' ').filter((w) => w && !/^\d+(e|er|eme|ieme|nd)?$/.test(w));
  return words.map((w) => (w === 'st' ? 'saint' : w === 'ste' ? 'sainte' : w)).join(' ').replace(/ arrondissement$/, '');
}
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'en', 'sur', 'sous', 'et', 'aux', 'au', 'lès', 'lez', 'd', 'l']);
/** Écriture affichée : majuscules et abréviations remises en forme, accents d'origine gardés. */
function cityLabel(city: string): string {
  const clean = city.trim().toLowerCase().replace(/\bcedex\b.*$/, '').replace(/\s+\d+\s*(e|er|ème|eme|ième|nd)?(\s+arrondissement)?$/, '').replace(/(^|[\s-])st(e?)(?=[\s.-])\.?/g, '$1saint$2').trim();
  return clean.split(/([\s\-'’]+)/).map((w, i) => (i % 2 || (i > 0 && SMALL.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join('');
}
/** Nom à afficher pour chaque ville : l'écriture la plus fréquente, et la plus accentuée en cas d'égalité. */
export function cityNames(people: {city: string}[]): Map<string, string> {
  const seen = new Map<string, Map<string, number>>();
  for (const p of people) { const k = cityKey(p.city || ''); if (!k) continue; const m = seen.get(k) || new Map<string, number>(), l = cityLabel(p.city); m.set(l, (m.get(l) || 0) + 1); seen.set(k, m); }
  const marks = (v: string) => (v.match(/[^\x00-\x7f-]|-/g) || []).length;
  return new Map([...seen].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || marks(b[0]) - marks(a[0]) || a[0].localeCompare(b[0], 'fr'))[0][0]]));
}
