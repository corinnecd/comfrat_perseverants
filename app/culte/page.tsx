'use client';
import {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import CulteButton from '../culte-button';

/** Page ouverte par le QR du culte (appareil photo du téléphone) : la personne confirme sa présence. */
export default function CultePage() {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setCode(new URLSearchParams(location.search).get('c') || ''), 0); return () => clearTimeout(t); }, []);
  return (
    <main className="welcome-page">
      <header><a href="/"><ArrowLeft size={17}/> Accueil</a><span>COM’FRAT</span></header>
      <section className="welcome-card culte-page">
        <div className="welcome-brand"><img className="welcome-logo" src="/logo-perseverants.webp" alt="Les Persévérants"/><p className="eyebrow">Les Persévérants · Culte du dimanche</p></div>
        {code !== null && <CulteButton page code={code}/>}
        <a className="text-link" href="/accueil">Retour à l’accueil <ArrowRight size={16}/></a>
      </section>
    </main>
  );
}
