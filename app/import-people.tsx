'use client';
import {byFirstName} from './name-order';
import {useState} from 'react';
import {Check, Download, FileUp, Info, Upload} from 'lucide-react';
import {downloadCsv} from './print-window';
import {IMPORT_HEADERS, columnFor, type PlanLine} from './people-import';
import type {Person} from './data';

type Preview = {lines: PlanLine[]};
const several = (n: number) => (n > 1 ? 's' : '');
const Names = ({lines, note = false}: {lines: PlanLine[]; note?: boolean}) => <ul className="import-names">{lines.map((l) => <li key={l.line}>{l.name || `Ligne ${l.line}`} <small>{note ? `ligne ${l.line} : ${l.note}` : l.email || 'sans e-mail'}</small></li>)}</ul>;

/** Lit un CSV (séparateur ; ou ,) en tableau de lignes. */
function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) { if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; continue; }
    if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && clean[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

async function readFile(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const {readSheet} = await import('read-excel-file/browser');
    const data = (await readSheet(file)) as unknown[][];
    return data.map((r) => r.map((v) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v))));
  }
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text());
  throw Error('Choisissez un fichier Excel (.xlsx) ou CSV (.csv).');
}

/**
 * Import des membres depuis un fichier Excel ou CSV (responsables uniquement).
 * 1. Lecture du fichier dans le navigateur, colonnes reconnues par leur nom.
 * 2. Aperçu calculé par le serveur (à importer / déjà présentes / lignes invalides), sans rien enregistrer.
 * 3. Import après confirmation. Les fiches importées sont « à compléter » et ne comptent dans aucune statistique avant.
 */
