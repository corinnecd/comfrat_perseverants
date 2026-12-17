'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, Globe} from 'lucide-react';

/** Sur la page d'accueil : carte « En ce moment en ligne » pendant l'enseignement, l'intercession ou une réunion. */
export default function OnlineBanner() {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    fetch('/api/en-ligne', {cache: 'no-store'}).then((r) => r.json()).then((b: {events?: {name: string}[]}) => { if (live) setNames((b.events || []).map((e) => e.name)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!names.length) return null;
  return (
    <a className="online-banner" href="/en-ligne">
      <span className="online-dot" aria-hidden="true"/>
      <span><small>En ce moment en ligne</small><strong>{names.join(' · ')}</strong></span>
      <span className="online-banner-cta"><Globe size={16}/> Je valide ma présence <ArrowRight size={16}/></span>
    </a>
  );
}
