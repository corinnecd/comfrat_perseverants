import {db} from '../../../db/raw';
import {parseCookie, personCookie} from '../../checkin-session';
import {markEventPresence} from '../../events-store';
import {canAttend, kindInfo, nextRecurring, openOnlineEvents, RECURRING, recurringWindow} from '../../online';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, {status, headers: {'Cache-Control': 'no-store', ...headers}});

/**
 * Rencontres en ligne (enseignement du lundi, intercession du samedi, réunions des piliers / du conseil).
 * GET : rencontres ouvertes maintenant (+ prochaines si aucune), prénom de l'appareil et présences déjà validées.
 * POST {event, token?} : valide la présence (appareil reconnu, ou jeton obtenu par « Déjà inscrit·e »).
 */
export async function GET(req: Request) {
  try {
    const events = await openOnlineEvents();
    const own = parseCookie(req, 'comfrat_person');
    const p = own ? await db().prepare("SELECT id,first,status FROM people WHERE token=? AND status<>'Enfant'").bind(own).first<{id: string; first: string; status: string}>() : null;
    const out = [];
    // `code` (inscription + présence) : seulement pour les rencontres ouvertes à tous, jamais pour les piliers ou le conseil.
    for (const e of events) {
      const info = kindInfo(e.kind)!;
      const already = p ? !!(await db().prepare('SELECT person FROM event_attendance WHERE event=? AND person=?').bind(e.id, p.id).first()) : false;
      out.push({id: e.id, name: e.name, kind: e.kind, audience: info.audience, day: e.day, closesAt: e.closes_at, over: (recurringWindow(e)?.ends ?? e.closes_at) <= new Date().toISOString(), code: info.audience === 'tous' ? e.token : undefined, alreadyPresent: already, allowed: p ? await canAttend(e.kind, p.id, p.status) : null});
    }
    return json({events: out, first: p?.first || null, next: out.length ? [] : nextRecurring()});
  } catch (e) {
    console.error(e);
    return json({error: 'Service indisponible. Réessayez.'}, 503);
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as {event?: unknown; token?: unknown};
    if (typeof b.event !== 'string' || b.event.length > 100) return json({error: 'Rencontre introuvable.'}, 400);
    const open = await openOnlineEvents();
    let ev = open.find((e) => e.id === b.event);
    if (!ev) {
      // Page restée affichée avec une ancienne rencontre : la présence va sur celle d'aujourd'hui.
      const old = await db().prepare('SELECT kind FROM events WHERE id=?').bind(b.event).first<{kind: string | null}>();
      ev = open.find((e) => RECURRING.some((r) => r.kind === e.kind) && e.kind === old?.kind);
    }
    if (!ev) return json({error: 'Cette rencontre n’est pas ouverte en ce moment.'}, 410);
    const given = typeof b.token === 'string' && b.token && b.token.length <= 200 ? b.token : null;
    const existing = parseCookie(req, 'comfrat_person');
    const token = given || existing;
    const p = token ? await db().prepare("SELECT id,first,token,status FROM people WHERE token=? AND status<>'Enfant'").bind(token).first<{id: string; first: string; token: string; status: string}>() : null;
    if (!p) return json({error: 'Votre fiche n’a pas été retrouvée.'}, 401);
    if (!(await canAttend(ev.kind, p.id, p.status))) {
      const info = kindInfo(ev.kind)!;
      return json({error: info.audience === 'piliers' ? 'Cette réunion est réservée aux piliers.' : 'Cette réunion est réservée aux membres du conseil.'}, 403);
    }
    const added = await markEventPresence(ev.id, p.id, 'En ligne');
    const setCookie = given && (!existing || existing === p.token);
    return json({ok: true, first: p.first, alreadyPresent: !added, name: ev.name}, 200, setCookie ? {'Set-Cookie': personCookie(p.token, req)} : {});
  } catch (e) {
    console.error(e);
    return json({error: 'Enregistrement impossible. Réessayez.'}, 503);
  }
}
