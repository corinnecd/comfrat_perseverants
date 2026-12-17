/**
 * Rattrapages exceptionnels d'un dimanche sans scan.
 * Pendant l'ouverture du QR de `meetingDay`, après avoir validé sa présence, chacun peut déclarer
 * « J'étais aussi présent·e le `missedDay` ». La question disparaît d'elle-même à la fermeture du QR.
 * Pour un futur oubli, ajouter simplement une ligne.
 */
export const CATCH_UPS: {meetingDay: string; missedDay: string; editUntil?: string}[] = [
  // editUntil : la question est aussi proposée à la fin de « Modifier mes informations », jusqu'à cette date incluse (heure de Paris).
  {meetingDay: '2026-12-20', missedDay: '2026-12-13', editUntil: '2026-12-31'},
];
export const catchUpFor = (meetingDay: string | null | undefined) => CATCH_UPS.find((c) => c.meetingDay === meetingDay) || null;
/** Rattrapage proposé à la fin de « Modifier mes informations » à la date `today` (AAAA-MM-JJ, Paris). */
export const editCatchUp = (today: string) => CATCH_UPS.find((c) => c.editUntil && today > c.missedDay && today <= c.editUntil) || null;
