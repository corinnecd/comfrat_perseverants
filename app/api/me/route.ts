import {hasInviter} from '../../data';
import {missingInfo} from '../../missing-info';
import {db, isUniqueViolation} from '../../../db/raw';
import {parseCookie} from '../../checkin-session';
import {ensurePersonDetails} from '../../person-details-store';
import {parseFollowedBy, parsePersonDetails, parseVehicle} from '../../person-details';
import {createEditGrant, hasEditGrant} from '../../edit-grant';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

type Me = {id: string; first: string; last: string; email: string; phone: string; city: string; department: string; status: string; inviter: string; birthday_day: number | null; birthday_month: number | null; birthday_year: number | null; age_range: string | null; vehicle: string | null; serves: string | null; service_department: string | null; followed_by: string | null};

/**
 * « Modifier mes informations » : la personne voit et corrige SA fiche.
 * Elle est reconnue par son QR personnel (jeton) ou par l'appareil déjà associé à sa fiche (cookie).
 * Le statut (Membre, Pilier…) reste réservé aux responsables.
 */
async function me(req: Request, token?: unknown): Promise<Me | null> {
  const t = typeof token === 'string' && token ? token : parseCookie(req, 'comfrat_person');
  if (!t || t.length > 200) return null;
  await ensurePersonDetails();
  return db().prepare("SELECT p.id,p.first,p.last,p.email,p.phone,p.city,p.department,p.status,p.inviter,pd.birthday_day,pd.birthday_month,pd.birthday_year,pd.age_range,pd.vehicle,pd.serves,pd.service_department,pd.followed_by FROM people p LEFT JOIN person_details pd ON pd.person=p.id WHERE p.token=? AND p.status<>'Enfant'").bind(t).first<Me>();
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const person = await me(req, url.searchParams.get('token'));
    if (!person) return json({error: 'Ta fiche n’a pas été retrouvée. Scanne ton QR personnel.'}, 401);
    // Sans confirmation récente de l'e-mail : seulement le prénom, la réponse « véhiculé·e » et les rubriques encore vides (sans leur contenu).
    if (url.searchParams.get('full') !== '1') return json({person: {first: person.first, missing: missingInfo(person), vehicle: person.vehicle, askInviter: hasInviter(person.status) && !(person.inviter || '').trim(), askFollow: !['Pasteur', 'Enfant'].includes(person.status) && !person.followed_by}});
    if (!(await hasEditGrant(req, person.id))) return json({needsEmail: true, first: person.first}, 403);
    const {status, inviter, first, last, email, phone, city, department, birthday_day, birthday_month, birthday_year, age_range, vehicle, serves, service_department, followed_by} = person;
    return json({person: {status, inviter, first, last, email, phone, city, department, birthday_day, birthday_month, birthday_year, age_range, vehicle, serves, service_department, followed_by}});
  } catch (e) {
    console.error(e);
    return json({error: 'Service indisponible. Réessaie.'}, 503);
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as Record<string, unknown>;
    const person = await me(req, b.token);
    if (!person) return json({error: 'Ta fiche n’a pas été retrouvée. Scanne ton QR personnel.'}, 401);
    // Confirmation de l'e-mail avant toute modification de la fiche (valable 15 minutes).
    if (b.action === 'verify') {
      const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
      if (!email || email !== (person.email || '').trim().toLowerCase()) return json({error: 'Cet e-mail ne correspond pas à ta fiche.'}, 403);
      return Response.json({ok: true}, {headers: {'Cache-Control': 'no-store', 'Set-Cookie': await createEditGrant(person.id, req)}});
    }
    // Réponse rapide (« Véhiculé(e) ») sans ressaisir toute la fiche
    if (b.action === 'vehicle') {
      let vehicle;
      try { vehicle = parseVehicle(b.vehicle); } catch (error) { return json({error: (error as Error).message}, 400); }
      if (!vehicle) return json({error: 'Réponds oui ou non.'}, 400);
      await db().prepare('INSERT INTO person_details(person,vehicle) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET vehicle=excluded.vehicle').bind(person.id, vehicle).run();
      return json({ok: true, vehicle});
    }
    // Réponse rapide (« Invité par ») : complète une fiche vide, ne remplace jamais un nom déjà donné.
    if (b.action === 'inviter') {
      const inviter = typeof b.inviter === 'string' ? b.inviter.trim() : '';
      if (!inviter || inviter.length > 200 || !hasInviter(person.status)) return json({error: 'Indique le prénom et le nom de la personne.'}, 400);
      await db().prepare("UPDATE people SET inviter=? WHERE id=? AND TRIM(inviter)=''").bind(inviter, person.id).run();
      return json({ok: true});
    }
    // Réponse rapide (« Suivi par ») : complète une fiche vide, ne remplace jamais un pilier déjà indiqué.
    if (b.action === 'suivi_par') {
      let followed;
      try { followed = parseFollowedBy(b.followed_by); } catch (error) { return json({error: (error as Error).message}, 400); }
      if (!followed) return json({error: 'Choisis la personne qui te suit.'}, 400);
      await db().prepare("INSERT INTO person_details(person,followed_by) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET followed_by=excluded.followed_by WHERE COALESCE(person_details.followed_by,'')=''").bind(person.id, followed).run();
      return json({ok: true});
    }
    if (!(await hasEditGrant(req, person.id))) return json({error: 'Pour modifier ta fiche, confirme d’abord ton e-mail.', needsEmail: true}, 403);
    for (const key of ['first', 'last', 'email', 'phone', 'city', 'department']) {
      if (typeof b[key] !== 'string' || !(b[key] as string).trim() || (b[key] as string).length > 200) return json({error: 'Complète tous les champs.'}, 400);
    }
    if (!/^\S+@\S+\.\S+$/.test(b.email as string) || !/^\+?[\d\s().-]{8,25}$/.test(b.phone as string)) return json({error: 'Vérifie ton e-mail et ton téléphone.'}, 400);
    if (b.inviter !== undefined && (typeof b.inviter !== 'string' || b.inviter.length > 200)) return json({error: 'Vérifie le nom de la personne qui t’a invité·e.'}, 400);
    let details;
    try { details = parsePersonDetails(b); } catch (error) { return json({error: (error as Error).message}, 400); }
    const d = db();
    try {
      await d.batch([
        d.prepare('UPDATE people SET first=?,last=?,email=?,phone=?,city=?,department=?,inviter=COALESCE(?,inviter),to_complete=NULL WHERE id=?').bind((b.first as string).trim(), (b.last as string).trim(), (b.email as string).trim().toLowerCase(), (b.phone as string).trim(), (b.city as string).trim(), (b.department as string).trim(), typeof b.inviter === 'string' ? b.inviter.trim() : null, person.id),
        d.prepare('INSERT INTO person_details(person,birthday_day,birthday_month,birthday_year,age_range,vehicle,serves,service_department,followed_by) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(person) DO UPDATE SET birthday_day=excluded.birthday_day,birthday_month=excluded.birthday_month,birthday_year=excluded.birthday_year,age_range=excluded.age_range,vehicle=excluded.vehicle,serves=excluded.serves,service_department=excluded.service_department,followed_by=excluded.followed_by').bind(person.id, details.birthday_day, details.birthday_month, details.birthday_year, details.age_range, details.vehicle, details.serves, details.service_department, details.followed_by),
      ]);
    } catch (e) {
      if (isUniqueViolation(e)) return json({error: 'Une autre fiche porte déjà ce prénom, ce nom et cet e-mail. Demande de l’aide à l’accueil.'}, 409);
      throw e;
    }
    return json({ok: true});
  } catch (e) {
    console.error(e);
    return json({error: 'Enregistrement impossible. Réessaie.'}, 503);
  }
}
