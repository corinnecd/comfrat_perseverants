import {dateLabel, parisDay, nextComfrat} from './dates';

/**
 * Suivi des NA et NC sur 90 jours (J7, J30, J60, J90) : questions, échéances et règles.
 * Fichier sans accès à la base : utilisé par le serveur, l'espace pilier et l'espace responsables.
 */
export const SUIVI_STATUSES = ['NA', 'NC', 'NA-NC'];
/** Personnes inscrites depuis cette date (ouverture de l'application). */
export const SUIVI_SINCE = '2026-11-01';
/** Mise en place du suivi : les étapes dont l'échéance est antérieure sont « non renseignées », sans rappel. */
export const SUIVI_START = '2026-12-23';
export const CAMPUS = 'Paris Église principale Cité Royale';
export const FAMILY = 'Les Persévérants';
/** Un rappel tous les 3 jours en cas de retard ; alerte à la responsable après 7 jours. */
export const REMIND_BEFORE = 2, REMIND_EVERY = 3, ALERT_AFTER = 7;
/** Une étape peut être remplie à partir de 7 jours avant son échéance. */
export const OPEN_BEFORE = 7;

export type StepKey = 'J7' | 'J30' | 'J60' | 'J90';
export const STEPS: {key: StepKey; days: number; title: string}[] = [
  {key: 'J7', days: 7, title: 'Suivi à 7 jours'},
  {key: 'J30', days: 30, title: 'Suivi à 1 mois'},
  {key: 'J60', days: 60, title: 'Suivi à 2 mois'},
  {key: 'J90', days: 90, title: 'Bilan final à 3 mois'},
];
export const isStep = (v: unknown): v is StepKey => STEPS.some((s) => s.key === v);

export type Answers = Record<string, string | string[]>;
export type Question = {id: string; label: string; short: string; options: string[]; multi?: boolean; text?: boolean; optional?: boolean; help?: string; detail?: {when: string; id: string; label: string}};

const YES_NO = ['Oui', 'Non'];
const AEF = 'Dirigé·e à AEF (Ados en Feu)';
const NO_REPLY = ['Ne répond pas', 'Ne répond pas ou plus', 'Ne répond plus', 'N’a jamais répondu'];
const STOP = ['De passage', 'Ne souhaite pas être recontacté·e', 'Ne souhaite plus être contacté·e', 'Transféré·e à une autre famille', AEF];
const statusQuestion = (when: string, options?: string[]): Question => ({
  id: 'statut', short: 'Statut', label: `Où en est l’accompagnement après ${when} ?`,
  options: options || ['Accompagnement en cours', 'A été connecté·e à EJP (Église des jeunes prodiges)', 'Ne répond pas ou plus', 'Ne souhaite plus être contacté·e', 'Transféré·e à une autre famille'],
  detail: {when: 'Transféré·e à une autre famille', id: 'famille_nom', label: 'Vers quelle famille ?'},
});
const NEED: Question = {
  id: 'besoin', short: 'Besoin identifié', label: 'As-tu identifié un besoin ?',
  options: ['Connexion à une église locale', 'Mise en contact avec le SEF (Secours évangélique de France)', 'Inscription baptême', 'Inscription formation', 'Rejoindre une FI/FIJ (famille d’impact)', 'Entretien pastoral', 'Aucun besoin détecté', 'Autre'],
  detail: {when: 'Autre', id: 'besoin_autre', label: 'Précise le besoin'},
};
const FAMILY_Q: Question = {id: 'famille', short: 'A intégré la famille', label: 'L’âme a-t-elle intégré la famille ?', options: YES_NO};
const PCNC: Question = {id: 'pcnc', short: 'Formations PCNC', label: 'Est-elle inscrite aux formations PCNC ?', multi: true, options: ['ACB (Au cœur de la Bible)', '001', '101', '201', 'Non', 'En cours', 'A déjà terminé le parcours PCNC']};
// Questions propres au bilan J90 (second fichier de la direction).
const FI: Question = {id: 'fi', short: 'A rejoint une FI', label: 'L’âme a-t-elle rejoint une FI (famille d’impact) ?', options: ['Oui', 'Non', 'Ne souhaite pas rejoindre une FI']};
const PCNC_DONE: Question = {id: 'pcnc_fait', short: 'A fait le PCNC', label: 'L’âme a-t-elle fait le PCNC ?', options: ['Oui', 'Non', 'Avait déjà fait et terminé le PCNC']};
const STAR: Question = {id: 'star', short: 'S.T.A.R au sein d’ICC', label: 'L’âme est-elle désormais S.T.A.R au sein d’ICC ?', options: ['Oui', 'Non', 'Ne souhaite pas servir pour le moment']};
const NOTE: Question = {id: 'observation', short: 'Observation', label: 'Observation ou commentaire', options: [], text: true, help: 'Facultatif. Note seulement ce qui est utile au suivi.'};
export const BAPTISM_WHEN: Question = {id: 'bapteme_quand', short: 'Moment du baptême', label: 'Quand a-t-elle été baptisée ?', options: ['Depuis son arrivée', 'Était déjà baptisé·e']};
export const BAPTISM: Question = {id: 'bapteme', short: 'Baptême par les eaux', label: 'Est-elle passée par les eaux du baptême ?', options: YES_NO};
export const BAPTISM_ICC: Question = {id: 'bapteme_icc', short: 'Baptême reçu à ICC', label: 'Ce baptême a-t-il été reçu à ICC ?', options: YES_NO};

