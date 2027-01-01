'use client';
import {useEffect, useState} from 'react';
import {ArrowLeft, Download, MessageSquare, ShieldCheck} from 'lucide-react';
import {downloadImage} from '../../download-image';
import {dateLabel} from '../../dates';
import {CULTE_LINK, culteQrDay} from '../../groupe-text';
import {useToday} from '../../use-today';

const load = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
/** Image à mettre dans le groupe : logo, date du culte, QR et lien. */
async function poster(qr: string, when: string) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, [logo, code] = await Promise.all([load('/logo-perseverants.webp'), load(qr)]);
  c.width = 1080; c.height = 1400;
  x.fillStyle = '#f8f0e5'; x.fillRect(0, 0, 1080, 1400);
  x.fillStyle = '#fffdf8'; x.strokeStyle = '#dcb968'; x.lineWidth = 4; x.beginPath(); x.roundRect(40, 40, 1000, 1320, 44); x.fill(); x.stroke();
  const h = 210, w = (logo.width / logo.height) * h; x.drawImage(logo, 540 - w / 2, 75, w, h);
  const line = (text: string, y: number, font: string, color: string) => { x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.fillText(text, 540, y, 920); };
  line('Présence au culte', 375, '700 72px Georgia, serif', '#001b35');
  line(`du ${when}`, 450, '700 50px Georgia, serif', '#9a5b12');
  x.drawImage(code, 190, 485, 700, 700);
  line('Ouvert dès 6 h, jusqu’au lundi minuit', 1240, '600 36px Arial, sans-serif', '#33526f');
  line(CULTE_LINK.replace('https://', ''), 1305, '700 38px Arial, sans-serif', '#001b35');
  return c.toDataURL('image/png');
}
/** QR permanent du culte, avec la date du prochain culte calculée automatiquement. */
export default function CulteQr() {
  const [image, setImage] = useState(''), [error, setError] = useState('');
  useToday(); // met la date à jour si la page reste ouverte
  const day = culteQrDay(), when = dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const text = `Les Persévérants : tu es au culte ce ${dateLabel(day, {weekday: 'long', day: 'numeric', month: 'long'})} ? Enregistre ta présence ici, dès 6 h 👉 ${CULTE_LINK}`;
  async function save() {
    setError('');
    try { await downloadImage(await poster(image, when), `qr-culte-${day}.png`); } catch { setError('Image indisponible. Réessaie dans un instant.'); }
  }
  useEffect(() => {
    let live = true;
    void import('qrcode').then((lib) => lib.toDataURL(CULTE_LINK, {width: 800, margin: 3, color: {dark: '#001b35', light: '#ffffff'}})).then((src) => { if (live) setImage(src); });
    return () => { live = false; };
  }, []);
  return (
    <main className="qr-display">
      <header><a href="/gestion"><ArrowLeft size={18}/> Espace responsable</a><img src="/logo-perseverants.webp" alt="Les Persévérants"/></header>
      <section className="qr-display-card">
        <p className="eyebrow">LES PERSÉVÉRANTS · CHAQUE DIMANCHE</p>
        <h1 suppressHydrationWarning>Présence au culte<br/>du {when}</h1>
        <p className="qr-display-lede">Ouvert dès 6 h, jusqu’au lundi minuit.</p>
        {image && <div className="qr-display-code"><img src={image} alt="QR du culte"/></div>}
        <div className="culte-poster">
          <button type="button" className="primary" disabled={!image} onClick={() => void save()}><Download size={16}/> Enregistrer l’image</button>
          <a className="secondary" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><MessageSquare size={16}/> Envoyer le lien sur WhatsApp</a>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="qr-display-foot"><ShieldCheck size={16}/> La date change toute seule · le QR et le lien restent les mêmes</div>
      </section>
      <footer>Chaque personne compte. Vous aussi.</footer>
    </main>
  );
}
