'use client';
import {useEffect, useState} from 'react';
import type {PersonSummary} from './assiduity';

/** Encart « Mes points » : les points d’assiduité de la saison, la série en cours et les badges. */
export default function MyPoints({token, refreshKey}: {token?: string; refreshKey?: unknown}) {
  const [data, setData] = useState<{first: string; summary: PersonSummary} | null>(null);

  useEffect(() => {
    let live = true;
    const q = token ? '?token=' + encodeURIComponent(token) : '';
    fetch('/api/me/assiduite' + q, {cache: 'no-store'}).then(async (r) => {
      if (!r.ok) return;
      const b = (await r.json()) as {first?: string; summary?: PersonSummary; hidden?: boolean};
      if (live && b.summary && !b.hidden) setData({first: b.first || '', summary: b.summary});
    }).catch(() => {});
    return () => { live = false; };
  }, [token, refreshKey]);

  if (!data) return null;
  const s = data.summary;
  const pts = (n: number) => `${n} point${n > 1 ? 's' : ''}`;
  const cheer = s.points === 0 ? 'Ta première présence te rapportera ton premier point !'
    : s.streak >= 3 ? `${s.streak} dimanches d’affilée, bravo !` : 'Continue, chaque présence compte !';
  return (
    <section className="my-points" aria-label="Mes points d’assiduité">
      <div className="my-points-head">
        <span className="my-points-star" aria-hidden="true">⭐</span>
        <div>
          <p className="my-points-kicker">Mon assiduité · saison {s.season}</p>
          <p className="my-points-total"><strong>{pts(s.points)}</strong> sur {s.possible} rencontre{s.possible > 1 ? 's' : ''}</p>
        </div>
      </div>
      <ul className="my-points-by">
        <li><span aria-hidden="true">⛪</span> Dimanche <b>{s.by.dimanche.points}/{s.by.dimanche.possible}</b></li>
        <li><span aria-hidden="true">📖</span> Lundi <b>{s.by.lundi.points}/{s.by.lundi.possible}</b></li>
        <li><span aria-hidden="true">🙏</span> Samedi <b>{s.by.samedi.points}/{s.by.samedi.possible}</b></li>
      </ul>
      {s.badges.length > 0 && <ul className="my-points-badges">
        {s.badges.map((b) => <li key={b.label} title={b.description}><span aria-hidden="true">{b.emoji}</span> {b.label}</li>)}
      </ul>}
      <p className="my-points-cheer">{cheer}</p>
    </section>
  );
}
