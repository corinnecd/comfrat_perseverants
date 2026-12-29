import {countsAsComfrat, isComfratDay} from './dates';
import {byFirstName} from './name-order';
import {db, isUniqueViolation} from '../db/raw';
import {parisDay} from './dates';
import {normText} from './people-import';
import type {NewRow} from './suivi-ajout';
import {teamMeetingDay} from './checkin-session';
import {REFERENTS, REF_PREFIX} from './referents';
import {SUIVI_SINCE, SUIVI_STATUSES, cleanAnswers, cleanPersonFields, inviteSunday, nextSunday, isDay, isInviteAnswer, isStep, journey, questionsFor, type Answers, type InviteAnswer, type StepRow, type SuiviFile} from './suivi';

/** Erreur affichable telle quelle à l'utilisateur. */
export class SuiviError extends Error { constructor(message: string, readonly status = 400, readonly details: Record<string, unknown> = {}) { super(message); } }
const guard = <T,>(fn: () => T): T => { try { return fn(); } catch (e) { throw new SuiviError((e as Error).message); } };
const NO_MEETING = 'sans_comfrat:';
const statusMarks = SUIVI_STATUSES.map(() => '?').join(',');

type Row = {id: string; first: string; last: string; status: string; phone: string; inviter: string; pcreated: string; created: string; to_complete: string | null; followed_by: string | null; arrival: string; pilier: string | null; validated: string | null; received_by: string; civility: string; maiden_name: string; address: string; country: string; born_again: string; bapteme: string; bapteme_date: string; bapteme_icc: string; courses: string};

/** Crée la fiche de suivi des NA et NC qui n'en ont pas encore (arrivée = date d'inscription, à corriger par un responsable). */
async function ensureFiles() {
  await db().prepare(`INSERT INTO suivi_files(person,arrival,created) SELECT p.id,to_char(p.created::timestamptz AT TIME ZONE 'Europe/Paris','YYYY-MM-DD'),? FROM people p LEFT JOIN suivi_files f ON f.person=p.id WHERE f.person IS NULL AND p.to_complete IS NULL AND p.status IN (${statusMarks}) AND p.created>=? ON CONFLICT DO NOTHING`).bind(new Date().toISOString(), ...SUIVI_STATUSES, SUIVI_SINCE).run();
  // Personne ajoutée au suivi puis inscrite : ses présences notées par le pilier rejoignent celles de la Com'Frat.
  await db().batch([
    db().prepare("INSERT INTO attendance(person,day,time,mode) SELECT a.person,a.day,a.time,'Pilier' FROM suivi_absences a JOIN people p ON p.id=a.person WHERE a.present=1 AND p.to_complete IS NULL ON CONFLICT DO NOTHING"),
    db().prepare('DELETE FROM suivi_absences a USING people p WHERE p.id=a.person AND a.present=1 AND p.to_complete IS NULL'),
  ]);
}

const declaredName = (v: string | null) => (v?.startsWith(REF_PREFIX) ? v.slice(REF_PREFIX.length) : v?.startsWith('autre:') ? v.slice(6) : null);

/**
 * Fiches de suivi. `pilier` : seulement les fiches qui lui sont attribuées et validées.
 * Une personne devenue Membre (ou autre statut) garde sa fiche dans les statistiques si une étape a été remplie.
 */
