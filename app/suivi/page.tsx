'use client';
import {isMissing, missingText, newsText, type GroupMember} from '../groupe-text';
import {useCallback, useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, KeyRound, LayoutDashboard, LockKeyhole, MessageSquare} from 'lucide-react';
import {dateLabel} from '../dates';
import SuiviFiche, {SavedNotice, stepLabel} from '../suivi-fiche';
import {PASTEURS, PILIERS} from '../referents';
import {INVITE_ANSWERS, inviteText, pendingSteps, waLink, waNumber, type SuiviFile} from '../suivi';

type Data = {pilier: string; team?: boolean; files: SuiviFile[]; meetingDay: string; today: string; cancelled: string[]; group: GroupMember[]; culte: {day: string; asked: boolean}; sunday: {day: string; open: boolean; comfrat: boolean}};
type State = {kind: 'loading'} | {kind: 'login'; names: string[]} | {kind: 'invite'; token: string; name: string; email: string; phone: string} | {kind: 'open'; data: Data};
const long = (d: string) => dateLabel(d, {weekday: 'long', day: 'numeric', month: 'long'});

async function call(body: Record<string, unknown>) {
  const r = await fetch('/api/suivi', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const b = await r.json();
  if (!r.ok) throw Object.assign(new Error(b.error || 'Service indisponible.'), {signedOut: b.signedOut});
  return b;
}

/** Sortie de l'espace pilier : l'accueil de la Com'Frat, et le tableau de bord pour qui a aussi l'accès responsable. */
const Exit = ({team}: {team?: boolean}) => (
  <nav className="suivi-exit" aria-label="Quitter l’espace suivi"><a className="secondary" href="/"><ArrowLeft size={16}/> Retour à la Com’Frat</a>{team && <a className="secondary" href="/gestion"><LayoutDashboard size={16}/> Tableau de bord</a>}</nav>
);
const digits = (e: React.ChangeEvent<HTMLInputElement>) => e.target.value.replace(/\D/g, '');

/** « Première connexion ou code oublié ? » : la demande arrive aux responsables. */
function RequestInvite({initial}: {initial: string}) {
  const [name, setName] = useState(initial), [state, setState] = useState<'closed' | 'open' | 'busy' | 'sent'>('closed'), [error, setError] = useState('');
  if (state === 'closed') return <button type="button" className="secondary suivi-help" onClick={() => { setName(initial); setState('open'); }}><KeyRound size={16}/> Première connexion ou code oublié ?</button>;
  if (state === 'sent') return <p className="suivi-sent" role="status"><Check size={17}/> <span>Demande envoyée. Un responsable va t’envoyer une invitation pour choisir ton code.</span></p>;
  return (
    <form className="feedback-code-form suivi-access suivi-request" onSubmit={async (e) => { e.preventDefault(); setState('busy'); setError(''); try { await call({action: 'request', name}); setState('sent'); } catch (x) { setError((x as Error).message); setState('open'); } }}>
      <label>J’ai besoin d’une invitation. Mon nom<select required value={name} onChange={(e) => setName(e.target.value)}><option value="">Choisir mon nom…</option><optgroup label="Pasteurs">{PASTEURS.map((n) => <option key={n}>{n}</option>)}</optgroup><optgroup label="Piliers">{PILIERS.map((n) => <option key={n}>{n}</option>)}</optgroup></select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary" disabled={state === 'busy'}>{state === 'busy' ? 'Envoi…' : 'Demander une invitation'} <ArrowRight size={16}/></button>
      <button type="button" className="text-link" onClick={() => setState('closed')}>Annuler</button>
    </form>
  );
}

function ChangeCode() {
  const [open, setOpen] = useState(false), [current, setCurrent] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  if (!open) return <div className="suivi-code-change">{done && <p className="suivi-sent" role="status"><Check size={17}/> <span>Ton code a été changé.</span></p>}<button type="button" className="secondary" onClick={() => { setDone(false); setOpen(true); }}><KeyRound size={16}/> Changer mon code</button></div>;
  const close = () => { setOpen(false); setCurrent(''); setCode(''); setError(''); };
  return (
    <form className="suivi-access suivi-request" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try { await call({action: 'code', current, code}); setDone(true); close(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); } }}>
      <h2>Changer mon code</h2>
      <label className="suivi-text">Mon code actuel<input className="suivi-code" type="password" inputMode="numeric" autoComplete="current-password" pattern="\d{6}" maxLength={6} required value={current} onChange={(e) => setCurrent(digits(e))}/></label>
      <label className="suivi-text">Mon nouveau code à 6 chiffres<input className="suivi-code" type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(digits(e))}/></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}><Check size={16}/> {busy ? 'Enregistrement…' : 'Enregistrer mon nouveau code'}</button>
      <button type="button" className="text-link" onClick={close}>Annuler</button>
      <small>Tu ne te souviens plus de l’actuel ? Déconnecte-toi, puis appuie sur « Première connexion ou code oublié ? ».</small>
    </form>
  );
}

