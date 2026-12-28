'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, Clock, Globe} from 'lucide-react';
import {parisDay} from './dates';

type Next = {kind: string; label: string; opens: string; starts: string};
const hour = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', {timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit'}).replace(':', '\u00a0h\u00a0').replace('\u00a0h\u00a000', '\u00a0h');

/**
 * Sur la page d'accueil : « Ce soir en ligne » toute la journée d'une rencontre régulière,
 * puis « En ce moment en ligne » dès que la validation est ouverte. Se met à jour sans recharger la page.
 */
export default function OnlineBanner() {
  const [names, setNames] = useState<string[]>([]);
  const [tonight, setTonight] = useState<Next | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState === 'hidden') return;
      fetch('/api/en-ligne', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b: {events?: {name: string}[]; next?: Next[]} | null) => {
        if (!live || !b) return;
        setNames((b.events || []).map((e) => e.name));
        setTonight((b.next || []).find((n) => parisDay(new Date(n.starts)) === parisDay()) || null);
      }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 60000);
    document.addEventListener('visibilitychange', load);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, []);
  if (names.length) return (
    <a className="online-banner" href="/en-ligne">
      <span className="online-dot" aria-hidden="true"/>
      <span><small>En ce moment en ligne</small><strong>{names.join(' · ')}</strong></span>
      <span className="online-banner-cta"><Globe size={16}/> Je valide ma présence <ArrowRight size={16}/></span>
    </a>
  );
  if (!tonight) return null;
  return (
    <a className="online-banner" href="/en-ligne">
      <Clock size={20} aria-hidden="true"/>
      <span><small>Ce soir en ligne</small><strong>{tonight.label} à {hour(tonight.starts)}</strong><span className="online-banner-when">Tu pourras valider ta présence ici dès {hour(tonight.opens)}.</span></span>
    </a>
  );
}
