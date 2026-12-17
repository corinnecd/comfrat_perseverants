'use client';
import MyPoints from '../my-points';
import EditCatchUp from '../edit-catch-up';
import {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, Pencil, X} from 'lucide-react';
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog';
import SelfEdit from '../self-edit';

type Match = {first: string; last: string; phoneEnd: string; emailHint?: string};

/**
 * « Modifier mes informations » sans scanner sa présence (lien direct à partager par WhatsApp).
 * Téléphone reconnu : le formulaire s'ouvre tout de suite. Sinon : prénom + nom + e-mail,
 * fenêtre « C'est bien toi ? », puis le formulaire. Aucune présence n'est enregistrée.
 */
export default function MesInformationsPage() {
  const [state, setState] = useState<'loading' | 'find' | 'edit' | 'saved'>('loading');
  const [pointsKey, setPointsKey] = useState(0);
  const [who, setWho] = useState('');
  const [token, setToken] = useState('');
  const [first, setFirst] = useState(''), [last, setLast] = useState(''), [email, setEmail] = useState('');
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/me', {cache: 'no-store'}).then(async (r) => {
      const b = (await r.json().catch(() => ({}))) as {person?: {first?: string}};
      if (!live) return;
      if (r.ok && b.person) { setWho(b.person.first || ''); setState('edit'); } else setState('find');
    }).catch(() => { if (live) setState('find'); });
    return () => { live = false; };
  }, []);

  const lookup = (link: boolean) => fetch('/api/checkin/retrouver', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({first, last, email, link, purpose: 'edit'})});

  async function find(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await lookup(false);
      const b = (await r.json()) as {match?: Match; error?: string};
      if (!r.ok || !b.match) throw Error(b.error || 'Fiche introuvable.');
      setMatch(b.match);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function itsMe() {
    setBusy(true); setError('');
    try {
      const r = await lookup(true);
      const b = (await r.json()) as {first?: string; token?: string; error?: string};
      if (!r.ok || !b.token) throw Error(b.error || 'Fiche introuvable.');
      setMatch(null); setToken(b.token); setWho(b.first || first); setState('edit');
    } catch (err) { setMatch(null); setError((err as Error).message); } finally { setBusy(false); }
  }
  async function notMe() {
    await fetch('/api/checkin/forget', {method: 'POST'}).catch(() => null);
    setWho(''); setToken(''); setState('find');
  }

  return (
    <main className="welcome-page">
      <header><a href="/"><ArrowLeft size={17}/> Accueil</a><span>COM’FRAT</span></header>
      <section className="welcome-card my-info">
        <div className="welcome-brand"><img className="welcome-logo" src="/logo-perseverants.webp" alt="Les Persévérants"/><p className="eyebrow">Les Persévérants</p></div>
        {state === 'loading' && <p className="welcome-hint">Chargement…</p>}

        {state === 'find' && <>
          <h1>Mes informations</h1>
          <p>Complétez ou corrigez votre fiche à tout moment, sans scanner votre présence.</p>
          <form className="registration-form" onSubmit={find}>
            <label>Prénom<input required maxLength={200} autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)}/></label>
            <label>Nom<input required maxLength={200} autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)}/></label>
            <label>E-mail donné à l’inscription<input required type="email" maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}/></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Recherche…' : 'Continuer'} <ArrowRight size={17}/></button>
            <p className="welcome-hint">Pas encore inscrit·e ? <a href="/rejoindre">Inscrivez-vous en scannant le QR du dimanche</a>.</p>
          </form>
        </>}

        {state === 'edit' && <>
          <h1>{who ? `Bonjour ${who} !` : 'Mes informations'}</h1>
          <p>Vérifiez et complétez vos informations, puis enregistrez. Aucune présence n’est enregistrée ici.</p>
          <SelfEdit token={token} autoOpen onSaved={(name) => { setWho(name); setState('saved'); }}/>
          <MyPoints token={token || undefined}/>
          <button type="button" className="text-link not-me" onClick={() => void notMe()}>Ce n’est pas vous{who ? `, ${who}` : ''} ? Changer de personne</button>
        </>}

        {state === 'saved' && <>
          <h1>Merci {who} !</h1>
          <p className="children-notice" role="status"><Check size={16}/> Vos informations sont enregistrées.</p>
          <EditCatchUp token={token || undefined} onDone={() => setPointsKey((k) => k + 1)}/>
          <div className="my-info-actions">
            <button type="button" className="secondary" onClick={() => setState('edit')}><Pencil size={16}/> Modifier à nouveau</button>
            <a className="primary" href="/">Retour à l’accueil</a>
          </div>
          <MyPoints token={token || undefined} refreshKey={pointsKey}/>
        </>}
      </section>

      <Dialog open={!!match} onOpenChange={(o) => { if (!o && !busy) setMatch(null); }}>
        <DialogContent className="app-dialog its-me-dialog">
          <DialogTitle>C’est bien toi ?</DialogTitle>
          <DialogDescription>Vérifie que c’est bien ta fiche avant de la modifier.</DialogDescription>
          {match && <div className="its-me-card">
            <strong>{match.first} {match.last.toUpperCase()}</strong>
            {match.phoneEnd ? <small>Téléphone se terminant par •• {match.phoneEnd}</small> : match.emailHint ? <small>E-mail : {match.emailHint}</small> : null}
          </div>}
          <button type="button" className="primary confirm-button" disabled={busy} onClick={() => void itsMe()}><Check size={18}/> {busy ? 'Ouverture…' : 'Oui, c’est bien moi'}</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setMatch(null)}><X size={16}/> Non, ce n’est pas moi</button>
        </DialogContent>
      </Dialog>
    </main>
  );
}
