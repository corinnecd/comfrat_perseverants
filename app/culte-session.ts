import {db} from '../db/raw';
import {culteQrDay, culteWindow} from './groupe-text';

const KEY = 'culte_qr:';
/** Code du QR du culte d'un dimanche : créé une seule fois, puis toujours le même pour ce dimanche. */
async function codeFor(day: string) {
  const d = db(), read = () => d.prepare('SELECT value FROM settings WHERE key=?').bind(KEY + day).first<string>('value');
  const known = await read();
  if (known) return known;
  await d.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').bind(KEY + day, crypto.randomUUID()).run();
  return (await read())!;
}
/** QR à afficher : celui du dimanche en cours, ou du prochain. */
export async function culteQr(now = new Date()) {
  const day = culteQrDay(now), {open} = culteWindow(now);
  return {day, open, code: await codeFor(day)};
}
/** Dimanche auquel correspond ce code, seulement si le scan est ouvert. Sinon null. */
export async function culteDayOf(code: unknown, now = new Date()) {
  const {day, open} = culteWindow(now);
  if (!open || typeof code !== 'string' || !code || code.length > 100) return null;
  const known = await db().prepare('SELECT value FROM settings WHERE key=?').bind(KEY + day).first<string>('value');
  return known === code ? day : null;
}
