import {REFERENTS, REF_PREFIX} from './referents';
export const AGE_RANGES = ['14 ans ou moins', '15 à 18 ans', '19 à 25 ans', '26 à 40 ans', '41 à 55 ans', 'Plus de 55 ans'] as const;
/** Tranches d'âge des enfants (moins de 16 ans). */
export const CHILD_AGE_RANGES = ['Moins de 3 ans', '3 à 5 ans', '6 à 10 ans', '11 à 15 ans'] as const;
/** Tranches des moins de 18 ans parmi les tranches adultes : date de naissance complète requise. */
export const YOUNG_AGE_RANGES: readonly string[] = ['14 ans ou moins', '15 à 18 ans'];
/** Filtre par tranche d'âge : l'âge exact s'il est connu, sinon la tranche déclarée. '' si rien n'est renseigné. */
export function ageGroup(age: number | null, range: string | null | undefined): string {
  if (age !== null) return AGE_RANGES[age <= 14 ? 0 : age <= 18 ? 1 : age <= 25 ? 2 : age <= 40 ? 3 : age <= 55 ? 4 : 5];
  if (!range) return '';
  return (CHILD_AGE_RANGES as readonly string[]).includes(range) ? AGE_RANGES[0] : range;
}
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
  if (serves !== 'oui') throw Error('Je sers dans un département : répondez oui ou non.');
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
  if (!absent(age) && (typeof age !== 'string' || !([...AGE_RANGES, ...CHILD_AGE_RANGES] as string[]).includes(age))) throw Error('Choisis une tranche d’âge proposée dans la liste.');
  const ageValue = absent(age) ? null : age as string;
  // Pour les moins de 18 ans, la date de naissance complète (jour, mois, année) est obligatoire.
  if (ageValue && YOUNG_AGE_RANGES.includes(ageValue) && (!birthday_day || !birthday_month || !birthday_year)) {
    throw Error('Pour les moins de 18 ans, indique le jour, le mois et l’année de naissance.');
  }
  return {birthday_day, birthday_month, birthday_year, age_range: ageValue, vehicle: parseVehicle(body.vehicle), ...parseService(body.serves, body.service_department), followed_by: parseFollowedBy(body.followed_by)};
}
