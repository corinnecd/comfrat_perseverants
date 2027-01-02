'use client';
import {INFO_CHANGED} from './missing-info';
import {useEffect, useState} from 'react';
import {Check, UserRoundCheck} from 'lucide-react';
import FollowedByField from './followed-by-field';
import {OTHER_PREFIX} from './person-details';

/**
 * « Qui te suit ? » : posée à la prochaine connexion à toute personne dont la fiche n'a pas encore de « Suivi par »
 * (accueil quand le téléphone est reconnu, après une présence, rencontre en ligne). Une seule réponse suffit.
 */
export default function FollowQuickAsk({token, refreshKey = '', onReady}: {token?: string; refreshKey?: string; onReady?: () => void}) {
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/me' + (token ? '?token=' + encodeURIComponent(token) : ''), {cache: 'no-store'})
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => { if (live) setFirst(b?.person?.askFollow ? b.person.first : ''); })
      .catch(() => {}).finally(() => { if (live) onReady?.(); });
    return () => { live = false; };
  }, [token, refreshKey, onReady]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await fetch('/api/me', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, action: 'suivi_par', followed_by: value})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setDone(true); window.dispatchEvent(new Event(INFO_CHANGED));
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }

  if (done) return <p className="children-notice vehicle-ask-done" role="status"><Check size={16}/> Merci, c’est noté sur ta fiche.</p>;
  if (!first) return null;
  return (
    <form className="vehicle-ask inviter-ask follow-ask" onSubmit={save}>
      <p className="vehicle-ask-title"><UserRoundCheck size={18}/> {first}, pour compléter ta fiche</p>
      <p className="vehicle-ask-question">Quel pilier ou pasteur te suit ?</p>
      <FollowedByField required value={value} onChange={setValue}/>
      <button type="submit" className="primary" disabled={busy || !value || value.trim() === OTHER_PREFIX}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
