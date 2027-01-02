'use client';
import {useCallback, useEffect, useState} from 'react';
import {ArrowRight, Camera, Check, Church, UserPlus} from 'lucide-react';
import AlreadyRegistered from './already-registered';
import Scanner from './scanner';
import SelfEdit from './self-edit';
import {dateLabel, parisDay} from './dates';

type Info = {day: string; open: boolean; soon: boolean; opensAt: string; comfrat: boolean; first: string | null; done: boolean; atComfrat: boolean};

/**
 * « Je valide ma présence au culte du … » : chaque dimanche de 6 h au lundi minuit, en un appui.
 * Même bouton à l'accueil et sur /culte (`page`), la page du lien et du QR envoyés dans le groupe WhatsApp.
 * L'appareil photo n'est proposé qu'en dernier recours. Cette présence ne donne pas de point.
 */
export default function CulteButton({page = false, onReady}: {page?: boolean; onReady?: () => void}) {
  const [info, setInfo] = useState<Info | null>(null), [failed, setFailed] = useState(false);
  const [scan, setScan] = useState(false);
  const [name, setName] = useState(''), [used, setUsed] = useState(''), [helped, setHelped] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = useCallback((e?: Event) => {
    // Premier chargement toujours fait ; ensuite, seulement quand l'écran est visible.
    if (e && document.visibilityState === 'hidden') return;
    fetch('/api/culte', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : Promise.reject())).then((b: Info) => { setInfo(b); setFailed(false); }).catch(() => setFailed(true)).finally(() => onReady?.());
  }, [onReady]);
  useEffect(() => {
    load();
    document.addEventListener('visibilitychange', load);
    return () => document.removeEventListener('visibilitychange', load);
  }, [load]);
  // Application ouverte avant 6 h : le bouton apparaît tout seul à l'ouverture.
  useEffect(() => {
    if (!info?.soon) return;
    const t = setTimeout(() => load(), Math.max(5000, Date.parse(info.opensAt) - Date.now() + 1000));
    return () => clearTimeout(t);
  }, [info, load]);

  if (!info) return page ? <p role="status">{failed ? 'Service indisponible. Réessaie dans un instant.' : 'Un instant…'}</p> : null;
  const today = info.day === parisDay(), when = dateLabel(info.day, {weekday: 'long', day: 'numeric', month: 'long'});
  const short = dateLabel(info.day, {day: 'numeric', month: 'long'}), label = `JE VALIDE MA PRÉSENCE AU CULTE DU ${short.toUpperCase()}`;
  if (info.soon) return <section className="culte-card"><p><Church size={20}/><span><strong>Culte du {when}</strong><small>Le scan des présences ouvre ce matin à 6 h.</small></span></p></section>;
  if (!info.open) return page ? <section className="culte-card"><p><Church size={20}/><span><strong>Le scan du culte est fermé</strong><small>Il ouvre chaque dimanche à 6 h, jusqu’au lundi minuit.</small></span></p></section> : null;

  async function save({token, help}: {token?: string; help?: boolean} = {}) {
    setBusy(true); setError(''); setHelped('');
    try {
      const r = await fetch('/api/culte', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, day: info!.day})});
      const b = (await r.json()) as {first?: string; error?: string};
      if (!r.ok) throw Error(b.error || 'Enregistrement impossible.');
      if (help) setHelped(b.first || ''); else { setName(b.first || ''); setUsed(token || ''); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); setScan(false); }
  }
  if (name || info.done) return <><p className="culte-done" role="status"><Check size={18}/> <span>{name ? `Merci ${name}, ta` : 'Ta'} présence au culte du {when} est enregistrée.</span></p><SelfEdit prominent token={used}/></>;
  // Présent·e à la Com'Frat : ce dimanche est déjà compté.
  if (info.atComfrat && !page) return null;
  const scanned = () => { if (info.first) void save(); else if (page) setScan(false); else location.assign('/culte'); };
  return (
    <section className="culte-card">
      <p><Church size={20}/><span><strong>Culte du {when}</strong><small>{!today ? 'Tu étais au culte ? Tu peux encore l’enregistrer jusqu’à lundi minuit.' : page ? (info.first ? `Bonjour ${info.first}, appuie sur le bouton pour enregistrer ta présence.` : 'Dis-nous qui tu es pour enregistrer ta présence.') : 'Appuie sur le bouton pour enregistrer ta présence.'}</small></span></p>
      {helped && <p className="culte-helped" role="status">La présence de {helped} au culte est enregistrée.</p>}
      {info.first ? <button type="button" className="primary culte-main" disabled={busy} onClick={() => void save()}><Check size={22}/> {busy ? 'Enregistrement…' : label}</button>
        : page ? <><AlreadyRegistered openLabel={`Déjà inscrit·e : je valide ma présence au culte du ${short}`} onFound={(_first, token) => save({token})}/><a className="text-link" href="/accueil?new=1&culte=1"><UserPlus size={16}/> C’est ma première inscription <ArrowRight size={16}/></a></>
        : <a className="primary culte-main" href="/culte"><Check size={22}/> {label}</a>}
      {scan && <Scanner purpose="culte" auto onCulte={scanned} onToken={(token) => void save({token, help: true})}/>}
      <button type="button" className="text-link culte-camera" disabled={busy} onClick={() => { setError(''); setHelped(''); setScan(!scan); }}><Camera size={15}/> {scan ? 'Fermer l’appareil photo' : 'En dernier recours : utiliser l’appareil photo'}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