/** Espace personnel du pilier : présence du dimanche et suivi de ses NA et NC. */
export default function SuiviPage() {
  const [state, setState] = useState<State>({kind: 'loading'});
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [openId, setOpenId] = useState(''), [savedId, setSavedId] = useState('');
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
    try { const b = await call(body); setState((s) => ({kind: 'open', data: {...b, team: s.kind === 'open' && s.data.team}})); return true; } catch (e) { setError((e as Error).message); if ((e as {signedOut?: boolean}).signedOut) await load(); return false; } finally { setBusy(false); }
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
        </form></> : <><h1>Mes suivis</h1><p className="access-intro">Espace réservé aux piliers, pour les personnes qu’ils suivent.</p>
        {state.names.length ? <form className="feedback-code-form suivi-access" onSubmit={(e) => void enter(e, {action: 'login', name, code})}>
          <label>Je suis<select required value={name} onChange={(e) => setName(e.target.value)}><option value="">Choisir mon nom…</option>{state.names.map((n) => <option key={n}>{n}</option>)}</select></label>
          {codeInput('Mon code à 6 chiffres', 'current-password')}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Vérification…' : 'Ouvrir mes suivis'} <ArrowRight size={16}/></button>
        </form> : error && <p className="form-error" role="alert">{error}</p>}
        <RequestInvite initial={name}/></>}
      <Exit/>
    </section></main>
  );

  const {data} = state, file = data.files.find((f) => f.id === openId), savedOne = data.files.find((f) => f.id === savedId);
  if (file) return <main className="suivi-page"><SuiviFiche key={file.id} file={file} busy={busy} error={error} act={act} onBack={() => { setSavedId(''); setOpenId(''); setError(''); }} onSaved={() => { setSavedId(file.id); setOpenId(''); setError(''); }}/><Exit team={data.team}/></main>;
  const open = (id: string) => { setError(''); setOpenId(id); window.scrollTo(0, 0); };
  const todo = pendingSteps(data.files).sort((a, b) => b.step.late - a.step.late), todoIds = new Set(todo.map((t) => t.file.id));
  const rest = data.files.filter((f) => !todoIds.has(f.id)), active = data.files.filter((f) => !f.journey.closed);
  const missingOnes = data.group.filter(isMissing);
  // Les NA et NC déjà demandés dans « Présence à la Com'Frat » ne sont repris ici que s'ils y étaient absents : ils ont pu venir au culte.
  const asked = new Map(data.culte.day === data.meetingDay && !data.cancelled.includes(data.meetingDay) ? active.map((f) => [f.id, f.presence]) : []);
  const sundayList = data.group.filter((g) => !asked.has(g.id) || asked.get(g.id) === 'absent'), noAnswer = sundayList.filter((g) => !g.culte).length;
  const guests = data.sunday.open ? data.group : [], unasked = guests.filter((f) => !f.invite).length;
  const past = data.meetingDay <= data.today, missing = active.filter((f) => !f.presence).length;
  return (
    <main className="suivi-page">
      <header className="suivi-hero"><div><span>COM’FRAT &amp; SUIVI</span><button type="button" onClick={async () => { await call({action: 'logout'}); setName(''); await load(); }}><LockKeyhole size={14}/> Me déconnecter</button></div>
        <h1>Bonjour {data.pilier}, tu suis {data.group.length} personne{data.group.length > 1 ? 's' : ''}.</h1><p>{long(data.today).replace(/^./, (c) => c.toUpperCase())}. {todo.length ? `Il te reste ${todo.length} suivi${todo.length > 1 ? 's' : ''} à compléter.` : 'Tous tes suivis sont à jour, merci !'}</p></header>
      {savedOne && <SavedNotice name={`${savedOne.first} ${savedOne.last}`.trim()} onClose={() => setSavedId('')}/>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {guests.length > 0 && <section className={'suivi-invites' + (unasked ? '' : ' done')}><h2>{unasked ? 'As-tu invité tes bien-aimés NA/NC et tes Disciples\u00a0?' : 'Invitations : tout est renseigné, merci !'}</h2>
        <p className="suivi-hint">{data.sunday.comfrat ? 'Com’Frat' : 'Culte'} du {long(data.sunday.day)}. {unasked ? `${unasked} personne${unasked > 1 ? 's' : ''} sans réponse. Une réponse par personne suffit.` : 'Tu peux encore modifier tes réponses jusqu’à dimanche.'}</p>
        {guests.map((f) => <fieldset key={f.id} className="suivi-invite-row" disabled={busy}><legend>{f.first} {f.last}</legend>
          <div className="suivi-invite-answers">{INVITE_ANSWERS.map((a) => <button key={a.key} type="button" className={a.key} aria-pressed={f.invite === a.key} onClick={() => void act({action: 'invitation', person: f.id, day: data.sunday.day, value: a.key})}>{a.label}</button>)}</div>
          {waNumber(f.phone) ? <a href={waLink(f.phone, inviteText(f.first, data.pilier, data.sunday.day, data.sunday.comfrat))} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> L’inviter par WhatsApp</a> : <small>Numéro non renseigné sur sa fiche.</small>}
        </fieldset>)}</section>}
      {missingOnes.length > 0 && <section className="suivi-absents"><h2>{missingOnes.length > 1 ? `Prends des nouvelles de ${missingOnes.length} personnes` : `Prends des nouvelles de ${missingOnes[0].first}`}</h2><p className="suivi-hint">Absence{missingOnes.length > 1 ? 's' : ''} 2 fois de suite ou plus. Le message WhatsApp est déjà écrit.</p>
        {missingOnes.map((g) => <div key={g.id} className="suivi-invite-row"><div><strong>{g.first} {g.last}</strong><small>{missingText(g)}</small></div>{waNumber(g.phone) ? <a href={waLink(g.phone, newsText(g, data.pilier))} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> Prendre des nouvelles par WhatsApp</a> : <small>Numéro non renseigné sur sa fiche.</small>}</div>)}</section>}
      {data.culte.asked && sundayList.length > 0 && <section><h2>Qui est venu dimanche ?</h2><p className="suivi-hint">{long(data.culte.day).replace(/^./, (c) => c.toUpperCase())}, au culte ou à la Com’Frat. {noAnswer ? `${noAnswer} personne${noAnswer > 1 ? 's' : ''} à renseigner.` : 'Tout est renseigné, merci !'}</p>
        <div className="suivi-list">{sundayList.map((g) => { const locked = g.by === 'soi' || g.by === 'comfrat'; return <div key={g.id} className="suivi-presence"><div><strong>{g.first} {g.last}</strong><small>{g.by === 'soi' ? 'A validé sa présence' : g.by === 'comfrat' ? 'Présent·e à la Com’Frat' : g.culte ? 'Renseigné par toi' : 'Non renseigné'}</small></div><div><button type="button" disabled={busy || locked} aria-pressed={g.culte === 'present'} onClick={() => void act({action: 'culte', person: g.id, day: data.culte.day, value: 'present'})}>Était là</button><button type="button" disabled={busy || locked} aria-pressed={g.culte === 'absent'} onClick={() => void act({action: 'culte', person: g.id, day: data.culte.day, value: 'absent'})}>Absent·e</button></div></div>; })}</div></section>}
      {todo.length > 0 && <section><h2>Suivis à compléter</h2>{todo.map(({file: f, step}) => <div key={f.id + step.key} className={'suivi-card ' + step.state}><div><span><strong>{f.first} {f.last}</strong><small>{f.status}, arrivé·e le {dateLabel(f.arrival, {day: 'numeric', month: 'long'})}</small></span><b>{stepLabel(step)}</b></div><button type="button" className="primary" onClick={() => open(f.id)}>Remplir le suivi {step.key}</button></div>)}</section>}
      {data.cancelled.includes(data.meetingDay) && active.length > 0 && <p className="suivi-note">Pas de Com’Frat le {long(data.meetingDay)} : aucune présence à renseigner.</p>}
      {active.length > 0 && !data.cancelled.includes(data.meetingDay) && <section><h2>Présence à la Com’Frat</h2><p className="suivi-hint">{past ? `${long(data.meetingDay).replace(/^./, (c) => c.toUpperCase())}. ${missing ? `${missing} personne${missing > 1 ? 's' : ''} à renseigner.` : 'Tout est renseigné, merci !'}` : `Tu pourras la renseigner ${long(data.meetingDay)}.`}</p>
        {past && <div className="suivi-list">{active.map((f) => {
          const locked = f.presence === 'present' && f.presenceMode !== 'Pilier';
          const set = (value: string) => { if (value === 'absent' && f.presence === 'present' && !window.confirm(`Supprimer la présence de ${f.first} et l’indiquer absent·e ?`)) return; void act({action: 'presence', person: f.id, day: data.meetingDay, value}); };
          return <div key={f.id} className="suivi-presence"><div><strong>{f.first} {f.last}</strong><small>{locked ? 'Enregistrée à l’accueil' : f.presence ? 'Renseigné' : 'Non renseigné'}</small></div><div><button type="button" disabled={busy || locked} aria-pressed={f.presence === 'present'} onClick={() => set('present')}>Présent·e</button><button type="button" disabled={busy || locked} aria-pressed={f.presence === 'absent'} onClick={() => set('absent')}>Absent·e</button></div></div>;
        })}</div>}</section>}
      {rest.length > 0 && <section><h2>À jour</h2><div className="suivi-list">{rest.map((f) => <button key={f.id} type="button" className="suivi-row" onClick={() => open(f.id)}><strong>{f.first} {f.last}</strong><small>{f.journey.closed || (f.journey.next ? `${f.journey.next.key} le ${dateLabel(f.journey.next.due, {day: 'numeric', month: 'long'})}` : '')}</small></button>)}</div></section>}
      {!data.files.length && !data.group.length && <p className="suivi-note">Aucune personne ne t’est encore confiée. Tu recevras un e-mail dès qu’un responsable t’en attribuera une.</p>}
      <section className="suivi-foot"><Exit team={data.team}/><ChangeCode/></section>
    </main>
  );
}
