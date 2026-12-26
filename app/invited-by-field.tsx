'use client';
import {useState} from 'react';
import {UserRoundPlus} from 'lucide-react';

export const SPONTANEOUS = 'Venue spontanée';
/** Texte court des listes : « Invité par X », « Venue spontanée » ou « Invité par : non renseigné ». */
export const invitedText = (name: string | null | undefined) => { const n = (name || '').trim(); return !n ? 'Invité par : non renseigné' : /^venue? spontan/i.test(n) ? SPONTANEOUS : `Invité par ${n}`; };

/** « Invité par » : nom de la personne qui a invité, ou venue spontanée. Sans `onChange` : champ de formulaire classique (name="inviter"). */
export default function InvitedByField({required = false, value, onChange}: {required?: boolean; value?: string; onChange?: (v: string) => void}) {
  const [local, setLocal] = useState('');
  const current = onChange ? value || '' : local, set = onChange || setLocal, alone = current === SPONTANEOUS;
  return (
    <div className="followed-by-field invited-by-field">
      <label><span><UserRoundPlus size={16}/> Invité par{!required && <small> (facultatif)</small>}</span>
        <input name={onChange ? undefined : 'inviter'} required={required} maxLength={200} value={current} onChange={(e) => set(e.target.value)} placeholder="Prénom et nom de la personne" autoComplete="off"/>
      </label>
      <label className="invited-alone"><input type="checkbox" checked={alone} onChange={(e) => set(e.target.checked ? SPONTANEOUS : '')}/> Personne, venue spontanée</label>
    </div>
  );
}
