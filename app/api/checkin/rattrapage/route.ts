import {db} from '../../../../db/raw';
import {getOrCreateActiveSession, parseCookie} from '../../../checkin-session';
import {catchUpFor, editCatchUp} from '../../../catch-up';
import {hasEditGrant} from '../../../edit-grant';
import {parisDay} from '../../../dates';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

/**
 * « Étiez-vous aussi présent·e dimanche dernier ? » : enregistre la présence déclarée pour le dimanche
 * manqué (mode « Rattrapage (déclaré) »), uniquement pendant l'ouverture du QR du dimanche de rattrapage.
 */
/** Fiche de la personne en train de modifier ses informations (jeton ou appareil) ; e-mail confirmé exigé. */
async function editor(req: Request, token: unknown) {
  const t = typeof token === 'string' && token ? token : parseCookie(req, 'comfrat_person');
  if (!t || t.length > 200) return null;
  const p = await db().prepare('SELECT id FROM people WHERE token=?').bind(t).first<{id: string}>();
  return p && (await hasEditGrant(req, p.id)) ? p : null;
}

/** Fin de « Modifier mes informations » : le rattrapage est-il proposé, et la présence est-elle déjà enregistrée ? */
export async function GET(req: Request) {
  try {
    const cu = editCatchUp(parisDay());
    if (!cu) return json({available: false});
    const p = await editor(req, new URL(req.url).searchParams.get('token'));
    if (!p) return json({available: false});
    const row = await db().prepare('SELECT 1 AS x FROM attendance WHERE person=? AND day=?').bind(p.id, cu.missedDay).first();
    return json({available: true, missedDay: cu.missedDay, already: !!row});
  } catch (e) {
    console.error(e);
    return json({available: false});
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as {token?: unknown; source?: unknown};
    if (b.source === 'edit') {
      const cu = editCatchUp(parisDay());
      if (!cu) return json({error: 'Le rattrapage n’est plus ouvert. Demandez à un responsable.'}, 410);
      const p = await editor(req, b.token);
      if (!p) return json({error: 'Confirmez d’abord votre e-mail dans « Modifier mes informations ».'}, 403);
      await db().prepare('INSERT INTO attendance(person,day,time,mode) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(p.id, cu.missedDay, new Date().toISOString(), 'Rattrapage (déclaré)').run();
      return json({ok: true, day: cu.missedDay});
    }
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
