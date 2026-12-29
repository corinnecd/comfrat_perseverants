import {hasInviter} from './data';

type Info = Partial<Record<'status' | 'email' | 'phone' | 'city' | 'department' | 'age_range' | 'vehicle' | 'serves' | 'followed_by' | 'inviter', string | null>> & {birthday_day?: number | null; birthday_month?: number | null};

/** Événement envoyé quand une réponse rapide complète la fiche : la liste de ce qui manque se met à jour. */
export const INFO_CHANGED = 'comfrat-fiche';

/** Ce qui manque sur la fiche, en mots simples. Seulement les noms des rubriques, jamais leur contenu. */
export function missingInfo(p: Info): string[] {
  const empty = (v?: string | null) => !(v || '').trim();
  return [
    empty(p.email) && 'ton e-mail', empty(p.phone) && 'ton téléphone', empty(p.city) && 'ta ville', empty(p.department) && 'ton code postal',
    !(p.birthday_day && p.birthday_month) && 'ton anniversaire', empty(p.age_range) && 'ta tranche d’âge', empty(p.serves) && 'ton service',
    empty(p.vehicle) && 'ta réponse pour le véhicule', p.status !== 'Pasteur' && empty(p.followed_by) && 'le pilier qui te suit',
    hasInviter(p.status || '') && empty(p.inviter) && 'la personne qui t’a invité·e',
  ].filter((x): x is string => !!x);
}
export const missingSentence = (list: string[]) => 'Il manque ' + (list.length > 1 ? list.slice(0, -1).join(', ') + ' et ' + list[list.length - 1] : list[0]) + '.';
