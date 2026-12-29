import {loadAbsents} from './absences';
import {seenText, type Absent} from './absent-text';
import {lastCompletedSunday} from './meeting-calendar';
import {db} from '../db/raw';
import {appEnv} from './env';
import {dateLabel, parisDay} from './dates';
import {loadFiles} from './suivi-store';
import {ALERT_AFTER, REMIND_BEFORE, REMIND_EVERY, addDays, diffDays, invitable, inviteTo, type StepInfo, type SuiviFile} from './suivi';

/** Rappels automatiques par e-mail, envoyés une fois par jour (voir vercel.json et /api/suivi/rappels). */
export const SITE = 'https://comfratperseverants.vercel.app';
/** Aucun e-mail avant ce jour (décision de Corinne : début la semaine du 28 décembre 2026). */
export const MAILS_FROM = '2026-12-28';
export type Mail = {to: string; subject: string; text: string; html: string};
type Sender = (m: Mail) => Promise<void>;
type Item = {file: SuiviFile; step: StepInfo; diff: number};
type Mark = {person: string; step: string; kind: string; day: string};

export function remindersConfigured() {
  const e = appEnv();
  return !!((e.SUIVI_SMTP_URL && e.VERCEL_ENV !== 'production') || (e.SUIVI_GMAIL_USER && e.SUIVI_GMAIL_APP_PASSWORD));
}

async function smtp(): Promise<Sender> {
  const e = appEnv(), {createTransport} = await import('nodemailer');
  const test = e.VERCEL_ENV !== 'production' && e.SUIVI_SMTP_URL;
  const user = e.SUIVI_GMAIL_USER?.trim() || 'essai@exemple.fr';
  const transport = test ? createTransport(test) : createTransport({service: 'gmail', auth: {user, pass: e.SUIVI_GMAIL_APP_PASSWORD?.replace(/\s/g, '')}});
  return async (m) => { await transport.sendMail({from: {name: 'Suivi Les Persévérants', address: user}, ...m}); };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);
const when = (i: Item) => (i.diff > 0 ? `${i.diff} jour${i.diff > 1 ? 's' : ''} de retard` : i.diff === 0 ? 'aujourd’hui' : `avant le ${dateLabel(i.step.due, {weekday: 'long', day: 'numeric', month: 'long'})}`);
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Un e-mail : seulement le prénom, l'étape et l'échéance. Aucune réponse ni coordonnée. */
function compose(to: string, subject: string, hello: string, sections: {title: string; rows: [string, string][]}[], button: string, link: string, end: string): Mail {
  const text = [hello, ...sections.map((s) => s.title + '\n' + s.rows.map(([a, b]) => `- ${a} : ${b}`).join('\n')), `${button} : ${link}`, end, 'La Famille des Persévérants'].join('\n\n');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#09243c;max-width:560px;margin:0 auto;padding:24px;font-size:16px;line-height:1.6"><p>${esc(hello)}</p>${sections.map((s) => `<p style="margin-bottom:8px"><strong>${esc(s.title)}</strong></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7dccb;border-radius:12px;margin-bottom:22px">${s.rows.map(([a, b]) => `<tr><td style="padding:12px 16px">${esc(a)}</td><td style="padding:12px 16px;text-align:right"><strong>${esc(b)}</strong></td></tr>`).join('')}</table>`).join('')}<p><a href="${link}" style="display:block;text-align:center;background:#001b35;color:#fff;text-decoration:none;font-weight:bold;padding:15px;border-radius:9px">${esc(button)}</a></p><p style="color:#596879;font-size:15px">${esc(end)}</p><p>La Famille des Persévérants</p></div>`;
  return {to, subject, text, html};
}

