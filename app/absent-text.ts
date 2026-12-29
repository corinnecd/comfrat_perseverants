import {dateLabel, nextComfrat} from './dates';

/** Personne absente à 2 Com'Frat de suite ou plus, avec le pilier à prévenir (null : aucun pilier connu). */
export type Absent = {id: string; first: string; last: string; phone: string; seen: string | null; missing: number; pilier: string | null};
export const seenText = (a: Pick<Absent, 'seen'>) => (a.seen ? `dernière présence le ${dateLabel(a.seen, {day: 'numeric', month: 'long'})}` : 'pas encore venu·e à une Com’Frat');
export const absentText = (first: string, pilier: string) => `Bonjour ${first}, c’est ${pilier}, de la famille Les Persévérants. Tu nous as manqué aux dernières Com’Frat, comment vas-tu ? La prochaine a lieu le ${dateLabel(nextComfrat(), {weekday: 'long', day: 'numeric', month: 'long'})}, après le culte. Ce serait une joie de te revoir.`;
