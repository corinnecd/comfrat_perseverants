'use client';
import {useEffect, useRef, useState} from 'react';
import {CULTE_LINK} from './groupe-text';

const REFUSED = {either: 'Ce QR ne correspond pas au pointage de la Com’Frat.', personal: 'Présentez un QR personnel des Persévérants.', culte: 'Ce n’est pas le QR du culte. Scanne le QR du culte, ou un QR personnel.'};
/**
 * Lecture d'un QR avec la caméra. `personal` : QR personnel seulement. `culte` : QR du culte (`onCulte`) ou QR personnel (`onToken`).
 * `auto` : la caméra s'allume sans deuxième bouton.
 */
export default function Scanner({purpose = 'either', onToken, onCulte, auto = false}: {purpose?: 'either' | 'personal' | 'culte'; onToken?: (token: string) => void; onCulte?: () => void; auto?: boolean}) {
  const video = useRef<HTMLVideoElement>(null), controls = useRef<{stop: () => void} | null>(null), run = useRef(0);
  const [error, setError] = useState(''), [active, setActive] = useState(auto);
  // Un seul résultat par lecture, et la caméra s'éteint même si l'écran est quitté pendant son démarrage.
  const stop = () => { run.current++; controls.current?.stop(); controls.current = null; };

  function read(text: string) {
    try {
      const url = new URL(text), own = url.searchParams.get('token'), session = url.searchParams.get('session'), culte = url.pathname === '/culte' && (url.origin === location.origin || url.href.startsWith(CULTE_LINK));
      const personal = url.pathname === '/accueil' && !!own, sunday = url.pathname === '/accueil' && !!session;
      const accepted = purpose === 'personal' ? personal : purpose === 'culte' ? personal || culte : personal || sunday || culte;
      if ((url.origin !== location.origin && !culte) || !accepted) { setError(purpose === 'culte' && sunday ? 'C’est le QR de la Com’Frat. Scanne le QR du culte.' : REFUSED[purpose]); return; }
      stop();
      if (culte && onCulte) { setActive(false); onCulte(); return; }
      if (onToken && personal) { setActive(false); onToken(own!); return; }
      if (sunday) url.searchParams.set('kiosk', '1');
      location.assign(url.pathname + url.search);
    } catch { setError(REFUSED[purpose]); }
  }
  async function start() {
    stop();
    const mine = run.current;
    setError(''); setActive(true);
    try {
      const {BrowserQRCodeReader} = await import('@zxing/browser');
      if (mine !== run.current) return;
      const c = await new BrowserQRCodeReader().decodeFromVideoDevice(undefined, video.current!, (result) => { if (result && mine === run.current) read(result.getText()); });
      if (mine !== run.current) c.stop(); else controls.current = c;
    } catch {
      if (mine !== run.current) return;
      setError(purpose === 'culte' ? 'Caméra indisponible ou accès refusé. Autorise la caméra puis réessaie, ou valide sans scanner.' : 'Caméra indisponible ou accès refusé. Vous pouvez utiliser l’appareil photo de votre téléphone ou demander l’aide de l’équipe d’accueil.');
      setActive(false);
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const t = auto ? setTimeout(() => void start(), 0) : undefined; return () => { clearTimeout(t); stop(); }; }, []);
  return <div className="scanner-panel"><video className="scanner-video" ref={video} hidden={auto && !active} muted playsInline/>{!active && <button type="button" className="primary" onClick={() => void start()}>{auto ? 'Réessayer' : 'Activer la caméra'}</button>}{error && <p className="scan-error" role="alert">{error}</p>}</div>;
}
