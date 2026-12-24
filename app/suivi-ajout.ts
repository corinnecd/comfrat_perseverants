import {normText} from './people-import';
import {REFERENTS} from './referents';

/** Une ligne de la liste des NA / NC reçus à un service, avant enregistrement. */
export type NewRow = {first: string; last: string; status: '' | 'NA' | 'NC'; pilier: string; phone: string; hint?: string};
/** Résultat de l'enregistrement. `already` : lignes déjà présentes dans le suivi ou ailleurs dans l'application. */
export type AddResult = {ok: true} | {ok: false; error: string; already?: {index: number; where: 'suivi' | 'app'}[]};
export const emptyRow = (): NewRow => ({first: '', last: '', status: '', pilier: '', phone: ''});

/** Autres façons d'écrire le nom d'un pilier (confirmées par Corinne Diarra), sans accents ni majuscules. */
const ALIASES: Record<string, string> = {felix: 'Felice', 'corinne diarra': 'Corinne'};

/** Pilier de la liste correspondant au nom écrit (« Sylvie M. », « Corinne »…), ou '' si aucun ou plusieurs. */
export function matchPilier(text: string) {
  const t = normText(text);
  if (!t) return '';
  if (ALIASES[t]) return ALIASES[t];
  const exact = REFERENTS.find((n) => normText(n) === t || normText(n).replace(/ /g, '') === t.replace(/ /g, ''));
  if (exact) return exact;
  const near = REFERENTS.filter((n) => normText(n).startsWith(t + ' '));
  return near.length === 1 ? near[0] : '';
}

/**
 * Liste collée depuis Notes, Excel ou WhatsApp : une personne par ligne, colonnes séparées par une tabulation, « ; » ou « | ».
 * Ordre attendu : prénom et nom, puis pilier. NA ou NC, le téléphone et un numéro de ligne sont reconnus où qu'ils soient.
 */
export function parseList(text: string): NewRow[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((line): NewRow[] => {
    const row = emptyRow(), words: string[] = [];
    for (const raw of line.split(/\t|;|\|| {3,}/)) {
      const c = raw.trim();
      if (!c || /^(\d{1,3}[.)]?|n[°ºo]\.?)$/i.test(c)) continue;
      if (/^n\.?[ac]\.?$/i.test(c)) row.status = c.replace(/\./g, '').toUpperCase() as 'NA' | 'NC';
      else if (/^\+?[\d\s().-]{8,25}$/.test(c)) row.phone = c;
      else words.push(c);
    }
    const name = (words[0] || '').replace(/^\d{1,3}\s*[.)-]?\s+/, '').split(/\s+/).filter(Boolean);
    if (!name.length || /^(nom|prenom)( |$)/.test(normText(words[0]))|| /^liste des/.test(normText(words[0]))) return [];
    row.first = name[0]; row.last = name.slice(1).join(' ');
    if (words[1]) { row.pilier = matchPilier(words[1]); if (!row.pilier) row.hint = words[1]; }
    return [row];
  });
}
