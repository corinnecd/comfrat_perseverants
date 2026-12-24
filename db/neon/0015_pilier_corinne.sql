-- Le pilier « Corinne Diarra » s'appelle désormais « Corinne ». Seul le nom change ; accès, code et personnes suivies sont conservés.
UPDATE person_details SET followed_by='ref:Corinne' WHERE followed_by='ref:Corinne Diarra';
UPDATE suivi_files SET pilier='Corinne' WHERE pilier='Corinne Diarra';
UPDATE suivi_piliers SET name='Corinne' WHERE name='Corinne Diarra' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Corinne');
UPDATE suivi_sessions SET pilier='Corinne' WHERE pilier='Corinne Diarra';
