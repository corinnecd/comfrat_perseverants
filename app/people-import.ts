import {hasInviter} from './data';
import {PERSON_STATUSES} from './data';
import {parsePersonDetails} from './person-details';

/** Colonnes reconnues dans le fichier importé (en-têtes comparés sans accents, majuscules ni ponctuation). */
export const IMPORT_COLUMNS: [string, string[]][] = [
  ['first', ['prenom', 'prenoms']],
  ['last', ['nom', 'noms', 'nom de famille']],
  ['email', ['e mail', 'email', 'mail', 'courriel', 'adresse e mail', 'adresse mail', 'adresse email', 'mails', 'emails']],
  ['phone', ['telephone', 'tel', 'portable', 'numero de telephone']],
  ['city', ['ville']],
  ['department', ['code postal', 'cp']],
  ['status', ['statut']],
  ['inviter', ['invite par', 'invitee par', 'invite e par']],
  ['birthday_day', ['anniversaire jour', 'jour']],
  ['birthday_month', ['anniversaire mois', 'mois']],
  ['birthday_year', ['annee de naissance', 'annee']],
  ['age_range', ['tranche d age', 'tranche age']],
  ['vehicle', ['vehicule e', 'vehicule', 'vehiculee']],
  ['serves', ['sert dans un departement']],
  ['service_department', ['departement de service']],
];
export const IMPORT_HEADERS = ['Prénom', 'Nom', 'E-mail', 'Téléphone', 'Ville', 'Code postal', 'Statut', 'Invité par', 'Anniversaire jour', 'Anniversaire mois', 'Année de naissance', 'Tranche d’âge', 'Véhiculé(e)', 'Sert dans un département', 'Département de service'];
export const normText = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function columnFor(header: string) {
  const h = normText(header);
  return IMPORT_COLUMNS.find(([, names]) => names.includes(h))?.[0] || null;
}

export type ImportRow = Record<string, string>;
export type CleanRow = {
  first: string; last: string; email: string; phone: string; city: string; department: string; status: string; inviter: string;
  details: ReturnType<typeof parsePersonDetails>;
};

/** Valide une ligne du fichier. Seuls le prénom et le nom sont obligatoires ; statut vide = Membre. */
export function cleanImportRow(r: ImportRow): {row?: CleanRow; error?: string} {
  const t = (k: string) => String(r[k] ?? '').trim().slice(0, 200);
  const first = t('first'), last = t('last'), email = t('email').toLowerCase();
  if (!first || !last) return {error: 'Prénom ou nom manquant'};
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return {error: 'E-mail invalide'};
  const rawStatus = t('status');
  const status = rawStatus ? PERSON_STATUSES.find((s) => normText(s) === normText(rawStatus)) : 'Membre';
  if (!status) return {error: `Statut inconnu (« ${rawStatus} »)`};
  const yn = (v: string) => { const n = normText(v); return n === 'oui' || n === 'non' ? n : n ? 'x' : ''; };
  const vehicle = yn(t('vehicle')), serves = yn(t('serves'));
  if (vehicle === 'x') return {error: 'Véhiculé(e) : oui ou non'};
  if (serves === 'x') return {error: 'Sert dans un département : oui ou non'};
  try {
    const details = parsePersonDetails({
      birthday_day: t('birthday_day'), birthday_month: t('birthday_month'), birthday_year: t('birthday_year'),
      age_range: t('age_range'), vehicle, serves: serves === 'oui' && !t('service_department') ? '' : serves, service_department: t('service_department'),
    });
    return {row: {first, last, email, phone: t('phone'), city: t('city'), department: t('department'), status, inviter: hasInviter(status) ? t('inviter') : '', details}};
  } catch (e) {
    return {error: (e as Error).message};
  }
}

export type Known = {first: string; last: string; email: string};
export type PlanLine = {line: number; name: string; email: string; kind: 'new' | 'known' | 'check' | 'invalid'; note: string};
/** Au-delà, le fichier est refusé plutôt que coupé en silence. */
export const IMPORT_MAX = 3000;

/** Nombre de lettres à changer pour passer d'un texte à l'autre (arrêt au-delà de `max`). */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...row) > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/**
 * Compare chaque ligne du fichier aux fiches existantes et aux lignes précédentes.
 * - même prénom et même nom, même inversés : déjà inscrite, ignorée ;
 * - même e-mail, nom presque identique, ou fiche existante sans nom de famille : à vérifier, importée seulement si sa ligne est dans `accepted` ;
 * - sinon : nouvelle.
 */
export function planImport(rows: unknown[], existing: Known[], accepted: ReadonlySet<number> = new Set()) {
  type Entry = {first: string; last: string; email: string; label: string; where: string};
  const key = (v: string) => normText(v).replace(/ /g, '');
  const entry = (p: Known, where: string): Entry => ({first: key(p.first), last: key(p.last), email: p.email.trim().toLowerCase(), label: `${p.first} ${p.last}`.trim(), where});
  const entries = existing.map((p) => entry(p, 'déjà dans l’application'));
  const exact = new Map<string, Entry>(), mails = new Map<string, Entry>();
  const remember = (e: Entry) => { if (!exact.has(e.first + '|' + e.last)) exact.set(e.first + '|' + e.last, e); if (e.email && !mails.has(e.email)) mails.set(e.email, e); };
  entries.forEach(remember);
  const lines: PlanLine[] = [], ok: CleanRow[] = [];
  rows.forEach((raw, i) => {
    const line = i + 2, r = raw && typeof raw === 'object' ? cleanImportRow(raw as ImportRow) : {error: 'Ligne illisible'};
    const given = raw && typeof raw === 'object' ? (raw as ImportRow) : {};
    if (!r.row) { lines.push({line, name: `${given.first || ''} ${given.last || ''}`.trim(), email: '', kind: 'invalid', note: r.error || 'Ligne invalide'}); return; }
    const me = entry(r.row, `ligne ${line} du fichier`), base = {line, name: me.label, email: r.row.email};
    const same = exact.get(me.first + '|' + me.last) || exact.get(me.last + '|' + me.first);
    if (same) { lines.push({...base, kind: 'known', note: same.where}); return; }
    const max = me.first.length + me.last.length >= 12 ? 2 : 1;
    const near = (a: string, b: string, e: Entry) => { const d = distance(a, e.first, max); return d <= max && d + distance(b, e.last, max) <= max; };
    const mail = me.email ? mails.get(me.email) : undefined;
    const twin = mail || entries.find((e) => (e.last ? near(me.first, me.last, e) || near(me.last, me.first, e) : e.first === me.first));
    if (twin) lines.push({...base, kind: 'check', note: mail ? `Même e-mail que ${twin.label} (${twin.where})` : `Ressemble à ${twin.label} (${twin.where})`});
    else lines.push({...base, kind: 'new', note: ''});
    if (twin && !accepted.has(line)) return;
    ok.push(r.row); entries.push(me); remember(me);
  });
  return {lines, ok};
}
