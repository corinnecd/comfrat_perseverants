'use client';
import {FileSpreadsheet, MapPin} from 'lucide-react';
import {downloadCsv} from './print-window';
import {cityKey, departmentCode, departmentLabel} from './places';
import type {Person} from './data';

const NONE = 'Non renseigné ou à corriger';
/** « Répartition par ville » : nombre de personnes de la liste affichée, par département puis par ville d'habitation. */
export default function PlacesBreakdown({people, names, label, onPick}: {people: Person[]; names: Map<string, string>; label: string; onPick: (department: string, city: string) => void}) {
  const groups = new Map<string, Map<string, number>>();
  for (const p of people) { const d = departmentCode(p.department || ''), c = cityKey(p.city || ''), m = groups.get(d) || new Map<string, number>(); m.set(c, (m.get(c) || 0) + 1); groups.set(d, m); }
  const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const list = [...groups].map(([code, m]) => ({code, n: total(m), cities: [...m].sort((a, b) => b[1] - a[1] || (names.get(a[0]) || '~').localeCompare(names.get(b[0]) || '~', 'fr'))})).sort((a, b) => (a.code ? 0 : 1) - (b.code ? 0 : 1) || b.n - a.n || a.code.localeCompare(b.code));
  const excel = () => downloadCsv('repartition-villes.csv', [['Département d’habitation', 'Ville d’habitation', 'Personnes'], ...list.flatMap((g) => g.cities.map(([c, n]) => [departmentLabel(g.code) || NONE, names.get(c) || NONE, n]))]);
  return (
    <details className="places">
      <summary><MapPin size={17}/> Répartition par ville <small>{list.filter((g) => g.code).length} département{list.filter((g) => g.code).length > 1 ? 's' : ''}</small></summary>
      <div className="places-head"><p>{people.length} personne{people.length > 1 ? 's' : ''} · {label}. Cliquez sur un département ou une ville pour voir la liste.</p><button type="button" className="secondary" disabled={!people.length} onClick={excel}><FileSpreadsheet size={15}/> Exporter la répartition</button></div>
      <div className="places-grid">{list.map((g) => <section key={g.code || 'none'}><h3><button type="button" onClick={() => onPick(g.code || NONE, '')}>{departmentLabel(g.code) || NONE} <b>{g.n}</b></button></h3><ul>{g.cities.map(([c, n]) => <li key={c || 'none'}><button type="button" onClick={() => onPick(g.code || NONE, c || NONE)}>{names.get(c) || 'Ville non renseignée'} <b>{n}</b></button></li>)}</ul></section>)}</div>
    </details>
  );
}
