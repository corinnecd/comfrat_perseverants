import {db} from '../../../../db/raw';
import {getOrCreateActiveSession} from '../../../checkin-session';
import {catchUpFor} from '../../../catch-up';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

/**
 * « Étiez-vous aussi présent·e dimanche dernier ? » : enregistre la présence déclarée pour le dimanche
 * manqué (mode « Rattrapage (déclaré) »), uniquement pendant l'ouverture du QR du dimanche de rattrapage.
 */
export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as {token?: unknown};
    if (typeof b.token !== 'string' || !b.token || b.token.length > 200) return json({error: 'Fiche introuvable.'}, 400);
    const active = await getOrCreateActiveSession(new Date());
    const cu = active.active ? catchUpFor(active.meetingDay) : null;
    if (!cu) return json({error: 'Le rattrapage n’est plus ouvert. Demandez à un responsable.'}, 410);
    const d = db();
    const p = await d.prepare('SELECT id FROM people WHERE token=?').bind(b.token).first<{id: string}>();
    if (!p) return json({error: 'Fiche introuvable.'}, 404);
    await d.prepare('INSERT INTO attendance(person,day,time,mode) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(p.id, cu.missedDay, new Date().toISOString(), 'Rattrapage (déclaré)').run();
    return json({ok: true, day: cu.missedDay});
  } catch (e) {
    console.error(e);
    return json({error: 'Service indisponible. Réessayez dans un instant.'}, 503);
  }
}
