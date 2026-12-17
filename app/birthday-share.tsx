'use client';
import {useState} from 'react';
import {Copy, ImageDown, MessageSquare, Share2} from 'lucide-react';


export type ShareItem = {name: string; when: string; detail: string; follow: string};

/** Message WhatsApp (*gras*, _italique_) des anniversaires. */
export function birthdayText({kicker, title, celebrants, upcoming, past}: {kicker: string; title: string; celebrants: ShareItem[]; upcoming: ShareItem[]; past: ShareItem[]}) {
  const line = (x: ShareItem) => `• *${x.name}* — ${x.when}${x.detail ? ` (${x.detail})` : ''}${x.follow ? `\n   _${x.follow}_` : ''}`;
  const parts = [`🎉 *Anniversaires — Les Persévérants*`, `_${kicker}_`, '', `*${title}*`];
  if (celebrants.length) parts.push(...celebrants.map(line));
  parts.push('', '*Prochains anniversaires (30 jours)*', ...(upcoming.length ? upcoming.map(line) : ['_Aucun_']));
  if (past.length) parts.push('', '*Anniversaires passés (7 derniers jours)*', ...past.map(line));
  parts.push('', 'Un petit mot, même en retard, fait toujours plaisir 💛');
  return parts.join('\n');
}

/** Photographie la page Anniversaires telle qu'elle s'affiche (sans les boutons de partage). */
export async function captureNode(node: HTMLElement): Promise<Blob> {
  const {toBlob} = await import('html-to-image');
  // Pendant la photo : animations figées (sinon certains éléments sont capturés invisibles).
  node.classList.add('is-capturing');
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const options = {
      pixelRatio: 2,
      backgroundColor: '#f6efe4',
      // Sans <source> pour que la photo du bandeau soit bien intégrée (les boutons de partage sont masqués par .is-capturing).
      filter: (el: Node) => !(el instanceof HTMLElement && el.tagName === 'SOURCE'),
    };
    // Premier passage « à blanc » : le navigateur charge polices et images (sinon des blocs peuvent manquer).
    await toBlob(node, options).catch(() => null);
    const blob = await toBlob(node, options);
    if (!blob) throw Error('Image impossible.');
    return blob;
  } finally {
    node.classList.remove('is-capturing');
  }
}

/** Boutons de partage des anniversaires (image ou texte) vers WhatsApp ou ailleurs. */
export default function BirthdayShare(props: {targetId: string; kicker: string; title: string; celebrants: ShareItem[]; upcoming: ShareItem[]; past: ShareItem[]}) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const text = birthdayText(props);
  async function shareImage() {
    setBusy(true); setNote('');
    try {
      const node = document.getElementById(props.targetId);
      if (!node) throw Error('Page introuvable.');
      const blob = await captureNode(node);
      const file = new File([blob], 'anniversaires-perseverants.png', {type: 'image/png'});
      if (typeof navigator !== 'undefined' && navigator.canShare?.({files: [file]})) {
        await navigator.share({files: [file], title: 'Anniversaires — Les Persévérants', text: 'Les anniversaires de la Famille des Persévérants 🎉'});
      } else {
        const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
        setNote('Image téléchargée : vous pouvez l’envoyer dans WhatsApp comme une photo.');
      }
    } catch (e) { if ((e as Error).name !== 'AbortError') setNote('Partage impossible : ' + (e as Error).message); } finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setNote('Texte copié : collez-le dans WhatsApp.'); } catch { setNote('Copie impossible sur cet appareil.'); }
  }
  return (
    <div className="birthday-share">
      <span className="birthday-share-label"><Share2 size={16}/> Partager les anniversaires</span>
      <button type="button" className="primary" disabled={busy} onClick={() => void shareImage()}><ImageDown size={16}/> {busy ? 'Préparation…' : 'Partager l’image'}</button>
      <a className="secondary" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><MessageSquare size={16}/> Texte WhatsApp</a>
      <button type="button" className="secondary" onClick={() => void copy()}><Copy size={16}/> Copier le texte</button>
      {note && <small className="birthday-share-note" role="status">{note}</small>}
    </div>
  );
}
