import {countsAsComfrat} from '../../../dates';
import {db} from '../../../../db/raw';
import {parseCookie} from '../../../checkin-session';
import {parisDay} from '../../../dates';
import {onlineActivity, personSummary, seasonOf, type Occurrence, type Presence} from '../../../assiduity';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

/** « Mes points » : les points d’assiduité de la saison pour la personne reconnue (QR personnel ou appareil). */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const t = url.searchParams.get('token') || parseCookie(req, 'comfrat_person');
    if (!t || t.length > 200) return json({error: 'Fiche introuvable.'}, 401);
    const d = db();
    const person = await d.prepare('SELECT id,first,status FROM people WHERE token=?').bind(t).first<{id: string; first: string; status: string}>();
    if (!person) return json({error: 'Fiche introuvable.'}, 401);
    if (person.status === 'Enfant') return json({hidden: true});
    const season = seasonOf(parisDay());
    const from = `${season}-01-01`, to = `${season}-12-31`;
    const [days, mineSun, events, mineOnline] = await Promise.all([
      d.prepare('SELECT DISTINCT day FROM attendance WHERE day>=? AND day<=?').bind(from, to).all<{day: string}>(),
      d.prepare('SELECT day FROM attendance WHERE person=? AND day>=? AND day<=?').bind(person.id, from, to).all<{day: string}>(),
      d.prepare("SELECT id,day,kind FROM events WHERE kind IN ('enseignement','intercession') AND day>=? AND day<=?").bind(from, to).all<{id: string; day: string; kind: string}>(),
      d.prepare("SELECT e.day,e.kind FROM event_attendance ea JOIN events e ON e.id=ea.event WHERE ea.person=? AND e.kind IN ('enseignement','intercession') AND e.day>=? AND e.day<=?").bind(person.id, from, to).all<{day: string; kind: string}>(),
    ]);
    const occurrences: Occurrence[] = [
      ...days.results.filter((r) => countsAsComfrat(r.day)).map((r) => ({day: r.day, activity: 'dimanche' as const})),
      ...events.results.flatMap((e) => { const a = onlineActivity(e.kind); return a ? [{day: e.day, activity: a}] : []; }),
    ];
    const presences: Presence[] = [
      ...mineSun.results.filter((r) => countsAsComfrat(r.day)).map((r) => ({person: person.id, day: r.day, activity: 'dimanche' as const})),
      ...mineOnline.results.flatMap((e) => { const a = onlineActivity(e.kind); return a ? [{person: person.id, day: e.day, activity: a}] : []; }),
    ];
    return json({first: person.first, summary: personSummary(person.id, presences, occurrences, season)});
  } catch (e) {
    console.error(e);
    return json({error: 'Service indisponible.'}, 503);
  }
}
