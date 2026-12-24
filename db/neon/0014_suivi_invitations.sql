-- Invitations des NA / NC à la Com'Frat du dimanche, notées par leur pilier du vendredi au dimanche. Nouvelle table seulement.
CREATE TABLE IF NOT EXISTS suivi_invitations (
  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  day    TEXT NOT NULL,
  answer TEXT NOT NULL,
  author TEXT NOT NULL,
  time   TEXT NOT NULL,
  PRIMARY KEY (person, day)
);
