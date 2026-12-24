'use client';
import {useState} from 'react';
import {ArrowLeft, Check, Copy, MessageSquare, Phone} from 'lucide-react';
import {dateLabel, parisDay} from './dates';
import {BAPTISM, BAPTISM_ICC, BAPTISM_WHEN, CAMPUS, CIVILITIES, FAMILY, answerLines, carriedAnswers, copyText, isStep, isStop, questionsFor, statusOnly, waLink, waNumber, type Answers, type Question, type StepInfo, type StepKey, type SuiviFile} from './suivi';

type Tab = 'Accueil' | StepKey | 'Spirituel';
export type Act = (body: Record<string, unknown>) => Promise<boolean>;
const short = (d: string) => dateLabel(d, {day: 'numeric', month: 'short'});
export const stepLabel = (s: StepInfo) => ({fait: 'Fait', non_renseigne: 'Non renseigné', a_venir: short(s.due), ouvert: 'Avant le ' + short(s.due), aujourdhui: 'Aujourd’hui', retard: `${s.late} jour${s.late > 1 ? 's' : ''} de retard`, arrete: 'Arrêté'})[s.state];

function Choices({q, answers, set, askWhen = false}: {q: Question; answers: Answers; set: (a: Answers) => void; askWhen?: boolean}) {
  const v = answers[q.id], on = (o: string) => (Array.isArray(v) ? v.includes(o) : v === o);
  const pick = (o: string) => {
    if (!q.multi) return set({...answers, [q.id]: o});
    const list = Array.isArray(v) ? v : [];
    // « Non » exclut les formations, et inversement.
    set({...answers, [q.id]: list.includes(o) ? list.filter((x) => x !== o) : o === 'Non' ? ['Non'] : [...list.filter((x) => x !== 'Non'), o]});
  };
  if (q.text) return <label className="suivi-text">{q.label}<small>{q.help}</small><textarea rows={4} maxLength={1000} value={String(v || '')} onChange={(e) => set({...answers, [q.id]: e.target.value})}/></label>;
  return (
    <fieldset className="suivi-question">
      <legend>{q.label}</legend>
      {(q.help || q.multi) && <small>{q.help || 'Plusieurs réponses possibles.'}</small>}
      {q.options.map((o) => <label key={o} className={on(o) ? 'on' : ''}><input type={q.multi ? 'checkbox' : 'radio'} name={q.id} checked={on(o)} onChange={() => pick(o)}/>{o}</label>)}
      {q.detail && on(q.detail.when) && <label className="suivi-text">{q.detail.label}<input maxLength={200} value={String(answers[q.detail.id] || '')} onChange={(e) => set({...answers, [q.detail!.id]: e.target.value})}/></label>}
      {q.id === 'bapteme' && v === 'Oui' && <>
        <label className="suivi-text">Date du baptême (si elle est connue)<input type="date" max={parisDay()} value={String(answers.bapteme_date || '')} onChange={(e) => set({...answers, bapteme_date: e.target.value})}/></label>
        {askWhen && !answers.bapteme_date && <><span className="suivi-sub">{BAPTISM_WHEN.label}</span>{BAPTISM_WHEN.options.map((o) => <label key={o} className={answers.bapteme_quand === o ? 'on' : ''}><input type="radio" name="bapteme_quand" checked={answers.bapteme_quand === o} onChange={() => set({...answers, bapteme_quand: o})}/>{o}</label>)}</>}
        <span className="suivi-sub">{BAPTISM_ICC.label}</span>
        {BAPTISM_ICC.options.map((o) => <label key={o} className={answers.bapteme_icc === o ? 'on' : ''}><input type="radio" name="bapteme_icc" checked={answers.bapteme_icc === o} onChange={() => set({...answers, bapteme_icc: o})}/>{o}</label>)}
      </>}
      {q.optional && !!v?.length && <button type="button" className="text-link" onClick={() => { const next = {...answers}; for (const k of Object.keys(next)) if (k === q.id || (q.id === 'bapteme' && k.startsWith('bapteme'))) delete next[k]; set(next); }}>Effacer cette réponse</button>}
    </fieldset>
  );
}

