/**
 * Schéma complet de la base Neon, créé automatiquement, et relancé seulement quand ce fichier change (voir db/raw.ts).
 * Toutes les instructions sont « IF NOT EXISTS » : elles ne modifient jamais des tables ou des données existantes.
 * Source de référence : les fichiers db/neon/000X_*.sql (à garder synchronisés).
 */
export const SCHEMA: string[] = [
  "CREATE TABLE IF NOT EXISTS people (\n  id         TEXT PRIMARY KEY NOT NULL,\n  first      TEXT NOT NULL,\n  last       TEXT NOT NULL,\n  email      TEXT NOT NULL,\n  phone      TEXT NOT NULL,\n  city       TEXT NOT NULL,\n  department TEXT NOT NULL,\n  status     TEXT NOT NULL,\n  inviter    TEXT NOT NULL DEFAULT '',\n  token      TEXT NOT NULL,\n  created    TEXT NOT NULL\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS people_token    ON people (token)",
  "CREATE UNIQUE INDEX IF NOT EXISTS people_identity ON people (email, first, last)",
  "CREATE TABLE IF NOT EXISTS attendance (\n  person TEXT NOT NULL REFERENCES people (id),\n  day    TEXT NOT NULL,\n  time   TEXT NOT NULL,\n  mode   TEXT NOT NULL,\n  PRIMARY KEY (person, day)\n)",
  "CREATE TABLE IF NOT EXISTS followups (\n  person  TEXT PRIMARY KEY NOT NULL REFERENCES people (id),\n  note    TEXT NOT NULL,\n  updated TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS settings (\n  key   TEXT PRIMARY KEY NOT NULL,\n  value TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS person_details (\n  person         TEXT PRIMARY KEY NOT NULL REFERENCES people (id),\n  birthday_day   INTEGER,\n  birthday_month INTEGER,\n  age_range      TEXT,\n  CHECK (\n    (birthday_day IS NULL AND birthday_month IS NULL)\n    OR (birthday_day BETWEEN 1 AND 31 AND birthday_month BETWEEN 1 AND 12)\n  )\n)",
  "CREATE TABLE IF NOT EXISTS checkin_sessions (\n  meeting_day TEXT PRIMARY KEY NOT NULL,\n  token       TEXT NOT NULL UNIQUE,\n  starts_at   TEXT NOT NULL,\n  expires_at  TEXT NOT NULL,\n  created_at  TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS checkin_feedback (\n  person              TEXT NOT NULL REFERENCES people (id),\n  day                 TEXT NOT NULL,\n  prayer_requested    INTEGER NOT NULL DEFAULT 0,\n  prayer_text         TEXT NOT NULL DEFAULT '',\n  testimony_requested INTEGER NOT NULL DEFAULT 0,\n  testimony_text      TEXT NOT NULL DEFAULT '',\n  created             TEXT NOT NULL,\n  PRIMARY KEY (person, day)\n)",
  "CREATE TABLE IF NOT EXISTS feedback_access_sessions (\n  token_hash TEXT PRIMARY KEY NOT NULL,\n  expires_at TEXT NOT NULL,\n  created_at TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS feedback_access_attempts (\n  ip_hash      TEXT PRIMARY KEY NOT NULL,\n  window_start TEXT NOT NULL,\n  attempts     INTEGER NOT NULL DEFAULT 0\n)",
  // « Modifier mes informations » : confirmation par e-mail valable 15 minutes sur l'appareil.
  "CREATE TABLE IF NOT EXISTS edit_grants (\n  id      TEXT PRIMARY KEY NOT NULL,\n  person  TEXT NOT NULL,\n  expires TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS team_access_sessions (\n  token_hash TEXT PRIMARY KEY NOT NULL,\n  expires_at TEXT NOT NULL,\n  created_at TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS team_access_attempts (\n  ip_hash      TEXT PRIMARY KEY NOT NULL,\n  window_start TEXT NOT NULL,\n  attempts     INTEGER NOT NULL DEFAULT 0\n)",
  "CREATE TABLE IF NOT EXISTS person_parents (\n  child   TEXT NOT NULL REFERENCES people (id),\n  parent  TEXT NOT NULL REFERENCES people (id),\n  created TEXT NOT NULL,\n  PRIMARY KEY (child, parent)\n)",
  "CREATE INDEX IF NOT EXISTS person_parents_parent ON person_parents (parent)",
  // Si une base existante a encore une PK sur (child) seul, on bascule vers (child, parent).
  "DO $$ DECLARE pk_name TEXT; pk_cols INTEGER; BEGIN SELECT tc.constraint_name,(SELECT COUNT(*) FROM information_schema.key_column_usage k WHERE k.constraint_name=tc.constraint_name AND k.table_schema=tc.table_schema AND k.table_name=tc.table_name) INTO pk_name,pk_cols FROM information_schema.table_constraints tc WHERE tc.table_name='person_parents' AND tc.constraint_type='PRIMARY KEY'; IF pk_name IS NOT NULL AND pk_cols=1 THEN EXECUTE format('ALTER TABLE person_parents DROP CONSTRAINT %I', pk_name); ALTER TABLE person_parents ADD PRIMARY KEY (child, parent); END IF; END$$",
  "CREATE TABLE IF NOT EXISTS accueil_access_sessions (\n  token_hash TEXT PRIMARY KEY NOT NULL,\n  expires_at TEXT NOT NULL,\n  created_at TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS correction_requests (\n  id       TEXT PRIMARY KEY NOT NULL,\n  person   TEXT NOT NULL REFERENCES people (id),\n  message  TEXT NOT NULL,\n  created  TEXT NOT NULL,\n  resolved TEXT\n)",
  "CREATE TABLE IF NOT EXISTS family_headcount (\n  day     TEXT PRIMARY KEY NOT NULL,\n  adults  INTEGER NOT NULL,\n  updated TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS events (\n  id        TEXT PRIMARY KEY NOT NULL,\n  name      TEXT NOT NULL,\n  day       TEXT NOT NULL,\n  opens_at  TEXT NOT NULL,\n  closes_at TEXT NOT NULL,\n  token     TEXT NOT NULL UNIQUE,\n  created   TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS event_attendance (\n  event  TEXT NOT NULL REFERENCES events (id),\n  person TEXT NOT NULL REFERENCES people (id),\n  time   TEXT NOT NULL,\n  mode   TEXT NOT NULL,\n  PRIMARY KEY (event, person)\n)",
  "CREATE INDEX IF NOT EXISTS event_attendance_person ON event_attendance (person)",
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS vehicle TEXT",
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS birthday_year INTEGER",
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS serves TEXT",
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS service_department TEXT",
  // « Suivi par » : id du pilier qui suit la personne, ou 'aucun' (pas encore suivi·e).
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS followed_by TEXT",
  // « A été recontacté·e » : date du contact ; la personne sort définitivement de « À recontacter ».
  "ALTER TABLE followups ADD COLUMN IF NOT EXISTS recontacted TEXT",
  // Fiches importées depuis un fichier (Excel / CSV) : date d'import tant que la personne n'a pas complété sa fiche.
  // Ces fiches ne comptent dans aucune statistique avant d'être complétées.
  "ALTER TABLE people ADD COLUMN IF NOT EXISTS to_complete TEXT",
  // Rencontres en ligne : type d'événement (enseignement, intercession, reunion_piliers, reunion_conseil ; vide = événement ponctuel).
  "ALTER TABLE events ADD COLUMN IF NOT EXISTS kind TEXT",
  // Membre du conseil (« oui ») : peut valider sa présence aux réunions du conseil.
  "ALTER TABLE person_details ADD COLUMN IF NOT EXISTS conseil TEXT",
  // Suivi des NA et NC sur 90 jours (db/neon/0011_suivi_na_nc.sql).
  "CREATE TABLE IF NOT EXISTS suivi_files (\n  person       TEXT PRIMARY KEY NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  arrival      TEXT NOT NULL,\n  pilier       TEXT,\n  validated    TEXT,\n  received_by  TEXT NOT NULL DEFAULT '',\n  civility     TEXT NOT NULL DEFAULT '',\n  maiden_name  TEXT NOT NULL DEFAULT '',\n  address      TEXT NOT NULL DEFAULT '',\n  country      TEXT NOT NULL DEFAULT '',\n  born_again   TEXT NOT NULL DEFAULT '',\n  bapteme      TEXT NOT NULL DEFAULT '',\n  bapteme_date TEXT NOT NULL DEFAULT '',\n  bapteme_icc  TEXT NOT NULL DEFAULT '',\n  courses      TEXT NOT NULL DEFAULT '',\n  created      TEXT NOT NULL\n)",
  "CREATE INDEX IF NOT EXISTS suivi_files_pilier ON suivi_files (pilier)",
  "CREATE TABLE IF NOT EXISTS suivi_steps (\n  person   TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  step     TEXT NOT NULL,\n  answers  TEXT NOT NULL,\n  done_at  TEXT NOT NULL,\n  done_by  TEXT NOT NULL,\n  reported TEXT,\n  PRIMARY KEY (person, step)\n)",
  "CREATE TABLE IF NOT EXISTS suivi_absences (\n  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  day    TEXT NOT NULL,\n  author TEXT NOT NULL,\n  time   TEXT NOT NULL,\n  PRIMARY KEY (person, day)\n)",
  "CREATE TABLE IF NOT EXISTS suivi_piliers (\n  name           TEXT PRIMARY KEY NOT NULL,\n  email          TEXT NOT NULL DEFAULT '',\n  phone          TEXT NOT NULL DEFAULT '',\n  code_hash      TEXT,\n  invite_hash    TEXT,\n  invite_expires TEXT,\n  attempts       INTEGER NOT NULL DEFAULT 0,\n  attempts_from  TEXT,\n  relanced       TEXT\n)",
  "CREATE TABLE IF NOT EXISTS suivi_sessions (\n  token_hash TEXT PRIMARY KEY NOT NULL,\n  pilier     TEXT NOT NULL,\n  expires_at TEXT NOT NULL\n)",
  "CREATE TABLE IF NOT EXISTS suivi_reminders (\n  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  step   TEXT NOT NULL,\n  kind   TEXT NOT NULL,\n  day    TEXT NOT NULL,\n  PRIMARY KEY (person, step, kind, day)\n)",
  // Demande d'invitation (première connexion ou code oublié), affichée aux responsables.
  'ALTER TABLE suivi_piliers ADD COLUMN IF NOT EXISTS requested TEXT',
  // Ajout direct de NA / NC et fusion « Dan » + « Joël » (db/neon/0013_suivi_ajout_direct.sql).
  "ALTER TABLE suivi_absences ADD COLUMN IF NOT EXISTS present INTEGER NOT NULL DEFAULT 0",
  "UPDATE person_details SET followed_by='ref:Danjoël' WHERE followed_by IN ('ref:Dan','ref:Joël')",
  "UPDATE suivi_files SET pilier='Danjoël' WHERE pilier IN ('Dan','Joël')",
  "UPDATE suivi_piliers SET name='Danjoël' WHERE name='Dan' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Danjoël')",
  "UPDATE suivi_piliers SET name='Danjoël' WHERE name='Joël' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Danjoël')",
  "UPDATE suivi_sessions SET pilier='Danjoël' WHERE pilier IN ('Dan','Joël')",
  // Invitations des NA / NC à la Com'Frat (db/neon/0014_suivi_invitations.sql).
  "CREATE TABLE IF NOT EXISTS suivi_invitations (\n  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  day    TEXT NOT NULL,\n  answer TEXT NOT NULL,\n  author TEXT NOT NULL,\n  time   TEXT NOT NULL,\n  PRIMARY KEY (person, day)\n)",
  // Pilier « Corinne Diarra » affichée « Corinne » : même accès, même code, mêmes personnes (db/neon/0015_pilier_corinne.sql).
  "UPDATE person_details SET followed_by='ref:Corinne' WHERE followed_by='ref:Corinne Diarra'",
  "UPDATE suivi_files SET pilier='Corinne' WHERE pilier='Corinne Diarra'",
  "UPDATE suivi_piliers SET name='Corinne' WHERE name='Corinne Diarra' AND NOT EXISTS (SELECT 1 FROM suivi_piliers WHERE name='Corinne')",
  "UPDATE suivi_sessions SET pilier='Corinne' WHERE pilier='Corinne Diarra'",
  // Présence au culte, chaque dimanche (db/neon/0016_culte.sql).
  "CREATE TABLE IF NOT EXISTS culte (\n  person  TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,\n  day     TEXT NOT NULL,\n  present INTEGER NOT NULL DEFAULT 1,\n  source  TEXT NOT NULL,\n  author  TEXT NOT NULL,\n  time    TEXT NOT NULL,\n  PRIMARY KEY (person, day)\n)",
];