export async function loadFiles(opts: {pilier?: string; person?: string} = {}) {
  await ensureFiles();
  const d = db(), meetingDay = await teamMeetingDay(), today = parisDay();
  const where = [`(p.status IN (${statusMarks}) OR EXISTS (SELECT 1 FROM suivi_steps s WHERE s.person=p.id))`], params: unknown[] = [...SUIVI_STATUSES];
  if (opts.pilier) { where.push('f.pilier=?', 'f.validated IS NOT NULL', `p.status IN (${statusMarks})`); params.push(opts.pilier, ...SUIVI_STATUSES); }
  if (opts.person) { where.push('f.person=?'); params.push(opts.person); }
  const [rows, steps, att, abs] = await Promise.all([
    d.prepare(`SELECT p.id,p.first,p.last,p.status,p.phone,p.inviter,p.created AS pcreated,p.to_complete,pd.followed_by,f.* FROM suivi_files f JOIN people p ON p.id=f.person LEFT JOIN person_details pd ON pd.person=p.id WHERE ${where.join(' AND ')} ORDER BY p.first,p.last`).bind(...params).all<Row>(),
    d.prepare('SELECT person,step,answers,done_at,done_by,reported FROM suivi_steps').all<Omit<StepRow, 'answers'> & {person: string; answers: string}>(),
    d.prepare("SELECT a.person,a.day,a.mode FROM attendance a JOIN suivi_files f ON f.person=a.person UNION ALL SELECT person,day,'Pilier' FROM suivi_absences WHERE present=1").all<{person: string; day: string; mode: string}>(),
    d.prepare('SELECT person FROM suivi_absences WHERE present=0 AND day=?').bind(meetingDay).all<{person: string}>(),
  ]);
  const days = (await d.prepare('SELECT DISTINCT day FROM attendance WHERE day>=? AND day<=?').bind(SUIVI_SINCE, today).all<{day: string}>()).results.map((x) => x.day).filter(countsAsComfrat);
  // Invitations du dimanche concerné, et dimanches sans Com'Frat signalés par un responsable.
  const sunday = inviteSunday(today), next = nextSunday(today);
  const [asked, off] = await Promise.all([
    d.prepare('SELECT person,answer FROM suivi_invitations WHERE day=?').bind(sunday.day).all<{person: string; answer: InviteAnswer}>(),
    d.prepare('SELECT key FROM settings WHERE key IN (?,?,?)').bind(NO_MEETING + next, NO_MEETING + sunday.day, NO_MEETING + meetingDay).all<{key: string}>(),
  ]);
  const answers = new Map(asked.results.map((x) => [x.person, x.answer])), cancelled = off.results.map((x) => x.key.slice(NO_MEETING.length));
  const absent = new Set(abs.results.map((x) => x.person));
  const files = rows.results.map((r): SuiviFile => {
    const mine = att.results.filter((a) => a.person === r.id), here = mine.find((a) => a.day === meetingDay);
    const since = days.filter((x) => x >= r.arrival);
    const done = steps.results.filter((s) => s.person === r.id).map((s): StepRow => ({step: s.step, answers: JSON.parse(s.answers) as Answers, done_at: s.done_at, done_by: s.done_by, reported: s.reported}));
    // L'inscription tardive d'une personne déjà suivie ne doit pas effacer ses échéances.
    const created = parisDay(new Date(r.pcreated < r.created ? r.pcreated : r.created));
    return {
      id: r.id, first: r.first, last: r.last, status: r.status, phone: r.phone, inviter: r.inviter, incomplete: !!r.to_complete, arrival: r.arrival, created, pilier: r.pilier, validated: r.validated, declared: declaredName(r.followed_by),
      received_by: r.received_by, civility: r.civility, maiden_name: r.maiden_name, address: r.address, country: r.country, born_again: r.born_again, bapteme: r.bapteme, bapteme_date: r.bapteme_date, bapteme_icc: r.bapteme_icc, courses: r.courses,
      journey: journey(r.arrival, created, done, today), presence: here ? 'present' : absent.has(r.id) ? 'absent' : null, presenceMode: here?.mode || null,
      comfrat: {present: mine.filter((a) => since.includes(a.day)).length, total: since.length}, invite: answers.get(r.id) || null,
    };
  });
  files.sort(byFirstName);
  return {files, meetingDay, today, cancelled, next, sunday: {day: sunday.day, open: sunday.open, comfrat: isComfratDay(sunday.day) && !cancelled.includes(sunday.day)}};
}

/** Annonce (ou rétablit) « Pas de Com'Frat ce dimanche » : les piliers invitent alors au culte. N'efface aucune réponse. */
export async function setNoMeeting(body: Record<string, unknown>) {
  if (typeof body.off !== 'boolean' || body.day !== nextSunday()) throw new SuiviError('Ce dimanche a changé. Rechargez la page.', 409);
  if (body.off) await db().prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').bind(NO_MEETING + body.day, new Date().toISOString()).run();
  else await db().prepare('DELETE FROM settings WHERE key=?').bind(NO_MEETING + body.day).run();
}

async function oneFile(person: unknown, pilier?: string) {
  if (typeof person !== 'string' || !person || person.length > 100) throw new SuiviError('Fiche introuvable.', 404);
  const {files, meetingDay, today, sunday} = await loadFiles({person, pilier});
  if (!files[0]) throw new SuiviError('Cette fiche ne fait pas partie de tes suivis.', 404);
  return {file: files[0], meetingDay, today, sunday};
}

