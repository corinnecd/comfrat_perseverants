import {db} from '../../../../db/raw';
import {hasTeamAccess} from '../../../feedback-access';
import {loadGroups} from '../../../groupe';
import {createInvite, revokePilier} from '../../../suivi-access';
import {SuiviError, addNewcomers, assign, fileAction, loadFiles, mergeNewcomer, removeNewcomer, setNoMeeting} from '../../../suivi-store';
import {remindersConfigured} from '../../../suivi-rappels';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const failure = (e: unknown) => {
  if (e instanceof SuiviError) return json({error: e.message, ...e.details}, e.status);
  console.error(e);
  return json({error: 'Service indisponible. Réessayez dans un instant.'}, 503);
};

async function everything() {
  const [data, piliers] = await Promise.all([
    loadFiles(),
    db().prepare('SELECT name,phone,(code_hash IS NOT NULL) AS active,(invite_expires>?) AS invited,relanced,requested FROM suivi_piliers').bind(new Date().toISOString()).all(),
  ]);
  return {...data, groups: (await loadGroups(data.files)).filter((g) => g.pilier), piliers: piliers.results, reminders: remindersConfigured()};
}

/** Suivi complet : réservé au code équipe des responsables (jamais à l'équipe d'accueil). */
export async function GET(req: Request) {
  try {
    if (!(await hasTeamAccess(req))) return json({error: 'Accès réservé aux responsables.'}, 401);
    return json(await everything());
  } catch (e) { return failure(e); }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, {status: 403});
    if (!(await hasTeamAccess(req))) return json({error: 'Accès réservé aux responsables.'}, 401);
    const b = (await req.json()) as Record<string, unknown>;
    let invite: string | undefined;
    if (b.action === 'assign') await assign(b);
    else if (b.action === 'add') await addNewcomers(b);
    else if (b.action === 'noMeeting') await setNoMeeting(b);
    else if (b.action === 'remove') await removeNewcomer(b);
    else if (b.action === 'merge') await mergeNewcomer(b);
    else if (b.action === 'invite') invite = await createInvite(b.name);
    else if (b.action === 'revoke') await revokePilier(b.name);
    else if (b.action === 'relanced') {
      if (typeof b.name !== 'string') throw new SuiviError('Pilier inconnu.');
      await db().prepare('INSERT INTO suivi_piliers(name,relanced) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET relanced=excluded.relanced').bind(b.name, new Date().toISOString()).run();
    } else await fileAction(b, 'Responsable');
    return json({ok: true, invite, ...(await everything())});
  } catch (e) { return failure(e); }
}
