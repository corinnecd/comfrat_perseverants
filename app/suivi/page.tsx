'use client';
import {useCallback, useEffect, useState} from 'react';
import {ArrowRight, LockKeyhole, ShieldCheck} from 'lucide-react';
import {dateLabel} from '../dates';
import SuiviFiche, {stepLabel} from '../suivi-fiche';
import {pendingSteps, type SuiviFile} from '../suivi';

type Data = {pilier: string; files: SuiviFile[]; meetingDay: string; today: string};
type State = {kind: 'loading'} | {kind: 'login'; names: string[]} | {kind: 'invite'; token: string; name: string; email: string; phone: string} | {kind: 'open'; data: Data};
const long = (d: string) => dateLabel(d, {weekday: 'long', day: 'numeric', month: 'long'});

async function call(body: Record<string, unknown>) {
  const r = await fetch('/api/suivi', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const b = await r.json();
  if (!r.ok) throw Object.assign(new Error(b.error || 'Service indisponible.'), {signedOut: b.signedOut});
  return b;
}

/** Espace personnel du pilier : présence du dimanche et suivi de ses NA et NC. */
export default function SuiviPage() {
  const [state, setState] = useState<State>({kind: 'loading'});
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [openId, setOpenId] = useState('');
  const [name, setName] = useState(''), [code, setCode] = useState(''), [email, setEmail] = useState(''), [phone, setPhone] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/suivi', {cache: 'no-store'}), b = await r.json();
      if (!r.ok) throw Error(b.error);
      setState(b.pilier ? {kind: 'open', data: b} : {kind: 'login', names: b.names});
    } catch (e) { setError((e as Error).message); setState({kind: 'login', names: []}); }
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      // L'invitation est placée après « # » : elle n'est jamais transmise dans l'adresse au serveur.
      const token = new URLSearchParams(location.hash.slice(1)).get('invite');
      if (!token) return load();
      try {
        const b = await call({action: 'invite', invite: token});
        setEmail(b.email); setPhone(b.phone); setState({kind: 'invite', token, ...b});
      } catch (e) { history.replaceState(null, '', '/suivi'); await load(); setError((e as Error).message); }
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function enter(e: React.FormEvent, body: Record<string, unknown>) {
    e.preventDefault(); setBusy(true); setError('');
    try { await call(body); setCode(''); history.replaceState(null, '', '/suivi'); await load(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function act(body: Record<string, unknown>) {
    setBusy(true); setError('');
    try { setState({kind: 'open', data: await call(body)}); return true; } catch (e) { setError((e as Error).message); if ((e as {signedOut?: boolean}).signedOut) await load(); return false; } finally { setBusy(false); }
  }

  if (state.kind === 'loading') return <main className="page-pending" aria-busy="true"><span className="sr-only">Chargement…</span></main>;
  const codeInput = (label: string, auto: string) => <label>{label}<input className="suivi-code" type="password" inputMode="numeric" autoComplete={auto} pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}/></label>;

  if (state.kind !== 'open') return (
    <main className="access-page"><section className="card access-card"><img className="access-logo" src="/logo-perseverants.webp" alt="Les Persévérants"/><p className="eyebrow">COM’FRAT &amp; SUIVI</p>
      {state.kind === 'invite' ? <><h1>Bienvenue {state.name}.</h1><p className="access-intro">Ton invitation est personnelle. Ton e-mail et ton numéro servent uniquement à t’envoyer les rappels de suivi.</p>
        <form className="feedback-code-form suivi-access" onSubmit={(e) => void enter(e, {action: 'activate', invite: state.token, email, phone, code})}>
          <label>Mon e-mail<input type="email" autoComplete="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)}/></label>
          <label>Mon numéro WhatsApp<input type="tel" autoComplete="tel" required maxLength={40} placeholder="06 00 00 00 00" value={phone} onChange={(e) => setPhone(e.target.value)}/></label>
          {codeInput('Je choisis mon code à 6 chiffres', 'new-password')}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Ouvrir mes suivis'} <ArrowRight size={16}/></button><small>Ensuite, reviens toujours sur {location.host}/suivi. Garde cette adresse en favori : ton téléphone sera reconnu.</small>
        </form></> : <><h1>Mes suivis</h1><p className="access-intro">Espace réservé aux piliers qui accompagnent des NA et NC.</p>
        {state.names.length ? <form className="feedback-code-form suivi-access" onSubmit={(e) => void enter(e, {action: 'login', name, code})}>
          <label>Je suis<select required value={name} onChange={(e) => setName(e.target.value)}><option value="">Choisir mon nom…</option>{state.names.map((n) => <option key={n}>{n}</option>)}</select></label>
          {codeInput('Mon code à 6 chiffres', 'current-password')}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Vérification…' : 'Ouvrir mes suivis'} <ArrowRight size={16}/></button>
        </form> : error && <p className="form-error" role="alert">{error}</p>}
        <p className="privacy-note"><ShieldCheck size={18}/> Première connexion ou code oublié ? Demande un lien d’invitation à un responsable.</p></>}
    </section></main>
  );

  const {data} = state, file = data.files.find((f) => f.id === openId);
  if (file) return <main className="suivi-page"><SuiviFiche key={file.id} file={file} busy={busy} error={error} act={act} onBack={() => { setOpenId(''); setError(''); }}/></main>;
  const open = (id: string) => { setError(''); setOpenId(id); window.scrollTo(0, 0); };
  const todo = pendingSteps(data.files).sort((a, b) => b.step.late - a.step.late), todoIds = new Set(todo.map((t) => t.file.id));
  const rest = data.files.filter((f) => !todoIds.has(f.id)), active = data.files.filter((f) => !f.journey.closed);
  const past = data.meetingDay <= data.today, missing = active.filter((f) => !f.presence).length;
  return (
    <main className="suivi-page">
      <header className="suivi-hero"><div><span>COM’FRAT &amp; SUIVI</span><button type="button" onClick={async () => { await call({action: 'logout'}); setName(''); await load(); }}><LockKeyhole size={14}/> Me déconnecter</button></div>
        <h1>Bonjour {data.pilier}, tu suis {active.length} personne{active.length > 1 ? 's' : ''}.</h1><p>{long(data.today).replace(/^./, (c) => c.toUpperCase())}. {todo.length ? `Il te reste ${todo.length} suivi${todo.length > 1 ? 's' : ''} à compléter.` : 'Tous tes suivis sont à jour, merci !'}</p></header>
      {error && <p className="form-error" role="alert">{error}</p>}
      {todo.length > 0 && <section><h2>Suivis à compléter</h2>{todo.map(({file: f, step}) => <div key={f.id + step.key} className={'suivi-card ' + step.state}><div><span><strong>{f.first} {f.last}</strong><small>{f.status}, arrivé·e le {dateLabel(f.arrival, {day: 'numeric', month: 'long'})}</small></span><b>{stepLabel(step)}</b></div><button type="button" className="primary" onClick={() => open(f.id)}>Remplir le suivi {step.key}</button></div>)}</section>}
      {active.length > 0 && <section><h2>Présence à la Com’Frat</h2><p className="suivi-hint">{past ? `${long(data.meetingDay).replace(/^./, (c) => c.toUpperCase())}. ${missing ? `${missing} personne${missing > 1 ? 's' : ''} à renseigner.` : 'Tout est renseigné, merci !'}` : `Tu pourras la renseigner ${long(data.meetingDay)}.`}</p>
        {past && <div className="suivi-list">{active.map((f) => {
          const locked = f.presence === 'present' && f.presenceMode !== 'Pilier';
          const set = (value: string) => { if (value === 'absent' && f.presence === 'present' && !window.confirm(`Supprimer la présence de ${f.first} et l’indiquer absent·e ?`)) return; void act({action: 'presence', person: f.id, day: data.meetingDay, value}); };
          return <div key={f.id} className="suivi-presence"><div><strong>{f.first} {f.last}</strong><small>{locked ? 'Enregistrée à l’accueil' : f.presence ? 'Renseigné' : 'Non renseigné'}</small></div><div><button type="button" disabled={busy || locked} aria-pressed={f.presence === 'present'} onClick={() => set('present')}>Présent·e</button><button type="button" disabled={busy || locked} aria-pressed={f.presence === 'absent'} onClick={() => set('absent')}>Absent·e</button></div></div>;
        })}</div>}</section>}
      {rest.length > 0 && <section><h2>À jour</h2><div className="suivi-list">{rest.map((f) => <button key={f.id} type="button" className="suivi-row" onClick={() => open(f.id)}><strong>{f.first} {f.last}</strong><small>{f.journey.closed || (f.journey.next ? `${f.journey.next.key} le ${dateLabel(f.journey.next.due, {day: 'numeric', month: 'long'})}` : '')}</small></button>)}</div></section>}
      {!data.files.length && <p className="suivi-note">Aucune personne ne t’est encore confiée. Tu recevras un e-mail dès qu’un responsable t’en attribuera une.</p>}
    </main>
  );
}
