import {activate, activatedPiliers, changeCode, closeSession, currentPilier, inviteOwner, login, renewSession, requestInvite} from '../../suivi-access';
import {hasTeamAccess} from '../../feedback-access';
import {groupAction, loadGroups} from '../../groupe';
import {CULTE_SINCE, lastSunday} from '../../groupe-text';
import {inviteSunday} from '../../suivi';
import {SuiviError, fileAction, loadFiles} from '../../suivi-store';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, {status, headers: {'Cache-Control': 'no-store', ...headers}});
const failure = (e: unknown) => {
  if (e instanceof SuiviError) return json({error: e.message}, e.status);
  console.error(e);
  return json({error: 'Service indisponible. Réessaie dans un instant.'}, 503);
};

const withGroup = async (pilier: string) => { const data = await loadFiles({pilier}); return {...data, group: await loadGroups(data.files, pilier), culte: {day: lastSunday(), asked: lastSunday() >= CULTE_SINCE}}; };

/** Espace pilier : uniquement les NA et NC qui lui sont attribués. */
export async function GET(req: Request) {
  try {
    // Accueil de la Com'Frat : seulement un nombre, et aucune lecture de la base sans appareil reconnu.
    if (new URL(req.url).searchParams.has('invitations')) {
      const name = await currentPilier(req);
      if (!name || !inviteSunday().open) return json({missing: 0});
      const {group, sunday} = await withGroup(name);
      return json({pilier: name, day: sunday.day, comfrat: sunday.comfrat, missing: sunday.open ? group.filter((g) => !g.invite).length : 0});
    }
    const pilier = await currentPilier(req);
    if (!pilier) return json({pilier: null, names: await activatedPiliers()});
    // `team` : ce navigateur a aussi l'accès responsable, on lui propose donc le tableau de bord.
    const [data, renewed, team] = await Promise.all([withGroup(pilier), renewSession(req), hasTeamAccess(req)]);
    return json({pilier, team: !!team, ...data}, 200, {'Set-Cookie': renewed});
  } catch (e) { return failure(e); }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    const b = (await req.json()) as Record<string, unknown>;
    if (b.action === 'invite') {
      const owner = await inviteOwner(b.invite);
      return owner ? json(owner) : json({error: 'Cette invitation n’est plus valable. Demande-en une nouvelle à un responsable.'}, 410);
    }
    if (b.action === 'request') { await requestInvite(b.name); return json({ok: true}); }
    if (b.action === 'activate') return json({ok: true}, 200, {'Set-Cookie': await activate(req, b)});
    if (b.action === 'login') return json({ok: true}, 200, {'Set-Cookie': await login(req, b)});
    if (b.action === 'logout') return json({ok: true}, 200, {'Set-Cookie': await closeSession(req)});
    const pilier = await currentPilier(req);
    if (!pilier) return json({error: 'Ta session est terminée. Entre à nouveau ton code.', signedOut: true}, 401);
    if (b.action === 'code') { await changeCode(req, pilier, b); return json({ok: true}); }
    if (b.action === 'invitation' || b.action === 'culte') await groupAction(b, pilier, (await loadFiles({pilier})).files);
    else await fileAction(b, pilier, pilier);
    return json({ok: true, pilier, ...(await withGroup(pilier))});
  } catch (e) { return failure(e); }
}
