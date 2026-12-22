-- Demande d'invitation d'un pilier (première connexion ou code oublié). Ajout d'une colonne vide, sans effet sur les données.
-- Appliqué automatiquement au premier accès (db/schema.ts) ; fichier conservé comme référence.
ALTER TABLE suivi_piliers ADD COLUMN IF NOT EXISTS requested TEXT;
