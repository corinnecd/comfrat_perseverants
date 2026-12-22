import {appEnv} from '../../../env';
import {digest} from '../../../feedback-access';
import {sendReminders} from '../../../suivi-rappels';

export const dynamic = 'force-dynamic';
/** Appelé chaque matin par Vercel, qui joint automatiquement la variable CRON_SECRET. Refusé sans elle. */
export async function GET(req: Request) {
  const secret = appEnv().CRON_SECRET?.trim();
  if (!secret || secret.length < 16 || (await digest(req.headers.get('authorization') || '')) !== (await digest('Bearer ' + secret))) return new Response(null, {status: 401});
  try {
    const r = await sendReminders();
    return Response.json(r, {status: r.failed ? 500 : 200, headers: {'Cache-Control': 'no-store'}});
  } catch (e) { console.error(e); return Response.json({error: 'Rappels indisponibles.'}, {status: 503}); }
}
