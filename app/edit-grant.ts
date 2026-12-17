import {db} from '../db/raw';
import {parseCookie} from './checkin-session';

/** Durée pendant laquelle on peut modifier sa fiche sans redonner son e-mail. */
export const EDIT_GRANT_MINUTES = 15;
const COOKIE = 'comfrat_edit';

/** Après confirmation de l'e-mail : autorisation de modifier la fiche pendant 15 minutes sur cet appareil. */
export async function createEditGrant(personId: string, req: Request): Promise<string> {
  const id = crypto.randomUUID() + crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + EDIT_GRANT_MINUTES * 60000).toISOString();
  const d = db();
  await d.prepare('DELETE FROM edit_grants WHERE expires<?').bind(now.toISOString()).run();
  await d.prepare('INSERT INTO edit_grants(id,person,expires) VALUES(?,?,?)').bind(id, personId, expires).run();
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${EDIT_GRANT_MINUTES * 60}${secure}`;
}

/** Vrai si l'appareil a confirmé l'e-mail de cette fiche il y a moins de 15 minutes. */
export async function hasEditGrant(req: Request, personId: string): Promise<boolean> {
  const id = parseCookie(req, COOKIE);
  if (!id || id.length > 200) return false;
  const row = await db().prepare('SELECT person FROM edit_grants WHERE id=? AND expires>?').bind(id, new Date().toISOString()).first<{person: string}>();
  return row?.person === personId;
}