const OWN: Record<StepKey, Question[]> = {
  J7: [{id: 'statut', short: 'Statut', label: 'Où en est l’accompagnement après 7 jours ?', options: ['Accompagnement débuté', 'Souhaite être connecté·e à EJP (Église des jeunes prodiges)', 'De passage', 'Ne répond pas', 'Ne souhaite pas être recontacté·e']}, NEED],
  J30: [statusQuestion('1 mois'), FAMILY_Q, PCNC],
  J60: [statusQuestion('2 mois'), PCNC, {id: 'comfrat', short: 'Participe aux Com’Frat', label: 'Participe-t-elle aux Com’Frat de la famille ?', options: YES_NO}],
  J90: [statusQuestion('3 mois', ['Accompagnement en cours, en contact régulier', 'A été connecté·e à EJP (Église des jeunes prodiges)', AEF, 'Ne répond plus', 'N’a jamais répondu', 'Ne souhaite plus être contacté·e', 'De passage', 'Transféré·e à une autre famille']), FAMILY_Q, {id: 'evenements', short: 'Participe aux événements', label: 'Participe-t-elle aux événements de la famille ?', options: YES_NO}, FI, PCNC, PCNC_DONE, BAPTISM, STAR, NOTE],
};

export function addDays(day: string, n: number) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diffDays = (a: string, b: string) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 86400000);
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;

export type StepState = 'fait' | 'non_renseigne' | 'a_venir' | 'ouvert' | 'aujourdhui' | 'retard' | 'arrete';
export type StepRow = {step: StepKey; answers: Answers; done_at: string; done_by: string; reported: string | null};
export type StepInfo = {key: StepKey; title: string; due: string; state: StepState; late: number; done?: StepRow};
export type Journey = {steps: StepInfo[]; closed: string | null; next: StepInfo | null};

/**
 * État des 4 étapes. Une étape déjà échue à la mise en place du suivi (ou à la création de la fiche) n'est jamais « en retard ».
 * Le parcours se termine quand le bilan J90 est rempli et qu'aucune étape ne reste en retard, ou dès qu'une réponse y met fin (de passage, transfert…).
 */
export function journey(arrival: string, created: string, rows: StepRow[], today = parisDay()): Journey {
  const from = created > SUIVI_START ? created : SUIVI_START;
  let closed: string | null = null;
  const steps = STEPS.map(({key, days, title}): StepInfo => {
    const due = addDays(arrival, days), done = rows.find((r) => r.step === key), late = diffDays(today, due);
    if (done) {
      const status = String(done.answers.statut || '');
      if (STOP.includes(status)) closed = status;
      return {key, title, due, state: 'fait', late: 0, done};
    }
    if (closed) return {key, title, due, state: 'arrete', late: 0};
    if (due < from) return {key, title, due, state: 'non_renseigne', late: 0};
    return {key, title, due, late: Math.max(0, late), state: late > 0 ? 'retard' : late === 0 ? 'aujourdhui' : late >= -OPEN_BEFORE ? 'ouvert' : 'a_venir'};
  });
  if (closed) {
    // Parcours arrêté : une étape antérieure oubliée n'est plus réclamée.
    for (const s of steps) if (s.state === 'retard' || s.state === 'aujourdhui' || s.state === 'ouvert') { s.state = 'arrete'; s.late = 0; }
  } else if (steps[3].state === 'fait' && !steps.some((s) => s.state === 'retard')) closed = 'Parcours terminé';
  if (!closed && steps[3].state === 'non_renseigne') closed = 'Arrivée il y a plus de 90 jours';
  return {steps, closed, next: closed ? null : steps.find((s) => ['retard', 'aujourdhui', 'ouvert', 'a_venir'].includes(s.state)) || null};
}