export default function ImportPeople({pending, demo, onDone}: {pending: Person[]; demo: boolean; onDone: () => Promise<void> | void}) {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [ignored, setIgnored] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [accepted, setAccepted] = useState<number[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState('');

  const of = (kind: PlanLine['kind']) => (preview?.lines || []).filter((l) => l.kind === kind);
  const fresh = of('new'), known = of('known'), check = of('check'), invalid = of('invalid'), toImport = fresh.length + accepted.length;

  async function post(dryRun: boolean, data: Record<string, string>[]) {
    const r = await fetch('/api/manage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'importPeople', dryRun, rows: data, accepted})});
    const b = (await r.json()) as Preview & {imported?: number; error?: string};
    if (!r.ok) throw Error(b.error || 'Import impossible.');
    return b;
  }

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setDone(''); setPreview(null); setRows(null); setIgnored([]); setAccepted([]);
    if (demo) { setError('Passez aux données réelles pour importer un fichier.'); return; }
    setBusy(true);
    try {
      const table = await readFile(file);
      if (table.length < 2) throw Error('Le fichier ne contient aucune ligne de données.');
      const headers = table[0].map((h) => String(h));
      const cols = headers.map((h) => columnFor(h));
      if (!cols.includes('first') || !cols.includes('last')) throw Error('Colonnes « Nom » et « Prénom » introuvables sur la première ligne du fichier.');
      setIgnored(headers.filter((h, i) => h.trim() && !cols[i]));
      const data = table.slice(1).map((r) => Object.fromEntries(cols.flatMap((c, i) => (c ? [[c, String(r[i] ?? '').trim()]] : []))));
      setFileName(file.name); setRows(data);
      setPreview(await post(true, data));
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function commit() {
    if (!rows || !preview) return;
    if (!window.confirm(`Importer ${toImport} personne${several(toImport)} depuis « ${fileName} » ?\n\nLes fiches existantes ne seront pas modifiées.`)) return;
    setBusy(true); setError('');
    try {
      const b = await post(false, rows);
      setDone(`${b.imported} personne${(b.imported || 0) > 1 ? 's importées' : ' importée'}. Elles compléteront leur fiche en validant leur présence.`);
      setRows(null); setPreview(null);
      await onDone();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="card import-card">
      <div className="card-heading">
        <div>
          <h2><FileUp size={18}/> Importer des membres</h2>
          <p>Fichier Excel (.xlsx) ou CSV avec les colonnes Nom, Prénom et, si vous l’avez, E-mail. Les personnes déjà inscrites sont ignorées. Les fiches importées comptent dans les statistiques une fois complétées par la personne. Pour les NA et NC, utilisez plutôt « Suivi NA / NC ».</p>
        </div>
        <span className="count-pill import-pill" title="Fiches importées en attente de complément">{pending.length} à compléter</span>
      </div>
      <div className="import-body">
        <div className="button-row">
          <label className={'primary import-file' + (busy ? ' disabled' : '')}><Upload size={16}/> {busy ? 'Lecture…' : 'Choisir un fichier'}<input type="file" accept=".xlsx,.csv" onChange={(e) => void choose(e)} disabled={busy} hidden/></label>
          <button type="button" className="secondary" onClick={() => downloadCsv('modele-import-membres.csv', [['Nom', 'Prénom', 'E-mail']])}><Download size={16}/> Télécharger le modèle</button>
          <button type="button" className="text-link" onClick={() => downloadCsv('modele-import-complet.csv', [IMPORT_HEADERS])}>Modèle avec toutes les colonnes</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {done && <p className="children-notice" role="status"><Check size={16}/> {done}</p>}
        {preview && (
          <div className="import-preview">
            <p><strong>Aperçu de « {fileName} »</strong> — rien n’est encore enregistré.</p>
            <ul>
              <li><strong>{fresh.length}</strong> nouvelle{several(fresh.length)} personne{several(fresh.length)} à importer</li>
              <li><strong>{check.length}</strong> à vérifier</li>
              <li><strong>{known.length}</strong> déjà inscrite{several(known.length)} ou en double (ignorée{several(known.length)}, non modifiée{several(known.length)})</li>
              <li><strong>{invalid.length}</strong> ligne{several(invalid.length)} invalide{several(invalid.length)} (ignorée{several(invalid.length)})</li>
            </ul>
            {check.length > 0 && <div className="import-check">
              <h3>À vérifier : est-ce la même personne ?</h3>
              <p>Sans choix de votre part, ces personnes ne sont pas importées.</p>
              {check.map((l) => { const on = accepted.includes(l.line); return <fieldset key={l.line} disabled={busy}><legend>{l.name} <small>{l.email || 'sans e-mail'}</small></legend><p>{l.note}</p><div>
                <button type="button" aria-pressed={!on} onClick={() => setAccepted(accepted.filter((n) => n !== l.line))}>Même personne, ne pas importer</button>
                <button type="button" aria-pressed={on} onClick={() => setAccepted([...accepted.filter((n) => n !== l.line), l.line])}>Autre personne, importer</button></div></fieldset>; })}
            </div>}
            {fresh.length > 0 && <details open={fresh.length <= 30}><summary>Voir les nouvelles personnes ({fresh.length})</summary><Names lines={fresh}/></details>}
            {known.length > 0 && <details><summary>Voir les personnes ignorées ({known.length})</summary><Names lines={known} note/></details>}
            {invalid.length > 0 && <details open><summary>Voir les lignes invalides ({invalid.length})</summary><Names lines={invalid} note/></details>}
            {ignored.length > 0 && <p className="import-note"><Info size={14}/> Colonnes ignorées : {ignored.join(', ')}</p>}
            <div className="button-row">
              <button type="button" className="primary" disabled={busy || toImport === 0} onClick={() => void commit()}><Check size={16}/> Importer {toImport} personne{several(toImport)}</button>
              <button type="button" className="secondary" disabled={busy} onClick={() => { setPreview(null); setRows(null); setAccepted([]); }}>Annuler</button>
            </div>
          </div>
        )}
        {pending.length > 0 && <details className="import-pending"><summary>{pending.length > 1 ? `Voir les ${pending.length} fiches à compléter` : 'Voir la fiche à compléter'}</summary><ul>{[...pending].sort(byFirstName).map((p) => <li key={p.id}>{p.first} {p.last} <small>{p.email || 'sans e-mail'}</small></li>)}</ul></details>}
      </div>
    </section>
  );
}
