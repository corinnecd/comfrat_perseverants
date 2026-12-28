import {db} from '../db/raw';
import {parisDay} from './dates';
import {parisTime, type EventRow} from './events-store';

/** Types de rencontres suivies à part de la Com'Frat. */
export type OnlineKind = 'enseignement' | 'intercession' | 'reunion_piliers' | 'reunion_conseil';
export const ONLINE_KINDS: {kind: OnlineKind; label: string; short: string; audience: 'tous' | 'piliers' | 'conseil'}[] = [
  {kind: 'enseignement', label: 'Enseignement du lundi', short: 'Enseignement', audience: 'tous'},
  {kind: 'intercession', label: 'Prière et intercession pour les âmes', short: 'Intercession', audience: 'tous'},
  {kind: 'reunion_piliers', label: 'Réunion des piliers', short: 'Réunion piliers', audience: 'piliers'},
  {kind: 'reunion_conseil', label: 'Réunion du conseil', short: 'Réunion conseil', audience: 'conseil'},
];
export const kindInfo = (k: string | null | undefined) => ONLINE_KINDS.find((x) => x.kind === k) || null;

/**
 * Rencontres en ligne régulières : créées automatiquement chaque semaine.
 * Ouverture 30 min avant le début ; les retardataires peuvent valider jusqu'au lendemain soir minuit (heure de Paris).
 */
export const RECURRING: {kind: OnlineKind; weekday: number; start: string; end: string; dayLabel: string}[] = [
  {kind: 'enseignement', weekday: 1, start: '21:00', end: '23:00', dayLabel: 'Chaque lundi, 21 h – 23 h'},
  {kind: 'intercession', weekday: 6, start: '22:00', end: '23:30', dayLabel: 'Chaque samedi, 22 h – 23 h 30'},
];
/** Ancienne règle (1 h après la fin) : sert seulement à prolonger une rencontre déjà créée. */
const OPEN_BEFORE_MIN = 30, OLD_CLOSE_AFTER_MIN = 60;
const shift = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const weekdayOf = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay();
const addMin = (iso: string, m: number) => new Date(Date.parse(iso) + m * 60000).toISOString();

/** Créneau (ouverture / fermeture) d'une rencontre régulière pour un jour donné. */
function windowFor(r: (typeof RECURRING)[number], day: string) {
  const start = parisTime(day, r.start)!, endSame = parisTime(day, r.end)!;
  const end = endSame > start ? endSame : parisTime(shift(day, 1), r.end)!;
  return {opens: addMin(start, -OPEN_BEFORE_MIN), ends: end, closes: parisTime(shift(day, 2), '00:00')!, oldCloses: addMin(end, OLD_CLOSE_AFTER_MIN)};
}

/** Créneau prévu d'une rencontre régulière, ou null pour les autres événements. */
export function recurringWindow(ev: {kind?: string | null; day: string}) {
  const r = RECURRING.find((x) => x.kind === ev.kind);
  return r && weekdayOf(ev.day) === r.weekday ? windowFor(r, ev.day) : null;
}

/** Crée (si besoin) les rencontres régulières dont le créneau est ouvert maintenant. */
export async function ensureRecurringOpen(now = new Date()) {
  const today = parisDay(now);
  const d = db();
  for (const r of RECURRING) {
    for (const day of [today, shift(today, -1)]) {
      if (weekdayOf(day) !== r.weekday) continue;
      const w = windowFor(r, day);
      if (now.toISOString() < w.opens || now.toISOString() >= w.closes) continue;
      const existing = await d.prepare('SELECT id,closes_at FROM events WHERE kind=? AND day=?').bind(r.kind, day).first<{id: string; closes_at: string}>();
      // Créée avec l'ancienne fermeture : prolongée. Une fermeture faite à la main n'est jamais modifiée.
      if (existing && existing.closes_at === w.oldCloses) await d.prepare('UPDATE events SET closes_at=? WHERE id=? AND closes_at=?').bind(w.closes, existing.id, w.oldCloses).run();
      if (!existing) {
        const label = kindInfo(r.kind)!.label;
        await d.prepare('INSERT INTO events(id,name,day,opens_at,closes_at,token,created,kind) VALUES(?,?,?,?,?,?,?,?)')
          .bind(crypto.randomUUID(), label, day, w.opens, w.closes, crypto.randomUUID() + crypto.randomUUID(), now.toISOString(), r.kind).run();
      }
    }
  }
}