/**
 * Questions d'une étape. La première étape suivie récupère les questions des étapes non renseignées
 * (besoin de J7, intégration à la famille de J30), pour ne pas perdre ces informations.
 */
export function questionsFor(j: Journey, key: StepKey): Question[] {
  const own = [...OWN[key]];
  const index = j.steps.findIndex((s) => s.key === key);
  const earlier = j.steps.slice(0, index);
  if (index > 0 && j.steps[index].state !== 'non_renseigne' && earlier.every((s) => s.state === 'non_renseigne')) {
    const help = 'Question ajoutée, car les étapes précédentes n’ont pas été renseignées.';
    const extra: Question[] = [{...NEED, help}];
    if (key !== 'J90' && earlier.some((s) => s.key === 'J30')) extra.push({...FAMILY_Q, help});
    own.splice(1, 0, ...extra);
  }
  // Questions du bilan proposées dès J7, sans obligation : la réponse est ensuite reprise jusqu'à J90.
  if (key !== 'J90') own.push(...OWN.J90.filter((q) => q.id !== 'statut' && q !== PCNC && !own.some((o) => o.id === q.id)).map((q) => ({...q, optional: true})));
  return own;
}

/** Réponses de départ d'une étape : celles déjà données plus tôt aux questions du bilan (jamais le statut ni le commentaire). */
export function carriedAnswers(f: SuiviFile, key: StepKey): Answers {
  const out: Answers = {}, asked = questionsFor(f.journey, key);
  for (const s of f.journey.steps) {
    if (s.key === key) break;
    for (const q of asked) if (q.id !== 'statut' && !q.text && OWN.J90.some((o) => o.id === q.id) && s.done?.answers[q.id]) out[q.id] = s.done.answers[q.id];
    if (s.done?.answers.bapteme_quand) out.bapteme_quand = s.done.answers.bapteme_quand;
  }
  // Le baptême peut aussi avoir été renseigné ou corrigé dans « Spirituel ».
  if (f.bapteme) { out.bapteme = f.bapteme; if (f.bapteme_date) out.bapteme_date = f.bapteme_date; if (f.bapteme_icc) out.bapteme_icc = f.bapteme_icc; }
  return out;
}

export const isStop = (a: Answers) => STOP.includes(String(a.statut || ''));
/** Sans contact avec la personne, seule la première question est obligatoire. */
export const statusOnly = (a: Answers) => isStop(a) || NO_REPLY.includes(String(a.statut || ''));

