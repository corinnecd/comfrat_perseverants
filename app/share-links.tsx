'use client';
import {useState} from 'react';
import {Check, Copy, MessageSquare, Share2} from 'lucide-react';

const SITE = 'comfratperseverants.vercel.app/';
const LINKS = [["rejoindre", "Présence et inscription", "Com’Frat Les Persévérants : enregistrez votre présence ici"], ["culte", "Présence au culte (dimanche)", "Les Persévérants : tu es au culte ce dimanche ? Enregistre ta présence ici, dès 6 h"], ["mes-informations", "Mes informations", "Com’Frat Les Persévérants : pensez à compléter vos informations (anniversaire, suivi par…)"], ["en-ligne", "En ligne", "Les Persévérants en ligne : validez votre présence ici"], ["suivi", "Suivi (piliers)", "Piliers : remplissez le suivi de vos NA et NC ici"]] as const;
/** Les liens à envoyer, regroupés derrière un seul bouton. */
export default function ShareLinks({onError}: {onError: (message: string) => void}) {
  const [copied, setCopied] = useState('');
  async function copy(page: string) {
    try { await navigator.clipboard.writeText('https://' + SITE + page); setCopied(page); window.setTimeout(() => setCopied(''), 2500); }
    catch { onError('Copie impossible. Appuyez longuement sur le lien pour le copier.'); }
  }
  return (
    <details className="share-links">
      <summary><Share2 size={17}/> Partager un lien</summary>
      <ul>{LINKS.map(([page, label, text]) => <li key={page}>
        <div><strong>{label}</strong><a href={'/' + page} target="_blank" rel="noopener">{SITE + page}</a></div>
        <div className="share-actions"><button type="button" onClick={() => void copy(page)}>{copied === page ? <><Check size={15}/> Copié !</> : <><Copy size={15}/> Copier</>}</button>
          <a href={'https://wa.me/?text=' + encodeURIComponent(`${text} 👉 https://${SITE}${page}`)} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> WhatsApp</a></div>
      </li>)}</ul>
    </details>
  );
}
