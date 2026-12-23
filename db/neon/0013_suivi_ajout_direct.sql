-- NA / NC ajoutés au suivi avant leur inscription : leurs présences restent dans le suivi (present = 1)
-- et ne rejoignent « attendance » qu'une fois la fiche complétée.
ALTER TABLE suivi_absences ADD COLUMN IF NOT EXISTS present INTEGER NOT NULL DEFAULT 0;
-- « Dan » et « Joël » sont une seule et même personne : Danjoël.
UPDATE person_details SET followed_by='ref:Danjoël' WHERE followed_by IN ('ref:Dan','ref:Joël');
UPDATE suivi_files SET pilier='Danjoël' WHERE pilier IN ('Dan','Joël');
UPDATE suivi_piliers SET name='Danjoël' WHERE name='Dan' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Danjoël');
UPDATE suivi_piliers SET name='Danjoël' WHERE name='Joël' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Danjoël');
UPDATE suivi_sessions SET pilier='Danjoël' WHERE pilier IN ('Dan','Joël');