function StepForm({file, info, busy, act}: {file: SuiviFile; info: StepInfo; busy: boolean; act: Act}) {
  const [answers, setAnswers] = useState<Answers>(info.done?.answers || carriedAnswers(file, info.key));
  const [editing, setEditing] = useState(!info.done);
  const [copied, setCopied] = useState(false);
  const questions = questionsFor(file.journey, info.key), early = questions.filter((q) => q.optional && !q.text);
  const known = early.filter((q) => answers[q.id]).length;
  if (info.state === 'arrete') return <p className="suivi-note">Le parcours est arrêté : {file.journey.closed}. Cette étape n’est plus à remplir.</p>;
  if (info.state === 'a_venir') return <p className="suivi-note">Cette étape s’ouvrira 7 jours avant le {dateLabel(info.due)}.</p>;
  if (!file.validated) return <p className="suivi-note">Validez d’abord le pilier de cette personne pour remplir son suivi.</p>;
  if (!editing) return (
    <div className="suivi-done">
      <strong><Check size={17}/> Rempli par {info.done!.done_by} le {dateLabel(parisDay(new Date(info.done!.done_at)))}</strong>
      <dl>{answerLines(info.done!.answers).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
      <button type="button" className="secondary" onClick={async () => { try { await navigator.clipboard.writeText(copyText(file, info.key)); setCopied(true); } catch { window.prompt('Copie ce texte :', copyText(file, info.key)); } }}><Copy size={16}/> {copied ? 'Réponses copiées' : 'Copier pour le formulaire ICC'}</button>
      <label className="suivi-check"><input type="checkbox" checked={!!info.done!.reported} disabled={busy} onChange={(e) => void act({action: 'report', person: file.id, step: info.key, done: e.target.checked})}/>Reporté dans le formulaire ICC</label>
      <button type="button" className="text-link" onClick={() => setEditing(true)}>Corriger les réponses</button>
    </div>
  );
  return (
    <form className="suivi-form" onSubmit={(e) => {
      e.preventDefault();
      if (isStop(answers) && !window.confirm(`« ${answers.statut} » met fin au parcours de ${file.first}. Les rappels s’arrêteront.\n\nConfirmer ?`)) return;
      void act({action: 'step', person: file.id, step: info.key, answers}).then((ok) => { if (ok) setEditing(false); });
    }}>
      {info.state === 'non_renseigne' && <p className="suivi-note">Étape antérieure à la mise en place du suivi. Tu peux la remplir si tu as l’information, mais ce n’est pas obligatoire.</p>}
      {questions.filter((q) => !q.optional).map((q) => <Choices key={q.id} q={q.id === 'comfrat' ? {...q, help: `Présences enregistrées : ${file.comfrat.present} sur ${file.comfrat.total} Com’Frat depuis son arrivée.`} : q} answers={answers} set={setAnswers} askWhen/>)}
      {early.length > 0 && <details className="suivi-early"><summary>Questions du bilan, si tu as déjà la réponse<small>Facultatif. {known ? `${known} réponse${known > 1 ? 's' : ''} sur ${early.length}, reprise${known > 1 ? 's' : ''} jusqu’au bilan J90.` : 'Tes réponses seront reprises au bilan J90.'}</small></summary>{early.map((q) => <Choices key={q.id} q={q} answers={answers} set={setAnswers} askWhen/>)}</details>}
      {questions.filter((q) => q.optional && q.text).map((q) => <Choices key={q.id} q={q} answers={answers} set={setAnswers}/>)}
      {info.key === 'J90' && Object.keys(carriedAnswers(file, 'J90')).length > 0 && !info.done && <p className="suivi-hint">Les réponses déjà données aux étapes précédentes sont reprises. Vérifie qu’elles sont toujours exactes.</p>}
      {answers.statut && statusOnly(answers) && <p className="suivi-hint">Avec cette réponse, les autres questions sont facultatives.</p>}
      <button className="primary" disabled={busy}><Check size={17}/> {busy ? 'Enregistrement…' : `Enregistrer le suivi ${info.key}`}</button>
      {info.done && <button type="button" className="text-link" onClick={() => { setAnswers(info.done!.answers); setEditing(false); }}>Annuler la correction</button>}
    </form>
  );
}

/** Le bouton « Enregistrer » est en bas de page : la confirmation ou l'erreur est ramenée à l'écran. */
const show = (el: HTMLElement | null) => el?.scrollIntoView({block: 'center'});

function InfosForm({file, spiritual, busy, act, onBack}: {file: SuiviFile; spiritual: boolean; busy: boolean; act: Act; onBack: () => void}) {
  const [f, setF] = useState({received_by: file.received_by, civility: file.civility, maiden_name: file.maiden_name, address: file.address, country: file.country, born_again: file.born_again, bapteme: file.bapteme, bapteme_date: file.bapteme_date, bapteme_icc: file.bapteme_icc, courses: file.courses});
  const [who, setWho] = useState({first: file.first, last: file.last, phone: file.phone, status: file.status});
  const [saved, setSaved] = useState(false);
  const setId = (k: keyof typeof who) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setWho({...who, [k]: e.target.value}); };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({...f, [k]: e.target.value}); };
  if (saved) return (
    <div className="suivi-saved" role="status" ref={show}>
      <strong><Check size={19}/> C’est enregistré</strong>
      <p>Les informations de {`${file.first} ${file.last}`.trim()} sont à jour{file.phone && !spiritual ? `, avec le numéro ${file.phone}` : ''}.</p>
      <div><button type="button" className="primary" onClick={onBack}>Retour à la liste</button><button type="button" className="secondary" onClick={() => setSaved(false)}>Modifier encore</button></div>
    </div>
  );
  return (
    <form className="suivi-form" onSubmit={(e) => { e.preventDefault(); void act({action: 'infos', person: file.id, fields: f, ...(file.incomplete && !spiritual ? {identity: who} : {})}).then(setSaved); }}>
      {spiritual ? <>
        <label className="suivi-text">Si né·e de nouveau, date<input type="date" max={parisDay()} value={f.born_again} onChange={set('born_again')}/></label>
        <Choices q={BAPTISM} answers={{bapteme: f.bapteme, bapteme_date: f.bapteme_date, bapteme_icc: f.bapteme_icc}} set={(a) => { setF({...f, bapteme: String(a.bapteme || ''), bapteme_date: String(a.bapteme_date || ''), bapteme_icc: String(a.bapteme_icc || '')}); }}/>
        <label className="suivi-text">Cours et formations suivis à ICC<input maxLength={300} value={f.courses} onChange={set('courses')}/></label>
      </> : <>
        <dl className="suivi-facts"><div><dt>Date d’arrivée à ICC</dt><dd>{dateLabel(file.arrival)}</dd></div><div><dt>Campus</dt><dd>{CAMPUS}</dd></div><div><dt>Famille</dt><dd>{FAMILY}</dd></div></dl>
        {file.incomplete && <>
          <label className="suivi-text">Prénom<input required maxLength={100} value={who.first} onChange={setId('first')}/></label>
          <label className="suivi-text">Nom<input maxLength={100} value={who.last} onChange={setId('last')}/></label>
          <label className="suivi-text">Téléphone<input type="tel" maxLength={40} value={who.phone} onChange={setId('phone')}/></label>
          <label className="suivi-text">Statut<select value={who.status} onChange={setId('status')}><option>NA</option><option>NC</option></select></label>
          <p className="suivi-hint">Tu peux corriger ces informations à tout moment. Quand {file.first} viendra à la Com’Frat, propose-lui de s’inscrire : son suivi sera conservé.</p>
        </>}
        <label className="suivi-text">Disciple qui a reçu la personne<input maxLength={200} value={f.received_by} onChange={set('received_by')}/></label>
        <label className="suivi-text">Civilité<select value={f.civility} onChange={set('civility')}><option value="">Non renseignée</option>{CIVILITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="suivi-text">Nom de jeune fille (si besoin)<input maxLength={200} value={f.maiden_name} onChange={set('maiden_name')}/></label>
        <label className="suivi-text">Adresse (si besoin)<input maxLength={300} value={f.address} onChange={set('address')}/></label>
        <label className="suivi-text">Pays<input maxLength={100} value={f.country} onChange={set('country')}/></label>
      </>}
      <button className="primary" disabled={busy}><Check size={17}/> {busy ? 'Enregistrement…' : 'Enregistrer'}</button>
    </form>
  );
}

