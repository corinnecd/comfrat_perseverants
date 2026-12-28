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
export function sunday(offset = 0, referenceDay = parisDay()) {
  const date = new Date(referenceDay + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() - date.getUTCDay() + offset * 7);
  return date.toISOString().slice(0, 10);
}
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
