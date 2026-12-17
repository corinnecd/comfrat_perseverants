'use client';
import {useEffect, useState} from 'react';
import {CalendarCheck, Check} from 'lucide-react';
import {dateLabel} from './data';

/** Fin de « Modifier mes informations » : « Étais-tu présent·e le dimanche … ? » (si pas encore enregistré·e). */
export default function EditCatchUp({token, onDone}: {token?: string; onDone?: () => void}) {
  const [missedDay, setMissedDay] = useState('');
  const [state, setState] = useState<'ask' | 'busy' | 'yes' | 'no'>('ask');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/checkin/rattrapage' + (token ? '?token=' + encodeURIComponent(token) : ''), {cache: 'no-store'}).then(async (r) => {
      const b = (await r.json()) as {available?: boolean; missedDay?: string; already?: boolean};
      if (live && b.available && !b.already && b.missedDay) setMissedDay(b.missedDay);
    }).catch(() => {});
    return () => { live = false; };
  }, [token]);

  if (!missedDay || state === 'no') return null;
  const day = dateLabel(missedDay, {weekday: 'long', day: 'numeric', month: 'long'});
  async function yes() {
    setState('busy'); setError('');
    try {
      const r = await fetch('/api/checkin/rattrapage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, source: 'edit'})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setState('yes'); onDone?.();
    } catch (e) { setError((e as Error).message); setState('ask'); }
  }
  return (
    <section className="catch-up-box" role="group" aria-label="Rattrapage de présence">
      {state === 'yes'
        ? <p className="feedback-thanks" role="status"><Check size={18}/> Merci ! Ta présence du {day} est enregistrée.</p>
        : <>
            <h2><CalendarCheck size={19}/> Étais-tu présent·e le {day} ?</h2>
            <p>Ce jour-là, les présences n’ont pas pu être scannées. Si tu étais là, indique-le simplement ici.</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="catch-up-actions">
              <button type="button" className="primary" disabled={state === 'busy'} onClick={() => void yes()}><Check size={16}/> {state === 'busy' ? 'Enregistrement…' : 'Oui, j’étais là'}</button>
              <button type="button" className="secondary" disabled={state === 'busy'} onClick={() => setState('no')}>Non</button>
            </div>
          </>}
    </section>
  );
}
