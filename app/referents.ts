/**
 * Référents pour la rubrique « Suivi par » : les 3 pasteurs puis les piliers (liste fournie par Corinne Diarra, décembre 2026).
 * Pour ajouter ou retirer un nom, modifier simplement cette liste.
 */
export const PASTEURS = ['Pasteur Dina', 'Pasteur Jocelyne', 'Pasteur Juliana'];
export const PILIERS = [
  'Célestine', 'Danjoël', 'Francine', 'Felice', 'Gladys', 'Katy', 'Jordaline', 'Kassoum', 'Ursule', 'Lorraine', 'Ronine', 'Vanessa', 'Niqua',
  'Bénédicte', 'Mélissa', 'Mila', 'Noranie', 'Mercia', 'Rachel', 'Stéphanie', 'Sylvie M', 'Isabelle', 'Yderne', 'Sylvie R', 'Belvina', 'Yves Marie', 'Corinne', 'Vida',
].sort((a, b) => a.localeCompare(b, 'fr'));
export const REFERENTS = [...PASTEURS, ...PILIERS];
/** Valeur enregistrée pour un référent de la liste : « ref:Nom ». */
export const REF_PREFIX = 'ref:';
