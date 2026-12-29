'use client';
import NameColumns from './name-columns';
import {Fragment, useEffect, useMemo, useState} from 'react';
import {ChevronDown, ChevronUp, Download, Globe, Landmark, MapPin} from 'lucide-react';
import {dateLabel, type Attendance, type Person} from './data';
import {byFirstName} from './name-order';
import {downloadCsv} from './print-window';

type Meeting = {id: string; name: string; day: string; online: boolean; attendees: string[]};
type Filter = 'tous' | 'en-ligne' | 'presentiel';
const FILTERS: {key: Filter; label: string}[] = [{key: 'tous', label: 'Tous'}, {key: 'presentiel', label: 'En présentiel'}, {key: 'en-ligne', label: 'En ligne'}];

/** Piliers présents à chaque rencontre : Com'Frat du dimanche, événements en présentiel et rencontres en ligne. */
export default function PiliersEvents({people, attendance, today}: {people: Person[]; attendance: Attendance[]; today: string}) {
  const [events, setEvents] = useState<Meeting[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('tous');
  const [openId, setOpenId] = useState('');
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/api/en-ligne/stats?tous=1', {cache: 'no-store'}).then(async (r) => {
      const b = (await r.json()) as {events?: {id: string; name: string; kind: string | null; day: string; attendees: string[]}[]; error?: string};
      if (!live) return;
      if (!r.ok) setError(b.error || 'Statistiques indisponibles.');
      else setEvents((b.events || []).map((e) => ({id: e.id, name: e.name, day: e.day, online: !!e.kind, attendees: e.attendees})));
    }).catch(() => { if (live) setError('Statistiques indisponibles.'); });
    return () => { live = false; };
  }, []);

  const piliers = useMemo(() => people.filter((p) => p.status === 'Pilier').sort(byFirstName), [people]);
  const all = useMemo(() => {
    const sundays = new Map<string, string[]>();
    for (const a of attendance) { if (!sundays.has(a.day)) sundays.set(a.day, []); sundays.get(a.day)!.push(a.person); }
    const comfrat: Meeting[] = [...sundays].map(([day, attendees]) => ({id: 'comfrat-' + day, name: 'Com’Frat du dimanche', day, online: false, attendees}));
    return [...comfrat, ...(events || [])].filter((m) => m.attendees.length > 0 && m.day <= today)
      .sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name, 'fr'));
  }, [attendance, events, today]);
  const list = all.filter((m) => filter === 'tous' || m.online === (filter === 'en-ligne'))
    .map((m) => ({...m, present: piliers.filter((p) => m.attendees.includes(p.id))}));
  const shown = expanded ? list : list.slice(0, 8);

  function exportCsv() {
    downloadCsv('piliers-presents-par-rencontre.csv', [
      ['Date', 'Rencontre', 'Type', 'Participants', 'Piliers présents', 'Piliers inscrits', 'Noms des piliers présents'],
      ...list.map((m) => [dateLabel(m.day), m.name, m.online ? 'En ligne' : 'En présentiel', m.attendees.length, m.present.length, piliers.length, m.present.map((p) => `${p.first} ${p.last}`).join(', ')]),
    ]);
  }

  return (
    <section className="card piliers-card piliers-events">
      <div className="card-heading">
        <div><h2><Landmark size={18}/> Piliers présents par rencontre</h2><p>Com’Frat, événements en présentiel et rencontres en ligne. Touchez une ligne pour voir les noms.</p></div>
        <button type="button" className="secondary" onClick={exportCsv} disabled={!list.length}><Download size={15}/> Exporter (Excel)</button>
      </div>
      <div className="piliers-body">
        <div className="piliers-periods" role="group" aria-label="Type de rencontre">
          {FILTERS.map((f) => <button key={f.key} type="button" className={filter === f.key ? 'primary' : 'secondary'} aria-pressed={filter === f.key} onClick={() => { setFilter(f.key); setExpanded(false); }}>{f.label}</button>)}
        </div>
        {error && <p className="form-error">{error}</p>}
        {events === null && !error ? <p className="welcome-hint">Chargement…</p> : list.length === 0 ? <p className="welcome-hint">Aucune rencontre avec des présences pour le moment.</p> : (
          <div className="piliers-table-wrap">
            <table className="piliers-table">
              <thead><tr><th>Rencontre</th><th>Participants</th><th>Piliers</th></tr></thead>
              <tbody>
                {shown.map((m) => {
                  const open = openId === m.id;
                  return (
                    <Fragment key={m.id}>
                      <tr>
                        <td><button type="button" className="meeting-toggle" aria-expanded={open} onClick={() => setOpenId(open ? '' : m.id)}>
                          <span><strong>{m.name}</strong><small>{dateLabel(m.day, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'})}</small><small className={'meeting-type' + (m.online ? ' online' : '')}>{m.online ? <Globe size={13}/> : <MapPin size={13}/>} {m.online ? 'En ligne' : 'En présentiel'}</small></span>
                          {open ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                        </button></td>
                        <td><b className="big-count">{m.attendees.length}</b></td>
                        <td><b className="big-count">{m.present.length}</b> / {piliers.length}</td>
                      </tr>
                      {open && <tr className="meeting-names"><td colSpan={3}>{m.present.length ? <NameColumns names={m.present.map((p) => `${p.first} ${p.last}`)}/> : 'Aucun pilier présent.'}</td></tr>}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {list.length > 8 && <button type="button" className="text-link piliers-more" onClick={() => setExpanded((x) => !x)}>
              {expanded ? <><ChevronUp size={15}/> Voir moins</> : <><ChevronDown size={15}/> Voir plus ({list.length - 8} autre{list.length - 8 > 1 ? 's' : ''})</>}
            </button>}
          </div>
        )}
      </div>
    </section>
  );
}