/** Actions communes au pilier (`pilier` = son nom, limité à ses fiches) et aux responsables (`pilier` absent). */
export async function fileAction(body: Record<string, unknown>, author: string, pilier?: string) {
  const d = db(), now = new Date().toISOString();
  const {file, meetingDay, today, sunday} = await oneFile(body.person, pilier);
  if (body.action === 'step') {
    if (!isStep(body.step)) throw new SuiviError('Étape inconnue.');
    const key = body.step, info = file.journey.steps.find((s) => s.key === key)!;
    if (!file.validated) throw new SuiviError('Validez d’abord le pilier de cette personne.');
    if (info.state === 'arrete') throw new SuiviError('Le parcours de cette personne est arrêté.', 409);
    if (info.state === 'a_venir') throw new SuiviError('Cette étape s’ouvre 7 jours avant son échéance.', 409);
    const answers = guard(() => cleanAnswers(questionsFor(file.journey, key), body.answers, file.arrival));
    const batch = [
      d.prepare('INSERT INTO suivi_steps(person,step,answers,done_at,done_by) VALUES(?,?,?,?,?) ON CONFLICT(person,step) DO UPDATE SET answers=excluded.answers,done_at=excluded.done_at,done_by=excluded.done_by,reported=NULL').bind(file.id, key, JSON.stringify(answers), now, author),
      // Un suivi rempli vaut « A été recontacté·e » : la personne sort de la liste « À recontacter ».
      d.prepare("INSERT INTO followups(person,note,updated,recontacted) VALUES(?,'',?,?) ON CONFLICT(person) DO UPDATE SET recontacted=COALESCE(followups.recontacted,excluded.recontacted)").bind(file.id, now, now),
    ];
    if (answers.bapteme) batch.push(d.prepare('UPDATE suivi_files SET bapteme=?,bapteme_date=?,bapteme_icc=? WHERE person=?').bind(answers.bapteme, answers.bapteme_date || '', answers.bapteme_icc || '', file.id));
    await d.batch(batch);
  } else if (body.action === 'report') {
    if (!isStep(body.step)) throw new SuiviError('Étape inconnue.');
    await d.prepare('UPDATE suivi_steps SET reported=? WHERE person=? AND step=?').bind(body.done === true ? now : null, file.id, body.step).run();
  } else if (body.action === 'infos') {
    const f = guard(() => cleanPersonFields((body.fields || {}) as Record<string, unknown>));
    if (file.incomplete && body.identity) {
      const p = cleanIdentity(body.identity as Record<string, unknown>);
      await unique(() => d.prepare('UPDATE people SET first=?,last=?,phone=?,status=? WHERE id=? AND to_complete IS NOT NULL').bind(p.first, p.last, p.phone, p.status, file.id).run());
    }
    await d.prepare('UPDATE suivi_files SET received_by=?,civility=?,maiden_name=?,address=?,country=?,born_again=?,bapteme=?,bapteme_date=?,bapteme_icc=?,courses=? WHERE person=?').bind(f.received_by, f.civility, f.maiden_name, f.address, f.country, f.born_again, f.bapteme, f.bapteme_date, f.bapteme_icc, f.courses, file.id).run();
  } else if (body.action === 'invitation') {
    if (!sunday.open || body.day !== sunday.day) throw new SuiviError('Tu peux répondre du vendredi au dimanche. Recharge la page.', 409);
    if (!file.validated || file.journey.closed) throw new SuiviError('Le parcours de cette personne est terminé.', 409);
    if (!isInviteAnswer(body.value)) throw new SuiviError('Choisis une réponse.');
    await d.prepare('INSERT INTO suivi_invitations(person,day,answer,author,time) VALUES(?,?,?,?,?) ON CONFLICT(person,day) DO UPDATE SET answer=excluded.answer,author=excluded.author,time=excluded.time').bind(file.id, sunday.day, body.value, author, now).run();
  } else if (body.action === 'presence') {
    if (meetingDay > today) throw new SuiviError('La Com’Frat n’a pas encore eu lieu. Reviens dimanche.', 409);
    if (body.day !== meetingDay) throw new SuiviError('La rencontre a changé. Recharge la page.', 409);
    if (file.incomplete) {
      if (body.value !== 'present' && body.value !== 'absent') throw new SuiviError('Indique présent ou absent.');
      await d.prepare('INSERT INTO suivi_absences(person,day,author,time,present) VALUES(?,?,?,?,?) ON CONFLICT(person,day) DO UPDATE SET author=excluded.author,time=excluded.time,present=excluded.present').bind(file.id, meetingDay, author, now, body.value === 'present' ? 1 : 0).run();
    } else if (body.value === 'present') {
      await d.batch([
        d.prepare('INSERT INTO attendance(person,day,time,mode) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(file.id, meetingDay, now, 'Pilier'),
        d.prepare('DELETE FROM suivi_absences WHERE person=? AND day=?').bind(file.id, meetingDay),
      ]);
    } else if (body.value === 'absent') {
      // Une présence scannée ou saisie par l'équipe fait foi : seul un responsable peut la supprimer.
      if (file.presence === 'present' && file.presenceMode !== 'Pilier') throw new SuiviError('Cette présence a déjà été enregistrée à l’accueil. Seul un responsable peut la supprimer.', 409);
      await d.batch([
        d.prepare("DELETE FROM attendance WHERE person=? AND day=? AND mode='Pilier'").bind(file.id, meetingDay),
        d.prepare('INSERT INTO suivi_absences(person,day,author,time) VALUES(?,?,?,?) ON CONFLICT(person,day) DO UPDATE SET author=excluded.author,time=excluded.time').bind(file.id, meetingDay, author, now),
      ]);
    } else throw new SuiviError('Indique présent ou absent.');
  } else throw new SuiviError('Action inconnue.');
}

const same = (a: {first: string; last: string}, b: {first: string; last: string}) => normText(a.first) === normText(b.first) && normText(a.last) === normText(b.last);
async function unique<T>(fn: () => Promise<T>) {
  try { return await fn(); } catch (e) { if (isUniqueViolation(e)) throw new SuiviError('Une autre fiche porte déjà ce prénom et ce nom.', 409); throw e; }
}
function cleanIdentity(raw: Record<string, unknown>) {
  const t = (k: string, max: number) => { const v = raw[k] ?? ''; if (typeof v !== 'string' || v.trim().length > max) throw new SuiviError('Une information est trop longue.'); return v.trim(); };
  const p = {first: t('first', 100), last: t('last', 100), phone: t('phone', 40), status: t('status', 5)};
  if (!p.first) throw new SuiviError('Le prénom est obligatoire.');
  if (p.status !== 'NA' && p.status !== 'NC') throw new SuiviError(`Indiquez NA ou NC pour ${p.first}.`);
  if (p.phone && !/^\+?[\d\s().-]{8,25}$/.test(p.phone)) throw new SuiviError(`Vérifiez le téléphone de ${p.first}.`);
  return p;
}

/** Ajoute au suivi des NA / NC pas encore inscrits (fiches « à compléter », hors statistiques de la Com'Frat). Tout ou rien. */
export async function addNewcomers(body: Record<string, unknown>) {
  const d = db(), now = new Date().toISOString();
  if (!isDay(body.arrival) || body.arrival > parisDay()) throw new SuiviError('Indiquez une date de service valide.');
  const arrival = body.arrival, raw = Array.isArray(body.rows) ? (body.rows as NewRow[]) : [];
  if (!raw.length || raw.length > 200) throw new SuiviError('Ajoutez entre 1 et 200 personnes.');
  const rows = raw.map((r) => {
    if (!r || typeof r !== 'object') throw new SuiviError('Ligne illisible.');
    const p = cleanIdentity(r);
    if (!REFERENTS.includes(r.pilier)) throw new SuiviError(`Choisissez le pilier de ${p.first}.`);
    return {...p, pilier: r.pilier};
  });
  const existing = (await d.prepare("SELECT p.first,p.last,(f.person IS NOT NULL) AS followed FROM people p LEFT JOIN suivi_files f ON f.person=p.id WHERE p.status<>'Enfant'").all<{first: string; last: string; followed: boolean}>()).results;
  rows.forEach((r, i) => {
    const name = `${r.first} ${r.last}`.trim();
    if (rows.slice(0, i).some((x) => same(x, r))) throw new SuiviError(`${name} figure deux fois dans la liste. Ajoutez le nom pour les distinguer.`);
  });
  // Toutes les personnes déjà présentes sont signalées en une fois, ligne par ligne.
  const already = rows.flatMap((r, index) => { const m = existing.filter((x) => same(x, r)); return m.length ? [{index, where: m.some((x) => x.followed) ? 'suivi' : 'app'}] : []; });
  if (already.length) throw new SuiviError(already.length === rows.length && already.every((x) => x.where === 'suivi') ? 'Ces personnes sont déjà toutes dans le suivi : il n’y a rien à ajouter.' : `Rien n’a été enregistré : ${already.length} personne${already.length > 1 ? 's sont' : ' est'} déjà dans l’application.`, 409, {already});
  await unique(() => d.batch(rows.flatMap((r) => {
    const id = crypto.randomUUID();
    return [
      d.prepare("INSERT INTO people(id,first,last,email,phone,city,department,status,inviter,token,created,to_complete) VALUES(?,?,?,'',?,'','',?,'',?,?,?)").bind(id, r.first, r.last, r.phone, r.status, crypto.randomUUID() + crypto.randomUUID(), now, now),
      d.prepare('INSERT INTO person_details(person,followed_by) VALUES(?,?)').bind(id, REF_PREFIX + r.pilier),
      d.prepare('INSERT INTO suivi_files(person,arrival,pilier,validated,created) VALUES(?,?,?,?,?)').bind(id, arrival, r.pilier, now, now),
    ];
  })));
}

/** Retire une personne ajoutée par erreur. Impossible dès qu'elle s'est inscrite dans l'application. */
export async function removeNewcomer(body: Record<string, unknown>) {
  const {file} = await oneFile(body.person), d = db();
  if (!file.incomplete) throw new SuiviError('Cette personne est inscrite dans l’application : sa fiche ne peut pas être retirée ici.', 409);
  await d.batch(['followups', 'person_details'].map((t) => d.prepare(`DELETE FROM ${t} WHERE person=?`).bind(file.id)).concat(d.prepare('DELETE FROM people WHERE id=? AND to_complete IS NOT NULL').bind(file.id)));
}

/** La personne ajoutée au suivi (`from`) s'est inscrite de son côté (`person`) : une seule fiche, avec tout l'historique. */
export async function mergeNewcomer(body: Record<string, unknown>) {
  const {file: target} = await oneFile(body.person), {file: from} = await oneFile(body.from), d = db();
  if (!from.incomplete || target.incomplete || target.validated || target.journey.steps.some((s) => s.done)) throw new SuiviError('Ces deux fiches ne peuvent pas être réunies.', 409);
  await d.batch([
    d.prepare('DELETE FROM suivi_files WHERE person=?').bind(target.id),
    d.prepare('DELETE FROM suivi_absences WHERE person=?').bind(target.id),
    d.prepare('DELETE FROM suivi_reminders WHERE person=?').bind(target.id),
    d.prepare('DELETE FROM suivi_invitations WHERE person=?').bind(target.id),
    d.prepare('INSERT INTO culte(person,day,present,source,author,time) SELECT ?,day,present,source,author,time FROM culte WHERE person=? ON CONFLICT DO NOTHING').bind(target.id, from.id),
    d.prepare('DELETE FROM culte WHERE person=?').bind(from.id),
    ...['suivi_files', 'suivi_steps', 'suivi_absences', 'suivi_reminders', 'suivi_invitations'].map((t) => d.prepare(`UPDATE ${t} SET person=? WHERE person=?`).bind(target.id, from.id)),
    d.prepare("UPDATE suivi_files SET civility=CASE WHEN civility='' THEN ? ELSE civility END WHERE person=?").bind(target.civility, target.id),
    d.prepare('INSERT INTO person_details(person,followed_by) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET followed_by=excluded.followed_by').bind(target.id, REF_PREFIX + from.pilier),
    d.prepare('INSERT INTO followups(person,note,updated,recontacted) SELECT ?,note,updated,recontacted FROM followups WHERE person=? ON CONFLICT(person) DO UPDATE SET recontacted=COALESCE(followups.recontacted,excluded.recontacted)').bind(target.id, from.id),
    d.prepare('DELETE FROM followups WHERE person=?').bind(from.id),
    d.prepare('DELETE FROM person_details WHERE person=?').bind(from.id),
    d.prepare('DELETE FROM people WHERE id=? AND to_complete IS NOT NULL').bind(from.id),
  ]);
}

/** Attribution d'une personne à un pilier, avec sa date d'arrivée à ICC (réservé aux responsables). */
export async function assign(body: Record<string, unknown>) {
  const {file, today} = await oneFile(body.person);
  if (typeof body.pilier !== 'string' || !REFERENTS.includes(body.pilier)) throw new SuiviError('Choisissez un pilier dans la liste.');
  if (!isDay(body.arrival) || body.arrival > today) throw new SuiviError('Indiquez une date d’arrivée valide.');
  const changed = file.pilier !== body.pilier;
  await db().batch([
    db().prepare('UPDATE suivi_files SET pilier=?,arrival=?,validated=COALESCE(validated,?) WHERE person=?').bind(body.pilier, body.arrival, new Date().toISOString(), file.id),
    db().prepare('INSERT INTO person_details(person,followed_by) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET followed_by=excluded.followed_by').bind(file.id, REF_PREFIX + body.pilier),
    // Nouveau pilier ou nouvelle date : les rappels repartent de zéro.
    ...(changed || file.arrival !== body.arrival ? [db().prepare('DELETE FROM suivi_reminders WHERE person=?').bind(file.id)] : []),
  ]);
}
