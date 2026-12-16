'use client';
import {useState} from 'react';
import {UserRoundCheck} from 'lucide-react';
import {NOT_FOLLOWED, OTHER_PREFIX} from './person-details';
import {PASTEURS, PILIERS, REF_PREFIX} from './referents';

export type Pilier = {id: string; name: string};
/** Texte affiché pour « Suivi par » : nom du pilier, nom saisi (« Autre »), « Pas encore suivi·e » ou ''. */
export function followedByLabel(value: string | null | undefined, piliers: Pilier[] | Map<string, string>) {
  if (!value) return '';
  if (value === NOT_FOLLOWED) return 'Pas encore suivi·e';
  if (value.startsWith(OTHER_PREFIX)) return value.slice(OTHER_PREFIX.length);
  if (value.startsWith(REF_PREFIX)) return value.slice(REF_PREFIX.length);
  return piliers instanceof Map ? piliers.get(value) || '' : piliers.find((p) => p.id === value)?.name || '';
}

/** « Suivi par » d'une fiche (nom déjà calculé par le serveur, sinon d'après la liste des piliers). Vide pour les enfants. */
export function personFollow(p: {status?: string; followed_by?: string | null; followed_by_name?: string | null}, piliers: Pilier[] | Map<string, string>) {
  if (p.status === 'Enfant') return '';
  // La valeur enregistrée prime (elle est à jour juste après une modification) ; le nom calculé par le serveur sert de secours.
  return followedByLabel(p.followed_by, piliers) || p.followed_by_name || '';
}
/** Texte court : « Suivi par X » ou « Pas encore suivi·e ». */
export const followText = (name: string) => (!name ? 'Suivi par : non renseigné' : name === 'Pas encore suivi·e' ? name : `Suivi par ${name}`);

const OTHER = '__autre';

/**
 * Rubrique « Suivi par » : le référent (pasteur ou pilier) choisi dans la liste fixe de referents.ts,
 * « Autre » (nom saisi à la main si le pilier n'est pas encore dans la liste) ou « Pas encore suivi·e ».
 * Sans `onChange` : champ de formulaire classique (valeur envoyée dans name="followed_by").
 */
export default function FollowedByField({required = false, value, onChange}: {required?: boolean; value?: string; onChange?: (v: string) => void}) {
  const [local, setLocal] = useState('');
  const current = onChange ? value || '' : local;
  const set = (v: string) => (onChange ? onChange(v) : setLocal(v));
  const isOther = current.startsWith(OTHER_PREFIX);
  const selectValue = isOther ? OTHER : current;
  // Ancienne valeur qui ne fait plus partie de la liste (pilier retiré) : on la garde visible.
  const legacy = !!current && !isOther && current !== NOT_FOLLOWED && ![...PASTEURS, ...PILIERS].some((n) => REF_PREFIX + n === current);
  return (
    <div className="followed-by-field">
      <label><span><UserRoundCheck size={16}/> Suivi par{!required && <small> (facultatif)</small>}</span>
        <select required={required} value={selectValue} onChange={(e) => set(e.target.value === OTHER ? OTHER_PREFIX : e.target.value)}>
          <option value="">Choisir le pilier qui me suit…</option>
          <optgroup label="Pasteurs">{PASTEURS.map((n) => <option key={n} value={REF_PREFIX + n}>{n}</option>)}</optgroup>
          <optgroup label="Piliers">{PILIERS.map((n) => <option key={n} value={REF_PREFIX + n}>{n}</option>)}</optgroup>
          {legacy && <option value={current}>(référent enregistré précédemment)</option>}
          <option value={OTHER}>Autre (pilier pas dans la liste)</option>
          <option value={NOT_FOLLOWED}>Pas encore suivi·e</option>
        </select>
      </label>
      {isOther && <label>Nom de la personne qui me suit
        <input required maxLength={100} value={current.slice(OTHER_PREFIX.length)} onChange={(e) => set(OTHER_PREFIX + e.target.value)} placeholder="Prénom et nom"/>
      </label>}
      {!onChange && <input type="hidden" name="followed_by" value={current}/>}
    </div>
  );
}
