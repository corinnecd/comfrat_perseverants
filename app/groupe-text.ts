import {dateLabel, parisDay} from './dates';
import {utcAtParis} from './meeting-calendar';
import type {InviteAnswer} from './suivi';

/** Premier dimanche où la présence au culte est demandée. Avant cette date, rien n'est compté. */
export const CULTE_SINCE = '2027-01-03';
const shift = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Dernier dimanche du calendrier (jour compris), avec ou sans Com'Frat. */
export const lastSunday = (today = parisDay()) => shift(today, -new Date(today + 'T12:00:00Z').getUTCDay());
/** Heure d'ouverture du scan du culte, le dimanche matin (heure de Paris). */
export const CULTE_OPEN_HOUR = 6;
/** Scan du culte : du dimanche 6 h au lundi minuit, chaque dimanche. `soon` : c'est dimanche, mais il n'est pas encore 6 h. */
export function culteWindow(now = new Date()) {
  const day = lastSunday(parisDay(now)), at = now.toISOString(), opensAt = utcAtParis(day, CULTE_OPEN_HOUR), asked = day >= CULTE_SINCE;
  return {day, opensAt, open: asked && at >= opensAt && at < utcAtParis(shift(day, 2), 0), soon: asked && at < opensAt};
}
/** Dimanche affiché avec le QR : celui en cours jusqu'au lundi minuit, puis le prochain. */
export const culteQrDay = (now = new Date()) => { const w = culteWindow(now); return w.open || w.soon ? w.day : shift(w.day, 7); };
/** Lien et QR du culte à mettre dans le groupe WhatsApp : toujours les mêmes, chaque dimanche. */
export const CULTE_LINK = 'https://comfratperseverants.vercel.app/culte';
/** Dernier dimanche terminé (validation fermée) : le seul qui peut compter comme une absence. */
export const closedSunday = (now = new Date()) => { const w = lastSunday(parisDay(now)); return now.toISOString() >= utcAtParis(shift(w, 2), 0) ? w : shift(w, -7); };
export const sundaysBetween = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = shift(d, 7)) out.push(d); return out; };

/** Une personne suivie par un pilier (« Suivi par »). `pilier` est null si aucun n'est connu. */
export type GroupMember = {
  id: string; first: string; last: string; status: string; phone: string; pilier: string | null;
  /** Réponse du pilier à « As-tu invité… » pour le dimanche concerné, et présence à la Com'Frat ce jour-là. */
  invite: InviteAnswer | null; came: boolean;
  /** Dernier dimanche : vu·e (Com'Frat, validation personnelle ou pilier), absent·e, ou sans réponse. */
  culte: 'present' | 'absent' | null; by: 'comfrat' | 'soi' | 'pilier' | null;
  /** Dimanches de suite sans être vu·e, et Com'Frat manquées de suite (0 en dessous de 2, ou pour un mineur). */
  missed: number; missedComfrat: number; seen: string | null; seenComfrat: string | null;
};
export const isMissing = (g: GroupMember) => g.missed >= 2 || g.missedComfrat >= 2;
const day = (d: string) => dateLabel(d, {weekday: 'long', day: 'numeric', month: 'long'});
/** Vu·e au culte après sa dernière Com'Frat : son absence ne concerne que la Com'Frat. */
const atCulte = (g: GroupMember) => !!g.seen && g.seen > (g.seenComfrat || '');
export const missingText = (g: GroupMember) => (g.missed >= 2
  ? `pas vu·e ${g.missed} dimanches de suite${g.seen ? `, dernière présence le ${day(g.seen)}` : ''}`
  : `${atCulte(g) ? 'vient au culte, mais ' : ''}${g.missedComfrat} Com’Frat manquées de suite`);
export const newsText = (g: GroupMember, pilier: string) => `Bonjour ${g.first}, c’est ${pilier}, de la famille Les Persévérants. ${g.missed >= 2 ? 'Tu nous as manqué ces derniers dimanches' : 'Tu nous as manqué aux dernières Com’Frat'}. Comment vas-tu ? Ce serait une joie de te revoir.`;
