import {culteQr} from '../../../culte-session';

export const dynamic = 'force-dynamic';
const headers = {'Cache-Control': 'no-store'};
/** QR du culte, à afficher sur un écran, une tablette ou le téléphone d'un pilier. */
export async function GET() {
  try { return Response.json(await culteQr(), {headers}); }
  catch (e) { console.error(e); return Response.json({error: 'QR indisponible pour le moment.'}, {status: 503, headers}); }
}
