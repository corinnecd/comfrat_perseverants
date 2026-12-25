'use client';
import {lazy, Suspense, type ComponentType} from 'react';

const RELOADED = 'comfrat-recharge';
const memo = {get: () => { try { return sessionStorage.getItem(RELOADED); } catch { return '1'; } }, set: (v: string) => { try { if (v) sessionStorage.setItem(RELOADED, v); else sessionStorage.removeItem(RELOADED); } catch {} }};
/**
 * Rubrique téléchargée seulement à sa première ouverture.
 * Si le site a été mis à jour entre-temps, l'ancien fichier n'existe plus : la page se recharge une seule fois pour prendre la nouvelle version.
 */
export function lazyView<P extends object>(load: () => Promise<{default: ComponentType<P>}>) {
  const View = lazy(() => load().then((m) => { memo.set(''); return m; }, (error) => {
    if (memo.get()) throw error;
    memo.set('1'); window.location.reload();
    return new Promise<{default: ComponentType<P>}>(() => {});
  })) as unknown as ComponentType<P>;
  return function LazyView(props: P) { return <Suspense fallback={<p className="empty" role="status">Chargement…</p>}><View {...props}/></Suspense>; };
}
