'use client';
import {useEffect, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {dateLabel} from './dates';

/**
 * Accueil de la Com'Frat : rappelle au pilier d'inviter ses NA et NC, du vendredi au dimanche, chaque semaine, tant qu'il n'a pas répondu.
 * Ne s'affiche que sur un appareil où il est connecté à ses suivis. Aucun nom n'apparaît ici : l'écran peut être vu par d'autres.
 */
export default function InviteReminder({onReady}: {onReady?: () => void}) {
  const [ask, setAsk] = useState<{pilier: string; day: string; comfrat: boolean; missing: number} | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/suivi?invitations=1', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b) => { if (live && b?.missing) setAsk(b); }).catch(() => {}).finally(() => { if (live) onReady?.(); });
    return () => { live = false; };
  }, [onReady]);
  if (!ask) return null;
  return (
    <aside className="invite-banner">
      <p><strong>{ask.pilier}, as-tu invité tes bien-aimés NA/NC et tes Disciples&nbsp;?</strong> {ask.missing > 1 ? `${ask.missing} personnes sont` : 'Une personne est'} sans réponse de ta part pour {ask.comfrat ? 'la Com’Frat' : 'le culte'} du {dateLabel(ask.day, {weekday: 'long', day: 'numeric', month: 'long'})}.</p>
      <a className="primary" href="/suivi">Répondre <ArrowRight size={16}/></a>
    </aside>
  );
}
