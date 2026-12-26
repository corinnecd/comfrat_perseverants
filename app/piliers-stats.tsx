'use client';
import {invitedText} from './invited-by-field';
import {byFirstName} from './name-order';
import {useMemo, useState} from 'react';
import {Award, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Download, Landmark, TrendingUp, UserX, Users} from 'lucide-react';
import {dateLabel, type Attendance, type Person} from './data';
import {downloadCsv} from './print-window';
import DirectoryExport from './directory-export';
import {followText, personFollow} from './followed-by-field';

type PeriodKind = 'semaine' | 'mois' | 'trimestre' | 'semestre' | 'annee';
const PERIODS: {key: PeriodKind; label: string}[] = [
  {key: 'semaine', label: 'Semaine'},
  {key: 'mois', label: 'Mois'},
  {key: 'trimestre', label: 'Trimestre'},
  {key: 'semestre', label: 'Semestre'},
  {key: 'annee', label: 'Année'},
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Bornes [début, fin] (AAAA-MM-JJ) de la période calendaire contenant `ref`, décalée de `offset` périodes. */
function periodBounds(kind: Exclude<PeriodKind, 'semaine'>, ref: string, offset: number): {start: string; end: string; label: string} {
  const y0 = Number(ref.slice(0, 4)), m0 = Number(ref.slice(5, 7)) - 1;
  const size = kind === 'mois' ? 1 : kind === 'trimestre' ? 3 : kind === 'semestre' ? 6 : 12;
  const first = Math.floor(m0 / size) * size + offset * size; // mois de départ (peut déborder)
  const y = y0 + Math.floor(first / 12), m = ((first % 12) + 12) % 12;
  const endIdx = m + size - 1;
  const ey = y + Math.floor(endIdx / 12), em = endIdx % 12;
  const lastDay = new Date(Date.UTC(ey, em + 1, 0)).getUTCDate();
  const start = `${y}-${pad(m + 1)}-01`, end = `${ey}-${pad(em + 1)}-${pad(lastDay)}`;
  const label = kind === 'mois' ? `${MONTHS[m]} ${y}`
    : kind === 'trimestre' ? `${m / 3 + 1}${m === 0 ? 'er' : 'e'} trimestre ${y} (${MONTHS[m]} – ${MONTHS[em]})`
    : kind === 'semestre' ? `${m === 0 ? '1er' : '2e'} semestre ${y} (${MONTHS[m]} – ${MONTHS[em]})`
    : `année ${y}`;
  return {start, end, label};
}

/**
 * Suivi des piliers (fiches au statut « Pilier ») : présences par rencontre, classement des plus assidus,
 * sur la semaine (dernière rencontre), le mois, le trimestre, le semestre ou l'année, avec navigation dans le temps.
 */
export default function PiliersStats({people, attendance, meetingDay, onOpenPerson}: {people: Person[]; attendance: Attendance[]; meetingDay: string; onOpenPerson?: (p: Person) => void}) {
  const [kind, setKind] = useState<PeriodKind>('mois');
  const [showRelaunch, setShowRelaunch] = useState(false);
  const [offset, setOffset] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  const piliers = useMemo(() => people.filter((p) => p.status === 'Pilier').sort(byFirstName), [people]);
  const pilierIds = useMemo(() => new Set(piliers.map((p) => p.id)), [piliers]);
  // (Les pastilles montrent jusqu’aux 8 dernières rencontres ; il y en a moins tant que l’historique est court.)
  // Rencontres = jours où au moins une présence a été enregistrée (Com’Frat), jusqu’à la rencontre en cours.
  const allDays = useMemo(() => [...new Set(attendance.map((a) => a.day))].filter((d) => d <= meetingDay).sort(), [attendance, meetingDay]);
  const presentBy = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const a of attendance) if (pilierIds.has(a.person)) { if (!m.has(a.day)) m.set(a.day, new Set()); m.get(a.day)!.add(a.person); }
    return m;
  }, [attendance, pilierIds]);

  // Période choisie
  let periodDays: string[], periodLabel: string;
  if (kind === 'semaine') {
    const idx = allDays.length - 1 + offset;
    const d = allDays[Math.max(0, Math.min(idx, allDays.length - 1))];
    periodDays = d ? [d] : [];
    periodLabel = d ? `rencontre du ${dateLabel(d, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}` : 'aucune rencontre';
  } else {
    const b = periodBounds(kind, meetingDay, offset);
    periodDays = allDays.filter((d) => d >= b.start && d <= b.end);
    periodLabel = b.label;
  }
  const canNext = kind === 'semaine' ? offset < 0 : offset < 0;
  const canPrev = kind === 'semaine' ? allDays.length + offset - 1 > 0 : true;
  // Graphique : rencontres de la période (pour « Semaine », les 12 dernières jusqu’à la rencontre choisie).
  const chartDays = kind === 'semaine'
    ? allDays.slice(Math.max(0, allDays.length + offset - 12), allDays.length + offset)
    : periodDays;

  const rows = piliers.map((p) => {
    const count = periodDays.filter((d) => presentBy.get(d)?.has(p.id)).length;
    const last = [...allDays].reverse().find((d) => presentBy.get(d)?.has(p.id)) || '';
    let missed = 0;
    for (let i = allDays.length - 1; i >= 0 && !presentBy.get(allDays[i])?.has(p.id); i--) missed++;
    return {p, count, rate: periodDays.length ? count / periodDays.length : 0, last, missed, recent: allDays.slice(-8).map((d) => !!presentBy.get(d)?.has(p.id))};
  }).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || a.p.first.localeCompare(b.p.first, 'fr'));

  const lastDay = allDays.at(-1);
  const presentLast = lastDay ? presentBy.get(lastDay)?.size || 0 : 0;
  const avgRate = rows.length && periodDays.length ? rows.reduce((s, r) => s + r.rate, 0) / rows.length : null;
  const relaunchRows = rows.filter((r) => r.missed >= 2).sort((a, b) => b.missed - a.missed || a.p.first.localeCompare(b.p.first, 'fr'));
  const toRelaunch = relaunchRows.length;
  const pilierNames = useMemo(() => new Map(people.map((x) => [x.id, `${x.first} ${x.last}`])), [people]);
  const maxY = Math.max(piliers.length, 1);
  const recentDays = allDays.slice(-8);

  function exportCsv() {
    downloadCsv(`suivi-piliers-${periodLabel.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, [
      ['Pilier', 'Présences', 'Rencontres de la période', 'Taux de présence', 'Dernière présence', 'Absences consécutives'],
      ...rows.map((r) => [`${r.p.first} ${r.p.last}`, r.count, periodDays.length, periodDays.length ? `${Math.round(r.rate * 100)} %` : '', r.last ? dateLabel(r.last) : 'Jamais', r.missed]),
    ]);
  }

  return (
    <section className="card piliers-card">
      <div className="card-heading">
        <div>
          <h2><Landmark size={18}/> Suivi des piliers</h2>
          <p>Présences des fiches au statut « Pilier » : évolution semaine après semaine et piliers les plus assidus.</p>
        </div>
        <button type="button" className="secondary" onClick={exportCsv} disabled={!rows.length}><Download size={15}/> Exporter (Excel)</button>
      </div>

      <div className="piliers-body">
        <div className="piliers-filters">
          <div className="piliers-periods" role="group" aria-label="Période">
            {PERIODS.map((p) => <button key={p.key} type="button" className={kind === p.key ? 'primary' : 'secondary'} aria-pressed={kind === p.key} onClick={() => { setKind(p.key); setOffset(0); }}>{p.label}</button>)}
          </div>
          <div className="piliers-nav">
            <button type="button" className="secondary" aria-label="Période précédente" disabled={!canPrev} onClick={() => setOffset((o) => o - 1)}><ChevronLeft size={16}/></button>
            <span>{periodLabel.replace(/^./, (c) => c.toUpperCase())}</span>
            <button type="button" className="secondary" aria-label="Période suivante" disabled={!canNext} onClick={() => setOffset((o) => o + 1)}><ChevronRight size={16}/></button>
          </div>
        </div>

        {piliers.length === 0
          ? <div className="empty"><Users size={28}/><h3>Aucun pilier inscrit</h3><p>Les statistiques apparaîtront quand des fiches auront le statut « Pilier ».</p></div>
          : <>
            <div className="piliers-tiles">
              <div><span><TrendingUp size={15}/> Présents à la dernière rencontre</span><strong>{presentLast}<small> / {piliers.length}</small></strong>{lastDay && <em>{dateLabel(lastDay, {day: 'numeric', month: 'long'})}</em>}</div>
              <div><span><Award size={15}/> Taux moyen sur la période</span><strong>{avgRate === null ? '—' : `${Math.round(avgRate * 100)} %`}</strong><em>{periodDays.length} rencontre{periodDays.length > 1 ? 's' : ''}</em></div>
              <div><span><Users size={15}/> Piliers inscrits</span><strong>{piliers.length}</strong></div>
              <button type="button" className={'piliers-tile-button' + (toRelaunch ? ' warn' : '') + (showRelaunch ? ' active' : '')} aria-expanded={showRelaunch} onClick={() => setShowRelaunch((x) => !x)}>
                <span><UserX size={15}/> À relancer</span><strong>{toRelaunch}</strong><em>absents 2 rencontres ou +</em>
                <small className="tile-cta">{showRelaunch ? <>Masquer la liste <ChevronUp size={14}/></> : <>Voir la liste <ChevronDown size={14}/></>}</small>
              </button>
            </div>

            {showRelaunch && <div className="relaunch-panel">
              <div className="relaunch-head"><h3><UserX size={17}/> Piliers à relancer</h3><button type="button" className="text-link" onClick={() => setShowRelaunch(false)}>Fermer</button></div>
              {relaunchRows.length === 0
                ? <p className="welcome-hint">Aucun pilier à relancer : tous sont venus à l’une des 2 dernières rencontres.</p>
                : <>
                  <ul className="relaunch-list">
                    {relaunchRows.map((r) => {
                      const follow = personFollow(r.p, pilierNames);
                      return (
                        <li key={r.p.id}>
                          <button type="button" className="relaunch-name" onClick={() => onOpenPerson?.(r.p)} disabled={!onOpenPerson}>
                            <strong>{r.p.first} {r.p.last}</strong>
                            <small>Absent·e depuis {r.missed} rencontre{r.missed > 1 ? 's' : ''} · dernière présence : {r.last ? dateLabel(r.last, {day: 'numeric', month: 'long', year: 'numeric'}) : 'jamais'}</small>
                            <small>{followText(follow)}</small>
                            <small className={r.p.inviter ? '' : 'follow-missing'}>{invitedText(r.p.inviter)}</small>
                          </button>
                          {r.p.phone && <a className="relaunch-phone" href={'tel:' + r.p.phone.replace(/\s+/g, '')}>{r.p.phone}</a>}
                        </li>
                      );
                    })}
                  </ul>
                  <DirectoryExport title="Piliers à relancer" filterLabel="absents depuis 2 rencontres ou plus" rows={relaunchRows.map((r) => ({
                    first: r.p.first, last: r.p.last, status: r.p.status, phone: r.p.phone, email: r.p.email, city: r.p.city, department: r.p.department,
                    birthday_day: r.p.birthday_day, birthday_month: r.p.birthday_month, birthday_year: r.p.birthday_year, age_range: r.p.age_range,
                    serves: r.p.serves, service_department: r.p.service_department, vehicle: r.p.vehicle, followed: personFollow(r.p, pilierNames) || 'Non renseigné', invited: r.p.inviter || 'Non renseigné',
                    parent: '', lastPresence: r.last, note: `Absent·e depuis ${r.missed} rencontre${r.missed > 1 ? 's' : ''}`,
                  }))}/>
                </>}
            </div>}

            <figure className="piliers-chart">
              <figcaption>Piliers présents par rencontre {kind === 'semaine' ? '(12 dernières rencontres)' : ''}
                <span className="piliers-tip" aria-live="polite">{hover !== null && chartDays[hover] ? <><b>{dateLabel(chartDays[hover], {weekday: 'long', day: 'numeric', month: 'long'})}</b> · {presentBy.get(chartDays[hover])?.size || 0} / {piliers.length} piliers ({Math.round(((presentBy.get(chartDays[hover])?.size || 0) / Math.max(piliers.length, 1)) * 100)} %)</> : 'Survolez ou touchez une barre pour le détail.'}</span>
              </figcaption>
              {chartDays.length === 0
                ? <p className="welcome-hint">Aucune rencontre enregistrée sur cette période.</p>
                : <div className="piliers-bars" onMouseLeave={() => setHover(null)}>
                    {chartDays.map((d, i) => {
                      const n = presentBy.get(d)?.size || 0;
                      return (
                        <div key={d} className={'piliers-bar' + (hover === i ? ' active' : '')} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
                          aria-label={`${dateLabel(d)} : ${n} pilier${n > 1 ? 's' : ''} présent${n > 1 ? 's' : ''} sur ${piliers.length}`}>
                          <span className="piliers-bar-value">{n}</span>
                          <i style={{height: `${(n / maxY) * 100}%`}}/>
                          <small>{dateLabel(d, {day: 'numeric', month: 'short'})}</small>
                        </div>
                      );
                    })}
                  </div>}
            </figure>

            <div className="piliers-table-wrap">
              <table className="piliers-table">
                <thead><tr><th>#</th><th>Pilier</th><th>Présences</th><th>Taux</th><th>Dernière présence</th><th>{recentDays.length > 1 ? `${recentDays.length} dernières rencontres` : 'Dernière rencontre'}</th></tr></thead>
                <tbody>
                  {(expanded ? rows : rows.slice(0, 5)).map((r, i) => (
                    <tr key={r.p.id}>
                      <td className="rank">{i < 3 && r.count > 0 ? <Award size={15} className={'medal m' + i}/> : i + 1}</td>
                      <td><strong>{r.p.first} {r.p.last}</strong>{r.missed >= 2 && <small className="relaunch">Absent·e depuis {r.missed} rencontres</small>}</td>
                      <td><b>{r.count}</b> / {periodDays.length}</td>
                      <td><span className="rate-bar" aria-hidden="true"><i style={{width: `${Math.round(r.rate * 100)}%`}}/></span> {periodDays.length ? `${Math.round(r.rate * 100)} %` : '—'}</td>
                      <td className="date-cell">{r.last ? dateLabel(r.last) : 'Jamais'}</td>
                      <td><span className="recent-dots">{r.recent.map((ok, j) => <i key={j} className={ok ? 'ok' : ''} title={`${dateLabel(recentDays[j])} : ${ok ? 'présent·e' : 'absent·e'}`}/>)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > 5 && <button type="button" className="text-link piliers-more" onClick={() => setExpanded((x) => !x)}>
                {expanded ? <><ChevronUp size={15}/> Voir moins</> : <><ChevronDown size={15}/> Voir plus ({rows.length - 5} autre{rows.length - 5 > 1 ? 's' : ''} pilier{rows.length - 5 > 1 ? 's' : ''})</>}
              </button>}
            </div>
          </>}
      </div>
    </section>
  );
}
