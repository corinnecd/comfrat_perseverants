'use client';
import {INFO_CHANGED} from './missing-info';
import {useEffect, useState} from 'react';
import {Check, UserRoundPlus} from 'lucide-react';
import {SPONTANEOUS} from './invited-by-field';

/**
 * Après la présence : si la fiche (membre, NA, NC, invité) n'indique pas encore « Invité par », on pose la question.
 * Elle revient à la présence suivante tant que la personne n'a pas répondu.
 */
export default function InviterQuickAsk({token}: {token?: string}) {
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/me' + (token ? '?token=' + encodeURIComponent(token) : ''), {cache: 'no-store'})
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => { if (live && b?.person?.askInviter) setAsk(true); })
      .catch(() => {});
    return () => { live = false; };
  }, [token]);

  async function answer(inviter: string) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/me', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, action: 'inviter', inviter})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setDone(true); window.dispatchEvent(new Event(INFO_CHANGED));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (done) return <p className="children-notice vehicle-ask-done" role="status"><Check size={16}/> Merci, c’est noté sur votre fiche.</p>;
  if (!ask) return null;
  return (
    <form className="vehicle-ask inviter-ask" onSubmit={(e) => { e.preventDefault(); void answer(name); }}>
      <p className="vehicle-ask-title"><UserRoundPlus size={18}/> Pour compléter votre fiche</p>
      <label className="vehicle-ask-question" htmlFor="inviter-ask">Qui t’a invité·e ?</label>
      <input id="inviter-ask" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} placeholder="Prénom et nom de la personne" autoComplete="off"/>
      <button type="submit" className="primary" disabled={busy || !name.trim()}>Enregistrer</button>
      <button type="button" className="vehicle-option" disabled={busy} onClick={() => void answer(SPONTANEOUS)}>Personne, venue spontanée</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
