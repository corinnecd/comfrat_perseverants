'use client';
import {useCallback, useEffect, useState} from 'react';
import {Check, Church} from 'lucide-react';
import AlreadyRegistered from './already-registered';
import SelfEdit from './self-edit';
import {dateLabel, parisDay} from './dates';

type Info = {day: string; open: boolean; comfrat: boolean; first: string | null; done: boolean};

/**
 * « Je suis au culte aujourd'hui » : chaque dimanche, jusqu'au lundi minuit. Les jours de Com'Frat, le bouton est discret
 * et réservé à qui ne reste pas à la Com'Frat (la présence à la Com'Frat suffit pour les autres). Cette présence ne donne pas de point.
 */
export default function CulteButton() {
  const [info, setInfo] = useState<Info | null>(null), [other, setOther] = useState(false), [name, setName] = useState('');
  const [used, setUsed] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = useCallback(() => {
    if (document.visibilityState === 'hidden') return;
    fetch('/api/culte', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b: Info | null) => { if (b) setInfo(b); }).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    document.addEventListener('visibilitychange', load);
    return () => document.removeEventListener('visibilitychange', load);
  }, [load]);
  if (!info?.open) return null;

  async function save(token?: string) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/culte', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, day: info!.day})});
      const b = (await r.json()) as {first?: string; error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setName(b.first || ''); setUsed(token || ''); setOther(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const today = info.day === parisDay(), when = dateLabel(info.day, {weekday: 'long', day: 'numeric', month: 'long'});
  if (name || info.done) return info.comfrat && !name ? null : <><p className="culte-done" role="status"><Check size={18}/> <span>{name ? `Merci ${name}, ta` : 'Ta'} présence au culte du {when} est notée.</span></p><SelfEdit prominent token={used}/></>;
  const find = <AlreadyRegistered openLabel={today && !info.comfrat ? 'Déjà inscrit·e : je suis au culte' : 'Déjà inscrit·e : j’étais au culte'} onFound={(_first, token) => save(token)}/>;
  if (info.comfrat) return (
    <div className="culte-small">
      {!other ? <button type="button" className="text-link" disabled={busy} onClick={() => (info.first ? void save() : setOther(true))}><Church size={16}/> {busy ? 'Enregistrement…' : 'J’étais au culte seulement, pas à la Com’Frat'}</button> : find}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
  return (
    <section className="culte-card">
      <p><Church size={20}/><span><strong>Culte du {when}</strong><small>Pas de Com’Frat ce dimanche : indique simplement que tu {today ? 'es' : 'étais'} au culte.</small></span></p>
      {info.first ? <button type="button" className="primary" disabled={busy} onClick={() => void save()}><Check size={18}/> {busy ? 'Enregistrement…' : today ? 'Je suis au culte aujourd’hui' : 'J’étais au culte dimanche'}</button> : find}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