/** Vérifie les réponses et ne garde que ce qui est attendu. Lève une erreur lisible sinon. */
export function cleanAnswers(questions: Question[], raw: unknown, arrival = ''): Answers {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Answers = {};
  for (const q of questions) {
    const v = input[q.id];
    if (q.text) {
      const text = typeof v === 'string' ? v.trim() : '';
      if (text.length > 1000) throw Error('Le commentaire est trop long (1 000 caractères au maximum).');
      if (text) out[q.id] = text;
      continue;
    }
    const list = (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]).filter((x): x is string => typeof x === 'string');
    if (list.some((x) => !q.options.includes(x)) || (!q.multi && list.length > 1)) throw Error('Une réponse n’est pas valide. Rechargez la page et réessayez.');
    if (!list.length) { if (q.optional || statusOnly(out) || (q.id !== 'statut' && !out.statut)) continue; throw Error(`Il manque une réponse : « ${q.label} »`); }
    if (q.multi && list.includes('Non') && list.length > 1) throw Error('« Non » ne peut pas être coché avec une autre formation.');
    out[q.id] = q.multi ? [...new Set(list)] : list[0];
    if (q.detail && list.includes(q.detail.when)) {
      const text = typeof input[q.detail.id] === 'string' ? (input[q.detail.id] as string).trim() : '';
      if (!text) throw Error(`Il manque une précision : « ${q.detail.label} »`);
      if (text.length > 200) throw Error('La précision est trop longue (200 caractères au maximum).');
      out[q.detail.id] = text;
    }
    if (q.id === 'bapteme' && list[0] === 'Oui') {
      const date = input.bapteme_date, icc = input.bapteme_icc;
      if (date) { if (!isDay(date) || date > parisDay()) throw Error('La date du baptême n’est pas valide.'); out.bapteme_date = date; }
      // Moment du baptême : déduit de la date si elle est connue, sinon demandé au bilan J90.
      {
        const when = out.bapteme_date && arrival ? BAPTISM_WHEN.options[out.bapteme_date >= arrival ? 0 : 1] : String(input.bapteme_quand || '');
        if (BAPTISM_WHEN.options.includes(when)) out.bapteme_quand = when; else if (!q.optional && !statusOnly(out)) throw Error('Indique la date du baptême, ou si la personne était déjà baptisée à son arrivée.');
      }
      if (icc) { if (!YES_NO.includes(String(icc))) throw Error('Une réponse n’est pas valide.'); out.bapteme_icc = String(icc); }
    }
  }
  if (!out.statut) throw Error('Indique où en est l’accompagnement.');
  return out;
}

const frDay = (d: string) => (isDay(d) ? d.split('-').reverse().join('/') : d);
/** Réponses en clair, question par question (affichage, export et copie vers le formulaire ICC). */
export function answerLines(a: Answers): [string, string][] {
  const lines: [string, string][] = [];
  const add = (q: Question) => {
    const v = a[q.id];
    if (!v || !v.length) return;
    const detail = q.detail && a[q.detail.id] ? ` (${a[q.detail.id]})` : '';
    lines.push([q.short, (Array.isArray(v) ? v.join(', ') : v) + detail]);
  };
  [statusQuestion(''), NEED, FAMILY_Q, OWN.J60[2], OWN.J90[2], FI, PCNC, PCNC_DONE, BAPTISM, BAPTISM_WHEN].forEach(add);
  if (a.bapteme_date) lines.push(['Date du baptême', frDay(String(a.bapteme_date))]);
  [BAPTISM_ICC, STAR, NOTE].forEach(add);
  return lines;
}

export type SuiviFile = {
  /** `incomplete` : ajoutée par un responsable, pas encore inscrite dans l'application. */
  id: string; first: string; last: string; status: string; phone: string; inviter: string; incomplete: boolean; arrival: string; created: string;
  pilier: string | null; validated: string | null; declared: string | null;
  received_by: string; civility: string; maiden_name: string; address: string; country: string;
  born_again: string; bapteme: string; bapteme_date: string; bapteme_icc: string; courses: string;
  journey: Journey; presence: 'present' | 'absent' | null; presenceMode: string | null; comfrat: {present: number; total: number};
  /** Réponse du pilier pour le dimanche concerné (voir inviteSunday), ou null. */
  invite: InviteAnswer | null;
};
export const PERSON_FIELDS = ['received_by', 'civility', 'maiden_name', 'address', 'country', 'born_again', 'bapteme', 'bapteme_date', 'bapteme_icc', 'courses'] as const;
export const CIVILITIES = ['Madame', 'Monsieur'];

export function cleanPersonFields(raw: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const k of PERSON_FIELDS) {
    const v = raw[k] ?? '';
    if (typeof v !== 'string' || v.length > 300) throw Error('Une information est trop longue.');
    out[k] = v.trim();
  }
  if (out.civility && !CIVILITIES.includes(out.civility)) throw Error('Civilité non valide.');
  for (const k of ['bapteme', 'bapteme_icc']) if (out[k] && !YES_NO.includes(out[k])) throw Error('Répondez oui ou non.');
  for (const k of ['born_again', 'bapteme_date']) if (out[k] && (!isDay(out[k]) || out[k] > parisDay())) throw Error('Une date n’est pas valide.');
  if (out.bapteme !== 'Oui') { out.bapteme_date = ''; out.bapteme_icc = ''; }
  return out;
}

