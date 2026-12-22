/**
 * Variables d'environnement du site (réglées dans Vercel → Settings → Environment Variables,
 * et en local dans le fichier `.env.local`, jamais dans le code).
 */
export type AppEnv = {
  /** Chaîne de connexion Neon (PostgreSQL). Obligatoire. */
  DATABASE_URL?: string;
  /** Phrase secrète du propriétaire (16 caractères minimum) : création et modification des codes d'accès. */
  COMFRAT_OWNER_SECRET?: string;
  /** Essais uniquement : "1" ouvre le QR du dimanche à tout moment (ignoré sur le site public). */
  COMFRAT_TEST_CHECKIN_OPEN?: string;
  /** Rappels du suivi NA / NC : adresse Gmail dédiée et son « mot de passe d'application ». */
  SUIVI_GMAIL_USER?: string;
  SUIVI_GMAIL_APP_PASSWORD?: string;
  /** Seule adresse qui reçoit l'alerte après 7 jours de retard. */
  SUIVI_ALERT_EMAIL?: string;
  /** Clé jointe par Vercel aux tâches quotidiennes (16 caractères minimum). */
  CRON_SECRET?: string;
  /** Essais uniquement : serveur d'e-mail fictif (ignoré en production). */
  SUIVI_SMTP_URL?: string;
  /** Défini par Vercel : "production", "preview" ou "development". */
  VERCEL_ENV?: string;
};

export function appEnv(): AppEnv {
  return process.env as AppEnv;
}
