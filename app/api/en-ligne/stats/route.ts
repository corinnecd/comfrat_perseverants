import {db} from '../../../../db/raw';
import {accessRole, ensureSimpleAccess} from '../../../feedback-access';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

/** Assiduité en ligne (responsables) : chaque rencontre en ligne avec la liste des participants. */
export async function GET(req: Request) {
  try {
    await ensureSimpleAccess();
    if ((await accessRole(req)) !== 'team') return json({error: 'Accès réservé aux responsables.'}, 401);
    const d = db();
    const events = await d.prepare("SELECT id,name,kind,day FROM events WHERE kind IS NOT NULL AND kind<>'' ORDER BY day").all<{id: string; name: string; kind: string; day: string}>();
    const att = await d.prepare("SELECT ea.event,ea.person FROM event_attendance ea JOIN events e ON e.id=ea.event WHERE e.kind IS NOT NULL AND e.kind<>''").all<{event: string; person: string}>();
    const byEvent = new Map<string, string[]>();
    for (const a of att.results) { if (!byEvent.has(a.event)) byEvent.set(a.event, []); byEvent.get(a.event)!.push(a.person); }
    return json({events: events.results.map((e) => ({...e, attendees: byEvent.get(e.id) || []}))});
  } catch (e) {
    console.error(e);
    return json({error: 'Service indisponible. Réessayez.'}, 503);
  }
}
