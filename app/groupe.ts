import {db} from '../db/raw';
import {isLongAbsent, isMinor, missedComfrat, type Attendance, type Person} from './data';
import {CULTE_SINCE, closedSunday, culteWindow, lastSunday, sundaysBetween, type GroupMember} from './groupe-text';
import {lastCompletedSunday} from './meeting-calendar';
import {byFirstName} from './name-order';
import {REF_PREFIX} from './referents';
import {SUIVI_STATUSES, inviteSunday, isInviteAnswer, type InviteAnswer, type SuiviFile} from './suivi';
import {SuiviError} from './suivi-store';

type Row = Person & {followed_by: string | null; pilier: string | null; validated: string | null; follower_email: string | null};

/**
 * Tous les adultes, avec leur pilier : celui de « Suivi par ». Pour un NA ou un NC, uniquement celui validé par un responsable.
 * `files` sert à écarter les parcours arrêtés (autre famille, de passage…). `only` : seulement le groupe de ce pilier.
 */
export async function loadGroups(files: SuiviFile[], only?: string, now = new Date()): Promise<GroupMember[]> {
  const d = db(), asked = inviteSunday().day, last = lastSunday(), completed = lastCompletedSunday(now), closed = new Set(files.filter((f) => f.journey.closed).map((f) => f.id));
  const [people, visits, culte, answers, piliers] = await Promise.all([
    d.prepare("SELECT p.id,p.first,p.last,p.status,p.phone,p.created,pd.followed_by,pd.birthday_day,pd.birthday_month,pd.birthday_year,pd.age_range,f.pilier,f.validated,q.email AS follower_email FROM people p LEFT JOIN person_details pd ON pd.person=p.id LEFT JOIN suivi_files f ON f.person=p.id LEFT JOIN people q ON q.id=pd.followed_by WHERE p.status NOT IN ('Enfant','Pasteur')").all<Row>(),
    d.prepare('SELECT person,day FROM attendance UNION SELECT person,day FROM suivi_absences WHERE present=1').all<{person: string; day: string}>(),
    d.prepare('SELECT person,day,present,source FROM culte').all<{person: string; day: string; present: number; source: string}>(),
    d.prepare('SELECT person,answer FROM suivi_invitations WHERE day=?').bind(asked).all<{person: string; answer: InviteAnswer}>(),
    d.prepare("SELECT name,email FROM suivi_piliers WHERE code_hash IS NOT NULL AND email<>''").all<{name: string; email: string}>(),
  ]);
  const byEmail = new Map(piliers.results.map((p) => [p.email.trim().toLowerCase(), p.name])), invites = new Map(answers.results.map((x) => [x.person, x.answer]));
  const attendance = visits.results as Attendance[], comfrat = new Map<string, Set<string>>(), sundays = new Map<string, Set<string>>();
  const put = (m: Map<string, Set<string>>, p: string, x: string) => { if (!m.has(p)) m.set(p, new Set()); m.get(p)!.add(x); };
  for (const v of attendance) { put(comfrat, v.person, v.day); put(sundays, v.person, v.day); }
  for (const c of culte.results) if (Number(c.present)) put(sundays, c.person, c.day);
  const recorded = new Set([...sundays.values()].flatMap((s) => [...s]));
  // Un dimanche où personne n'a rien validé ne compte pas comme une absence.
  const counted = sundaysBetween(CULTE_SINCE, closedSunday(now)).filter((x) => recorded.has(x)).reverse();
  const followerOf = (r: Row) => {
    if ((SUIVI_STATUSES as readonly string[]).includes(r.status)) return r.validated ? r.pilier : null;
    const v = r.followed_by || '';
    if (v.startsWith(REF_PREFIX)) return v.slice(REF_PREFIX.length);
    if (v.startsWith('autre:')) return v.slice(6).trim() || null;
    return (r.follower_email && byEmail.get(r.follower_email.trim().toLowerCase())) || (v !== 'aucun' && r.validated ? r.pilier : null);
  };
  return people.results.filter((r) => !closed.has(r.id)).map((r): GroupMember => {
    const mine = sundays.get(r.id) || new Set<string>(), here = culte.results.find((c) => c.person === r.id && c.day === last), minor = isMinor(r), since = r.created.slice(0, 10);
    let missed = 0;
    if (!minor) for (const x of counted) { if (x < since || mine.has(x)) break; missed++; }
    const atComfrat = !!comfrat.get(r.id)?.has(last), c = missedComfrat(r, attendance, completed);
    return {
      id: r.id, first: r.first, last: r.last, status: r.status, phone: r.phone || '', pilier: followerOf(r), invite: invites.get(r.id) || null, came: !!comfrat.get(r.id)?.has(asked),
      culte: atComfrat ? 'present' : here ? (Number(here.present) ? 'present' : 'absent') : null, by: atComfrat ? 'comfrat' : here ? (here.source === 'soi' ? 'soi' : 'pilier') : null,
      missed: missed >= 2 ? missed : 0, missedComfrat: isLongAbsent(r, attendance, completed) ? c.missing : 0, seen: [...mine].sort().at(-1) || null, seenComfrat: c.last,
    };
  }).filter((g) => !only || g.pilier === only).sort(byFirstName);
}