/** Décide des messages du jour à partir des fiches et de ce qui a déjà été envoyé. Sans envoi : testable seul. */
export function planReminders(files: SuiviFile[], sent: Mark[], contacts: Map<string, string>, alertTo: string, today: string, inviteDay: string | null = null, comfrat = true) {
  const mails: {mail: Mail; marks: Mark[]}[] = [], alerts: Item[] = [];
  const last = (f: string, s: string, kinds: string[]) => sent.filter((m) => m.person === f && m.step === s && kinds.includes(m.kind)).map((m) => m.day).sort().at(-1);
  const active = files.filter((f) => f.validated && f.pilier && !f.journey.closed);
  for (const pilier of [...new Set(active.map((f) => f.pilier!))].sort()) {
    const mine = active.filter((f) => f.pilier === pilier);
    const fresh = mine.filter((f) => !last(f.id, 'J0', ['accueil']));
    const open: Item[] = mine.flatMap((file) => file.journey.steps.filter((s) => ['ouvert', 'aujourdhui', 'retard'].includes(s.state)).map((step) => ({file, step, diff: diffDays(today, step.due)}))).filter((i) => i.diff >= -REMIND_BEFORE).sort((a, b) => b.diff - a.diff);
    const trigger = open.filter((i) => {
      if (i.diff < 0) return !last(i.file.id, i.step.key, ['avant']);
      const l = last(i.file.id, i.step.key, ['rappel']);
      return i.diff === 0 ? l !== today : !l || diffDays(today, l) >= REMIND_EVERY;
    });
    for (const i of open) if (i.diff >= ALERT_AFTER && !last(i.file.id, i.step.key, ['alerte'])) alerts.push(i);
    // Invitations : le vendredi à toute personne sans réponse ; le samedi, aussi à celles « pas encore contactées ». Rien le dimanche.
    const ask = inviteDay && today < inviteDay ? invitable(mine).filter((f) => !f.invite || (f.invite === 'a_contacter' && today === addDays(inviteDay, -1))) : [];
    const askNow = ask.some((f) => last(f.id, 'INV', ['invitation']) !== today);
    const to = contacts.get(pilier);
    if (!to || (!fresh.length && !trigger.length && !askNow)) continue;
    const sections = [
      ...(askNow ? [{title: `As-tu invité tes bien-aimés NA/NC ${inviteTo(inviteDay!, comfrat)} ?`, rows: ask.map((f): [string, string] => [f.first, f.invite ? 'pas encore contacté·e' : 'à inviter'])}] : []),
      ...(fresh.length ? [{title: 'Personnes qui te sont confiées', rows: fresh.map((f): [string, string] => [`${f.first} (${f.status})`, f.journey.steps.filter((s) => s.state !== 'non_renseigne' && s.state !== 'fait').map((s) => `${s.key} le ${dateLabel(s.due, {day: 'numeric', month: 'short'})}`).join(', ')])}] : []),
      ...(open.length ? [{title: 'Suivis à compléter', rows: open.map((i): [string, string] => [`${i.file.first}, suivi ${i.step.key}`, when(i)])}] : []),
    ];
    const subject = askNow ? `${pilier}, as-tu invité tes bien-aimés NA/NC pour dimanche ?` : open.length ? `${pilier}, ${plural(open.length, 'suivi t’attend', 'suivis t’attendent')}` : `${pilier}, ${plural(fresh.length, 'personne t’est confiée', 'personnes te sont confiées')}`;
    mails.push({
      mail: compose(to, subject, `Bonjour ${pilier}, merci de prendre soin des personnes qui te sont confiées.`, sections, askNow ? 'Répondre' : 'Ouvrir mes suivis', SITE + '/suivi', (askNow ? 'Une réponse par personne suffit, même si tu n’as pas pu la joindre. ' : '') + (askNow && !open.length ? '' : 'Pour les suivis, si la personne ne répond pas, choisis « Ne répond pas » : ton suivi sera bien compté. En cas de retard, un rappel est envoyé tous les 3 jours.')),
      marks: [...(askNow ? ask.map((f) => ({person: f.id, step: 'INV', kind: 'invitation', day: today})) : []), ...fresh.map((f) => ({person: f.id, step: 'J0', kind: 'accueil', day: today})), ...open.map((i) => ({person: i.file.id, step: i.step.key, kind: i.diff < 0 ? 'avant' : 'rappel', day: today}))],
    });
  }
  if (alerts.length && alertTo) mails.push({
    mail: compose(alertTo, `Suivi NA / NC : ${plural(alerts.length, 'suivi', 'suivis')} en retard de ${ALERT_AFTER} jours ou plus`, 'Bonjour, voici les suivis qui restent sans réponse malgré les rappels.', [{title: 'À relancer', rows: alerts.map((i) => [`${i.file.pilier}${contacts.has(i.file.pilier!) ? '' : ' (pas encore inscrit·e)'} : ${i.file.first}, suivi ${i.step.key}`, when(i)])}], 'Ouvrir le tableau de bord', SITE + '/gestion', 'Dans « Suivi NA / NC », un message WhatsApp est prêt pour chaque pilier.'),
    marks: alerts.map((i) => ({person: i.file.id, step: i.step.key, kind: 'alerte', day: today})),
  });
  return mails;
}

/** Les alertes d'absence commencent avec la première Com'Frat du calendrier 2027. */
export const ABSENCES_FROM = '2027-01-17';

