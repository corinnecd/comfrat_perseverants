'use client';
import {useEffect, useState} from 'react';
import {ArrowLeft, Download, MessageSquare, ShieldCheck} from 'lucide-react';
import {downloadImage} from '../../download-image';
import {CULTE_LINK} from '../../groupe-text';

const TEXT = `Les Persévérants : tu es au culte ce dimanche ? Enregistre ta présence ici, dès 6 h 👉 ${CULTE_LINK}`;
/** QR permanent du culte : la même image sert tous les dimanches, dans le groupe WhatsApp ou imprimée. */
export default function CulteQr() {
  const [image, setImage] = useState('');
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
        <h1>Présence au culte</h1>
        <p className="qr-display-lede">Ouvert chaque dimanche dès 6 h, jusqu’au lundi minuit.</p>
        {image && <div className="qr-display-code"><img src={image} alt="QR du culte"/></div>}
        <div className="culte-poster">
          <button type="button" className="primary" disabled={!image} onClick={() => void downloadImage(image, 'qr-culte-perseverants.png')}><Download size={16}/> Enregistrer le QR</button>
          <a className="secondary" href={'https://wa.me/?text=' + encodeURIComponent(TEXT)} target="_blank" rel="noopener noreferrer"><MessageSquare size={16}/> Envoyer le lien sur WhatsApp</a>
        </div>
        <div className="qr-display-foot"><ShieldCheck size={16}/> Le même QR et le même lien tous les dimanches</div>
      </section>
      <footer>Chaque personne compte. Vous aussi.</footer>
    </main>
  );
}
