export const TIME_ZONE = 'Europe/Paris';
export function parisDay(now: Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}
/** Fin de validation en clair : « mardi soir minuit », ou « mardi 23:30 » si ce n'est pas minuit. */
export function untilLabel(iso: string) {
  const time = new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
  const midnight = time === '00:00';
  const day = new Date(Date.parse(iso) - (midnight ? 60000 : 0)).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: TIME_ZONE });
  return midnight ? `${day} soir minuit` : `${day} ${time}`;
}
/**
 * Calendrier des Com'Frat (planning de la salle Cinnamone, famille Les Persévérants).
 * Pour une année listée ici, SEULS ces dimanches sont des Com'Frat : QR, invitations, e-mails, absences et statistiques suivent cette liste.
 * Pour déplacer, ajouter ou retirer une date, modifier simplement la liste. Une année absente de la liste garde une Com'Frat chaque dimanche.
 */
export const COMFRAT_DATES: Record<string, readonly string[]> = {
  '2027': [
    '2027-01-17', '2027-01-31', '2027-02-21', '2027-03-07', '2027-03-28', '2027-04-18', '2027-05-02', '2027-05-23', '2027-06-06', '2027-06-27',
    '2027-07-18', '2027-08-01', '2027-08-22', '2027-09-05', '2027-09-26', '2027-10-17', '2027-10-31', '2027-11-21', '2027-12-05', '2027-12-26',
  ],
};
/** Dimanches sans Com'Frat, hors calendrier annuel. */
const NO_COMFRAT: readonly string[] = ['2026-12-27'];
export function isComfratDay(day: string) {
  const planned = COMFRAT_DATES[day.slice(0, 4)];
  return planned ? planned.includes(day) : new Date(day + 'T12:00:00Z').getUTCDay() === 0 && !NO_COMFRAT.includes(day);
}
/** Une présence de Com'Frat ne compte (points, absences, total du mois) que si la date est au calendrier. Les années sans calendrier gardent tout. */
export const countsAsComfrat = (day: string) => !COMFRAT_DATES[day.slice(0, 4)] || isComfratDay(day);
/** Dimanche de Com'Frat : 0 = le dernier (jour de référence compris), -1 = celui d'avant, 1 = le suivant (après la référence). */
export function sunday(offset = 0, referenceDay = parisDay()) {
  const date = new Date(referenceDay + 'T12:00:00Z'), iso = () => date.toISOString().slice(0, 10);
  const move = (days: number) => date.setUTCDate(date.getUTCDate() + days);
  if (offset > 0) { for (let left = offset; left > 0;) { move(1); if (isComfratDay(iso())) left--; } return iso(); }
  while (!isComfratDay(iso())) move(-1);
  for (let left = -offset; left > 0;) { move(-1); if (isComfratDay(iso())) left--; }
  return iso();
}
/** Prochaine Com'Frat, aujourd'hui compris. */
export const nextComfrat = (today = parisDay()) => (isComfratDay(today) ? today : sunday(1, today));
export function monthStart(offset = 0, referenceDay = parisDay()) {
  const date = new Date(referenceDay + 'T12:00:00Z');
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}
export function dateLabel(day: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Date non renseignée';
  return new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: TIME_ZONE }).format(new Date(day + 'T12:00:00Z')).replace(/(^|\s)1 (?=\p{L})/u, '$11er ');
}
/** Message quand le scan du dimanche est fermé, avec la prochaine date du calendrier. */
export const scanClosedText = (today = parisDay()) => `Pas de Com’Frat en ce moment. La prochaine a lieu le ${dateLabel(nextComfrat(today), { weekday: 'long', day: 'numeric', month: 'long' })} : le scan ouvre la veille à 18 h.`;
