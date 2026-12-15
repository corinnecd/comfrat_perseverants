import {db} from '../../../db/raw';

export const dynamic = 'force-dynamic';

/**
 * Liste des piliers pour la rubrique « Suivi par » des formulaires (inscription, complément, modification).
 * Ne renvoie que l'identifiant, le prénom et le nom des fiches au statut « Pilier ».
 */
export async function GET() {
  try {
    const rows = await db().prepare("SELECT id,first,last FROM people WHERE status='Pilier' AND to_complete IS NULL ORDER BY first,last").all<{id: string; first: string; last: string}>();
    return Response.json({piliers: rows.results.map((p) => ({id: p.id, name: `${p.first} ${p.last}`}))}, {headers: {'Cache-Control': 'no-store'}});
  } catch (e) {
    console.error(e);
    return Response.json({piliers: [], error: 'Liste indisponible.'}, {status: 503});
  }
}
