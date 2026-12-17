'use client';
import {useEffect, useMemo, useState} from 'react';
import {ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, FileDown, FileSpreadsheet, ImageDown, MessageSquare, Printer, Send, Trophy} from 'lucide-react';
import {dateLabel, type Person} from './data';
import {
  ACTIVITIES, PERIOD_KINDS, badgesFor, onlineActivity, period, periodIndexOf, previousPeriod, ranking, seasonOf,
  type ActivityFilter, type Group, type Occurrence, type PeriodKind, type Presence, type RankRow,
} from './assiduity';
import {captureNode} from './birthday-share';
import {downloadTablePdf, pdfFileName} from './pdf-export';
import {downloadCsv, escapeHtml, openPrintWindow} from './print-window';

type OnlineEvent = {id: string; kind: string; day: string; attendees: string[]};
const MEDALS = ['🥇', '🥈', '🥉', '🎖️', '🎖️'];
const CONFETTI = ['#e5b54a', '#001b35', '#d9743a', '#4a9d6e', '#c9a2e0', '#e5b54a', '#4f7fbf', '#d9743a'];

/** Page « Assiduité » (responsables) : points, podium, top 10 et badges, par activité et par période. */
export default function AssiduityView({people, attendance, today}: {people: Person[]; attendance: {person: string; day: string}[]; today: string}) {
  const [online, setOnline] = useState<OnlineEvent[] | null>(null);
  const [group, setGroup] = useState<Group>('membres');
  const [activity, setActivity] = useState<ActivityFilter>('tout');
  const [kind, setKind] = useState<PeriodKind>('mois');
  const thisSeason = seasonOf(today);
  const [season, setSeason] = useState(thisSeason);
  const [index, setIndex] = useState(periodIndexOf('mois', today));
  const [showAll, setShowAll] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/api/en-ligne/stats', {cache: 'no-store'}).then(async (r) => {
      const b = (await r.json()) as {events?: OnlineEvent[]};
      if (live) setOnline(r.ok ? b.events || [] : []);
    }).catch(() => { if (live) setOnline([]); });
    return () => { live = false; };
  }, []);

  const {presences, occurrences} = useMemo(() => {
    const pres: Presence[] = attendance.map((a) => ({person: a.person, day: a.day, activity: 'dimanche'}));
    const occ: Occurrence[] = [...new Set(attendance.map((a) => a.day))].map((day) => ({day, activity: 'dimanche'}));
    for (const e of online || []) {
      const a = onlineActivity(e.kind);
      if (!a) continue;
      occ.push({day: e.day, activity: a});
      for (const id of e.attendees) pres.push({person: id, day: e.day, activity: a});
    }
    return {presences: pres, occurrences: occ};
  }, [attendance, online]);

  const seasons = useMemo(() => [...new Set([thisSeason, ...occurrences.map((o) => seasonOf(o.day))])].filter((s) => s <= thisSeason).sort(), [occurrences, thisSeason]);
  const ranked = useMemo(() => people.filter((p) => !p.to_complete), [people]);
  const p = period(kind, season, index);
  const prev = previousPeriod(kind, season, index);
  const rows = ranking({people: ranked, presences, occurrences, start: p.start, end: p.end, activity, group});
  const prevRank = new Map(ranking({people: ranked, presences, occurrences, start: prev.start, end: prev.end, activity, group}).filter((r) => r.points > 0).map((r) => [r.id, r.rank]));
  const byId = new Map(people.map((x) => [x.id, x]));
  const scored = rows.filter((r) => r.points > 0);
  const possible = rows[0]?.possible ?? 0;
  const podium = scored.slice(0, 5);
  const top = scored.slice(5, 10);
  const rest = rows.slice(Math.min(10, scored.length));
  const badgeMap = useMemo(() => new Map(ranked.map((x) => [x.id, badgesFor(x.id, presences, occurrences, season)])), [ranked, presences, occurrences, season]);
  const actInfo = ACTIVITIES.find((a) => a.key === activity)!;
  const groupLabel = group === 'membres' ? 'Membres' : 'Piliers';
  const title = `Assiduité — ${groupLabel} · ${actInfo.label}`;
  const subtitle = p.label.replace(/^./, (c) => c.toUpperCase());
  const lastIndex = season === thisSeason ? periodIndexOf(kind, today) : p.count - 1;
  const name = (r: RankRow) => { const x = byId.get(r.id); return x ? `${x.first} ${x.last}` : ''; };
  const initials = (r: RankRow) => { const x = byId.get(r.id); return x ? (x.first[0] || '') + (x.last[0] || '') : ''; };
  const pts = (n: number) => `${n} pt${n > 1 ? 's' : ''}`;
  function trend(r: RankRow) {
    const before = prevRank.get(r.id);
    if (before === undefined) return <span className="trend new" title="Absent·e du classement de la période précédente">nouveau</span>;
    const d = before - r.rank;
    if (d > 0) return <span className="trend up" title="Places gagnées par rapport à la période précédente">▲ {d} place{d > 1 ? 's' : ''}</span>;
    if (d < 0) return <span className="trend down" title="Places perdues par rapport à la période précédente">▼ {-d} place{d < -1 ? 's' : ''}</span>;
    return <span className="trend same" title="Même place que la période précédente">= même place</span>;
  }
  const since = (r: RankRow) => `${r.total} présence${r.total > 1 ? 's' : ''} depuis le début`;
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 5000); };
  const top10 = scored.slice(0, 10);
  const text = [`🏆 *${title}*`, `_${subtitle} · ${possible} rencontre${possible > 1 ? 's' : ''}_`, '',
    ...(top10.length ? top10.map((r) => `${(r.rank <= 3 ? MEDALS[r.rank - 1] : `${r.rank}.`)} *${name(r)}* — ${pts(r.points)}${r.tied ? ' (ex æquo)' : ''} · ${r.total} depuis le début`) : ['_Aucune présence sur cette période_']),
    '', 'Merci pour votre fidélité, continuez ! 💛'].join('\n');
  const tableRows = rows.map((r) => [r.points ? r.rank + (r.tied ? ' ex æquo' : '') : '—', name(r), r.points, possible, r.total, r.by.dimanche, r.by.lundi, r.by.samedi, (badgeMap.get(r.id) || []).map((b) => b.label).join(', ')]);

  async function copy() { try { await navigator.clipboard.writeText(text); flash('Classement copié : collez-le dans WhatsApp.'); } catch { flash('Copie impossible sur cet appareil.'); } }
  function excel() { downloadCsv(`assiduite-${group}-${activity}-${p.start}.csv`, [['Rang', 'Nom', 'Points', 'Rencontres possibles', 'Présences depuis le début de la saison', 'Dimanche', 'Lundi', 'Samedi', 'Badges (saison)'], ...tableRows]); }
  async function pdf() {
    try {
      await downloadTablePdf({title, subtitle, summary: `${possible} rencontre${possible > 1 ? 's' : ''} sur la période · 1 point par présence`,
        head: ['Rang', 'Nom', 'Points', 'Possibles', 'Depuis le début', 'Dimanche', 'Lundi', 'Samedi', 'Badges'], body: tableRows, landscape: true,
        boldRows: top10.map((_, i) => i), filename: pdfFileName(`assiduite-${group}-${p.start}`), columnStyles: {0: {cellWidth: 14, halign: 'right'}, 1: {fontStyle: 'bold'}}});
    } catch { flash('Export PDF impossible. Réessayez.'); }
  }
  function print() {
    const body = `<table><thead><tr><th>Rang</th><th>Nom</th><th>Points</th><th>Depuis le début</th><th>Dimanche</th><th>Lundi</th><th>Samedi</th><th>Badges</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><td>${r.points ? (r.rank <= 3 ? MEDALS[r.rank - 1] : r.rank) + (r.tied ? ' ex æquo' : '') : '—'}</td><td><strong>${escapeHtml(name(r))}</strong></td><td>${r.points} / ${possible}</td><td>${r.total}</td><td>${r.by.dimanche}</td><td>${r.by.lundi}</td><td>${r.by.samedi}</td><td>${escapeHtml((badgeMap.get(r.id) || []).map((b) => b.emoji + ' ' + b.label).join(', '))}</td></tr>`).join('') + '</tbody></table>';
    if (!openPrintWindow(title, subtitle, body)) flash('Autorisez l’ouverture d’une nouvelle fenêtre pour imprimer.');
  }
  async function shareImage() {
    setBusy(true);
    try {
      const node = document.getElementById('assiduity-board');
      if (!node) throw Error('Classement introuvable.');
      const blob = await captureNode(node);
      const file = new File([blob], `podium-assiduite-${p.start}.png`, {type: 'image/png'});
      if (navigator.canShare?.({files: [file]})) await navigator.share({files: [file], title, text: 'Bravo à nos plus fidèles ! 🏆'});
      else { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); flash('Image téléchargée : envoyez-la dans WhatsApp comme une photo.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') flash('Partage impossible : ' + (e as Error).message); } finally { setBusy(false); }
  }
  const setPeriodKind = (k: PeriodKind) => { setKind(k); setIndex(season === thisSeason ? periodIndexOf(k, today) : period(k, season, 0).count - 1); setShowAll(false); };
  const go = (delta: number) => {
    let i = index + delta, s = season;
    const count = p.count;
    if (i < 0) { s -= 1; i = count - 1; }
    if (i >= count) { s += 1; i = 0; }
    if (!seasons.includes(s)) return;
    setSeason(s); setIndex(i); setShowAll(false);
  };
  const canPrev = seasons.includes(index > 0 ? season : season - 1);
  const canNext = !(season === thisSeason && index >= lastIndex);

  return (
    <div className="assiduity">
      <section className="assiduity-hero">
        <div className="confetti" aria-hidden="true">{Array.from({length: 24}, (_, i) => <i key={i} style={{left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 8) * 0.12}s`}}/>)}</div>
        <p className="assiduity-kicker">Saison {season} · 1 point par présence</p>
        <h2><Trophy size={24}/> Nos plus fidèles</h2>
        <p>Com’Frat du dimanche, enseignement du lundi et prière du samedi : chaque présence rapporte un point. Les pasteurs et les enfants ne sont pas classés.</p>
        {seasons.length > 1 && <div className="assiduity-seasons">{seasons.map((s) => <button key={s} type="button" className={s === season ? 'primary' : 'secondary'} onClick={() => { setSeason(s); setIndex(s === thisSeason ? periodIndexOf(kind, today) : period(kind, s, 0).count - 1); }}>Saison {s}</button>)}</div>}
      </section>

      <section className="card assiduity-card">
        <div className="assiduity-controls">
          <div className="assiduity-groups" role="tablist" aria-label="Classement">
            {(['membres', 'piliers'] as Group[]).map((g) => <button key={g} type="button" role="tab" aria-selected={group === g} className={group === g ? 'primary' : 'secondary'} onClick={() => { setGroup(g); setShowAll(false); }}>{g === 'membres' ? '👥 Classement des membres' : '🏛️ Classement des piliers'}</button>)}
          </div>
          <div className="assiduity-activities" role="tablist" aria-label="Activité">
            {ACTIVITIES.map((a) => <button key={a.key} type="button" role="tab" aria-selected={activity === a.key} className={activity === a.key ? 'primary' : 'secondary'} onClick={() => { setActivity(a.key); setShowAll(false); }}><span aria-hidden="true">{a.emoji}</span> {a.label}</button>)}
          </div>
          <div className="piliers-filters">
            <div className="piliers-periods" role="group" aria-label="Période">
              {PERIOD_KINDS.map((k) => <button key={k.key} type="button" className={kind === k.key ? 'primary' : 'secondary'} onClick={() => setPeriodKind(k.key)}>{k.label}</button>)}
            </div>
            <div className="piliers-nav">
              <button type="button" className="secondary" aria-label="Période précédente" disabled={!canPrev} onClick={() => go(-1)}><ChevronLeft size={16}/></button>
              <span>{subtitle}</span>
              <button type="button" className="secondary" aria-label="Période suivante" disabled={!canNext} onClick={() => go(1)}><ChevronRight size={16}/></button>
            </div>
          </div>
        </div>

        <div id="assiduity-board" className="assiduity-board">
          <div className="assiduity-board-head">
            <span>🏆 {groupLabel} · {actInfo.emoji} {actInfo.label}</span>
            <strong>{subtitle}</strong>
            <small>{online === null ? 'Chargement…' : `${possible} rencontre${possible > 1 ? 's' : ''} sur la période`}</small>
          </div>
          {scored.length === 0
            ? <div className="assiduity-empty"><span aria-hidden="true">🌱</span><p>{possible ? 'Personne n’a encore de point sur cette période.' : 'Aucune rencontre sur cette période.'}</p></div>
            : <>
              <ol className="podium">
                {[3, 1, 0, 2, 4].map((i) => podium[i] && (
                  <li key={podium[i].id} className={'podium-step place-' + (i + 1) + (i < 3 ? ' podium-top' : ' podium-mention')}>
                    {i === 0 && <span className="podium-crown" aria-hidden="true">👑</span>}
                    {i < 3 ? <span className="podium-medal" aria-hidden="true">{MEDALS[i]}</span> : <span className="podium-ribbon">{podium[i].rank}ᵉ place</span>}
                    <span className="podium-avatar">{initials(podium[i])}</span>
                    <strong>{name(podium[i])}</strong>
                    <span className="podium-points">{pts(podium[i].points)}<small> / {possible}</small></span>
                    {podium[i].tied && <span className="tie">ex æquo · {podium[i].rank}{podium[i].rank === 1 ? 'er' : 'e'}</span>}
                    <span className="podium-since">{since(podium[i])}</span>
                    {trend(podium[i])}
                    <span className="podium-badges">{(badgeMap.get(podium[i].id) || []).map((b) => <span key={b.label} title={b.label}>{b.emoji}</span>)}</span>
                    <span className="podium-block">{podium[i].rank}</span>
                  </li>
                ))}
              </ol>
              {top.length > 0 && <ol className="assiduity-list" start={6}>
                {top.map((r) => <Row key={r.id} r={r} possible={possible} name={name(r)} since={since(r)} badges={badgeMap.get(r.id) || []} trend={trend(r)}/>)}
              </ol>}
              <p className="assiduity-legend">🌱 Premiers pas · 🔥 Série de dimanches · 🌟 Fidèle du mois · 🙏 Cœur de prière · 📖 Disciple assidu·e · 🎉 Palier de points <small>(badges de la saison · ▲▼ : places gagnées ou perdues par rapport à la période précédente · à égalité de points, celui qui a le plus de présences depuis le début passe devant ; si c’est encore égal : ex æquo)</small></p>
            </>}
        </div>

        {rest.length > 0 && <div className="assiduity-rest">
          <button type="button" className="text-link" onClick={() => setShowAll((x) => !x)}>
            {showAll ? <><ChevronUp size={15}/> Masquer la suite du classement</> : <><ChevronDown size={15}/> Voir tout le monde ({rest.length} autre{rest.length > 1 ? 's' : ''})</>}
          </button>
          {showAll && <ol className="assiduity-list">
            {rest.map((r) => <Row key={r.id} r={r} possible={possible} name={name(r)} since={since(r)} badges={badgeMap.get(r.id) || []} trend={r.points ? trend(r) : undefined}/>)}
          </ol>}
        </div>}

        <div className="feedback-export presence-export assiduity-export">
          <div className="feedback-export-filters"><span className="presence-export-title">Partager le classement · top 10</span></div>
          <div className="feedback-export-actions">
            <button type="button" className="primary" disabled={busy || !scored.length} onClick={() => void shareImage()}><ImageDown size={15}/> {busy ? 'Préparation…' : 'Image du podium'}</button>
            <a className={'secondary' + (scored.length ? '' : ' disabled')} href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><MessageSquare size={15}/> WhatsApp</a>
            <button type="button" className="secondary" onClick={() => void copy()} disabled={!scored.length}><Copy size={15}/> Copier</button>
            <a className={'secondary' + (scored.length ? '' : ' disabled')} href={`mailto:?subject=${encodeURIComponent(title + ' — ' + subtitle)}&body=${encodeURIComponent(text)}`}><Send size={15}/> E-mail</a>
            <button type="button" className="secondary export-strong" onClick={() => void pdf()} disabled={!rows.length}><FileDown size={15}/> Exporter PDF</button>
            <button type="button" className="secondary export-strong" onClick={excel} disabled={!rows.length}><FileSpreadsheet size={15}/> Exporter Excel</button>
            <button type="button" className="secondary" onClick={print} disabled={!rows.length}><Printer size={15}/> Imprimer</button>
          </div>
          {note && <p className="feedback-export-notice" role="status">{note}</p>}
        </div>
        <p className="assiduity-foot">Les points de l’enseignement du lundi et de la prière du samedi sont comptés depuis la mise en place de la validation en ligne. Mis à jour le {dateLabel(today, {day: 'numeric', month: 'long', year: 'numeric'})}.</p>
      </section>
    </div>
  );
}

function Row({r, possible, name, since, badges, trend}: {r: RankRow; possible: number; name: string; since: string; badges: {emoji: string; label: string}[]; trend?: React.ReactNode}) {
  const rank = r.points ? r.rank : 0;
  const pct = possible ? Math.round((r.points / possible) * 100) : 0;
  return (
    <li className="assiduity-row">
      <span className="assiduity-rank">{rank || '—'}</span>
      <span className="assiduity-name"><strong>{name}{r.tied && <em className="tie">ex æquo</em>}</strong><span className="assiduity-since">{since}</span>{badges.length > 0 && <small>{badges.map((b) => <span key={b.label} title={b.label}>{b.emoji}</span>)}</small>}</span>
      <span className="assiduity-bar" aria-hidden="true"><i style={{width: `${pct}%`}}/></span>
      <span className="assiduity-points"><b>{r.points}</b> / {possible}</span>
      {trend && <span className="assiduity-trend">{trend}</span>}
    </li>
  );
}