/** Dès 2 Com'Frat manquées de suite : un e-mail au pilier, une seule fois tant que la personne n'est pas revenue. Sans pilier joignable, la responsable est prévenue. */
export function planAbsences(absents: Absent[], sent: Mark[], contacts: Map<string, string>, alertTo: string, today: string) {
  const fresh = (kind: string) => (a: Absent) => { const l = sent.filter((m) => m.person === a.id && m.step === 'ABS' && m.kind === kind).map((m) => m.day).sort().at(-1); return !l || (!!a.seen && l < a.seen); };
  const name = (a: Absent) => `${a.first} ${a.last.trim().slice(0, 1).toUpperCase()}.`;
  const reachable = (a: Absent) => !!a.pilier && contacts.has(a.pilier), mails: {mail: Mail; marks: Mark[]}[] = [];
  const mine = absents.filter(reachable).filter(fresh('absence'));
  for (const pilier of [...new Set(mine.map((a) => a.pilier!))].sort()) {
    const list = mine.filter((a) => a.pilier === pilier), one = list.length === 1;
    mails.push({
      mail: compose(contacts.get(pilier)!, one ? `${pilier}, ${list[0].first} a manqué 2 Com’Frat de suite` : `${pilier}, ${list.length} personnes que tu suis ont manqué 2 Com’Frat de suite`, `Bonjour ${pilier}, merci de prendre des nouvelles de ${one ? 'cette personne' : 'ces personnes'}.`, [{title: 'Absences aux 2 dernières Com’Frat ou plus', rows: list.map((a): [string, string] => [name(a), seenText(a)])}], 'Prendre des nouvelles', SITE + '/suivi', 'Dans ton espace, un message WhatsApp est déjà prêt pour chaque personne.'),
      marks: list.map((a) => ({person: a.id, step: 'ABS', kind: 'absence', day: today})),
    });
  }
  const others = absents.filter((a) => !reachable(a)).filter(fresh('absence_resp'));
  if (others.length && alertTo) mails.push({
    mail: compose(alertTo, `Absences : ${plural(others.length, 'personne', 'personnes')} sans pilier joignable`, 'Bonjour, ces personnes ont manqué au moins 2 Com’Frat de suite. Leur pilier n’est pas renseigné, ou il n’a pas encore créé son accès : il n’a donc pas reçu l’alerte.', [{title: 'À transmettre', rows: others.map((a): [string, string] => [name(a), a.pilier ? `${a.pilier} (sans accès)` : 'pilier non renseigné'])}], 'Ouvrir le tableau de bord', SITE + '/gestion', 'La liste complète est dans « Absents à 2 Com’Frat ou plus ».'),
    marks: others.map((a) => ({person: a.id, step: 'ABS', kind: 'absence_resp', day: today})),
  });
  return mails;
}

export async function sendReminders() {
  if (!remindersConfigured()) return {configured: false, sent: 0, failed: 0};
  const d = db(), now = new Date();
  if (parisDay(now) < MAILS_FROM) return {configured: true, sent: 0, failed: 0, paused: true};
  // Verrou de 10 minutes : Vercel peut déclencher deux fois la même tâche.
  const lock = await d.prepare("INSERT INTO settings(key,value) VALUES('suivi_rappels_verrou',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE settings.value<?").bind(now.toISOString(), new Date(now.getTime() - 600000).toISOString()).run();
  if (!lock.meta.changes) return {configured: true, sent: 0, failed: 0, busy: true};
  const {files, today, sunday} = await loadFiles();
  const [marks, piliers] = await Promise.all([
    d.prepare('SELECT person,step,kind,day FROM suivi_reminders').all<Mark>(),
    d.prepare("SELECT name,email FROM suivi_piliers WHERE code_hash IS NOT NULL AND email<>''").all<{name: string; email: string}>(),
  ]);
  const plan = planReminders(files, marks.results, new Map(piliers.results.map((p) => [p.name, p.email])), appEnv().SUIVI_ALERT_EMAIL?.trim() || '', today, sunday.open ? sunday.day : null, sunday.comfrat);
  if (lastCompletedSunday(now) >= ABSENCES_FROM) plan.push(...planAbsences(await loadAbsents(new Set(files.filter((f) => f.journey.closed).map((f) => f.id))), marks.results, new Map(piliers.results.map((p) => [p.name, p.email])), appEnv().SUIVI_ALERT_EMAIL?.trim() || '', today));
  if (!plan.length) return {configured: true, sent: 0, failed: 0};
  const send = await smtp();
  let sent = 0, failed = 0;
  for (const {mail, marks: m} of plan) {
    try {
      await send(mail);
      sent++;
      await d.batch(m.map((x) => d.prepare('INSERT INTO suivi_reminders(person,step,kind,day) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(x.person, x.step, x.kind, x.day)));
    } catch (e) { failed++; console.error('Rappel non envoyé', (e as Error).message); }
  }
  return {configured: true, sent, failed};
}
