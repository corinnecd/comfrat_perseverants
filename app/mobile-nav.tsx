'use client';
import type {ReactNode} from 'react';
import {CalendarDays, ClipboardList, LayoutDashboard, Menu, Users} from 'lucide-react';
import {useSidebar} from '@/components/ui/sidebar';

/** Sur téléphone, le menu se referme dès qu'une rubrique est choisie. */
export function CloseMenuOnPick({children}: {children: ReactNode}) {
  const {setOpenMobile} = useSidebar();
  return <div onClick={() => setOpenMobile(false)}>{children}</div>;
}

const TABS = [['Vue d’ensemble', 'Accueil', LayoutDashboard], ['Présences', 'Présences', CalendarDays], ['Personnes', 'Personnes', Users], ['Suivi NA / NC', 'Suivi', ClipboardList]] as const;
/** Barre du bas, sur téléphone uniquement : les rubriques les plus utilisées, « Plus » ouvre le menu complet. */
export function BottomNav({view, allowed, onPick}: {view: string; allowed: (view: string) => boolean; onPick: (view: string) => void}) {
  const {setOpenMobile} = useSidebar();
  const tabs = TABS.filter(([v]) => allowed(v));
  return (
    <nav className="bottom-nav" aria-label="Rubriques principales">
      {tabs.map(([v, label, Icon]) => <button type="button" key={v} aria-current={view === v ? 'page' : undefined} onClick={() => { onPick(v); window.scrollTo(0, 0); }}><Icon size={21}/><span>{label}</span></button>)}
      <button type="button" aria-current={tabs.some(([v]) => v === view) ? undefined : 'page'} onClick={() => setOpenMobile(true)}><Menu size={21}/><span>Plus</span></button>
    </nav>
  );
}
