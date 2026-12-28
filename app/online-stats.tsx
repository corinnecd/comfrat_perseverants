'use client';
import PresenceTotal from './presence-total';
import {useEffect, useMemo, useState} from 'react';
import {Award, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Download, Globe, Landmark, TrendingUp, Users} from 'lucide-react';
import {dateLabel, type Person} from './data';
import {downloadCsv} from './print-window';

type OnlineEvent = {id: string; name: string; kind: string; day: string; attendees: string[]};
type Period = 'mois' | 'trimestre' | 'semestre' | 'annee';
const TABS: {kind: string; label: string; audience: 'tous' | 'piliers' | 'conseil'}[] = [
  {kind: 'enseignement', label: 'Enseignement du lundi', audience: 'tous'},
  {kind: 'intercession', label: 'Prière et intercession', audience: 'tous'},
  {kind: 'reunion_piliers', label: 'Réunions des piliers', audience: 'piliers'},
  {kind: 'reunion_conseil', label: 'Réunions du conseil', audience: 'conseil'},
];
const PERIODS: {key: Period; label: string; size: number}[] = [
  {key: 'mois', label: 'Mois', size: 1}, {key: 'trimestre', label: 'Trimestre', size: 3}, {key: 'semestre', label: 'Semestre', size: 6}, {key: 'annee', label: 'Année', size: 12},
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');
function bounds(period: Period, ref: string, offset: number) {
  const size = PERIODS.find((p) => p.key === period)!.size;
  const y0 = Number(ref.slice(0, 4)), m0 = Number(ref.slice(5, 7)) - 1;
  const first = Math.floor(m0 / size) * size + offset * size;
  const y = y0 + Math.floor(first / 12), m = ((first % 12) + 12) % 12;
  const endIdx = m + size - 1, ey = y + Math.floor(endIdx / 12), em = endIdx % 12;
  const last = new Date(Date.UTC(ey, em + 1, 0)).getUTCDate();
  const label = period === 'mois' ? `${MONTHS[m]} ${y}` : period === 'annee' ? `année ${y}` : `${MONTHS[m]} – ${MONTHS[em]} ${ey}`;
  return {start: `${y}-${pad(m + 1)}-01`, end: `${ey}-${pad(em + 1)}-${pad(last)}`, label};
}

/** Assiduité en ligne : enseignement du lundi, intercession du samedi, réunions des piliers et du conseil. */
export default function OnlineStats({people, today}: {people: Person[]; today: string}) {
  const [data, setData] = useState<OnlineEvent[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(TABS[0].kind);
  const [period, setPeriod] = useState<Period>('mois');
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/en-ligne/stats', {cache: 'no-store'}).then(async (r) => {
      const b = (await r.json()) as {events?: OnlineEvent[]; error?: string};
      if (!live) return;
      if (!r.ok) setError(b.error || 'Statistiques indisponibles.'); else setData(b.events || []);
    }).catch(() => { if (live) setError('Statistiques indisponibles.'); });
    return () => { live = false; };
  }, []);

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const info = TABS.find((t) => t.kind === tab)!;
  const b = bounds(period, today, offset);
  const events = (data || []).filter((e) => e.kind === tab && e.day >= b.start && e.day <= b.end).sort((x, y) => x.day.localeCompare(y.day));
  const audience = info.audience === 'piliers' ? people.filter((p) => p.status === 'Pilier' || p.status === 'Pasteur')
    : info.audience === 'conseil' ? people.filter((p) => p.conseil === 'oui' || p.status === 'Pasteur') : null;
  const counts = new Map<string, number>();
  for (const e of events) for (const id of e.attendees) counts.set(id, (counts.get(id) || 0) + 1);
  const ids = new Set([...counts.keys(), ...(audience || []).map((p) => p.id)]);
  const rows = [...ids].map((id) => ({id, p: byId.get(id), count: counts.get(id) || 0}))
    .filter((r) => r.p)
    .sort((x, y) => y.count - x.count || x.p!.first.localeCompare(y.p!.first, 'fr'));
  const total = events.reduce((s, e) => s + e.attendees.length, 0);
  const avg = events.length ? Math.round((total / events.length) * 10) / 10 : 0;
  const maxY = Math.max(1, ...events.map((e) => e.attendees.length), audience?.length || 0);
  // Piliers (statut « Pilier ») présents à chaque rencontre.
  const allPiliers = people.filter((p) => p.status === 'Pilier').length;
  const piliersAt = (e: OnlineEvent) => e.attendees.filter((id) => byId.get(id)?.status === 'Pilier').length;
  const plural = (n: number) => `${n} pilier${n > 1 ? 's' : ''}`;
  const lastEvent = [...events].reverse().find((e) => e.attendees.length > 0);
  const avgPiliers = events.length ? Math.round((events.reduce((s, e) => s + piliersAt(e), 0) / events.length) * 10) / 10 : 0;
  const shown = expanded ? rows : rows.slice(0, 5);

  function exportCsv() {
    downloadCsv(`assiduite-en-ligne-${tab}-${b.label.replace(/[^a-z0-9]+/gi, '-')}.csv`, [
      ['Personne', 'Statut', 'Présences', 'Rencontres de la période', 'Taux'],
      ...rows.map((r) => [`${r.p!.first} ${r.p!.last}`, r.p!.status, r.count, events.length, events.length ? `${Math.round((r.count / events.length) * 100)} %` : '']),
      [], ['Rencontre', 'Date', 'Participants', 'Piliers présents', 'Piliers inscrits'],
      ...events.map((e) => [e.name, dateLabel(e.day), e.attendees.length, piliersAt(e), allPiliers]),
    ]);
  }

  return (
    <section className="card piliers-card online-stats">
      <div className="card-heading">
        <div><h2><Globe size={18}/> Assiduité en ligne</h2><p>Enseignements du lundi, prière et intercession du samedi, réunions des piliers et du conseil.</p></div>
        <button type="button" className="secondary" onClick={exportCsv} disabled={!rows.length}><Download size={15}/> Exporter (Excel)</button>
      </div>
      <div className="piliers-body">
        <div className="piliers-periods online-tabs" role="tablist">
          {TABS.map((t) => <button key={t.kind} type="button" role="tab" aria-selected={tab === t.kind} className={tab === t.kind ? 'primary' : 'secondary'} onClick={() => { setTab(t.kind); setExpanded(false); setHover(null); }}>{t.label}</button>)}
        </div>
        <div className="piliers-filters">
          <div className="piliers-periods" role="group" aria-label="Période">
            {PERIODS.map((p) => <button key={p.key} type="button" className={period === p.key ? 'primary' : 'secondary'} onClick={() => { setPeriod(p.key); setOffset(0); setHover(null); }}>{p.label}</button>)}
          </div>
          <div className="piliers-nav">
            <button type="button" className="secondary" aria-label="Période précédente" onClick={() => setOffset((o) => o - 1)}><ChevronLeft size={16}/></button>
            <span>{b.label.replace(/^./, (c) => c.toUpperCase())}</span>
            <button type="button" className="secondary" aria-label="Période suivante" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)}><ChevronRight size={16}/></button>
          </div>
        </div>
        {error ? <p className="form-error">{error}</p> : data === null ? <p className="welcome-hint">Chargement…</p> : <>
          {(hover !== null && events[hover] || lastEvent) && (() => { const e = (hover !== null && events[hover]) || lastEvent!; return <PresenceTotal online n={e.attendees.length} title={e.name} day={e.day} piliers={piliersAt(e)}/>; })()}
          <div className="piliers-tiles">
            <div><span><Globe size={15}/> Rencontres</span><strong>{events.length}</strong></div>
            <div><span><Users size={15}/> Participants en moyenne</span><strong>{avg}</strong>{audience && <em>sur {audience.length} {info.audience === 'piliers' ? 'piliers et pasteurs' : 'membres du conseil'}</em>}</div>
            <div><span><TrendingUp size={15}/> Personnes différentes</span><strong>{counts.size}</strong></div>
            <div><span><Landmark size={15}/> Piliers à la dernière rencontre</span><strong>{lastEvent ? piliersAt(lastEvent) : '—'}<small> / {allPiliers}</small></strong>{lastEvent && <em>{dateLabel(lastEvent.day, {day: 'numeric', month: 'long'})}</em>}</div>
            <div><span><Landmark size={15}/> Piliers en moyenne</span><strong>{avgPiliers}</strong><em>sur {allPiliers} piliers inscrits</em></div>
          </div>
          <figure className="piliers-chart">
            <figcaption>Participants par rencontre
              <span className="piliers-tip" aria-live="polite">{hover !== null && events[hover] ? <><b>{dateLabel(events[hover].day, {weekday: 'long', day: 'numeric', month: 'long'})}</b> · {events[hover].attendees.length} participant{events[hover].attendees.length > 1 ? 's' : ''}, dont {plural(piliersAt(events[hover]))}</> : 'Survolez ou touchez une barre pour le détail.'}</span>
            </figcaption>
            {events.length === 0 ? <p className="welcome-hint">Aucune rencontre enregistrée sur cette période.</p>
              : <div className="piliers-bars" onMouseLeave={() => setHover(null)}>
                  {events.map((e, i) => (
                    <div key={e.id} tabIndex={0} className={'piliers-bar' + (hover === i ? ' active' : '')} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onFocus={() => setHover(i)}
                      aria-label={`${dateLabel(e.day)} : ${e.attendees.length} participants, dont ${plural(piliersAt(e))}`}>
                      <span className="piliers-bar-value">{e.attendees.length}</span>
                      <i style={{height: `${(e.attendees.length / maxY) * 100}%`}}>{piliersAt(e) > 0 && <b style={{height: `${(piliersAt(e) / e.attendees.length) * 100}%`}}/>}</i>
                      <small>{dateLabel(e.day, {day: 'numeric', month: 'short'})}</small>
                    </div>
                  ))}
                </div>}
            {events.length > 0 && <p className="online-legend"><span className="all"/> Participants <span className="pil"/> dont piliers</p>}
          </figure>
          {rows.length > 0 && <div className="piliers-table-wrap">
            <table className="piliers-table">
              <thead><tr><th>#</th><th>Personne</th><th>Présences</th><th>Taux</th></tr></thead>
              <tbody>
                {shown.map((r, i) => {
                  const rate = events.length ? r.count / events.length : 0;
                  return (
                    <tr key={r.id}>
                      <td className="rank">{i < 3 && r.count > 0 ? <Award size={15} className={'medal m' + i}/> : i + 1}</td>
                      <td><strong>{r.p!.first} {r.p!.last}</strong>{r.count === 0 && <small className="relaunch">Aucune présence sur la période</small>}</td>
                      <td><b>{r.count}</b> / {events.length}</td>
                      <td><span className="rate-bar" aria-hidden="true"><i style={{width: `${Math.round(rate * 100)}%`}}/></span> {events.length ? `${Math.round(rate * 100)} %` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length > 5 && <button type="button" className="text-link piliers-more" onClick={() => setExpanded((x) => !x)}>
              {expanded ? <><ChevronUp size={15}/> Voir moins</> : <><ChevronDown size={15}/> Voir plus ({rows.length - 5} autre{rows.length - 5 > 1 ? 's' : ''})</>}
            </button>}
          </div>}
        </>}
      </div>
    </section>
  );
}
