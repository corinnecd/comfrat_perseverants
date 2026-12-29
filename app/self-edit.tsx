'use client';
import {hasInviter} from './data';
import {INFO_CHANGED, missingSentence} from './missing-info';
import InvitedByField from './invited-by-field';
import {useEffect, useState} from 'react';
import VehicleField from './vehicle-field';
import ServiceField from './service-field';
import FollowedByField from './followed-by-field';
import {Check, Pencil} from 'lucide-react';
import {AGE_RANGES, BIRTH_MONTHS, YOUNG_AGE_RANGES, isOldRange} from './person-details';

type Fields = {status: string; inviter: string; first: string; last: string; email: string; phone: string; city: string; department: string; birthday_day: string; birthday_month: string; birthday_year: string; age_range: string; vehicle: string; serves: string; service_department: string; followed_by: string};
const CURRENT_YEAR = new Date().getUTCFullYear();
const YOUNG_YEARS = Array.from({length: 22}, (_, i) => CURRENT_YEAR - i);

/** « Modifier mes informations » : la personne corrige elle-même sa fiche, sur son propre appareil. */
export default function SelfEdit({token, onSaved, autoOpen = false, prominent = false}: {prominent?: boolean; token: string; onSaved?: (first: string) => void; autoOpen?: boolean}) {
  const [values, setValues] = useState<Fields | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  // Confirmation de l'e-mail (redemandée après 15 minutes) : action à reprendre une fois confirmé.
  const [askEmail, setAskEmail] = useState<null | 'open' | 'save'>(null);
  const [email, setEmail] = useState('');

  // Bouton affiché après une validation : il indique ce qui manque encore sur la fiche.
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => {
    if (!prominent) return;
    let live = true;
    const read = () => { fetch('/api/me' + (token ? '?token=' + encodeURIComponent(token) : ''), {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((b) => { if (live) setMissing(b?.person?.missing || []); }).catch(() => {}); };
    read();
    window.addEventListener(INFO_CHANGED, read);
    return () => { live = false; window.removeEventListener(INFO_CHANGED, read); };
  }, [prominent, token]);

  async function open() {
    setBusy(true); setError(''); setSaved(false);
    try {
      const r = await fetch('/api/me?full=1' + (token ? '&token=' + encodeURIComponent(token) : ''), {cache: 'no-store'});
      const b = (await r.json()) as {person?: Record<string, string | number | null>; error?: string; needsEmail?: boolean};
      if (b.needsEmail) { setAskEmail('open'); return; }
      if (!r.ok || !b.person) throw Error(b.error || 'Fiche introuvable.');
      const p = b.person;
      setValues({status: String(p.status ?? ''), inviter: String(p.inviter ?? ''), first: String(p.first ?? ''), last: String(p.last ?? ''), email: String(p.email ?? ''), phone: String(p.phone ?? ''), city: String(p.city ?? ''), department: String(p.department ?? ''), birthday_day: p.birthday_day ? String(p.birthday_day) : '', birthday_month: p.birthday_month ? String(p.birthday_month) : '', birthday_year: p.birthday_year ? String(p.birthday_year) : '', age_range: p.age_range ? String(p.age_range) : '', vehicle: p.vehicle ? String(p.vehicle) : '', serves: p.serves ? String(p.serves) : '', service_department: p.service_department ? String(p.service_department) : '', followed_by: p.followed_by ? String(p.followed_by) : ''});
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  // Page « Mes informations » : le formulaire s'ouvre directement.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!autoOpen) return; const t = setTimeout(() => void open(), 0); return () => clearTimeout(t); }, [autoOpen]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/me', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, action: 'verify', email})});
      const b = (await r.json()) as {error?: string};
      if (!r.ok) throw Error(b.error || 'Vérification impossible.');
      const next = askEmail; setAskEmail(null); setEmail('');
      if (next === 'open') await open();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!values) return;
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/me', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, ...values})});
      const b = (await r.json()) as {error?: string; needsEmail?: boolean};
      if (b.needsEmail) { setAskEmail('save'); return; }
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      setSaved(true); setValues(null); window.dispatchEvent(new Event(INFO_CHANGED)); onSaved?.(values.first);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((v) => (v ? {...v, [k]: e.target.value} : v));
  const fields: [keyof Fields, string, string, string?][] = [['first', 'Prénom', 'text', 'given-name'], ['last', 'Nom', 'text', 'family-name'], ['email', 'E-mail', 'email', 'email'], ['phone', 'Téléphone', 'tel', 'tel'], ['city', 'Ville', 'text'], ['department', 'Code postal', 'text', 'postal-code']];

  const emailPrompt = askEmail && (
    <form className="registration-form self-edit-verify" onSubmit={verify}>
      <h2><Pencil size={18}/> Confirme ton e-mail</h2>
      <p className="children-intro">{askEmail === 'save' ? 'Par sécurité, confirme de nouveau ton e-mail pour enregistrer (au-delà de 15 minutes).' : 'Par sécurité, confirme l’e-mail de ta fiche avant de la modifier. Tu ne le redonneras pas pendant 15 minutes.'}</p>
      <label>E-mail donné à l’inscription<input required type="email" maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}/></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}><Check size={16}/> {busy ? 'Vérification…' : askEmail === 'save' ? 'Confirmer, puis enregistrer à nouveau' : 'Confirmer'}</button>
      <button type="button" className="text-link" onClick={() => { setAskEmail(null); setError(''); }}>Annuler</button>
    </form>
  );
  if (askEmail === 'open') return emailPrompt;

  if (!values) return (
    <div className="self-edit">
      {saved && <p className="children-notice" role="status"><Check size={16}/> Tes informations ont été mises à jour. Merci !</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {prominent && missing.length > 0 && <p className="self-edit-missing"><strong>Ta fiche n’est pas complète.</strong> {missingSentence(missing)}</p>}
      <button type="button" className={prominent ? 'secondary self-edit-button' : 'text-link self-edit-open'} disabled={busy} onClick={open}><Pencil size={14}/> {busy ? 'Chargement…' : prominent ? 'Modifier ou compléter mes informations' : 'Modifier mes informations'}</button>
    </div>
  );

  return (
    <>{askEmail === 'save' && emailPrompt}
    <form className="registration-form self-edit-form" onSubmit={save}>
      <h2><Pencil size={18}/> Mes informations</h2>
      <p className="children-intro">Complète ce qui manque et corrige ce qui a changé. Ces informations restent visibles uniquement par toi et par les responsables.</p>
      {(() => { const requireYear = YOUNG_AGE_RANGES.includes(values.age_range); return (
      <>
      <div className="form-grid">
        {fields.map(([k, label, type, auto]) => <label key={k}>{label}<input type={type} inputMode={k === 'department' ? 'numeric' : undefined} required maxLength={200} autoComplete={auto} value={values[k]} onChange={set(k)}/></label>)}
        <label>{requireYear ? 'Naissance · jour' : 'Anniversaire · jour'}<select value={values.birthday_day} onChange={set('birthday_day')} required={!!values.birthday_month || requireYear}><option value="">—</option>{Array.from({length: 31}, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
        <label>{requireYear ? 'Naissance · mois' : 'Anniversaire · mois'}<select value={values.birthday_month} onChange={set('birthday_month')} required={!!values.birthday_day || requireYear}><option value="">—</option>{BIRTH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
        {requireYear && <label>Naissance · année<select value={values.birthday_year} onChange={set('birthday_year')} required><option value="">—</option>{YOUNG_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>}
      </div>
      <label>Tranche d’âge<select value={values.age_range} onChange={set('age_range')}><option value="">Non renseignée</option>{isOldRange(values.age_range) && <option value={values.age_range}>{values.age_range} (ancienne tranche, à préciser)</option>}{AGE_RANGES.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
      </>
      ); })()}
      <VehicleField value={values.vehicle} onChange={(v) => setValues((x) => (x ? {...x, vehicle: v} : x))}/>
      <ServiceField value={values.serves} department={values.service_department} onChange={(s, d) => setValues((x) => (x ? {...x, serves: s, service_department: d} : x))}/>
      <FollowedByField value={values.followed_by} onChange={(v) => setValues((x) => (x ? {...x, followed_by: v} : x))}/>
      {hasInviter(values.status) && <InvitedByField value={values.inviter} onChange={(v) => setValues((x) => (x ? {...x, inviter: v} : x))}/>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button className="primary" disabled={busy}><Check size={16}/> {busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => setValues(null)}>Annuler</button>
      </div>
    </form></>
  );
}
