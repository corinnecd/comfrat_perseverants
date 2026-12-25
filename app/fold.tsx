'use client';
import {useState, type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';

/** Section repliée : son contenu n'est calculé qu'à la première ouverture. Avec `off`, le contenu s'affiche normalement. */
export default function Fold({title, hint, off = false, children}: {title: string; hint?: string; off?: boolean; children: ReactNode}) {
  const [seen, setSeen] = useState(false);
  if (off) return <>{children}</>;
  return <details className="fold" onToggle={(e) => { if (e.currentTarget.open) setSeen(true); }}><summary><span><strong>{title}</strong>{hint && <small>{hint}</small>}</span><ChevronDown size={20}/></summary>{seen && <div className="fold-body">{children}</div>}</details>;
}

/** « À faire aujourd'hui » : uniquement ce qui attend une action, avec un accès direct. */
export function TodayTodo({items}: {items: {label: string; n: number; hint: string; go: () => void}[]}) {
  const due = items.filter((i) => i.n > 0);
  return <section className="card today-todo"><h2>À faire aujourd’hui</h2>{due.length ? <ul>{due.map((i) => <li key={i.label}><button type="button" onClick={i.go}><b>{i.n}</b><span><strong>{i.label}</strong><small>{i.hint}</small></span><ChevronDown size={18} className="go"/></button></li>)}</ul> : <p>Tout est à jour, rien n’attend de votre part.</p>}</section>;
}
