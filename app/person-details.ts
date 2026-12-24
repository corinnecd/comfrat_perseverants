import {REFERENTS, REF_PREFIX} from './referents';
/** Tranches d'âge du formulaire ICC (« + de 50 ans » y est séparé en 51 à 55 et plus de 55). Adultes et jeunes : proposées à l'inscription. */
export const ADULT_AGE_RANGES = ['18 à 24 ans', '25 à 30 ans', '31 à 40 ans', '41 à 50 ans', '51 à 55 ans', 'Plus de 55 ans'] as const;
export const YOUTH_RANGE = 'Moins de 18 ans';
export const AGE_RANGES = [YOUTH_RANGE, ...ADULT_AGE_RANGES] as const;
/** Enfants enregistrés par un parent (« Moins de 6 mois » complète la liste ICC, qui commence à 6 mois). */
export const CHILD_AGE_RANGES = ['Moins de 6 mois', '6 à 35 mois', '3 ans', '4 à 5 ans', '6 ans', '7 à 10 ans', '11 ans', '12 à 14 ans', YOUTH_RANGE] as const;
/** Anciennes tranches, gardées sur les fiches existantes jusqu'à leur mise à jour : [âge minimum, âge maximum]. */
export const OLD_AGE_RANGES: Record<string, [number, number]> = {
  '14 ans ou moins': [0, 14], '15 à 18 ans': [15, 18], '19 à 25 ans': [19, 25], '26 à 40 ans': [26, 40], '41 à 55 ans': [41, 55],
  'Moins de 3 ans': [0, 2], '3 à 5 ans': [3, 5], '6 à 10 ans': [6, 10], '11 à 15 ans': [11, 15],
};
export const isOldRange = (range: string | null | undefined) => !!range && range in OLD_AGE_RANGES;
/** Tranches des moins de 18 ans parmi les tranches adultes : date de naissance complète requise. */
export const YOUNG_AGE_RANGES: readonly string[] = [YOUTH_RANGE, '14 ans ou moins', '15 à 18 ans'];
/** Âges couverts par chaque tranche, en mois : [début inclus, fin exclue]. */
const RANGE_MONTHS: [string, number, number][] = [
  ['Moins de 6 mois', 0, 6], ['6 à 35 mois', 6, 36], ['3 ans', 36, 48], ['4 à 5 ans', 48, 72], ['6 ans', 72, 84], ['7 à 10 ans', 84, 132], ['11 ans', 132, 144], ['12 à 14 ans', 144, 180],
  [YOUTH_RANGE, 180, 216], ['18 à 24 ans', 216, 300], ['25 à 30 ans', 300, 372], ['31 à 40 ans', 372, 492], ['41 à 50 ans', 492, 612], ['51 à 55 ans', 612, 672], ['Plus de 55 ans', 672, 1572],
];
/**
 * Tranches auxquelles une personne peut appartenir, pour les filtres. Avec la date de naissance complète : une seule, exacte.
 * Avec une ancienne tranche, plus large : toutes celles qu'elle recouvre, pour n'oublier personne.
 */
export function agesOf(p: {birthday_day?: number | null; birthday_month?: number | null; birthday_year?: number | null; age_range?: string | null}, asOf: string): string[] {
  if (p.birthday_day && p.birthday_month && p.birthday_year) {
    const [y, m, d] = asOf.split('-').map(Number), months = (y - p.birthday_year) * 12 + m - p.birthday_month - (d < p.birthday_day ? 1 : 0);
    const exact = RANGE_MONTHS.find(([, from, to]) => months >= from && months < to);
    if (exact) return [exact[0]];
  }
  if (!p.age_range) return [];
  const old = OLD_AGE_RANGES[p.age_range];
  return old ? RANGE_MONTHS.filter(([, from, to]) => from < (old[1] + 1) * 12 && to > old[0] * 12).map(([name]) => name) : [p.age_range];
}
/** Âge à préciser : ancienne tranche, sans date de naissance complète. */
export const ageToRefine = (p: Parameters<typeof agesOf>[0]) => isOldRange(p.age_range) && !(p.birthday_day && p.birthday_month && p.birthday_year);
export const BIRTH_MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
/** Véhiculé(e) : 'oui' | 'non' | null (non renseigné). */
export const VEHICLE_OPTIONS = [['oui', 'Oui'], ['non', 'Non']] as const;
export const vehicleLabel = (v: string | null | undefined) => v === 'oui' ? 'Oui' : v === 'non' ? 'Non' : '';
export function parseVehicle(value: unknown): 'oui' | 'non' | null {
  if (value === undefined || value === null || value === '') return null;
  if (value === 'oui' || value === 'non') return value;
  throw Error('Véhiculé(e) : répondez oui ou non.');
}
/** « Je sers dans un département » : 'oui' | 'non' | null, et le département si 'oui'. */
export const serviceLabel = (serves: string | null | undefined, department: string | null | undefined) =>
  serves === 'oui' ? (department ? `Oui — ${department}` : 'Oui') : serves === 'non' ? 'Non' : '';
