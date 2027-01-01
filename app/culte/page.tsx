import {ArrowLeft, ArrowRight} from 'lucide-react';
import CulteButton from '../culte-button';

/** Page du lien et du QR envoyés dans le groupe WhatsApp : la personne enregistre sa présence au culte. */
export default function CultePage() {
  return (
    <main className="welcome-page">
      <header><a href="/"><ArrowLeft size={17}/> Accueil</a><span>COM’FRAT</span></header>
      <section className="welcome-card">
        <div className="welcome-brand"><img className="welcome-logo" src="/logo-perseverants.webp" alt="Les Persévérants"/><p className="eyebrow">Les Persévérants · Culte du dimanche</p></div>
        <CulteButton page/>
        <a className="text-link" href="/accueil">Retour à l’accueil <ArrowRight size={16}/></a>
      </section>
    </main>
  );
}
