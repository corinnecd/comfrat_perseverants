'use client';
import {invitedText} from './invited-by-field';
import {byFirstName} from './name-order';
import {Fragment, useCallback, useEffect, useState} from 'react';
import {ChevronDown, Check, FileDown, FileSpreadsheet, MessageSquare} from 'lucide-react';
import {dateLabel, parisDay} from './dates';
import {downloadTablePdf, pdfFileName} from './pdf-export';
import {downloadCsv} from './print-window';
import {PASTEURS, PILIERS, REFERENTS} from './referents';
import AddNewcomers from './suivi-ajout-view';
import type {AddResult, NewRow} from './suivi-ajout';
import {normText} from './people-import';
import {suiviTodo} from './suivi-todo';
import SuiviFiche, {SavedNotice, stepLabel} from './suivi-fiche';
import type {GroupMember} from './groupe-text';
import {inviteTo, pendingSteps, relanceText, waLink, type SuiviFile} from './suivi';

type Pilier = {name: string; phone: string; active: boolean; invited: boolean | null; relanced: string | null; requested: string | null};
type Data = {files: SuiviFile[]; groups: GroupMember[]; piliers: Pilier[]; meetingDay: string; today: string; cancelled: string[]; next: string; sunday: {day: string; open: boolean; comfrat: boolean}; reminders: boolean};
const ALL = 'tous';

function AssignRow({file, busy, onSave}: {file: SuiviFile; busy: boolean; onSave: (pilier: string, arrival: string) => void}) {
  const [pilier, setPilier] = useState(file.pilier || (file.declared && REFERENTS.includes(file.declared) ? file.declared : ''));
  const [arrival, setArrival] = useState(file.arrival);
  return (
    <form className="suivi-assign" onSubmit={(e) => { e.preventDefault(); onSave(pilier, arrival); }}>
      <div><strong>{file.first} {file.last}</strong><small>{file.status}, {file.declared ? `a indiqué « Suivi par ${file.declared} »` : 'pas encore suivi·e'}</small></div>
      <label>Arrivée à ICC<input type="date" required max={parisDay()} value={arrival} onChange={(e) => setArrival(e.target.value)}/></label>
      <label>Pilier<select required value={pilier} onChange={(e) => setPilier(e.target.value)}><option value="">Choisir…</option><optgroup label="Pasteurs">{PASTEURS.map((n) => <option key={n}>{n}</option>)}</optgroup><optgroup label="Piliers">{PILIERS.map((n) => <option key={n}>{n}</option>)}</optgroup></select></label>
      <button className="primary" disabled={busy}><Check size={15}/> Valider</button>
    </form>
  );
}