export function parseService(serves: unknown, department: unknown): {serves: 'oui' | 'non' | null; service_department: string | null} {
  if (serves === undefined || serves === null || serves === '') return {serves: null, service_department: null};
  if (serves === 'non') return {serves: 'non', service_department: null};
  if (serves !== 'oui') throw Error('Dans quel département sers-tu ? Choisis « Je sers » ou « Je ne sers pas ».');
  const dept = typeof department === 'string' ? department.trim() : '';
  if (!dept) throw Error('Indiquez le département dans lequel vous servez.');
  if (dept.length > 200) throw Error('Le nom du département est trop long.');
  return {serves: 'oui', service_department: dept};
}
/** « Suivi par » : identifiant du pilier qui suit la personne, 'aucun' (pas encore suivi·e)
 * ou 'autre:Nom' (pilier pas encore dans la liste, nom saisi à la main). */
export const NOT_FOLLOWED = 'aucun';
export const OTHER_PREFIX = 'autre:';
export function parseFollowedBy(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') throw Error('Choisis le pilier qui te suit dans la liste.');
  if (v.startsWith(REF_PREFIX)) {
    if (!REFERENTS.includes(v.slice(REF_PREFIX.length))) throw Error('Choisis le pilier qui te suit dans la liste.');
    return v;
  }
  if (v.startsWith(OTHER_PREFIX)) {
    const name = v.slice(OTHER_PREFIX.length).trim();
    if (!name) throw Error('Indique le nom de la personne qui te suit.');
    if (name.length > 100) throw Error('Le nom du pilier est trop long.');
    return OTHER_PREFIX + name;
  }
  if (!/^[\w-]{1,100}$/.test(v)) throw Error('Choisis le pilier qui te suit dans la liste.');
  return v;
}
/** Plage d'années de naissance acceptée. Borne haute : année courante. */
export const MIN_BIRTH_YEAR = 1900;
export function parsePersonDetails(body: Record<string, unknown>, opts: {requireYear?: boolean} = {}) {
  const day = body.birthday_day, month = body.birthday_month, year = body.birthday_year, age = body.age_range;
  const absent = (value: unknown) => value === undefined || value === null || value === '';
  let birthday_day: number | null = null, birthday_month: number | null = null, birthday_year: number | null = null;
  if (!absent(day) || !absent(month)) {
    if (absent(day) || absent(month) || !['string', 'number'].includes(typeof day) || !['string', 'number'].includes(typeof month)) throw Error('Choisis le jour et le mois de ton anniversaire.');
    birthday_day = Number(day); birthday_month = Number(month);
    const limits = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (!Number.isInteger(birthday_month) || birthday_month < 1 || birthday_month > 12 || !Number.isInteger(birthday_day) || birthday_day < 1 || birthday_day > limits[birthday_month - 1]) throw Error('Cette date d’anniversaire n’existe pas. Vérifie le jour et le mois.');
  }
  if (!absent(year)) {
    if (!['string', 'number'].includes(typeof year)) throw Error('Indique une année de naissance valide.');
    birthday_year = Number(year);
    const now = new Date().getUTCFullYear();
    if (!Number.isInteger(birthday_year) || birthday_year < MIN_BIRTH_YEAR || birthday_year > now) throw Error('Indique une année de naissance valide.');
  }
  if (opts.requireYear && !birthday_year) throw Error('Indique l’année de naissance de l’enfant.');
  if (birthday_year && (!birthday_day || !birthday_month)) throw Error('Indique le jour, le mois et l’année de naissance.');
  if (!absent(age) && (typeof age !== 'string' || !([...AGE_RANGES, ...CHILD_AGE_RANGES] as string[]).includes(age) && !isOldRange(age))) throw Error('Choisis une tranche d’âge proposée dans la liste.');
  const ageValue = absent(age) ? null : age as string;
  // Pour les moins de 18 ans, la date de naissance complète (jour, mois, année) est obligatoire.
  if (ageValue && YOUNG_AGE_RANGES.includes(ageValue) && (!birthday_day || !birthday_month || !birthday_year)) {
    throw Error('Pour les moins de 18 ans, indique le jour, le mois et l’année de naissance.');
  }
  return {birthday_day, birthday_month, birthday_year, age_range: ageValue, vehicle: parseVehicle(body.vehicle), ...parseService(body.serves, body.service_department), followed_by: parseFollowedBy(body.followed_by)};
}
