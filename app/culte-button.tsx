'use client';
import {useCallback, useEffect, useState} from 'react';
import {ArrowRight, Check, Church, ScanLine, UserPlus} from 'lucide-react';
import AlreadyRegistered from './already-registered';
import Scanner from './scanner';
import SelfEdit from './self-edit';
import {dateLabel, parisDay} from './dates';

type Info = {day: string; open: boolean; soon: boolean; opensAt: string; comfrat: boolean; first: string | null; done: boolean; atComfrat: boolean; valid?: boolean};

/**
 * « Enregistrer ma présence au culte » : chaque dimanche de 8 h au lundi minuit, en scannant le QR du culte.
 * `code` : le QR a déjà été lu (page /culte ouverte par l'appareil photo), il reste à confirmer.
 * Sans caméra, la personne peut toujours valider sans scanner. Cette présence ne donne pas de point.
 */
export default function CulteButton({code = '', page = false}: {code?: string; page?: boolean}) {
  const [info, setInfo] = useState<Info | null>(null), [failed, setFailed] = useState(false);
  const [scan, setScan] = useState(false), [other, setOther] = useState(false);
  const [name, setName] = useState(''), [used, setUsed] = useState(''), [helped, setHelped] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = useCallback(() => {
    if (document.visibilityState === 'hidden') return;
    fetch('/api/culte' + (code ? '?c=' + encodeURIComponent(code) : ''), {cache: 'no-store'}).then((r) => (r.ok ? r.json() : Promise.reject())).then((b: Info) => { setInfo(b); setFailed(false); }).catch(() => setFailed(true));
  }, [code]);
  useEffect(() => {
    load();
    document.addEventListener('visibilitychange', load);
    return () => document.removeEventListener('visibilitychange', load);
  }, [load]);
  // Application ouverte avant 8 h : le bouton apparaît tout seul à l'ouverture.
  useEffect(() => {
    if (!info?.soon) return;
    const t = setTimeout(load, Math.max(5000, Date.parse(info.opensAt) - Date.now() + 1000));
    return () => clearTimeout(t);
  }, [info, load]);

  if (!info) return page ? <p role="status">{failed ? 'Service indisponible. Réessaie dans un instant.' : 'Un instant…'}</p> : null;
  const today = info.day === parisDay(), when = dateLabel(info.day, {weekday: 'long', day: 'numeric', month: 'long'});
  if (info.soon) return <section className="culte-card"><p><Church size={20}/><span><strong>Culte du {when}</strong><small>Le scan des présences ouvre ce matin à 8 h.</small></span></p></section>;
  if (!info.open) return page ? <section className="culte-card"><p><Church size={20}/><span><strong>Le scan du culte est fermé</strong><small>Il ouvre chaque dimanche à 8 h, jusqu’au lundi minuit.</small></span></p></section> : null;

  async function save({token, qr, help}: {token?: string; qr?: string; help?: boolean} = {}) {
    setBusy(true); setError(''); setHelped('');
    try {
      const r = await fetch('/api/culte', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, day: info!.day, code: qr})});
      const b = (await r.json()) as {first?: string; error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      if (help) setHelped(b.first || ''); else { setName(b.first || ''); setUsed(token || ''); }
      setOther(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); setScan(false); }
  }
  const scanned = (qr: string) => { if (info.first) void save({qr}); else location.assign('/culte?c=' + encodeURIComponent(qr)); };

  if (name || info.done) return <><p className="culte-done" role="status"><Check size={18}/> <span>{name ? `Merci ${name}, ta` : 'Ta'} présence au culte du {when} est enregistrée.</span></p><SelfEdit prominent token={used}/></>;
  // Présent·e à la Com'Frat : ce dimanche est déjà compté.
  if (info.atComfrat && !page) return null;
  const read = !!code && info.valid !== false;
  const find = <AlreadyRegistered openLabel={read ? 'Déjà inscrit·e : je valide ma présence' : 'Déjà inscrit·e : valider sans scanner'} onFound={(_first, token) => save({token, qr: read ? code : undefined})}/>;
  return (
    <section className="culte-card">
      <p><Church size={20}/><span><strong>Culte du {when}</strong><small>{read ? (info.first ? `Bonjour ${info.first}, il ne te reste qu’à confirmer.` : 'QR bien lu. Dis-nous qui tu es.') : today ? 'Scanne le QR du culte pour enregistrer ta présence.' : 'Tu étais au culte ? Tu peux encore l’enregistrer jusqu’à lundi minuit.'}</small></span></p>
      {helped && <p className="culte-helped" role="status">La présence de {helped} au culte est enregistrée.</p>}
      {code && !read && <p className="form-error" role="alert">Ce QR est celui d’un autre dimanche. Scanne le QR du culte d’aujourd’hui.</p>}
      {read ? (info.first
        ? <button type="button" className="primary" disabled={busy} onClick={() => void save({qr: code})}><Check size={18}/> {busy ? 'Enregistrement…' : 'CONFIRMER MA PRÉSENCE AU CULTE'}</button>
        : <>{find}<a className="text-link" href={'/accueil?new=1&culte=' + encodeURIComponent(code)}><UserPlus size={16}/> C’est ma première inscription <ArrowRight size={16}/></a></>)
      : scan ? <><Scanner purpose="culte" auto onCulte={scanned} onToken={(token) => void save({token, help: true})}/><button type="button" className="text-link" onClick={() => setScan(false)}>Fermer la caméra</button></>
      : <button type="button" className="primary" disabled={busy} onClick={() => { setError(''); setHelped(''); setScan(true); }}><ScanLine size={20}/> {busy ? 'Enregistrement…' : 'ENREGISTRER MA PRÉSENCE AU CULTE'}</button>}
      {!read && (info.first ? <button type="button" className="text-link" disabled={busy} onClick={() => void save()}>Je n’arrive pas à scanner : valider sans QR</button>
        : other ? find : <button type="button" className="text-link" onClick={() => setOther(true)}>Je n’arrive pas à scanner : valider sans QR</button>)}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