/** « Suivi NA / NC » : tableau de bord des responsables, par service (date d'arrivée à ICC). */
export default function SuiviView({onCount}: {onCount: (n: number) => void}) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [service, setService] = useState(''), [only, setOnly] = useState({status: '', arrival: '', pilier: ''}), [openId, setOpenId] = useState(''), [savedId, setSavedId] = useState(''), [openPanels, setOpenPanels] = useState<string[]>([]), [openGroups, setOpenGroups] = useState<string[]>([]), [link, setLink] = useState<{name: string; url: string} | null>(null), [invitee, setInvitee] = useState('');
  const receive = useCallback((b: Data) => { setData(b); onCount(suiviTodo(b)); }, [onCount]);
  useEffect(() => {
    let live = true;
    fetch('/api/suivi/gestion', {cache: 'no-store'}).then(async (r) => { const b = await r.json(); if (!r.ok) throw Error(b.error); if (live) receive(b); }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [receive]);
  async function post(body: Record<string, unknown>) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/suivi/gestion', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}), b = await r.json();
      if (!r.ok) throw Error(b.error);
      receive(b); return b as Data & {invite?: string};
    } catch (e) { setError((e as Error).message); return null; } finally { setBusy(false); }
  }
  // L'ajout affiche son résultat dans son propre formulaire, à côté du bouton.
  async function add(arrival: string, rows: NewRow[]): Promise<AddResult> {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/suivi/gestion', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'add', arrival, rows})}), b = await r.json();
      if (!r.ok) return {ok: false, error: b.error || 'Rien n’a été enregistré. Réessaie dans un instant.', already: b.already};
      receive(b); setService(arrival); return {ok: true};
    } catch { return {ok: false, error: 'La connexion a été interrompue. Recharge la page et regarde « Personnes suivies » avant de recommencer.'}; } finally { setBusy(false); }
  }
  const act = async (body: Record<string, unknown>) => !!(await post(body));
  if (!data) return <section className="card suivi-panel"><p className="empty">{error || 'Chargement du suivi…'}</p></section>;
  const file = data.files.find((f) => f.id === openId), savedOne = data.files.find((f) => f.id === savedId);
  if (file) return <section className="card suivi-panel"><SuiviFiche key={file.id} file={file} busy={busy} error={error} act={act} onBack={() => { setSavedId(''); setOpenId(''); setError(''); }} onSaved={() => { setSavedId(file.id); setOpenId(''); setError(''); }}/>
    <details className="suivi-change"><summary>Changer le pilier ou la date d’arrivée</summary><AssignRow key={file.id + file.pilier + file.arrival} file={file} busy={busy} onSave={(pilier, arrival) => { if (!file.validated || window.confirm(`Enregistrer ce changement pour ${file.first} ?\n\nLes échéances seront recalculées et l’ancien pilier ne verra plus la fiche.`)) void post({action: 'assign', person: file.id, pilier, arrival}); }}/>{file.incomplete && <button type="button" className="text-link suivi-remove" disabled={busy} onClick={() => { if (window.confirm(`Retirer ${file.first} du suivi ?\n\nSa fiche et ses réponses seront supprimées définitivement.`)) void post({action: 'remove', person: file.id}).then((b) => { if (b) setOpenId(''); }); }}>Retirer cette personne, ajoutée par erreur</button>}</details></section>;

  const valid = data.files.filter((f) => f.validated), waiting = data.files.filter((f) => !f.validated);
  const services = [...new Set(valid.map((f) => f.arrival))].sort().reverse();
  const current = service && (service === ALL || services.includes(service)) ? service : services[0] || ALL;
  // Rangées par service (date d'arrivée), puis par pilier, puis par ordre alphabétique : tableau et export Excel.
  const byName = (a: string, b: string) => a.localeCompare(b, 'fr', {sensitivity: 'base'});
  const sorted = [...valid].sort((a, b) => a.arrival.localeCompare(b.arrival) || byName(a.pilier!, b.pilier!) || byFirstName(a, b));
  const files = sorted.filter((f) => current === ALL || f.arrival === current);
  // Tableau « Personnes suivies » : tous les services par défaut, avec ses propres filtres.
  const listed = sorted.filter((f) => (!only.status || f.status === only.status) && (!only.arrival || f.arrival === only.arrival) && (!only.pilier || f.pilier === only.pilier));
  const listedPiliers = [...new Set(valid.map((f) => f.pilier!))].sort(byName), filtered = !!(only.status || only.arrival || only.pilier);
  const steps = files.flatMap((f) => f.journey.steps.map((s) => ({f, s})));
  // Étapes attendues : remplies, ou échues (jour même et retard). Une étape « non renseignée » ne compte pas.
  const done = steps.filter((x) => x.s.state === 'fait'), dueNow = steps.filter((x) => x.s.state === 'aujourdhui'), late = steps.filter((x) => x.s.state === 'retard'), expected = done.length + dueNow.length + late.length;
  const running = files.filter((f) => !f.journey.closed), title = current === ALL ? 'tous les services' : `service du ${dateLabel(current)}`;
  const count = (list: SuiviFile[], fn: (f: SuiviFile) => boolean) => list.filter(fn).length, status = (st: string) => count(files, (f) => f.status === st);
  // Résultats : pour chaque personne, la réponse la plus récente à chaque question.
  const latest = (f: SuiviFile, id: string) => f.journey.steps.map((s) => s.done?.answers[id]).filter(Boolean).at(-1);
  const answered = files.filter((f) => f.journey.steps.some((s) => s.done));
  const tally = (id: string, label: string, match: (v: string | string[]) => boolean): [string, number] => [label, answered.filter((f) => { const v = latest(f, id); return !!v && match(v); }).length];
  const is = (...o: string[]) => (v: string | string[]) => o.some((x) => (Array.isArray(v) ? v.includes(x) : v.startsWith(x)));
  const results: [string, number][] = [
    tally('statut', 'Accompagnement débuté ou en cours', is('Accompagnement')), tally('statut', 'Orienté·e vers EJP ou AEF', is('Souhaite être connecté', 'A été connecté', 'Dirigé')), tally('statut', 'Ne répond pas', is('Ne répond', 'N’a jamais')), tally('statut', 'De passage, transfert ou arrêt', is('De passage', 'Ne souhaite', 'Transféré')),
    tally('famille', 'A intégré la famille', is('Oui')), tally('pcnc', 'Inscrit·e aux formations PCNC', (v) => !v.includes('Non')), tally('pcnc_fait', 'A fait le PCNC', is('Oui', 'Avait déjà')), tally('fi', 'A rejoint une FI', is('Oui')), tally('star', 'S.T.A.R au sein d’ICC', is('Oui')), tally('comfrat', 'Participe aux Com’Frat', is('Oui')), tally('evenements', 'Participe aux événements', is('Oui')),
    ['Passé·e par les eaux du baptême', count(answered, (f) => f.bapteme === 'Oui')],
  ];
  const needs = [...new Set(answered.map((f) => latest(f, 'besoin')).filter((v): v is string => typeof v === 'string'))].map((n): [string, number] => [n, answered.filter((f) => latest(f, 'besoin') === n).length]).sort((a, b) => b[1] - a[1]);
  const perPilier = [...new Set(files.map((f) => f.pilier!))].sort((a, b) => a.localeCompare(b, 'fr')).map((name) => {
    const mine = steps.filter((x) => x.f.pilier === name), n = (st: string) => mine.filter((x) => x.s.state === st).length;
    return {name, people: count(files, (f) => f.pilier === name), done: n('fait'), today: n('aujourdhui'), late: n('retard')};
  });
  const contact = new Map(data.piliers.map((p) => [p.name, p]));
  const lateNames = [...new Set(late.map((x) => x.f.pilier!))].sort((a, b) => a.localeCompare(b, 'fr'));
  const added = valid.filter((f) => f.incomplete);
  // Personne inscrite dont le prénom correspond à quelqu'un déjà ajouté au suivi : on propose de réunir les fiches.
  const twins = (f: SuiviFile) => added.filter((a) => normText(a.first) === normText(f.first));
  const url = location.origin + '/suivi', inviteText = (n: string, u: string) => `Bonjour ${n}, voici ton invitation pour créer ton accès au suivi des NA et NC : ${u}\n\nTu ne l’utilises qu’une fois, pour choisir ton code. Ensuite, tu iras toujours sur ${url}\n\nCette invitation est personnelle, ne la transfère pas.`;
  const invite = async (name: string) => { const b = await post({action: 'invite', name}); if (b?.invite) setLink({name, url: `${url}#invite=${b.invite}`}); };
  const requests = data.piliers.filter((p) => p.requested);
  const row = (f: SuiviFile) => [`${f.first} ${f.last}`.trim() + (f.incomplete ? ' (à inscrire)' : ''), f.status, dateLabel(f.arrival), f.pilier || '', ...f.journey.steps.map(stepLabel), f.presence === 'present' ? 'Présent·e' : f.presence === 'absent' ? 'Absent·e' : 'Non renseigné'];
  const people = files.map(row);
  // Invitations du dimanche : prévues, puis comparées aux présences une fois la Com'Frat passée.
  const guests = data.groups, said = (...k: string[]) => guests.filter((f) => f.invite && k.includes(f.invite)).length, nextOff = data.cancelled.includes(data.next);
  const came = data.meetingDay === data.sunday.day && data.sunday.day <= data.today ? guests.filter((f) => f.came).length : null;
  const waitingFor = [...new Set(guests.filter((f) => !f.invite).map((f) => f.pilier!))].sort((a, b) => a.localeCompare(b, 'fr')), hasAccess = (n: string) => data.piliers.some((x) => x.name === n && x.active);
  const silent = waitingFor.filter(hasAccess), locked = waitingFor.filter((n) => !hasAccess(n));
  const nextLabel = dateLabel(data.next, {weekday: 'long', day: 'numeric', month: 'long'});
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  // Téléphone : les panneaux secondaires sont repliés, un appui sur leur titre les ouvre. Sur ordinateur, ils restent ouverts.
  const panel = (id: string) => 'card suivi-panel can-fold' + (openPanels.includes(id) ? ' open' : '');
  const head = (id: string, label: string, n?: number) => <h3><button type="button" className="panel-toggle" aria-expanded={openPanels.includes(id)} onClick={() => setOpenPanels(openPanels.includes(id) ? openPanels.filter((x) => x !== id) : [...openPanels, id])}>{label}{!!n && <span className="neutral-count">{n}</span>}<ChevronDown size={18}/></button></h3>;
  const HEAD = ['Personne', 'Statut', 'Arrivée', 'Pilier', 'J7', 'J30', 'J60', 'J90', 'Com’Frat du ' + dateLabel(data.meetingDay, {day: 'numeric', month: 'short'})];
  const summary: [string, string][] = [['Personnes suivies', `${files.length} (${status('NA')} NA, ${status('NC')} NC)`], ['Suivis remplis', `${done.length} sur ${expected}`], ['À faire aujourd’hui', String(dueNow.length)], ['En retard', String(late.length)], ...results.map(([l, n]): [string, string] => [l, String(n)]), ...needs.map(([l, n]): [string, string] => ['Besoin : ' + l, String(n)])];
  const base = 'suivi-na-nc-' + (current === ALL ? data.today : current);
  return (
    <div className="suivi-board">
      <div className="suivi-board-head"><div><h2>Suivi des NA et NC ({title})</h2><p>Situation au {dateLabel(data.today)}. {files.length} personne{files.length > 1 ? 's' : ''} suivie{files.length > 1 ? 's' : ''} : {status('NA')} NA et {status('NC')} NC.</p></div>
        <div className="suivi-board-actions"><label>Service<select value={current} onChange={(e) => { setService(e.target.value); setOnly({...only, arrival: e.target.value === ALL ? '' : e.target.value}); }}>{services.map((s) => <option key={s} value={s}>{dateLabel(s)}</option>)}<option value={ALL}>Tous les services</option></select></label>
          <button type="button" className="secondary" disabled={!files.length} onClick={() => void downloadTablePdf({title: 'Suivi des NA et NC', subtitle: title.replace(/^./, (c) => c.toUpperCase()), head: ['Indicateur', 'Valeur'], body: summary, filename: pdfFileName(base)}).catch(() => setError('Export PDF impossible. Réessayez.'))}><FileDown size={15}/> Exporter en PDF</button>
          <button type="button" className="secondary" disabled={!files.length} onClick={() => downloadCsv(base + '.csv', [HEAD, ...people, [], ...summary])}><FileSpreadsheet size={15}/> Exporter en Excel</button></div></div>
      {savedOne && <SavedNotice name={`${savedOne.first} ${savedOne.last}`.trim()} onClose={() => setSavedId('')}/>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data.reminders && <p className="suivi-note">Les rappels par e-mail ne sont pas encore activés : l’adresse Gmail dédiée reste à configurer dans Vercel.</p>}
      {requests.length > 0 && <p className="suivi-note">{requests.length > 1 ? 'Invitations demandées par' : 'Invitation demandée par'} <strong>{requests.map((p) => p.name).join(', ')}</strong>. <a href="#acces-piliers" onClick={() => setOpenPanels((o) => [...o, 'acces'])}>Répondre</a></p>}
      <div className="suivi-stats">{([['Suivis remplis', `${done.length} sur ${expected}`, expected ? `${Math.round((done.length / expected) * 100)} % des étapes attendues` : 'Aucune étape attendue à ce jour', ''], ['À faire aujourd’hui', dueNow.length, 'Échéance du jour', 'amber'], ['En retard', late.length, late.length ? 'Rappels en cours' : 'Aucun retard', late.length ? 'red' : ''], ['Présence à la Com’Frat', `${count(running, (f) => f.presence === 'present')} sur ${running.length}`, `Présents. Absents : ${count(running, (f) => f.presence === 'absent')}. Non renseignés : ${count(running, (f) => !f.presence)}. Rencontre du ${dateLabel(data.meetingDay, {day: 'numeric', month: 'long'})}`, '']] as [string, string | number, string, string][]).map(([l, v, c, k]) => <article key={l} className="stat-card"><span>{l}</span><strong className={k}>{v}</strong><small>{c}</small></article>)}</div>
      <AddNewcomers files={data.files} busy={busy} onSave={add}/>
      <div className="suivi-grid">
        {waiting.length > 0 && <section className="card suivi-panel wide"><h3>Attributions à valider <span className="neutral-count">{waiting.length}</span></h3><p className="suivi-hint">Le pilier ne voit la fiche qu’après votre validation. Vérifiez aussi la date d’arrivée : c’est elle qui fixe les échéances. Ces personnes ne sont pas encore comptées.</p>{waiting.map((f) => <div key={f.id}><AssignRow file={f} busy={busy} onSave={(pilier, arrival) => void post({action: 'assign', person: f.id, pilier, arrival})}/>{twins(f).map((a) => <p key={a.id} className="suivi-twin">Est-ce {`${a.first} ${a.last}`.trim()}, déjà suivi·e par {a.pilier} ? <button type="button" className="text-link" disabled={busy} onClick={() => { if (window.confirm(`Réunir les deux fiches ?\n\n${f.first} ${f.last} (inscrit·e) reprendra le suivi, le pilier et la date d’arrivée de ${`${a.first} ${a.last}`.trim()}. Cette action est définitive.`)) void post({action: 'merge', person: f.id, from: a.id}); }}>Oui, réunir les fiches</button></p>)}</div>)}</section>}
        {guests.length > 0 && <section className="card suivi-panel wide"><h3>Invitations {inviteTo(data.sunday.day, data.sunday.comfrat)}</h3>
          {!data.sunday.comfrat && <p className="suivi-note">Pas de Com’Frat ce dimanche-là : les piliers invitent leur groupe au culte.</p>}
            <dl className="suivi-invite-stats"><div><dt>Invités</dt><dd>{said('viendra', 'non', 'sans_reponse')} sur {guests.length}</dd></div><div><dt>Attendus</dt><dd>{said('viendra')}</dd></div><div><dt>Ne viendront pas</dt><dd>{said('non')}</dd></div><div><dt>Sans réponse de leur part</dt><dd>{said('sans_reponse')}</dd></div>{data.sunday.comfrat && <div><dt>Présents</dt><dd>{came ?? 'À venir'}</dd></div>}</dl>
            <p className="suivi-hint">{silent.length ? <>{data.sunday.open ? 'N’ont pas encore tout renseigné' : 'N’avaient pas tout renseigné'} : <strong>{silent.join(', ')}</strong>.</> : locked.length ? '' : 'Tous les piliers ont répondu.'} {data.sunday.open ? '' : 'La question s’ouvre chaque vendredi.'}</p>
            {locked.length > 0 && <p className="suivi-hint">Sans accès, donc pas encore questionnés : <strong>{locked.join(', ')}</strong>. Envoyez-leur une invitation dans « Accès des piliers ».</p>}
          <button type="button" className={'suivi-off' + (nextOff ? ' restore' : '')} disabled={busy} onClick={() => { if (nextOff || window.confirm(`Annoncer qu’il n’y a pas de Com’Frat le ${nextLabel} ?\n\nLes piliers inviteront leur groupe au culte à la place. Les réponses déjà données sont conservées.`)) void post({action: 'noMeeting', day: data.next, off: !nextOff}); }}>{nextOff ? 'Rétablir la Com’Frat du' : 'Pas de Com’Frat le'} {nextLabel}</button>
        </section>}
        <section className={panel('avancement')}>{head('avancement', 'Avancement par pilier', perPilier.length)}<div className="suivi-scroll"><table><thead><tr><th>Pilier</th><th>Personnes</th><th>Remplis</th><th>Ce jour</th><th>En retard</th></tr></thead><tbody>{perPilier.map((p) => <tr key={p.name}><th scope="row">{p.name}</th><td>{p.people}</td><td>{p.done}</td><td>{p.today}</td><td className={p.late ? 'red' : ''}>{p.late}</td></tr>)}</tbody></table></div>{!perPilier.length && <p className="empty">Aucune personne attribuée pour le moment.</p>}</section>
        <section className={panel('relance')}>{head('relance', 'Piliers à relancer', lateNames.length)}{lateNames.length ? <p className="suivi-hint">WhatsApp s’ouvre avec le message déjà écrit : il reste à l’envoyer.</p> : <p className="empty">Aucun pilier en retard.</p>}
          {lateNames.map((name) => { const items = pendingSteps(valid.filter((f) => f.pilier === name)), text = relanceText(name, items, url), p = contact.get(name); return <div key={name} className="suivi-relance"><div><span><strong>{name}</strong><small>{late.filter((x) => x.f.pilier === name).length} suivi(s) en retard{p?.relanced ? ` · relancé·e le ${dateLabel(parisDay(new Date(p.relanced)))}` : ''}</small></span>{p?.active ? <a className="primary whatsapp" href={waLink(p.phone, text)} target="_blank" rel="noopener noreferrer" onClick={() => void post({action: 'relanced', name})}><MessageSquare size={15}/> Relancer par WhatsApp</a> : <button type="button" className="secondary" disabled={busy} onClick={() => void invite(name)}>Pas encore inscrit·e : inviter</button>}</div><p>{text}</p></div>; })}</section>
        <section className={panel('resultats')}>{head('resultats', 'Résultats')}<p className="suivi-hint">Dernière réponse connue pour les {answered.length} personne{answered.length > 1 ? 's' : ''} dont au moins un suivi est rempli.</p>{results.map(([l, n]) => <div key={l} className="suivi-bar"><span>{l}</span><i aria-hidden="true"><i style={{width: `${answered.length ? (n / answered.length) * 100 : 0}%`}}/></i><strong>{n}</strong></div>)}{needs.length > 0 && <><h4>Besoins identifiés</h4>{needs.map(([l, n]) => <div key={l} className="suivi-bar need"><span>{l}</span><i aria-hidden="true"><i style={{width: `${(n / answered.length) * 100}%`}}/></i><strong>{n}</strong></div>)}</>}</section>
        <section id="acces-piliers" className={panel('acces')}>{head('acces', 'Accès des piliers', requests.length)}<p className="suivi-hint">Une invitation suffit par pilier : il choisit son code, puis revient toujours sur la même adresse. N’en renvoyez une que s’il a oublié son code.</p>
          {requests.map((p) => <div key={p.name} className="suivi-ask"><span><strong>{p.name}</strong><small>{p.active ? 'Code oublié' : 'Première connexion'}, demande du {dateLabel(parisDay(new Date(p.requested!)))}</small></span><button type="button" className="primary" disabled={busy} onClick={() => { setInvitee(p.name); void invite(p.name); }}>Créer son invitation</button></div>)}
          <form className="suivi-invite" onSubmit={(e) => { e.preventDefault(); void invite(invitee); }}><label>Pilier<select required value={invitee} onChange={(e) => { setInvitee(e.target.value); setLink(null); }}><option value="">Choisir…</option>{REFERENTS.map((n) => <option key={n} value={n}>{n}{contact.get(n)?.active ? ' (inscrit·e)' : contact.get(n)?.invited ? ' (invité·e)' : ''}</option>)}</select></label><button className="primary" disabled={busy || !invitee}>Créer son invitation</button></form>
          {link && <div className="suivi-link" role="status"><strong>Invitation de {link.name}</strong><p>Elle sert une seule fois, dans les 30 jours, pour créer son accès. Ensuite, le pilier utilise toujours {url.replace(/^https?:\/\//, '')}.</p><div><a className="primary whatsapp" href={waLink(contact.get(link.name)?.phone || '', inviteText(link.name, link.url))} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> Envoyer par WhatsApp</a><button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(link.url).catch(() => window.prompt('Copiez ce lien :', link.url))}>Copier l’invitation</button></div></div>}
          <ul className="suivi-access-list">{data.piliers.filter((p) => p.active).map((p) => <li key={p.name}><span>{p.name}</span><button type="button" className="text-link" disabled={busy} onClick={() => { if (window.confirm(`Retirer l’accès de ${p.name} ?\n\nSon code et ses appareils seront désactivés. Ses suivis sont conservés.`)) void post({action: 'revoke', name: p.name}); }}>Retirer l’accès</button></li>)}</ul></section>
        <section className="card suivi-panel wide people-list"><div className="suivi-list-head"><h3>Personnes suivies <span className="neutral-count">{listed.length}</span></h3>
          <div className="suivi-filters" role="group" aria-label="Filtrer les personnes suivies">
            <label>Statut<select value={only.status} onChange={(e) => setOnly({...only, status: e.target.value})}><option value="">Tous</option><option>NA</option><option>NC</option></select></label>
            <label>Date d’arrivée<select value={only.arrival} onChange={(e) => setOnly({...only, arrival: e.target.value})}><option value="">Toutes les dates</option>{services.map((x) => <option key={x} value={x}>{dateLabel(x)}</option>)}</select></label>
            <label>Pilier<select value={only.pilier} onChange={(e) => setOnly({...only, pilier: e.target.value})}><option value="">Tous</option>{listedPiliers.map((n) => <option key={n} value={n}>{n} ({count(valid, (f) => f.pilier === n)})</option>)}</select></label>
            {filtered && <button type="button" className="text-link" onClick={() => setOnly({status: '', arrival: '', pilier: ''})}>Effacer les filtres</button>}
          </div></div><div className="suivi-scroll"><table><thead><tr>{HEAD.filter((_, j) => j !== 2 && j !== 3).map((h) => <th key={h}>{h}</th>)}</tr></thead>{[...new Set(listed.map((f) => f.arrival))].map((day) => { const group = listed.filter((f) => f.arrival === day), names = [...new Set(group.map((f) => f.pilier!))]; return <Fragment key={day}>
          <tbody><tr className="suivi-group-day"><th scope="rowgroup" colSpan={7}><span>Service du {dateLabel(day)}<small>{plural(group.length, 'personne suivie', 'personnes suivies')} par {plural(names.length, 'pilier', 'piliers')}</small></span></th></tr></tbody>
          {names.map((name) => { const mine = group.filter((f) => f.pilier === name); const key = day + name, open = openGroups.includes(key) || !!only.pilier || listed.length <= 6; return <tbody key={name} className={open ? '' : 'closed'}>
            <tr className="suivi-group-pilier"><th scope="rowgroup" colSpan={7}><button type="button" className="panel-toggle" aria-expanded={open} onClick={() => setOpenGroups(openGroups.includes(key) ? openGroups.filter((x) => x !== key) : [...openGroups, key])}><span>{name}<small>{plural(mine.length, 'personne', 'personnes')}</small></span><ChevronDown size={18}/></button></th></tr>
            {mine.map((f) => <tr key={f.id}>{row(f).map((c, j) => j === 0 ? <th key={j} scope="row"><button type="button" className="text-link" onClick={() => { setError(''); setOpenId(f.id); window.scrollTo(0, 0); }}>{c}</button><small className="invited-line">{invitedText(f.inviter)}</small></th> : j === 2 || j === 3 ? null : <td key={j} data-label={HEAD[j]} className={j > 3 && j < 8 ? 'st-' + f.journey.steps[j - 4].state : ''}>{c}</td>)}</tr>)}
          </tbody>; })}
        </Fragment>; })}</table></div>{!listed.length && <p className="empty">{valid.length ? 'Aucune personne ne correspond à ces filtres.' : 'Validez une attribution pour commencer le suivi.'}</p>}</section>
      </div>
    </div>
  );
}
