/**
 * Rattrapages exceptionnels d'un dimanche sans scan.
 * Pendant l'ouverture du QR de `meetingDay`, après avoir validé sa présence, chacun peut déclarer
 * « J'étais aussi présent·e le `missedDay` ». La question disparaît d'elle-même à la fermeture du QR.
 * Pour un futur oubli, ajouter simplement une ligne.
 */
export const CATCH_UPS: {meetingDay: string; missedDay: string}[] = [
  {meetingDay: '2026-12-20', missedDay: '2026-12-13'},
];
export const catchUpFor = (meetingDay: string | null | undefined) => CATCH_UPS.find((c) => c.meetingDay === meetingDay) || null;
