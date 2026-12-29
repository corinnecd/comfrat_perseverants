import {db} from '../../../db/raw';
import {parseCookie} from '../../checkin-session';
import {isComfratDay} from '../../dates';
import {hasTeamAccess} from '../../feedback-access';
import {loadGroups, loadSundays, saveCulte} from '../../groupe';
import {culteWindow} from '../../groupe-text';
import {loadFiles} from '../../suivi-store';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const down = (e: unknown) => { console.error(e); return json({error: 'Service indisponible. Réessayez dans un instant.'}, 503); };

async function who(req: Request, token?: unknown) {
  const t = typeof token === 'string' && token ? token : parseCookie(req, 'comfrat_person');
  if (!t || t.length > 200) return null;
  return db().prepare('SELECT id,first FROM people WHERE token=?').bind(t).first<{id: string; first: string}>();
}
async function mark(person: string, day: string) {
  const r = await db().prepare('SELECT (SELECT COUNT(*) FROM attendance WHERE person=? AND day=?) AS comfrat,(SELECT COUNT(*) FROM culte WHERE person=? AND day=? AND present=1) AS culte').bind(person, day, person, day).first<{comfrat: number | string; culte: number | string}>();
  return !!Number(r?.comfrat) || !!Number(r?.culte);
}

/** « Je suis au culte » : dimanche concerné et réponse de la personne reconnue. `?equipe=1` : vue des responsables. */
export async function GET(req: Request) {
  try {
    if (new URL(req.url).searchParams.has('equipe')) {
      if (!(await hasTeamAccess(req))) return json({error: 'Accès réservé aux responsables.'}, 401);
      const [sundays, {files}] = await Promise.all([loadSundays(), loadFiles()]);
      return json({sundays, groups: (await loadGroups(files)).map((g) => ({...g, phone: undefined}))});
    }
    const {day, open} = culteWindow(), p = open ? await who(req) : null;
    return json({day, open, comfrat: isComfratDay(day), first: p?.first || null, done: p ? await mark(p.id, day) : false});
  } catch (e) { return down(e); }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as {token?: unknown; day?: unknown}, {day, open} = culteWindow();
    if (!open || (b.day !== undefined && b.day !== day)) return json({error: 'La validation du culte est ouverte du dimanche matin au lundi minuit.'}, 410);
    const p = await who(req, b.token);
    if (!p) return json({error: 'Votre fiche n’a pas été retrouvée.'}, 401);
    await saveCulte(p.id, day, true, 'soi', p.first);
    return json({ok: true, first: p.first});
  } catch (e) { return down(e); }
}
