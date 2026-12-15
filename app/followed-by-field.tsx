'use client';
import {useEffect, useState} from 'react';
import {UserRoundCheck} from 'lucide-react';
import {NOT_FOLLOWED, OTHER_PREFIX} from './person-details';

export type Pilier = {id: string; name: string};
let cache: Promise<Pilier[]> | null = null;
/** Liste des piliers (chargée une fois par page). */
export function loadPiliers(): Promise<Pilier[]> {
  cache ??= fetch('/api/piliers').then((r) => r.json()).then((b: {piliers?: Pilier[]}) => b.piliers || []).catch(() => { cache = null; return []; });
  return cache;
}
/** Texte affiché pour « Suivi par » : nom du pilier, nom saisi (« Autre »), « Pas encore suivi·e » ou ''. */
export function followedByLabel(value: string | null | undefined, piliers: Pilier[] | Map<string, string>) {
  if (!value) return '';
  if (value === NOT_FOLLOWED) return 'Pas encore suivi·e';
  if (value.startsWith(OTHER_PREFIX)) return value.slice(OTHER_PREFIX.length);
  return piliers instanceof Map ? piliers.get(value) || '' : piliers.find((p) => p.id === value)?.name || '';
}

/** « Suivi par » d'une fiche (nom déjà calculé par le serveur, sinon d'après la liste des piliers). Vide pour les enfants. */
export function personFollow(p: {status?: string; followed_by?: string | null; followed_by_name?: string | null}, piliers: Pilier[] | Map<string, string>) {
  if (p.status === 'Enfant') return '';
  return p.followed_by_name || followedByLabel(p.followed_by, piliers);
}
/** Texte court : « Suivi par X » ou « Pas encore suivi·e ». */
export const followText = (name: string) => (!name ? 'Suivi par : non renseigné' : name === 'Pas encore suivi·e' ? name : `Suivi par ${name}`);

const OTHER = '__autre';

/**
 * Rubrique « Suivi par » : le pilier qui suit la personne, choisi dans la liste des piliers,
 * « Autre » (nom saisi à la main si le pilier n'est pas encore dans la liste) ou « Pas encore suivi·e ».
 * Sans `onChange` : champ de formulaire classique (valeur envoyée dans name="followed_by").
 */
export default function FollowedByField({required = false, value, onChange}: {required?: boolean; value?: string; onChange?: (v: string) => void}) {
  const [piliers, setPiliers] = useState<Pilier[]>([]);
  const [local, setLocal] = useState('');
  useEffect(() => { void loadPiliers().then(setPiliers); }, []);
  const current = onChange ? value || '' : local;
  const set = (v: string) => (onChange ? onChange(v) : setLocal(v));
  const isOther = current.startsWith(OTHER_PREFIX);
  const selectValue = isOther ? OTHER : current;
  const unknownId = !!current && !isOther && current !== NOT_FOLLOWED && piliers.length > 0 && !piliers.some((p) => p.id === current);
  return (
    <div className="followed-by-field">
      <label><span><UserRoundCheck size={16}/> Suivi par{!required && <small> (facultatif)</small>}</span>
        <select required={required} value={selectValue} onChange={(e) => set(e.target.value === OTHER ? OTHER_PREFIX : e.target.value)}>
          <option value="">Choisir le pilier qui me suit…</option>
          {piliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          {unknownId && <option value={current}>(pilier qui n’est plus dans la liste)</option>}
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
