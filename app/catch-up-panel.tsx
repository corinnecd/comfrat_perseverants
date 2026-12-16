'use client';
import {useState} from 'react';
import {CalendarPlus, Check, Search, Users, X} from 'lucide-react';
import {CHILD_STATUS, dateLabel, type Person} from './data';

/**
 * Rattrapage par les responsables (page Présences, date passée) : ajouter les présences d'un dimanche
 * où le scan n'a pas été fait (mode « Rattrapage »), et saisir l'effectif adulte de référence de ce jour.
 */
export default function CatchUpPanel({day, people, presentIds, headcount, onChanged}: {
  day: string; people: Person[]; presentIds: Set<string>; headcount: number | null; onChanged: (message: string) => Promise<void> | void;
}) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [adults, setAdults] = useState(headcount ? String(headcount) : '');
  const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(query.trim());
  const matches = q.length < 2 ? [] : people.filter((p) => !presentIds.has(p.id) && norm(`${p.first} ${p.last}`).includes(q)).slice(0, 12);
  const label = dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long'});

  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/manage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    const b = (await r.json()) as {error?: string; alreadyPresent?: boolean};
    if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
    return b;
  }
  async function add(p: Person) {
    setBusy(p.id); setError('');
    try {
      const b = await post({action: 'attendPast', id: p.id, day});
      await onChanged(b.alreadyPresent ? `${p.first} ${p.last} était déjà enregistré·e le ${label}.` : `Présence du ${label} ajoutée pour ${p.first} ${p.last}.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  }
  async function saveHeadcount(e: React.FormEvent) {
    e.preventDefault();
    setBusy('headcount'); setError('');
    try {
      await post({action: 'setHeadcount', adults: Number(adults), day});
      await onChanged(`Effectif adulte de référence du ${label} enregistré.`);
    } catch (err) { setError((err as Error).message); } finally { setBusy(''); }
  }

  return (
    <section className="card catch-up-panel">
      <div className="card-heading">
        <div>
          <h2><CalendarPlus size={18}/> Rattrapage du {label}</h2>
          <p>Le scan n’a pas été fait ce jour-là ? Ajoutez ici les personnes présentes. Ces présences sont marquées « Rattrapage ».</p>
        </div>
      </div>
      <div className="catch-up-body">
        <label className="search"><Search size={16}/><input placeholder="Nom ou prénom d’une personne présente…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Rechercher une personne à ajouter"/>{query && <button type="button" className="search-clear" aria-label="Effacer la recherche" onClick={() => setQuery('')}><X size={15}/></button>}</label>
        {q.length >= 2 && (matches.length
          ? <ul className="catch-up-results">{matches.map((p) => (
              <li key={p.id}><span><strong>{p.first} {p.last}</strong>{p.status === CHILD_STATUS && <small> · Enfant</small>}</span>
                <button type="button" className="secondary" disabled={!!busy} onClick={() => void add(p)}><Check size={15}/> {busy === p.id ? 'Ajout…' : 'Présent·e'}</button></li>))}</ul>
          : <p className="welcome-hint">Aucune personne trouvée (ou déjà enregistrée ce jour-là).</p>)}
        <form className="catch-up-headcount" onSubmit={saveHeadcount}>
          <label><span className="hc-title"><Users size={15}/> Effectif adulte de référence du {dateLabel(day, {day: 'numeric', month: 'long'})}</span>
            <input type="number" min={1} max={100000} required value={adults} onChange={(e) => setAdults(e.target.value)} placeholder="ex. 60"/></label>
          <button className="secondary" disabled={!!busy}>{busy === 'headcount' ? 'Enregistrement…' : headcount ? 'Mettre à jour' : 'Enregistrer'}</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </section>
  );
}
