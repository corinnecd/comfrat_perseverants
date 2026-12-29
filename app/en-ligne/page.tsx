'use client';
import FollowQuickAsk from '../follow-quick-ask';
import SelfEdit from '../self-edit';
import MyPoints from '../my-points';
import {useCallback, useEffect, useState} from 'react';
import {ArrowLeft, Check, Clock, Globe, Lock, UserPlus} from 'lucide-react';
import {dateLabel, untilLabel} from '../dates';
import AlreadyRegistered from '../already-registered';

type OnlineEvent = {id: string; name: string; kind: string; audience: 'tous' | 'piliers' | 'conseil'; day: string; closesAt: string; over?: boolean; code?: string; alreadyPresent: boolean; allowed: boolean | null};
type Next = {kind: string; label: string; opens: string; starts: string};
const hour = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris'});
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris'});

/** Présence aux rencontres en ligne (lien à coller dans le chat de la réunion). */
export default function EnLignePage() {
  const [events, setEvents] = useState<OnlineEvent[] | null>(null);
  const [next, setNext] = useState<Next[]>([]);
  const [first, setFirst] = useState<string | null>(null);
  const [edited, setEdited] = useState(0);
  const [lastToken, setLastToken] = useState<string | undefined>();
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [done, setDone] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/en-ligne', {cache: 'no-store'});
      const b = (await r.json()) as {events?: OnlineEvent[]; next?: Next[]; first?: string | null; error?: string};
      if (!r.ok) throw Error(b.error || 'Service indisponible.');
      setEvents(b.events || []); setNext(b.next || []); setFirst(b.first || null);
    } catch (e) { setError((e as Error).message); setEvents([]); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // Rien d'ouvert : la page vérifie chaque minute, le bouton apparaît tout seul à l'heure.
  const waiting = events !== null && events.length === 0;
  useEffect(() => { if (!waiting) return; const t = setInterval(() => void load(), 60000); return () => clearInterval(t); }, [waiting, load]);

  async function validate(ev: OnlineEvent, token?: string) {
    setBusy(ev.id); setError(''); if (token) setLastToken(token);
    try {
      const r = await fetch('/api/en-ligne', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({event: ev.id, token})});
      const b = (await r.json()) as {first?: string; alreadyPresent?: boolean; error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setDone((d) => ({...d, [ev.id]: b.alreadyPresent ? `Ta présence était déjà enregistrée, ${b.first} 🙏` : `Merci ${b.first} ! Ta présence est enregistrée 🙏`}));
      if (b.first) setFirst(b.first);
    } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  }
  async function notMe() {
    await fetch('/api/checkin/forget', {method: 'POST'}).catch(() => null);
    setFirst(null); setDone({}); setLastToken(undefined); await load();
  }

  const isDone = (ev: OnlineEvent) => !!done[ev.id] || ev.alreadyPresent;

  return (
    <main className="welcome-page">
      <header><a href="/"><ArrowLeft size={17}/> Accueil</a><span>COM’FRAT</span></header>
      <section className="welcome-card online-page">
        <div className="welcome-brand"><img className="welcome-logo" src="/logo-perseverants.webp" alt="Les Persévérants"/><p className="eyebrow">Les Persévérants · En ligne</p></div>
        <h1>{first ? `Bonjour ${first} !` : 'Rencontres en ligne'}</h1>
        {events === null && <p className="welcome-hint">Chargement…</p>}
        {events && events.length === 0 && <>
          <p>Aucune rencontre en ligne n’est ouverte en ce moment.</p>
          {next.length > 0 && <ul className="online-next">{next.map((n) => <li key={n.kind}><Clock size={16}/><span><strong>{n.label}</strong><small>{when(n.starts)} · validation ouverte dès {hour(n.opens)}</small></span></li>)}</ul>}
        </>}
        {events?.map((ev) => (
          <article key={ev.id} className="online-event">
            <h2><Globe size={19}/> {ev.name}</h2>
            <p className="online-event-meta">{ev.over ? `Rencontre du ${dateLabel(ev.day, {weekday: 'long', day: 'numeric', month: 'long'})}` : 'En ce moment'}{!isDone(ev) && `${ev.over ? ' · tu peux encore valider' : ' · validation ouverte'} jusqu’à ${untilLabel(ev.closesAt)}`}{ev.audience !== 'tous' && <> · <Lock size={13}/> {ev.audience === 'piliers' ? 'réservée aux piliers' : 'réservée au conseil'}</>}</p>
            {isDone(ev)
              ? <p className="children-notice" role="status"><Check size={16}/> {done[ev.id] || 'Ta présence est déjà enregistrée 🙏'}</p>
              : first
                ? (ev.allowed === false
                    ? <p className="form-error">{ev.audience === 'piliers' ? 'Cette réunion est réservée aux piliers.' : 'Cette réunion est réservée aux membres du conseil.'}</p>
                    : <button type="button" className="primary confirm-button" disabled={!!busy} onClick={() => void validate(ev)}><Check/> {busy === ev.id ? 'Enregistrement…' : 'JE VALIDE MA PRÉSENCE'}</button>)
                : <>
                  <AlreadyRegistered onFound={async (name, tok) => { setFirst(name); await validate(ev, tok); }}/>
                  {ev.code && <a className="primary online-register" href={'/evenement?nouveau=1&e=' + encodeURIComponent(ev.code)}><UserPlus size={18}/> Première connexion : je m’inscris et je valide ma présence</a>}
                </>}
          </article>
        ))}
        {error && <p className="form-error" role="alert">{error}</p>}
        {events && events.length > 0 && !first && !events.some((e) => e.code) && <p className="welcome-hint">Pas encore inscrit·e ? Inscris-toi lors de la Com’Frat du dimanche, ou demande à un responsable de créer ta fiche.</p>}
        {first && events?.some(isDone) && <SelfEdit key={lastToken || first} prominent token={lastToken || ''} onSaved={(name) => { setFirst(name); setEdited((n) => n + 1); }}/>}
        {first && <FollowQuickAsk token={lastToken || undefined} refreshKey={Object.keys(done).join() + edited}/>}
        {Object.keys(done).length > 0 && <MyPoints token={lastToken} refreshKey={Object.keys(done).join()}/>}
        {first && <button type="button" className="text-link not-me" onClick={() => void notMe()}>Ce n’est pas toi, {first} ? Changer de personne</button>}
      </section>
    </main>
  );
}
