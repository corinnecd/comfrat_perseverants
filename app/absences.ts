import {db} from '../db/raw';
import {isLongAbsent, missedComfrat, type Attendance, type Person} from './data';
import type {Absent} from './absent-text';
import {lastCompletedSunday} from './meeting-calendar';
import {byFirstName} from './name-order';
import {REF_PREFIX} from './referents';
import {SUIVI_STATUSES} from './suivi';

type Row = Person & {followed_by: string | null; pilier: string | null; validated: string | null; follower_email: string | null};

/**
 * Le pilier est celui déclaré dans « Suivi par ». Pour un NA ou un NC, c'est uniquement celui validé par un responsable.
 * `closed` : parcours arrêtés (autre famille, de passage…), à ne pas signaler. Pasteurs, enfants et mineurs exclus.
 */
export async function loadAbsents(closed: Set<string>, only?: string): Promise<Absent[]> {
  const d = db(), completed = lastCompletedSunday();
  const [people, visits, piliers] = await Promise.all([
    d.prepare("SELECT p.id,p.first,p.last,p.status,p.phone,p.created,pd.followed_by,pd.birthday_day,pd.birthday_month,pd.birthday_year,pd.age_range,f.pilier,f.validated,q.email AS follower_email FROM people p LEFT JOIN person_details pd ON pd.person=p.id LEFT JOIN suivi_files f ON f.person=p.id LEFT JOIN people q ON q.id=pd.followed_by WHERE p.status NOT IN ('Enfant','Pasteur')").all<Row>(),
    d.prepare('SELECT person,day FROM attendance UNION SELECT person,day FROM suivi_absences WHERE present=1').all<{person: string; day: string}>(),
    d.prepare("SELECT name,email FROM suivi_piliers WHERE code_hash IS NOT NULL AND email<>''").all<{name: string; email: string}>(),
  ]);
  const attendance = visits.results as Attendance[];
  const byEmail = new Map(piliers.results.map((p) => [p.email.trim().toLowerCase(), p.name]));
  const followerOf = (r: Row) => {
    if ((SUIVI_STATUSES as readonly string[]).includes(r.status)) return r.validated ? r.pilier : null;
    const v = r.followed_by || '';
    if (v.startsWith(REF_PREFIX)) return v.slice(REF_PREFIX.length);
    if (v.startsWith('autre:')) return v.slice(6).trim() || null;
    return (r.follower_email && byEmail.get(r.follower_email.trim().toLowerCase())) || (r.validated ? r.pilier : null);
  };
  return people.results.filter((r) => !closed.has(r.id) && isLongAbsent(r, attendance, completed))
    .map((r) => { const {last, missing} = missedComfrat(r, attendance, completed); return {id: r.id, first: r.first, last: r.last, phone: r.phone, seen: last, missing, pilier: followerOf(r)}; })
    .filter((x) => !only || x.pilier === only).sort(byFirstName);
}
