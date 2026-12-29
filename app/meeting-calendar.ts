import {isComfratDay,nextComfrat,parisDay,sunday} from './dates';
type WindowState = { active: boolean; meetingDay: string; startsAt: string; expiresAt: string; nextStartAt: string };
const zone = 'Europe/Paris';
/** Ouverture du QR, seulement pour les dimanches de Com'Frat (voir COMFRAT_DATES) : le samedi à OPEN_HOUR (heure de Paris), fermeture le lundi à CLOSE_HOUR. */
export const OPEN_HOUR = 18;
export const CLOSE_HOUR = 22;
const partsAt = (date: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(p => [p.type, p.value]));
const shiftDay = (day: string, amount: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+amount); return d.toISOString().slice(0,10); };
export function utcAtParis(day: string, hour: number) {
  const wall = Date.parse(`${day}T${String(hour).padStart(2,'0')}:00:00Z`);
  const offsetAt = (ms: number) => { const p = partsAt(new Date(ms)); return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-ms; };
  let utc = wall-offsetAt(wall); utc = wall-offsetAt(utc); return new Date(utc).toISOString();
}
export function getCheckinWindow(now = new Date()): WindowState {
  const p = partsAt(now), day = `${p.year}-${p.month}-${p.day}`;
  const hm = +p.hour*3600 + +p.minute*60 + +p.second;
  const weekday = p.weekday;
  let meetingDay: string | null = null;
  if (weekday === 'Sat' && hm >= OPEN_HOUR*3600) meetingDay = shiftDay(day,1);
  else if (weekday === 'Sun') meetingDay = day;
  else if (weekday === 'Mon' && hm < CLOSE_HOUR*3600) meetingDay = shiftDay(day,-1);
  if (meetingDay && !isComfratDay(meetingDay)) meetingDay = null;
  let upcoming = nextComfrat(day);
  while (Date.parse(utcAtParis(shiftDay(upcoming,-1),OPEN_HOUR)) <= now.getTime()) upcoming = sunday(1,upcoming);
  const nextStartAt = utcAtParis(shiftDay(upcoming,-1),OPEN_HOUR);
  if (!meetingDay) return { active:false, meetingDay:'', startsAt:'', expiresAt:'', nextStartAt };
  return { active: now.getTime() >= Date.parse(utcAtParis(shiftDay(meetingDay,-1),OPEN_HOUR)) && now.getTime() < Date.parse(utcAtParis(shiftDay(meetingDay,1),CLOSE_HOUR)), meetingDay, startsAt:utcAtParis(shiftDay(meetingDay,-1),OPEN_HOUR), expiresAt:utcAtParis(shiftDay(meetingDay,1),CLOSE_HOUR), nextStartAt };
}

export function lastCompletedSunday(now=new Date()){const latest=sunday(0,parisDay(now));return now.getTime()>=Date.parse(utcAtParis(shiftDay(latest,1),CLOSE_HOUR))?latest:sunday(-1,latest);}
export function meetingDayAt(now=new Date()){const window=getCheckinWindow(now);return window.active?window.meetingDay:sunday(0,parisDay(now));}
