'use client';
import {hasInviter} from './data';
import InvitedByField from './invited-by-field';
import {useState} from 'react';
import VehicleField from './vehicle-field';
import ServiceField from './service-field';
import FollowedByField from './followed-by-field';
import {Check} from 'lucide-react';
import type {Person} from './data';
import {ALL_STATUSES, CHILD_STATUS} from './data';
import {AGE_RANGES, BIRTH_MONTHS, CHILD_AGE_RANGES, YOUNG_AGE_RANGES, isOldRange} from './person-details';
const CURRENT_YEAR = new Date().getUTCFullYear();
const YOUNG_YEARS = Array.from({length: 22}, (_, i) => CURRENT_YEAR - i);

/** Formulaire de modification d'une fiche (équipe). Mêmes champs et mêmes contrôles que l'inscription. */
export default function PersonEditForm({person, onSaved, onCancel}: {person: Person; onSaved: (updated: Person) => void; onCancel: () => void}) {
  const [values, setValues] = useState({
    first: person.first, last: person.last, email: person.email, phone: person.phone,
    city: person.city, department: person.department, status: person.status, inviter: person.inviter || '',
    birthday_day: person.birthday_day ? String(person.birthday_day) : '',
    birthday_month: person.birthday_month ? String(person.birthday_month) : '',
    birthday_year: person.birthday_year ? String(person.birthday_year) : '',
    age_range: person.age_range || '',
    vehicle: person.vehicle || '',
    serves: person.serves || '',
    service_department: person.service_department || '',
    followed_by: person.followed_by || '',
  });
  const isChild = values.status === CHILD_STATUS;
  const needsYear = isChild || YOUNG_AGE_RANGES.includes(values.age_range);
  const [conseil, setConseil] = useState(person.conseil === 'oui');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((v) => ({...v, [key]: e.target.value}));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/manage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'update', id: person.id, ...values, conseil})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      onSaved({
        ...person, ...values,
        email: values.email.trim().toLowerCase(),
        inviter: values.inviter,
        birthday_day: values.birthday_day ? Number(values.birthday_day) : null,
        birthday_month: values.birthday_month ? Number(values.birthday_month) : null,
        birthday_year: values.birthday_year ? Number(values.birthday_year) : null,
        age_range: values.age_range || null,
        vehicle: values.vehicle || null,
        serves: values.serves || null,
        service_department: values.serves === 'oui' ? values.service_department.trim() : null,
        followed_by: values.followed_by || null,
        conseil: conseil ? 'oui' : null,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const fields: [keyof typeof values, string, string, string?][] = [
    ['first', 'Prénom', 'text', 'given-name'], ['last', 'Nom', 'text', 'family-name'],
    ['email', 'E-mail', 'email', 'email'], ['phone', 'Téléphone', 'tel', 'tel'],
    ['city', 'Ville', 'text'], ['department', 'Code postal', 'text', 'postal-code'],
  ];
  return (
    <form className="registration-form person-edit-form" onSubmit={save}>
      <div className="form-grid">
        {fields.map(([key, label, type, auto]) => (
          <label key={key}>{key === 'phone' && isChild ? 'Téléphone (facultatif)' : key === 'email' && isChild ? 'E-mail du parent' : label}<input type={type} required={!(key === 'phone' && isChild)} maxLength={200} autoComplete={auto} value={values[key]} onChange={set(key)}/></label>
        ))}
      </div>
      <label>Statut
        <select value={values.status} onChange={set('status')}>{ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
      </label>
      <div className="form-grid">
        <label>{needsYear ? 'Naissance · jour' : 'Anniversaire · jour'}
          <select value={values.birthday_day} onChange={set('birthday_day')} required={!!values.birthday_month || needsYear}><option value="">—</option>{Array.from({length: 31}, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select>
        </label>
        <label>{needsYear ? 'Naissance · mois' : 'Anniversaire · mois'}
          <select value={values.birthday_month} onChange={set('birthday_month')} required={!!values.birthday_day || needsYear}><option value="">—</option>{BIRTH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        </label>
        {needsYear && <label>Naissance · année
          <select value={values.birthday_year} onChange={set('birthday_year')} required><option value="">—</option>{YOUNG_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        </label>}
      </div>
      <label>Tranche d’âge
        <select value={values.age_range} onChange={set('age_range')}><option value="">Non renseignée</option>{isOldRange(values.age_range) && <option value={values.age_range}>{values.age_range} (ancienne tranche, à préciser)</option>}{(isChild ? CHILD_AGE_RANGES : AGE_RANGES).map((a) => <option key={a} value={a}>{a}</option>)}</select>
      </label>
      {!isChild && <VehicleField value={values.vehicle} onChange={(v) => setValues((x) => ({...x, vehicle: v}))}/>}
      {!isChild && <ServiceField value={values.serves} department={values.service_department} onChange={(s, d) => setValues((x) => ({...x, serves: s, service_department: d}))}/>}
      {!isChild && <FollowedByField value={values.followed_by} onChange={(v) => setValues((x) => ({...x, followed_by: v}))}/>}
      {hasInviter(values.status) && <InvitedByField required={values.status === 'Invité'} value={values.inviter} onChange={(v) => setValues((x) => ({...x, inviter: v}))}/>}
      {!isChild && <label className="conseil-check"><input type="checkbox" checked={conseil} onChange={(e) => setConseil(e.target.checked)}/> Membre du conseil <small>(peut valider sa présence aux réunions du conseil)</small></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button className="primary" disabled={busy}><Check size={17}/> {busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>Annuler</button>
      </div>
    </form>
  );
}
