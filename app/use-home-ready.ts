'use client';
import {useEffect, useMemo, useState} from 'react';

const PARTS = ['nom', 'images', 'culte', 'enligne', 'pilier', 'invitation'] as const;
type Part = (typeof PARTS)[number];
const IMAGES = ['/logo-perseverants.webp', '/communion-fraternelle.webp'];
/** Au-delà, la page s'affiche avec ce qui est arrivé : une information lente ne bloque jamais l'accueil. */
const MAX_WAIT = 4000;

/** Accueil affiché en une seule fois : chaque partie signale qu'elle est prête (`home.culte()`…), `ready` dit si tout y est. */
export function useHomeReady() {
  const [done, setDone] = useState<readonly Part[]>([]), [late, setLate] = useState(false);
  const mark = useMemo(() => Object.fromEntries(PARTS.map((p) => [p, () => setDone((d) => (d.includes(p) ? d : [...d, p]))])) as Record<Part, () => void>, []);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), MAX_WAIT);
    void Promise.allSettled(IMAGES.map((src) => { const i = new Image(); i.src = src; return i.decode(); })).then(mark.images);
    return () => clearTimeout(t);
  }, [mark]);
  return {...mark, ready: (needed: readonly Part[]) => late || needed.every((p) => done.includes(p))};
}