/** Réponses du pilier pour une personne de son groupe : invitation du dimanche, présence au culte. */
export async function groupAction(body: Record<string, unknown>, pilier: string, files: SuiviFile[]) {
  const d = db(), now = new Date().toISOString(), g = (await loadGroups(files, pilier)).find((x) => x.id === body.person);
  if (!g) throw new SuiviError('Cette personne ne fait pas partie de ton groupe.', 404);
  if (body.action === 'invitation') {
    const sunday = inviteSunday();
    if (!sunday.open || body.day !== sunday.day) throw new SuiviError('Tu peux répondre du vendredi au dimanche. Recharge la page.', 409);
    if (!isInviteAnswer(body.value)) throw new SuiviError('Choisis une réponse.');
    await d.prepare('INSERT INTO suivi_invitations(person,day,answer,author,time) VALUES(?,?,?,?,?) ON CONFLICT(person,day) DO UPDATE SET answer=excluded.answer,author=excluded.author,time=excluded.time').bind(g.id, sunday.day, body.value, pilier, now).run();
    return;
  }
  const day = lastSunday();
  if (day < CULTE_SINCE || body.day !== day) throw new SuiviError('Ce dimanche a changé. Recharge la page.', 409);
  if (body.value !== 'present' && body.value !== 'absent') throw new SuiviError('Indique si la personne était là.');
  if (g.by === 'comfrat' || g.by === 'soi') throw new SuiviError(`${g.first} a déjà validé sa présence.`, 409);
  await saveCulte(g.id, day, body.value === 'present', 'pilier', pilier);
}

/** Enregistre une présence au culte. Une validation personnelle n'est jamais remplacée par la réponse d'un pilier. */
export async function saveCulte(person: string, day: string, present: boolean, source: 'soi' | 'pilier', author: string) {
  await db().prepare("INSERT INTO culte(person,day,present,source,author,time) VALUES(?,?,?,?,?,?) ON CONFLICT(person,day) DO UPDATE SET present=excluded.present,source=excluded.source,author=excluded.author,time=excluded.time WHERE culte.source<>'soi' OR excluded.source='soi'").bind(person, day, present ? 1 : 0, source, author, new Date().toISOString()).run();
}

/** Vue des responsables : pour chaque dimanche depuis le début, qui est venu et qui est noté absent. */
export async function loadSundays() {
  const d = db(), {day} = culteWindow(), days = day < CULTE_SINCE ? [] : sundaysBetween(CULTE_SINCE, day).reverse();
  const [visits, culte] = await Promise.all([
    d.prepare('SELECT person,day FROM attendance WHERE day>=?').bind(CULTE_SINCE).all<{person: string; day: string}>(),
    d.prepare('SELECT person,day,present FROM culte').all<{person: string; day: string; present: number}>(),
  ]);
  return days.map((x) => {
    const comfrat = visits.results.filter((v) => v.day === x).map((v) => v.person), rows = culte.results.filter((c) => c.day === x);
    const present = [...new Set([...comfrat, ...rows.filter((c) => Number(c.present)).map((c) => c.person)])];
    return {day: x, comfrat: comfrat.length, present, absent: rows.filter((c) => !Number(c.present) && !present.includes(c.person)).map((c) => c.person)};
  });
}
