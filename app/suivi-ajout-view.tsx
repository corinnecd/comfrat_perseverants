'use client';
import {useState} from 'react';
import {ClipboardPaste, Plus, Trash2, UserPlus} from 'lucide-react';
import {dateLabel, parisDay} from './dates';
import {normText} from './people-import';
import {PASTEURS, PILIERS} from './referents';
import {emptyRow, parseList, type NewRow} from './suivi-ajout';
import type {SuiviFile} from './suivi';

/** « Ajouter des NA / NC » : liste reçue à un service, sans attendre leur inscription dans l'application. */
export default function AddNewcomers({files, busy, onSave}: {files: SuiviFile[]; busy: boolean; onSave: (arrival: string, rows: NewRow[]) => Promise<boolean>}) {
  const [open, setOpen] = useState(false), [arrival, setArrival] = useState(''), [rows, setRows] = useState<NewRow[]>([emptyRow()]), [paste, setPaste] = useState(''), [pasting, setPasting] = useState(false), [done, setDone] = useState('');
  if (!open) return <div className="suivi-add-open"><button type="button" className="primary" onClick={() => { setDone(''); setOpen(true); }}><UserPlus size={16}/> Ajouter des NA / NC</button>{done && <p className="suivi-sent" role="status">{done}</p>}</div>;
  const set = (i: number, patch: Partial<NewRow>) => setRows(rows.map((r, k) => (k === i ? {...r, ...patch} : r)));
  const filled = rows.filter((r) => r.first.trim() || r.last.trim() || r.pilier || r.status || r.phone.trim());
  // Même prénom déjà dans le suivi : simple avertissement, car deux personnes peuvent le partager.
  const alike = (r: NewRow) => (r.first.trim() ? files.filter((f) => normText(f.first) === normText(r.first)).map((f) => `${f.first} ${f.last}`.trim()) : []);
  return (
    <section className="card suivi-panel">
      <h3>Ajouter des NA / NC</h3>
      <p className="suivi-hint">Pour les personnes reçues à un service et pas encore inscrites dans l’application. Un prénom, le statut et le pilier suffisent : le reste pourra être complété ensuite. Elles ne comptent dans les chiffres de la Com’Frat qu’une fois inscrites.</p>
      {pasting ? <div className="suivi-paste"><label className="suivi-text">Liste à coller<small>Une personne par ligne : prénom et nom, puis pilier, puis NA ou NC, séparés par une tabulation ou « ; ». Exemple : Paul Martin ; Hélène ; NC</small><textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)}/></label>
        <div className="button-row"><button type="button" className="primary" disabled={!paste.trim()} onClick={() => { const list = parseList(paste); if (list.length) setRows([...filled, ...list]); setPaste(''); setPasting(false); }}>Remplir le tableau</button><button type="button" className="secondary" onClick={() => setPasting(false)}>Annuler</button></div></div>
        : <button type="button" className="secondary suivi-paste-open" onClick={() => setPasting(true)}><ClipboardPaste size={16}/> Coller une liste</button>}
      <form className="suivi-add" onSubmit={(e) => {
        e.preventDefault();
        if (!filled.length || !window.confirm(`Ajouter ${filled.length} personne${filled.length > 1 ? 's' : ''} reçue${filled.length > 1 ? 's' : ''} le ${dateLabel(arrival)} ?\n\nChaque pilier verra aussitôt les personnes qui lui sont attribuées.`)) return;
        void onSave(arrival, filled).then((ok) => { if (ok) { setDone(`${filled.length} personne${filled.length > 1 ? 's ajoutées' : ' ajoutée'} au suivi.`); setRows([emptyRow()]); setOpen(false); } });
      }}>
        <label className="suivi-text suivi-add-date">Date du service (arrivée à ICC)<input type="date" required max={parisDay()} value={arrival} onChange={(e) => setArrival(e.target.value)}/></label>
        {rows.map((r, i) => {
          const need = filled.includes(r) || rows.length === 1, same = alike(r);
          return <fieldset key={i} className="suivi-add-row"><legend className="sr-only">Personne {i + 1}</legend>
            <label>Prénom<input required={need} maxLength={100} value={r.first} onChange={(e) => set(i, {first: e.target.value})}/></label>
            <label>Nom (si connu)<input maxLength={100} value={r.last} onChange={(e) => set(i, {last: e.target.value})}/></label>
            <label>Statut<select required={need} value={r.status} onChange={(e) => set(i, {status: e.target.value as NewRow['status']})}><option value="">NA ou NC ?</option><option>NA</option><option>NC</option></select></label>
            <label>Pilier<select required={need} value={r.pilier} onChange={(e) => set(i, {pilier: e.target.value, hint: undefined})}><option value="">{r.hint ? `« ${r.hint} » : à choisir` : 'Choisir…'}</option><optgroup label="Pasteurs">{PASTEURS.map((n) => <option key={n}>{n}</option>)}</optgroup><optgroup label="Piliers">{PILIERS.map((n) => <option key={n}>{n}</option>)}</optgroup></select></label>
            <label>Téléphone (si connu)<input type="tel" maxLength={40} value={r.phone} onChange={(e) => set(i, {phone: e.target.value})}/></label>
            <button type="button" className="suivi-add-remove" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, k) => k !== i) : [emptyRow()])}><Trash2 size={17}/></button>
            {same.length > 0 && <p>Déjà dans le suivi avec ce prénom : {same.join(', ')}. Vérifie que ce n’est pas la même personne.</p>}
          </fieldset>;
        })}
        <div className="button-row"><button type="button" className="secondary" onClick={() => setRows([...rows, emptyRow()])}><Plus size={16}/> Ajouter une ligne</button><button className="primary" disabled={busy || !filled.length}>{busy ? 'Enregistrement…' : filled.length ? `Enregistrer ${filled.length} personne${filled.length > 1 ? 's' : ''}` : 'Enregistrer'}</button><button type="button" className="text-link" onClick={() => setOpen(false)}>Fermer</button></div>
      </form>
    </section>
  );
}
