import {loadGroups} from './groupe';
import {missingText, type GroupMember} from './groupe-text';
import {lastCompletedSunday} from './meeting-calendar';
import {birthdayOn} from './birthday-utils';
import {db} from '../db/raw';
import {appEnv} from './env';
import {dateLabel, parisDay} from './dates';
import {byFirstName} from './name-order';
import {loadFiles} from './suivi-store';
import {ALERT_AFTER, REMIND_BEFORE, REMIND_EVERY, addDays, diffDays, inviteTo, type StepInfo, type SuiviFile} from './suivi';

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
export function planReminders(files: SuiviFile[], sent: Mark[], contacts: Map<string, string>, alertTo: string, today: string, inviteDay: string | null = null, comfrat = true, groups: GroupMember[] = []) {
  const mails: {mail: Mail; marks: Mark[]}[] = [], alerts: Item[] = [];
  const last = (f: string, s: string, kinds: string[]) => sent.filter((m) => m.person === f && m.step === s && kinds.includes(m.kind)).map((m) => m.day).sort().at(-1);
  const active = files.filter((f) => f.validated && f.pilier && !f.journey.closed);
  for (const pilier of [...new Set([...active.map((f) => f.pilier!), ...groups.flatMap((g) => g.pilier || [])])].sort()) {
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
    const ask = inviteDay && today < inviteDay ? groups.filter((g) => g.pilier === pilier).filter((f) => !f.invite || (f.invite === 'a_contacter' && today === addDays(inviteDay, -1))) : [];
    const askNow = ask.some((f) => last(f.id, 'INV', ['invitation']) !== today);
    const to = contacts.get(pilier);
    if (!to || (!fresh.length && !trigger.length && !askNow)) continue;
    const sections = [
      ...(askNow ? [{title: `As-tu invité tes bien-aimés NA/NC et tes Disciples ${inviteTo(inviteDay!, comfrat)} ?`, rows: ask.map((f): [string, string] => [f.first, f.invite ? 'pas encore contacté·e' : 'à inviter'])}] : []),
      ...(fresh.length ? [{title: 'Personnes qui te sont confiées', rows: fresh.map((f): [string, string] => [`${f.first} (${f.status})`, f.journey.steps.filter((s) => s.state !== 'non_renseigne' && s.state !== 'fait').map((s) => `${s.key} le ${dateLabel(s.due, {day: 'numeric', month: 'short'})}`).join(', ')])}] : []),
      ...(open.length ? [{title: 'Suivis à compléter', rows: open.map((i): [string, string] => [`${i.file.first}, suivi ${i.step.key}`, when(i)])}] : []),
    ];
    const subject = askNow ? `${pilier}, as-tu invité tes bien-aimés NA/NC et tes Disciples pour dimanche ?` : open.length ? `${pilier}, ${plural(open.length, 'suivi t’attend', 'suivis t’attendent')}` : `${pilier}, ${plural(fresh.length, 'personne t’est confiée', 'personnes te sont confiées')}`;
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

/** Les alertes « 2 Com'Frat manquées » commencent avec la première Com'Frat du calendrier 2027. */
export const ABSENCES_FROM = '2027-01-17';

/**
 * Personne pas vue 2 dimanches de suite (culte ou Com'Frat), ou venue au culte mais absente à 2 Com'Frat de suite :
 * un e-mail à son pilier, une seule fois tant qu'elle n'est pas revenue. Sans pilier joignable : un résumé chiffré à la responsable.
 */
export function planAbsences(groups: GroupMember[], sent: Mark[], contacts: Map<string, string>, alertTo: string, today: string, comfrat: boolean) {
  const kindOf = (g: GroupMember) => (g.missed >= 2 ? {step: 'ABS', seen: g.seen} : comfrat && g.missedComfrat >= 2 ? {step: 'ABC', seen: g.seenComfrat} : null);
  const fresh = (kind: string) => groups.flatMap((g) => {
    const k = kindOf(g), l = k && sent.filter((m) => m.person === g.id && m.step === k.step && m.kind === kind).map((m) => m.day).sort().at(-1);
    return k && (!l || (!!k.seen && l < k.seen)) ? [{g, mark: {person: g.id, step: k.step, kind, day: today}}] : [];
  });
  const reachable = (g: GroupMember) => !!g.pilier && contacts.has(g.pilier), mails: {mail: Mail; marks: Mark[]}[] = [];
  const mine = fresh('absence').filter((x) => reachable(x.g));
  for (const pilier of [...new Set(mine.map((x) => x.g.pilier!))].sort()) {
    const list = mine.filter((x) => x.g.pilier === pilier), one = list.length === 1;
    mails.push({
      mail: compose(contacts.get(pilier)!, one ? `${pilier}, prends des nouvelles de ${list[0].g.first}` : `${pilier}, prends des nouvelles de ${list.length} personnes de ton groupe`, `Bonjour ${pilier}, ${one ? 'la présence de cette personne n’a pas été notée' : 'la présence de ces personnes n’a pas été notée'} 2 fois de suite.`, [{title: 'À contacter', rows: list.map(({g}): [string, string] => [`${g.first} ${g.last.trim().slice(0, 1).toUpperCase()}.`, missingText(g)])}], 'Prendre des nouvelles', SITE + '/suivi', 'Dans ton espace, un message WhatsApp est déjà prêt. Si la personne était là, indique « Était là ».'),
      marks: list.map((x) => x.mark),
    });
  }
  const others = fresh('absence_resp').filter((x) => !reachable(x.g));
  if (others.length && alertTo) {
    const count = new Map<string, number>();
    for (const {g} of others) { const k = g.pilier ? `${g.pilier} (sans accès)` : 'Pilier non renseigné'; count.set(k, (count.get(k) || 0) + 1); }
    mails.push({
      mail: compose(alertTo, `Absences : ${plural(others.length, 'personne', 'personnes')} sans pilier joignable`, 'Bonjour, ces personnes ont été absentes 2 fois de suite, mais leur pilier n’a pas pu être prévenu.', [{title: 'Par pilier', rows: [...count].sort((a, b) => b[1] - a[1]).map(([k, n]): [string, string] => [k, plural(n, 'personne', 'personnes')])}], 'Voir les noms', SITE + '/gestion', 'Les noms sont dans Présences, « Présence au culte ». Pour que les piliers reçoivent l’alerte, envoyez-leur une invitation dans « Suivi NA / NC ».'),
      marks: others.map((x) => x.mark),
    });
  }
  return mails;
}

export type BirthdayPerson = {id: string; first: string; last: string; status: string; birthday_day: number; birthday_month: number};

/**
 * Anniversaires : un e-mail à la responsable le matin de la veille, une seule fois par personne.
 * Si l'envoi de la veille a échoué, la personne est annoncée le jour même : aucun anniversaire n'est oublié.
 */
export function planBirthdays(people: BirthdayPerson[], sent: Mark[], alertTo: string, today: string, pilierOf: Map<string, string | null> = new Map()) {
  if (!alertTo) return [];
  const on = (day: string) => people.filter((p) => birthdayOn(p.birthday_day, p.birthday_month, day) && !sent.some((m) => m.person === p.id && m.kind === 'anniversaire' && m.day === day)).sort(byFirstName);
  const tomorrow = addDays(today, 1), days = [{day: today, word: 'Aujourd’hui', list: on(today)}, {day: tomorrow, word: 'Demain', list: on(tomorrow)}].filter((x) => x.list.length);
  if (!days.length) return [];
  const all = days.flatMap((x) => x.list), names = all.map((p) => p.first).join(', ');
  const word = days.length > 1 ? 'aujourd’hui et demain' : days[0].word.toLowerCase();
  const about = (p: BirthdayPerson) => (p.status === 'Enfant' ? 'Enfant' : pilierOf.get(p.id) ? `suivi·e par ${pilierOf.get(p.id)}` : p.status);
  return [{
    mail: compose(alertTo, `Anniversaire ${word} : ${names}`, `Bonjour Corinne, ${plural(all.length, 'anniversaire à souhaiter', 'anniversaires à souhaiter')} ${word}.`, days.map((x) => ({title: `${x.word}, ${dateLabel(x.day, {weekday: 'long', day: 'numeric', month: 'long'})}`, rows: x.list.map((p): [string, string] => [`${p.first} ${p.last}`.trim(), about(p)])})), 'Ouvrir l’application', SITE + '/gestion', 'Dans « Anniversaires », une image est prête à partager sur WhatsApp.'),
    marks: days.flatMap((x) => x.list.map((p) => ({person: p.id, step: 'ANN', kind: 'anniversaire', day: x.day}))),
  }];
}

export async function sendReminders() {
  if (!remindersConfigured()) return {configured: false, sent: 0, failed: 0};
  const d = db(), now = new Date();
  if (parisDay(now) < MAILS_FROM) return {configured: true, sent: 0, failed: 0, paused: true};
  // Verrou de 10 minutes : Vercel peut déclencher deux fois la même tâche.
  const lock = await d.prepare("INSERT INTO settings(key,value) VALUES('suivi_rappels_verrou',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE settings.value<?").bind(now.toISOString(), new Date(now.getTime() - 600000).toISOString()).run();
  if (!lock.meta.changes) return {configured: true, sent: 0, failed: 0, busy: true};
  const {files, today, sunday} = await loadFiles();
  const groups = await loadGroups(files, undefined, now);
  const [marks, piliers, birthdays] = await Promise.all([
    d.prepare('SELECT person,step,kind,day FROM suivi_reminders').all<Mark>(),
    d.prepare("SELECT name,email FROM suivi_piliers WHERE code_hash IS NOT NULL AND email<>''").all<{name: string; email: string}>(),
    d.prepare('SELECT p.id,p.first,p.last,p.status,pd.birthday_day,pd.birthday_month FROM people p JOIN person_details pd ON pd.person=p.id WHERE pd.birthday_day IS NOT NULL AND pd.birthday_month IS NOT NULL').all<BirthdayPerson>(),
  ]);
  const plan = planReminders(files, marks.results, new Map(piliers.results.map((p) => [p.name, p.email])), appEnv().SUIVI_ALERT_EMAIL?.trim() || '', today, sunday.open ? sunday.day : null, sunday.comfrat, groups);
  plan.push(...planAbsences(groups, marks.results, new Map(piliers.results.map((p) => [p.name, p.email])), appEnv().SUIVI_ALERT_EMAIL?.trim() || '', today, lastCompletedSunday(now) >= ABSENCES_FROM));
  // Les anniversaires partent en premier.
  plan.unshift(...planBirthdays(birthdays.results, marks.results, appEnv().SUIVI_ALERT_EMAIL?.trim() || '', today, new Map(groups.map((g) => [g.id, g.pilier]))));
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