/** Texte à recopier dans le formulaire ICC. */
export function copyText(f: SuiviFile, key: StepKey) {
  const s = f.journey.steps.find((x) => x.key === key), a = {...(s?.done?.answers || {})};
  // Dans le fichier de la direction, « de passage », « dirigé à AEF » ou « autre famille » est répété à chaque question.
  if (key === 'J90' && ['De passage', AEF, 'Transféré·e à une autre famille'].includes(String(a.statut))) for (const q of OWN.J90) if (!q.text && q !== PCNC && !a[q.id]) a[q.id] = a.statut;
  return [`${f.first} ${f.last} (${f.status}), arrivé·e à ICC le ${frDay(f.arrival)}`, `Famille : ${FAMILY}`, `${key} rempli par ${s?.done?.done_by || f.pilier || ''}`, ...answerLines(a).map(([l, v]) => `${l} : ${v}`)].join('\n');
}

/** Numéro au format attendu par WhatsApp (indicatif 33 par défaut), ou '' si inutilisable. */
export function waNumber(phone: string) {
  const s = phone.replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  const n = s.startsWith('+') ? s.slice(1) : s.startsWith('00') ? s.slice(2) : /^0\d{9}$/.test(s) ? '33' + s.slice(1) : '';
  return /^\d{8,15}$/.test(n) ? n : '';
}
export const waLink = (phone: string, text: string) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

/** « As-tu invité tes bien-aimés NA/NC et tes Disciples ? » : une réponse par personne, du vendredi au dimanche. */
export const INVITE_ANSWERS = [
  {key: 'viendra', label: 'Viendra'},
  {key: 'non', label: 'Ne viendra pas'},
  {key: 'sans_reponse', label: 'Contacté·e, sans réponse'},
  {key: 'a_contacter', label: 'Pas encore contacté·e'},
] as const;
export type InviteAnswer = (typeof INVITE_ANSWERS)[number]['key'];
export const isInviteAnswer = (v: unknown): v is InviteAnswer => INVITE_ANSWERS.some((a) => a.key === v);
/** Dimanche concerné : celui qui vient du vendredi au dimanche (question ouverte), sinon le dernier passé. Chaque dimanche, avec ou sans Com'Frat. */
export function inviteSunday(today = parisDay()) {
  const w = new Date(today + 'T12:00:00Z').getUTCDay();
  return w >= 5 ? {day: addDays(today, 7 - w), open: true} : {day: addDays(today, -w), open: w === 0};
}
/** Prochaine Com'Frat (aujourd'hui compris) : celui qu'un responsable peut annoncer « sans Com'Frat », dès le lundi. */
export const nextSunday = (today = parisDay()) => nextComfrat(today);
/** Personnes encore suivies, que leur pilier peut inviter. */
export const invitable = (files: SuiviFile[]) => files.filter((f) => f.validated && !f.journey.closed);
/** À quoi l'on invite : « à la Com’Frat du … » si elle a lieu ce dimanche-là, sinon « au culte du … ». */
export const inviteTo = (day: string, comfrat: boolean) => `${comfrat ? 'à la Com’Frat' : 'au culte'} du ${dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long'})}`;
export const inviteText = (first: string, pilier: string, day: string, comfrat = true) => `Bonjour ${first}, c’est ${pilier}, de la famille Les Persévérants. J’aimerais t’inviter ${comfrat ? `à notre Com’Frat du ${dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long'})}, après le culte` : inviteTo(day, false)}. Seras-tu des nôtres ?`;

/** Étapes à remplir maintenant (jour même ou en retard) d'une liste de fiches attribuées. */
export const pendingSteps = (files: SuiviFile[]) => files.flatMap((f) => (f.validated ? f.journey.steps.filter((s) => s.state === 'retard' || s.state === 'aujourdhui').map((s) => ({file: f, step: s})) : []));

export function relanceText(pilier: string, items: {file: SuiviFile; step: StepInfo}[], url: string) {
  const n = items.length;
  return `Bonjour ${pilier}, il te reste ${n} suivi${n > 1 ? 's' : ''} à compléter : ${items.map((i) => `${i.file.first} (${i.step.key})`).join(', ')}. Tu peux les remplir ici : ${url}. Merci pour ton engagement !`;
}
