'use client';
import {useEffect, useState} from 'react';
import {ArrowLeft, Clock, Download, RefreshCw, ShieldCheck} from 'lucide-react';
import {dateLabel} from '../../dates';
import {downloadImage} from '../../download-image';

type Qr = {day: string; open: boolean; code: string; error?: string};
/** QR du culte en plein écran. Celui du dimanche suivant s'affiche dès le mardi, pour pouvoir l'imprimer ou l'envoyer. */
export default function CulteQr() {
  const [qr, setQr] = useState<Qr | null>(null), [image, setImage] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    let live = true, timer: number | undefined;
    const refresh = async () => {
      try {
        const r = await fetch('/api/culte/qr', {cache: 'no-store'}), b = (await r.json()) as Qr;
        if (!r.ok) throw Error(b.error || 'QR indisponible');
        const lib = await import('qrcode'), src = await lib.toDataURL(location.origin + '/culte?c=' + encodeURIComponent(b.code), {width: 480, margin: 2, color: {dark: '#001b35', light: '#ffffff'}});
        if (live) { setQr(b); setImage(src); setError(''); }
      } catch (e) { if (live) setError((e as Error).message); } finally { if (live) timer = window.setTimeout(refresh, 15000); }
    };
    void refresh();
    return () => { live = false; window.clearTimeout(timer); };
  }, []);
  return (
    <main className="qr-display">
      <header><a href="/gestion"><ArrowLeft size={18}/> Espace responsable</a><img src="/logo-perseverants.webp" alt="Les Persévérants"/></header>
      <section className="qr-display-card">
        <p className="eyebrow">CULTE · LES PERSÉVÉRANTS</p>
        <h1>{qr ? `Culte du ${dateLabel(qr.day, {weekday: 'long', day: 'numeric', month: 'long'})}` : 'QR du culte'}</h1>
        <p className="qr-display-lede">Scannez pour enregistrer votre présence au culte.</p>
        {image ? <>
          <div className="qr-display-code"><img src={image} alt="QR du culte"/></div>
          {qr?.open ? <div className="qr-display-active"><span className="qr-live-dot"/> Scan ouvert jusqu’au lundi minuit</div> : <p className="qr-display-date"><Clock size={16}/> Le scan ouvrira dimanche à 8 h</p>}
          <button type="button" className="secondary" onClick={() => void downloadImage(image, `qr-culte-${qr?.day}.png`)}><Download size={16}/> Enregistrer le QR</button>
        </> : <div className="qr-display-state"><RefreshCw/><p>{error || 'Chargement du QR du culte…'}</p>{error && <small>La page réessaie automatiquement.</small>}</div>}
        <div className="qr-display-foot"><ShieldCheck size={16}/> Un nouveau QR chaque dimanche · à part de la Com’Frat</div>
      </section>
      <footer>Chaque personne compte. Vous aussi.</footer>
    </main>
  );
}