/** Fiche de suivi d'un NA ou NC : la même pour le pilier et pour les responsables. */
export default function SuiviFiche({file, busy, error, act, onBack}: {file: SuiviFile; busy: boolean; error: string; act: Act; onBack: () => void}) {
  const [tab, setTab] = useState<Tab>(file.journey.next?.key || 'Accueil');
  const info = isStep(tab) ? file.journey.steps.find((s) => s.key === tab)! : null;
  const tabs: [Tab, string, string][] = [['Accueil', file.received_by || file.civility ? 'Commencé' : 'À compléter', ''], ...file.journey.steps.map((s): [Tab, string, string] => [s.key, stepLabel(s), s.state]), ['Spirituel', 'À tout moment', '']];
  return (
    <article className="suivi-fiche">
      <button type="button" className="text-link suivi-back" onClick={onBack}><ArrowLeft size={16}/> Retour à la liste</button>
      <header><h1>{file.first} {file.last}</h1><p>{file.status}, arrivé·e à ICC le {dateLabel(file.arrival)}{file.pilier ? ` · Pilier : ${file.pilier}` : ''}</p>
        {file.phone && <div className="suivi-contact"><a className="secondary" href={'tel:' + file.phone}><Phone size={15}/> Appeler</a>{waNumber(file.phone) && <a className="secondary" href={waLink(file.phone, '')} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> WhatsApp</a>}</div>}
      </header>
      {file.journey.closed && <p className="suivi-note">{file.journey.closed === 'Parcours terminé' ? 'Le parcours de 90 jours est terminé.' : `Parcours arrêté : ${file.journey.closed}.`}</p>}
      <nav className="suivi-tabs" aria-label="Étapes du suivi">{tabs.map(([k, sub, state]) => <button key={k} type="button" aria-pressed={tab === k} className={state} onClick={() => setTab(k)}><strong>{k}</strong><small>{sub}</small></button>)}</nav>
      <div className="suivi-title"><h2>{info ? info.title : tab === 'Accueil' ? 'Accueil' : 'Parcours spirituel'}</h2><p>{info ? (info.done ? `Échéance : ${dateLabel(info.due)}.` : `À remplir pour le ${dateLabel(info.due)}.`) : 'À compléter quand tu as l’information. Aucun rappel n’est envoyé pour cette partie.'}</p></div>
      {error && <p key={error} className="form-error" role="alert" ref={show}>{error}</p>}
      {info ? <StepForm key={file.id + tab + (info.done?.done_at || '')} file={file} info={info} busy={busy} act={act}/> : <InfosForm key={file.id + tab} file={file} spiritual={tab === 'Spirituel'} busy={busy} act={act} onBack={onBack}/>}
    </article>
  );
}
