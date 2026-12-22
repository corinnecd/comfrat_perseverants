import {db} from '../db/raw';
import {parisDay} from './dates';
import {teamMeetingDay} from './checkin-session';
import {REFERENTS, REF_PREFIX} from './referents';
import {SUIVI_SINCE, SUIVI_STATUSES, cleanAnswers, cleanPersonFields, isDay, isStep, journey, questionsFor, type Answers, type StepRow, type SuiviFile} from './suivi';

/** Erreur affichable telle quelle à l'utilisateur. */
export class SuiviError extends Error { constructor(message: string, readonly status = 400) { super(message); } }
const guard = <T,>(fn: () => T): T => { try { return fn(); } catch (e) { throw new SuiviError((e as Error).message); } };
const statusMarks = SUIVI_STATUSES.map(() => '?').join(',');

type Row = {id: string; first: string; last: string; status: string; phone: string; pcreated: string; followed_by: string | null; arrival: string; pilier: string | null; validated: string | null; received_by: string; civility: string; maiden_name: string; address: string; country: string; born_again: string; bapteme: string; bapteme_date: string; bapteme_icc: string; courses: string};

/** Crée la fiche de suivi des NA et NC qui n'en ont pas encore (arrivée = date d'inscription, à corriger par un responsable). */
async function ensureFiles() {
  await db().prepare(`INSERT INTO suivi_files(person,arrival,created) SELECT p.id,to_char(p.created::timestamptz AT TIME ZONE 'Europe/Paris','YYYY-MM-DD'),? FROM people p LEFT JOIN suivi_files f ON f.person=p.id WHERE f.person IS NULL AND p.to_complete IS NULL AND p.status IN (${statusMarks}) AND p.created>=? ON CONFLICT DO NOTHING`).bind(new Date().toISOString(), ...SUIVI_STATUSES, SUIVI_SINCE).run();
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
    d.prepare(`SELECT p.id,p.first,p.last,p.status,p.phone,p.created AS pcreated,pd.followed_by,f.* FROM suivi_files f JOIN people p ON p.id=f.person LEFT JOIN person_details pd ON pd.person=p.id WHERE ${where.join(' AND ')} ORDER BY p.first,p.last`).bind(...params).all<Row>(),
    d.prepare('SELECT person,step,answers,done_at,done_by,reported FROM suivi_steps').all<Omit<StepRow, 'answers'> & {person: string; answers: string}>(),
    d.prepare('SELECT a.person,a.day,a.mode FROM attendance a JOIN suivi_files f ON f.person=a.person').all<{person: string; day: string; mode: string}>(),
    d.prepare('SELECT person FROM suivi_absences WHERE day=?').bind(meetingDay).all<{person: string}>(),
  ]);
  const days = (await d.prepare('SELECT DISTINCT day FROM attendance WHERE day>=? AND day<=?').bind(SUIVI_SINCE, today).all<{day: string}>()).results.map((x) => x.day);
  const absent = new Set(abs.results.map((x) => x.person));
  const files = rows.results.map((r): SuiviFile => {
    const mine = att.results.filter((a) => a.person === r.id), here = mine.find((a) => a.day === meetingDay);
    const since = days.filter((x) => x >= r.arrival);
    const done = steps.results.filter((s) => s.person === r.id).map((s): StepRow => ({step: s.step, answers: JSON.parse(s.answers) as Answers, done_at: s.done_at, done_by: s.done_by, reported: s.reported}));
    const created = parisDay(new Date(r.pcreated));
    return {
      id: r.id, first: r.first, last: r.last, status: r.status, phone: r.phone, arrival: r.arrival, created, pilier: r.pilier, validated: r.validated, declared: declaredName(r.followed_by),
      received_by: r.received_by, civility: r.civility, maiden_name: r.maiden_name, address: r.address, country: r.country, born_again: r.born_again, bapteme: r.bapteme, bapteme_date: r.bapteme_date, bapteme_icc: r.bapteme_icc, courses: r.courses,
      journey: journey(r.arrival, created, done, today), presence: here ? 'present' : absent.has(r.id) ? 'absent' : null, presenceMode: here?.mode || null,
      comfrat: {present: mine.filter((a) => since.includes(a.day)).length, total: since.length},
    };
  });
  return {files, meetingDay, today};
}

async function oneFile(person: unknown, pilier?: string) {
  if (typeof person !== 'string' || !person || person.length > 100) throw new SuiviError('Fiche introuvable.', 404);
  const {files, meetingDay, today} = await loadFiles({person, pilier});
  if (!files[0]) throw new SuiviError('Cette fiche ne fait pas partie de tes suivis.', 404);
  return {file: files[0], meetingDay, today};
}

/** Actions communes au pilier (`pilier` = son nom, limité à ses fiches) et aux responsables (`pilier` absent). */
export async function fileAction(body: Record<string, unknown>, author: string, pilier?: string) {
  const d = db(), now = new Date().toISOString();
  const {file, meetingDay, today} = await oneFile(body.person, pilier);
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
    await d.prepare('UPDATE suivi_files SET received_by=?,civility=?,maiden_name=?,address=?,country=?,born_again=?,bapteme=?,bapteme_date=?,bapteme_icc=?,courses=? WHERE person=?').bind(f.received_by, f.civility, f.maiden_name, f.address, f.country, f.born_again, f.bapteme, f.bapteme_date, f.bapteme_icc, f.courses, file.id).run();
  } else if (body.action === 'presence') {
    if (meetingDay > today) throw new SuiviError('La Com’Frat n’a pas encore eu lieu. Reviens dimanche.', 409);
    if (body.day !== meetingDay) throw new SuiviError('La rencontre a changé. Recharge la page.', 409);
    if (body.value === 'present') {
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
