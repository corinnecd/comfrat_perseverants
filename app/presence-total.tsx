'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, Globe, Users} from 'lucide-react';
import {dateLabel, type Person} from './data';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Grand total de présences : le chiffre se lit d'un coup d'œil. */
export default function PresenceTotal({n, title, day, piliers, online = false, onClick, cta}: {n: number; title: string; day: string; piliers?: number; online?: boolean; onClick?: () => void; cta?: string}) {
  const inside = <>
    <strong className="presence-total-n">{n}</strong>
    <span className="presence-total-text">
      <b>{n > 1 ? 'personnes présentes' : 'personne présente'}</b>
      <span>{online ? <Globe size={15}/> : <Users size={15}/>} {title}</span>
      <span>{dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long'})}{piliers !== undefined && <> · dont {plural(piliers, 'pilier')}</>}</span>
      {onClick && cta && <span className="presence-total-cta">{cta} <ArrowRight size={15}/></span>}
    </span>
  </>;
  return onClick ? <button type="button" className={'presence-total' + (online ? ' online' : '')} onClick={onClick}>{inside}</button> : <div className={'presence-total' + (online ? ' online' : '')}>{inside}</div>;
}

type OnlineEvent = {id: string; name: string; day: string; attendees: string[]};

/** Vue d'ensemble : dernière Com'Frat et dernière rencontre en ligne, côte à côte. Le total en ligne se met à jour chaque minute. */
export function PresenceHighlights({comfrat, people, today, onComfrat, onOnline}: {comfrat: {day: string; n: number; piliers: number} | null; people: Person[]; today: string; onComfrat: () => void; onOnline: (id: string) => void}) {
  const [last, setLast] = useState<OnlineEvent | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState === 'hidden') return;
      fetch('/api/en-ligne/stats', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b: {events?: OnlineEvent[]} | null) => {
        if (live && b) setLast((b.events || []).filter((e) => e.day <= today).at(-1) || null);
      }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 60000);
    return () => { live = false; clearInterval(timer); };
  }, [today]);
  if (!comfrat && !last) return null;
  const isPilier = new Set(people.filter((p) => p.status === 'Pilier').map((p) => p.id));
  return (
    <section className="presence-highlights" aria-label="Dernières présences">
      {comfrat && <PresenceTotal n={comfrat.n} title="Com’Frat du dimanche" day={comfrat.day} piliers={comfrat.piliers} onClick={onComfrat} cta="Voir les présents"/>}
      {last && <PresenceTotal online n={last.attendees.length} title={last.name} day={last.day} piliers={last.attendees.filter((id) => isPilier.has(id)).length} onClick={() => onOnline(last.id)} cta="Voir les présents"/>}
    </section>
  );
}