/** Prochain créneau d'une rencontre régulière (pour l'afficher quand rien n'est ouvert). */
export function nextRecurring(now = new Date()) {
  const today = parisDay(now);
  const out: {kind: OnlineKind; label: string; opens: string; starts: string}[] = [];
  for (const r of RECURRING) {
    for (let i = 0; i < 8; i++) {
      const day = shift(today, i);
      if (weekdayOf(day) !== r.weekday) continue;
      const w = windowFor(r, day);
      if (w.closes <= now.toISOString()) continue;
      out.push({kind: r.kind, label: kindInfo(r.kind)!.label, opens: w.opens, starts: parisTime(day, r.start)!});
      break;
    }
  }
  return out.sort((a, b) => a.starts.localeCompare(b.starts));
}

/** Rencontres en ligne ouvertes maintenant (régulières + réunions créées par les responsables). */
export async function openOnlineEvents(now = new Date()) {
  await ensureRecurringOpen(now);
  const iso = now.toISOString();
  const rows = await db().prepare("SELECT * FROM events WHERE kind IS NOT NULL AND kind<>'' AND opens_at<=? AND closes_at>? ORDER BY opens_at").bind(iso, iso).all<EventRow & {kind: string}>();
  return latestOccurrences(rows.results);
}

/** Une seule rencontre régulière affichée par type : la plus récente (une ancienne rouverte par erreur ne capte pas les présences du jour). */
export function latestOccurrences<T extends {kind: string; day: string}>(rows: T[]) {
  const regular = (k: string) => RECURRING.some((r) => r.kind === k);
  return rows.filter((e, i) => !regular(e.kind) || !rows.some((o, j) => o.kind === e.kind && (o.day > e.day || (o.day === e.day && j < i))));
}

/** « Rouvrir » une ancienne rencontre régulière le jour même de la suivante : c'est celle d'aujourd'hui qu'il faut ouvrir. */
export async function openTodayInstead(ev: EventRow & {kind?: string | null}, now = new Date()) {
  const today = parisDay(now), r = RECURRING.find((x) => x.kind === ev.kind);
  if (!r || ev.day >= today || weekdayOf(today) !== r.weekday) return false;
  const w = windowFor(r, today), iso = now.toISOString();
  if (iso >= w.closes) return false;
  const d = db();
  const existing = await d.prepare('SELECT id,opens_at,closes_at FROM events WHERE kind=? AND day=?').bind(r.kind, today).first<{id: string; opens_at: string; closes_at: string}>();
  if (existing) await d.prepare('UPDATE events SET opens_at=?,closes_at=? WHERE id=?').bind(existing.opens_at < iso ? existing.opens_at : iso, existing.closes_at > iso ? existing.closes_at : w.closes, existing.id).run();
  else await d.prepare('INSERT INTO events(id,name,day,opens_at,closes_at,token,created,kind) VALUES(?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), kindInfo(r.kind)!.label, today, iso, w.closes, crypto.randomUUID() + crypto.randomUUID(), iso, r.kind).run();
  return true;
}

/** La personne peut-elle valider sa présence à ce type de rencontre ? */
export async function canAttend(kind: string, personId: string, status: string) {
  const info = kindInfo(kind);
  if (!info || info.audience === 'tous') return true;
  if (info.audience === 'piliers') return status === 'Pilier' || status === 'Pasteur';
  const row = await db().prepare('SELECT conseil FROM person_details WHERE person=?').bind(personId).first<{conseil: string | null}>();
  return row?.conseil === 'oui' || status === 'Pasteur';
}
