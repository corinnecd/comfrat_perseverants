'use client';
import {useEffect, useState} from 'react';
import {dateLabel} from './dates';
import {CULTE_SINCE, isMissing, missingText, type GroupMember} from './groupe-text';
import NameColumns from './name-columns';

type Sunday = {day: string; comfrat: number; present: string[]; absent: string[]};
type Member = Omit<GroupMember, 'phone'>;
const long = (d: string) => dateLabel(d, {weekday: 'long', day: 'numeric', month: 'long'});
const full = (m: Member) => `${m.first} ${m.last}`.trim();

/** Responsables : qui est venu chaque dimanche (culte ou Com'Frat), et qui n'a pas été vu 2 fois de suite, avec son pilier. */
export default function CulteView() {
  const [data, setData] = useState<{sundays: Sunday[]; groups: Member[]} | null>(null), [error, setError] = useState(''), [pick, setPick] = useState('');
  useEffect(() => {
    let live = true;
    fetch('/api/culte?equipe=1', {cache: 'no-store'}).then(async (r) => { const b = await r.json(); if (!live) return; if (r.ok) setData(b); else setError(b.error || 'Présences indisponibles.'); }).catch(() => { if (live) setError('Présences indisponibles.'); });
    return () => { live = false; };
  }, []);
  if (error) return <section className="card culte-view"><p className="form-error" role="alert">{error}</p></section>;
  if (!data) return <section className="card culte-view"><p className="empty">Chargement…</p></section>;
  if (!data.sundays.length) return <section className="card culte-view"><p>La présence au culte sera demandée chaque dimanche à partir du {long(CULTE_SINCE)}.</p></section>;
  const s = data.sundays.find((x) => x.day === pick) || data.sundays[0], names = (ids: string[]) => data.groups.filter((g) => ids.includes(g.id)).map(full);
  const silent = data.groups.filter((g) => !s.present.includes(g.id) && !s.absent.includes(g.id)), missing = data.groups.filter((g) => isMissing(g as GroupMember));
  const piliers = [...new Set(missing.map((m) => m.pilier || ''))].sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b, 'fr'));
  return (
    <section className="card culte-view">
      <label className="recap-picker">Dimanche<select value={s.day} onChange={(e) => setPick(e.target.value)}>{data.sundays.map((x) => <option key={x.day} value={x.day}>{dateLabel(x.day, {day: 'numeric', month: 'long', year: 'numeric'})}</option>)}</select></label>
      <dl className="culte-counts"><div><dt>Présents</dt><dd>{s.present.length}</dd></div><div><dt>Absents</dt><dd>{s.absent.length}</dd></div><div><dt>Sans réponse</dt><dd>{silent.length}</dd></div></dl>
      <p className="suivi-hint">{s.comfrat ? `Dont ${s.comfrat} à la Com’Frat. ` : ''}Présence validée par la personne ou indiquée par son pilier. Elle ne compte pas dans les points ni dans les totaux de la Com’Frat.</p>
      {s.present.length > 0 && <><h3>Présents</h3><NameColumns names={names(s.present)}/></>}
      {s.absent.length > 0 && <><h3>Absents</h3><NameColumns names={names(s.absent)}/></>}
      <h3>Absents 2 fois de suite {missing.length > 0 && <span className="neutral-count">{missing.length}</span>}</h3>
      {missing.length ? piliers.map((p) => <div key={p} className="culte-missing"><strong>{p ? `Suivis par ${p}` : 'Pilier non renseigné'}</strong><ul>{missing.filter((m) => (m.pilier || '') === p).map((m) => <li key={m.id}>{full(m)} <small>{missingText(m as GroupMember)}</small></li>)}</ul></div>) : <p className="empty">Personne pour le moment.</p>}
    </section>
  );
}
