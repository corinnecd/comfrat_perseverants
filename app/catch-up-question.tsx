'use client';
import {useState} from 'react';
import {CalendarCheck, Check} from 'lucide-react';
import {catchUpFor} from './catch-up';
import {dateLabel} from './data';

/** Après la validation de présence, le dimanche de rattrapage : « Étiez-vous aussi présent·e le … ? » */
export default function CatchUpQuestion({token, meetingDay}: {token: string; meetingDay: string}) {
  const cu = catchUpFor(meetingDay);
  const [state, setState] = useState<'ask' | 'busy' | 'yes' | 'no'>('ask');
  const [error, setError] = useState('');
  if (!cu) return null;
  const day = dateLabel(cu.missedDay, {weekday: 'long', day: 'numeric', month: 'long'});
  async function yes() {
    setState('busy'); setError('');
    try {
      const r = await fetch('/api/checkin/rattrapage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setState('yes');
    } catch (e) { setError((e as Error).message); setState('ask'); }
  }
  if (state === 'no') return null;
  return (
    <section className="catch-up-box" role="group" aria-label="Rattrapage de présence">
      {state === 'yes'
        ? <p className="feedback-thanks" role="status"><Check size={18}/> Merci ! Ta présence du {day} est aussi enregistrée.</p>
        : <>
            <h2><CalendarCheck size={19}/> Étais-tu aussi présent·e le {day} ?</h2>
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
