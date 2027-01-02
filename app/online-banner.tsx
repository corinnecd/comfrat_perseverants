'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, Clock, Globe} from 'lucide-react';
import {dateLabel, parisDay, untilLabel} from './dates';

type Open = {name: string; day: string; closesAt: string; over?: boolean};
type Next = {kind: string; label: string; opens: string; starts: string};
const hour = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', {timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit'}).replace(':', '\u00a0h\u00a0').replace('\u00a0h\u00a000', '\u00a0h');

/**
 * Sur la page d'accueil : « Ce soir en ligne » toute la journée d'une rencontre régulière,
 * « En ce moment en ligne » dès que la validation est ouverte, puis un rappel discret pour les retardataires le lendemain. Se met à jour sans recharger la page.
 */
export default function OnlineBanner({onReady}: {onReady?: () => void}) {
  const [open, setOpen] = useState<Open[]>([]);
  const [tonight, setTonight] = useState<Next | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      fetch('/api/en-ligne', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b: {events?: Open[]; next?: Next[]} | null) => {
        if (!live || !b) return;
        setOpen(b.events || []);
        setTonight((b.next || []).find((n) => parisDay(new Date(n.starts)) === parisDay()) || null);
      }).catch(() => {}).finally(() => { if (live) onReady?.(); });
    };
    const refresh = () => { if (document.visibilityState !== 'hidden') load(); };
    load();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [onReady]);
  const now = open.filter((e) => !e.over), late = open.filter((e) => e.over)[0];
  if (!now.length && late) return (
    <a className="online-banner online-banner-late" href="/en-ligne">
      <Clock size={20} aria-hidden="true"/>
      <span><small>En ligne {dateLabel(late.day, {weekday: 'long'})} soir</small><strong>{late.name}</strong><span className="online-banner-when">Tu y étais et tu n’as pas validé ? C’est possible jusqu’à {untilLabel(late.closesAt)}.</span></span>
      <span className="online-banner-cta"><Globe size={16}/> Je valide ma présence de {dateLabel(late.day, {weekday: 'long'})} <ArrowRight size={16}/></span>
    </a>
  );
  if (now.length) return (
    <a className="online-banner" href="/en-ligne">
      <span className="online-dot" aria-hidden="true"/>
      <span><small>En ce moment en ligne</small><strong>{now.map((e) => e.name).join(' · ')}</strong></span>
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
