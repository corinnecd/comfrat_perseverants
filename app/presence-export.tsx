'use client';
import {byFirstName} from './name-order';
import {useState} from 'react';
import {Copy, Send, Share2, Printer, MessageSquare, FileSpreadsheet, FileDown} from 'lucide-react';
import {downloadTablePdf, pdfFileName} from './pdf-export';
import {dateLabel} from './dates';
import {downloadCsv, escapeHtml, openPrintWindow} from './print-window';
import {vehicleLabel} from './person-details';

const veh = (r: PresenceRow) => r.status === 'Enfant' ? '' : vehicleLabel(r.vehicle) || 'Non renseigné';

export type PresenceRow = {first: string; last: string; status: string; parent: string; time: string; mode: string; vehicle?: string | null; followed?: string; invited?: string};

/** Heure d'arrivée à Paris (« 10 h 32 »). */
const hour = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris'}).replace(':', ' h ');
};

/**
 * Export de la liste des présents d'une rencontre (responsables uniquement) :
 * copier, e-mail, WhatsApp, partager, imprimer / PDF et fichier Excel (CSV).
 */
export default function PresenceExport({day, rows, label}: {day: string; rows: PresenceRow[]; label?: string}) {
  const what = label ? `« ${label} »` : 'la rencontre';
  const [notice, setNotice] = useState('');
  const sorted = [...rows].sort(byFirstName);
  const kids = sorted.filter((r) => r.status === 'Enfant').length;
  const dayText = day ? dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}) : '';
  const totalText = `${sorted.length} présent${sorted.length > 1 ? 's' : ''}${kids ? ` dont ${kids} enfant${kids > 1 ? 's' : ''}` : ''}`;

  const text = `COM’FRAT — Les Persévérants\nPrésents à ${what} du ${dayText}\n${totalText}\n\n` +
    sorted.map((r, i) => `${i + 1}. ${r.first} ${r.last} — ${r.status}${r.parent ? ` (Parent : ${r.parent})` : ''}${veh(r) ? ` · Véhiculé(e) : ${veh(r)}` : ''}${r.followed ? ` · Suivi par : ${r.followed}` : ''}${r.invited ? ` · Invité par : ${r.invited}` : ''}`).join('\n');

  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(''), 4000); };
  async function copy() {
    try { await navigator.clipboard.writeText(text); flash('Liste copiée. Vous pouvez la coller dans un message.'); }
    catch { flash('Copie impossible depuis ce navigateur.'); }
  }
  async function share() {
    try { await navigator.share({title: 'Présents — COM’FRAT', text}); } catch { /* partage annulé */ }
  }
  function print() {
    const body = `<table><thead><tr><th>#</th><th>Nom</th><th>Statut</th><th>Véhiculé(e)</th><th>Suivi par</th><th>Arrivée</th></tr></thead><tbody>` +
      sorted.map((r, i) => `<tr${r.status === 'Enfant' ? ' class="child"' : ''}><td>${i + 1}</td><td><strong>${escapeHtml(r.first + ' ' + r.last)}</strong>${r.parent ? `<br><small>Parent : ${escapeHtml(r.parent)}</small>` : ''}</td><td>${escapeHtml(r.status)}</td><td>${veh(r)}</td><td>${escapeHtml(r.followed || '')}${r.invited ? `<br><small>Invité par : ${escapeHtml(r.invited)}</small>` : ''}</td><td>${hour(r.time)}</td></tr>`).join('') +
      `</tbody></table><p class="total">${totalText}</p>`;
    if (!openPrintWindow(label ? `Présents — ${label}` : 'Présents à la rencontre', dayText, body)) flash('Autorisez l’ouverture d’une nouvelle fenêtre pour imprimer.');
  }
  async function pdf() {
    try {
      await downloadTablePdf({
        title: label ? `Présents — ${label}` : 'Présents à la rencontre', subtitle: dayText, summary: totalText,
        head: ['#', 'Nom', 'Statut', 'Parent', 'Véhiculé(e)', 'Suivi par', 'Invité par', 'Arrivée'],
        body: sorted.map((r, i) => [i + 1, `${r.first} ${r.last}`, r.status, r.parent, veh(r), r.followed || '', r.invited || '', hour(r.time)]),
        filename: pdfFileName(`presents-${label || 'comfrat'}-${day}`),
        highlightRows: sorted.flatMap((r, i) => (r.status === 'Enfant' ? [i] : [])), highlightLegend: 'Enfants',
        columnStyles: {0: {cellWidth: 10, halign: 'right'}, 1: {fontStyle: 'bold'}},
      });
    } catch { flash('Export PDF impossible. Réessayez.'); }
  }
  function excel() {
    downloadCsv(`presents-${label ? label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' : ''}${day}.csv`, [
      ['Prénom', 'Nom', 'Statut', 'Parent', 'Véhiculé(e)', 'Suivi par', 'Invité par', 'Heure d’arrivée', 'Enregistré par'],
      ...sorted.map((r) => [r.first, r.last, r.status, r.parent, veh(r), r.followed || '', r.invited || '', hour(r.time), r.mode]),
    ]);
  }

  const empty = sorted.length === 0;
  const mailto = `mailto:?subject=${encodeURIComponent((label ? 'Présents ' + label : 'Présents COM’FRAT') + ' — ' + dayText)}&body=${encodeURIComponent(text)}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <div className="feedback-export presence-export">
      <div className="feedback-export-filters">
        <span className="presence-export-title">Exporter la liste du {day ? dateLabel(day, {day: 'numeric', month: 'long', year: 'numeric'}) : '…'}</span>
        <span className="feedback-export-count">{totalText}</span>
      </div>
      <div className="feedback-export-actions">
        <button className="secondary" onClick={copy} disabled={empty}><Copy size={15}/> Copier</button>
        <a className={'secondary' + (empty ? ' disabled' : '')} href={empty ? undefined : mailto}><Send size={15}/> E-mail</a>
        <a className={'secondary' + (empty ? ' disabled' : '')} href={empty ? undefined : wa} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> WhatsApp</a>
        {typeof navigator !== 'undefined' && 'share' in navigator && <button className="secondary" onClick={() => void share()} disabled={empty}><Share2 size={15}/> Partager</button>}
        <button className="secondary export-strong" onClick={() => void pdf()} disabled={empty}><FileDown size={15}/> Exporter PDF</button>
        <button className="secondary export-strong" onClick={excel} disabled={empty}><FileSpreadsheet size={15}/> Exporter Excel</button>
        <button className="secondary" onClick={print} disabled={empty}><Printer size={15}/> Imprimer</button>
      </div>
      {notice && <p className="feedback-export-notice" role="status">{notice}</p>}
    </div>
  );
}
