import {db} from '../db/raw';
import {codeHash, digest, verifyCode} from './feedback-access';
import {parseCookie} from './checkin-session';
import {REFERENTS} from './referents';
import {SuiviError} from './suivi-store';
import {waNumber} from './suivi';

/**
 * Accès personnel des piliers : invitation à usage unique (30 jours), puis code à 6 chiffres.
 * L'appareil reste reconnu 30 jours après la dernière visite. Seules des empreintes (jamais les codes) sont enregistrées.
 */
const COOKIE = 'comfrat_suivi', DAYS = 30, INVITE_DAYS = 30, MAX_ATTEMPTS = 10, WINDOW_MINUTES = 15;
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
const cookie = (req: Request, token: string, maxAge: number) => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;

export async function currentPilier(req: Request) {
  const token = parseCookie(req, COOKIE);
  if (!token) return null;
  const row = await db().prepare('SELECT pilier,expires_at FROM suivi_sessions WHERE token_hash=?').bind(await digest(token)).first<{pilier: string; expires_at: string}>();
  return row && row.expires_at > new Date().toISOString() && REFERENTS.includes(row.pilier) ? row.pilier : null;
}
/** Repousse l'échéance à 30 jours à chaque visite (une écriture par jour au plus). Ne recrée jamais une session fermée ou retirée. */
export async function renewSession(req: Request) {
  const token = parseCookie(req, COOKIE)!;
  await db().prepare('UPDATE suivi_sessions SET expires_at=? WHERE token_hash=? AND expires_at>? AND expires_at<?').bind(inDays(DAYS), await digest(token), new Date().toISOString(), inDays(DAYS - 1)).run();
  return cookie(req, token, DAYS * 86400);
}
async function openSession(req: Request, pilier: string) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await db().batch([
    db().prepare('DELETE FROM suivi_sessions WHERE expires_at<?').bind(new Date().toISOString()),
    db().prepare('INSERT INTO suivi_sessions(token_hash,pilier,expires_at) VALUES(?,?,?)').bind(await digest(token), pilier, inDays(DAYS)),
  ]);
  return cookie(req, token, DAYS * 86400);
}
export async function closeSession(req: Request) {
  const token = parseCookie(req, COOKIE);
  if (token) await db().prepare('DELETE FROM suivi_sessions WHERE token_hash=?').bind(await digest(token)).run();
  return cookie(req, '', 0);
}

/** Piliers ayant déjà choisi leur code (noms proposés à la connexion). */
export async function activatedPiliers() {
  const r = await db().prepare('SELECT name FROM suivi_piliers WHERE code_hash IS NOT NULL ORDER BY name').all<{name: string}>();
  return r.results.map((x) => x.name).filter((n) => REFERENTS.includes(n));
}

export async function createInvite(name: unknown) {
  if (typeof name !== 'string' || !REFERENTS.includes(name)) throw new SuiviError('Pilier inconnu.');
  const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  await db().prepare('INSERT INTO suivi_piliers(name,invite_hash,invite_expires) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET invite_hash=excluded.invite_hash,invite_expires=excluded.invite_expires,requested=NULL').bind(name, await digest(token), inDays(INVITE_DAYS)).run();
  return token;
}
/** Retire l'accès : code, invitation et appareils reconnus. Les fiches et les suivis sont conservés. */
export async function revokePilier(name: unknown) {
  if (typeof name !== 'string') throw new SuiviError('Pilier inconnu.');
  await db().batch([
    db().prepare('UPDATE suivi_piliers SET code_hash=NULL,invite_hash=NULL,invite_expires=NULL,requested=NULL WHERE name=?').bind(name),
    db().prepare('DELETE FROM suivi_sessions WHERE pilier=?').bind(name),
  ]);
}

/**
 * « Première connexion » ou « Code oublié » : signale la demande aux responsables, sans rien changer à l'accès existant.
 * L'invitation reste envoyée par un responsable au numéro connu du pilier : une demande faite par un tiers ne donne aucun accès.
 */
export async function requestInvite(name: unknown) {
  if (typeof name !== 'string' || !REFERENTS.includes(name)) throw new SuiviError('Choisis ton nom dans la liste.');
  await db().prepare('INSERT INTO suivi_piliers(name,requested) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET requested=excluded.requested').bind(name, new Date().toISOString()).run();
}

