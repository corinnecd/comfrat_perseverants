'use client';
import {useState} from 'react';
import {CheckCircle2, ClipboardPaste, Plus, Trash2, UserPlus} from 'lucide-react';
import {dateLabel, parisDay} from './dates';
import {normText} from './people-import';
import {PASTEURS, PILIERS} from './referents';
import {emptyRow, parseList, type AddResult, type NewRow} from './suivi-ajout';
import type {SuiviFile} from './suivi';

/** Amène la confirmation à l'écran une seule fois, à son apparition. */
const showOnce = (el: HTMLElement | null) => { el?.scrollIntoView({block: 'center'}); };

/** « Ajouter des NA / NC » : liste reçue à un service, sans attendre leur inscription dans l'application. */
export default function AddNewcomers({files, busy, onSave}: {files: SuiviFile[]; busy: boolean; onSave: (arrival: string, rows: NewRow[]) => Promise<AddResult>}) {
  const [open, setOpen] = useState(false), [arrival, setArrival] = useState(''), [rows, setRows] = useState<NewRow[]>([emptyRow()]), [paste, setPaste] = useState(''), [pasting, setPasting] = useState(true), [done, setDone] = useState<{arrival: string; rows: NewRow[]} | null>(null);
  const [error, setError] = useState(''), [already, setAlready] = useState<Map<NewRow, 'suivi' | 'app'>>(new Map()), [checked, setChecked] = useState(false);
  const names = (n: number) => `${n} personne${n > 1 ? 's' : ''}`;
  if (done) return (
    <section className="card suivi-panel suivi-added" role="status" ref={showOnce}>
      <h3><CheckCircle2 size={22}/> {done.rows.length > 1 ? `Les ${done.rows.length} personnes ont bien été ajoutées` : 'La personne a bien été ajoutée'}</h3>
      <p>Service du {dateLabel(done.arrival)}. Elles sont enregistrées et visibles par leur pilier.</p>
      <ul>{done.rows.map((r, i) => <li key={i}><strong>{`${r.first} ${r.last}`.trim()}</strong> <span>{r.status}, suivi par {r.pilier}</span></li>)}</ul>
      <div className="button-row"><button type="button" className="primary" onClick={() => { setDone(null); setOpen(false); }}>Terminé</button><button type="button" className="secondary" onClick={() => { setDone(null); setOpen(true); }}><Plus size={16}/> Ajouter d’autres personnes</button></div>
    </section>
  );
  if (!open) return <div className="suivi-add-open"><button type="button" className="primary" onClick={() => setOpen(true)}><UserPlus size={16}/> Ajouter des NA / NC</button></div>;
  const set = (i: number, patch: Partial<NewRow>) => { setError(''); setRows(rows.map((r, k) => (k === i ? {...r, ...patch} : r))); };
  const filled = rows.filter((r) => r.first.trim() || r.last.trim() || r.pilier || r.status || r.phone.trim());
  // Même prénom déjà dans le suivi : simple avertissement, car deux personnes peuvent le partager.
  const alike = (r: NewRow) => (r.first.trim() ? files.filter((f) => normText(f.first) === normText(r.first)).map((f) => `${f.first} ${f.last}`.trim()) : []);
  return (
    <section className="card suivi-panel">
      <h3>Ajouter des NA / NC</h3>
      <p className="suivi-hint">Pour les personnes reçues à un service et pas encore inscrites dans l’application. Un prénom, le statut et le pilier suffisent : le reste pourra être complété ensuite. Elles ne comptent dans les chiffres de la Com’Frat qu’une fois inscrites.</p>
      {pasting ? <div className="suivi-paste"><label className="suivi-text">Colle ta liste ici<small>Une personne par ligne : prénom et nom, puis pilier, puis NA ou NC, séparés par une tabulation ou « ; ». Exemple : Paul Martin ; Hélène ; NC</small><textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)}/></label>
        <div className="button-row"><button type="button" className="primary" disabled={!paste.trim()} onClick={() => { const list = parseList(paste); if (!list.length) return setError('Aucun nom reconnu dans la liste collée. Vérifie qu’il y a une personne par ligne.'); setError(''); setRows([...filled, ...list]); setPaste(''); setPasting(false); }}>Remplir le tableau</button><button type="button" className="secondary" onClick={() => setPasting(false)}>Saisir à la main</button></div></div>
        : <button type="button" className="secondary suivi-paste-open" onClick={() => setPasting(true)}><ClipboardPaste size={16}/> {filled.length ? 'Coller une autre liste' : 'Coller une liste'}</button>}
      <form className="suivi-add" noValidate onSubmit={(e) => {
        e.preventDefault();
        setChecked(true); setAlready(new Map());
        if (!arrival) return setError('Rien n’a été enregistré : indique la date du service, en haut du formulaire.');
        const incomplete = filled.filter((r) => !r.first.trim() || !r.status || !r.pilier);
        if (incomplete.length) return setError(`Rien n’a été enregistré : il manque une information pour ${names(incomplete.length)}. Les cases à remplir sont entourées en rouge.`);
        setError('');
        void onSave(arrival, filled).then((res) => {
          if (res.ok) { setDone({arrival, rows: filled}); setRows([emptyRow()]); setChecked(false); setPasting(true); return; }
          setError(res.error);
          setAlready(new Map((res.already || []).map((x) => [filled[x.index], x.where])));
        });
      }}>
        <label className="suivi-text suivi-add-date">Date du service (arrivée à ICC)<input type="date" aria-invalid={checked && !arrival} max={parisDay()} value={arrival} onChange={(e) => { setError(''); setArrival(e.target.value); }}/></label>
        {(!pasting || filled.length > 0) && rows.map((r, i) => {
          const need = checked && (filled.includes(r) || rows.length === 1), dup = already.get(r), same = dup ? [] : alike(r);
          return <fieldset key={i} className={'suivi-add-row' + (dup ? ' dup' : '')}><legend className="sr-only">Personne {i + 1}</legend>
            <label>Prénom<input aria-invalid={need && !r.first.trim()} maxLength={100} value={r.first} onChange={(e) => set(i, {first: e.target.value})}/></label>
            <label>Nom (si connu)<input maxLength={100} value={r.last} onChange={(e) => set(i, {last: e.target.value})}/></label>
            <label>Statut<select aria-invalid={need && !r.status} value={r.status} onChange={(e) => set(i, {status: e.target.value as NewRow['status']})}><option value="">NA ou NC ?</option><option>NA</option><option>NC</option></select></label>
            <label>Pilier<select aria-invalid={need && !r.pilier} value={r.pilier} onChange={(e) => set(i, {pilier: e.target.value, hint: undefined})}><option value="">{r.hint ? `« ${r.hint} » : à choisir` : 'Choisir…'}</option><optgroup label="Pasteurs">{PASTEURS.map((n) => <option key={n}>{n}</option>)}</optgroup><optgroup label="Piliers">{PILIERS.map((n) => <option key={n}>{n}</option>)}</optgroup></select></label>
            <label>Téléphone (si connu)<input type="tel" maxLength={40} value={r.phone} onChange={(e) => set(i, {phone: e.target.value})}/></label>
            <button type="button" className="suivi-add-remove" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, k) => k !== i) : [emptyRow()])}><Trash2 size={17}/></button>
            {dup && <p>{dup === 'suivi' ? 'Déjà dans le suivi : inutile de l’ajouter à nouveau.' : 'Déjà inscrit·e dans l’application. Vérifie « Attributions à valider », ou sa fiche et son statut dans « Personnes ». Si c’est quelqu’un d’autre, précise son nom.'}</p>}
            {same.length > 0 && <p>Déjà dans le suivi avec ce prénom : {same.join(', ')}. Vérifie que ce n’est pas la même personne.</p>}
          </fieldset>;
        })}
        {error && <div className="suivi-add-error" role="alert"><p>{error}</p>{already.size > 0 && <button type="button" className="secondary" onClick={() => { const left = rows.filter((r) => !already.has(r)); setRows(left.length ? left : [emptyRow()]); setAlready(new Map()); setError(''); setChecked(false); }}>Retirer {already.size > 1 ? `ces ${already.size} lignes` : 'cette ligne'}{filled.length > already.size ? ' et garder les autres' : ''}</button>}</div>}
        <div className="button-row">{(!pasting || filled.length > 0) && <><button type="button" className="secondary" onClick={() => setRows([...rows, emptyRow()])}><Plus size={16}/> Ajouter une ligne</button><button className="primary" disabled={busy || !filled.length}>{busy ? 'Enregistrement…' : filled.length ? `Enregistrer ${names(filled.length)}` : 'Enregistrer'}</button></>}<button type="button" className="text-link" onClick={() => setOpen(false)}>Fermer</button></div>
      </form>
    </section>
  );
}