function newCode(code: unknown): string {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new SuiviError('Le code doit comporter 6 chiffres.');
  if (/^(\d)\1{5}$/.test(code) || '01234567890'.includes(code) || '09876543210'.includes(code)) throw new SuiviError('Ce code est trop facile à deviner. Choisis-en un autre.');
  return code;
}

export async function inviteOwner(token: unknown) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return null;
  return db().prepare('SELECT name,email,phone FROM suivi_piliers WHERE invite_hash=? AND invite_expires>?').bind(await digest(token), new Date().toISOString()).first<{name: string; email: string; phone: string}>();
}

export async function activate(req: Request, b: Record<string, unknown>) {
  const owner = await inviteOwner(b.invite);
  if (!owner || !REFERENTS.includes(owner.name)) throw new SuiviError('Cette invitation n’est plus valable. Demande-en une nouvelle à un responsable.', 410);
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '', phone = typeof b.phone === 'string' ? b.phone.trim() : '';
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) || email.length > 200) throw new SuiviError('Vérifie ton adresse e-mail.');
  if (!waNumber(phone) || phone.length > 40) throw new SuiviError('Vérifie ton numéro WhatsApp (exemple : 06 12 34 56 78).');
  const code = newCode(b.code);
  // L'invitation ne sert qu'une fois : la condition sur invite_hash évite deux activations simultanées.
  const done = await db().prepare('UPDATE suivi_piliers SET email=?,phone=?,code_hash=?,invite_hash=NULL,invite_expires=NULL,attempts=0,attempts_from=NULL WHERE name=? AND invite_hash=?').bind(email, phone, await codeHash(code), owner.name, await digest(b.invite as string)).run();
  if (!done.meta.changes) throw new SuiviError('Cette invitation vient d’être utilisée.', 410);
  await db().prepare('DELETE FROM suivi_sessions WHERE pilier=?').bind(owner.name).run();
  return openSession(req, owner.name);
}

/** Vérifie le code d'un pilier. Même compteur d'essais pour la connexion et le changement de code. */
async function checkCode(name: string, code: unknown, wrong: SuiviError) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw wrong;
  // Essai compté avant la vérification (10 par quart d'heure) : protège un code court contre les essais automatiques.
  const now = new Date().toISOString(), since = new Date(Date.now() - WINDOW_MINUTES * 60000).toISOString();
  const row = await db().prepare('UPDATE suivi_piliers SET attempts=CASE WHEN attempts_from IS NULL OR attempts_from<? THEN 1 ELSE attempts+1 END,attempts_from=CASE WHEN attempts_from IS NULL OR attempts_from<? THEN ? ELSE attempts_from END WHERE name=? AND code_hash IS NOT NULL RETURNING code_hash,attempts').bind(since, since, now, name).first<{code_hash: string; attempts: number}>();
  if (!row) throw wrong;
  if (row.attempts > MAX_ATTEMPTS) throw new SuiviError('Trop d’essais. Attends 15 minutes, ou demande une nouvelle invitation à un responsable.', 429);
  if (!(await verifyCode(code, row.code_hash))) throw wrong;
  await db().prepare('UPDATE suivi_piliers SET attempts=0,attempts_from=NULL WHERE name=?').bind(name).run();
}

export async function login(req: Request, b: Record<string, unknown>) {
  const wrong = new SuiviError('Le nom et le code ne correspondent pas.', 401);
  if (typeof b.name !== 'string' || !REFERENTS.includes(b.name)) throw wrong;
  await checkCode(b.name, b.code, wrong);
  return openSession(req, b.name);
}

/** Le pilier connecté change son code : ses autres appareils devront entrer le nouveau. */
export async function changeCode(req: Request, pilier: string, b: Record<string, unknown>) {
  const code = newCode(b.code);
  await checkCode(pilier, b.current, new SuiviError('Ton code actuel n’est pas le bon.', 400));
  if (code === b.current) throw new SuiviError('Choisis un code différent de l’actuel.');
  await db().batch([
    db().prepare('UPDATE suivi_piliers SET code_hash=? WHERE name=?').bind(await codeHash(code), pilier),
    db().prepare('DELETE FROM suivi_sessions WHERE pilier=? AND token_hash<>?').bind(pilier, await digest(parseCookie(req, COOKIE)!)),
  ]);
}
