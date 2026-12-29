import {isComfratDay} from './dates';
import {parisDay,sunday} from './dates';
import {lastCompletedSunday} from './meeting-calendar';
import {computeAge} from './birthday-utils';
import {CHILD_AGE_RANGES,YOUNG_AGE_RANGES} from './person-details';
export {parisDay,sunday,dateLabel} from './dates';
export const PERSON_STATUSES = ['Pasteur', 'Pilier', 'Membre', 'Nouveau', 'NA', 'NC', 'Invité'];
/** « Invité par » concerne uniquement les nouveaux, les NA, les NC et les invités. */
export const hasInviter = (status: string) => ['Nouveau', 'NA', 'NC', 'Invité'].includes(status);
export const MEMBER_STATUSES = ['Membre', 'Pilier', 'Pasteur'];
/** « À recontacter » : uniquement les nouvelles personnes de ces statuts, inscrites depuis cette date, tant qu'elles n'ont pas été recontactées. */
export const RECONTACT_STATUSES = ['Nouveau', 'NA', 'NC', 'NA-NC', 'Invité'];
export const RECONTACT_SINCE = '2026-11-01';
/** Statut réservé aux enfants de moins de 16 ans, enregistrés par un parent. */
export const CHILD_STATUS = 'Enfant';
/** Tous les statuts, pour l'équipe (filtres, modification d'une fiche). */
export const ALL_STATUSES = [...PERSON_STATUSES, CHILD_STATUS];
export type Person={id:string,first:string,last:string,email:string,phone:string,city:string,department:string,status:string,inviter:string,token:string,created:string,birthday_day?:number|null,birthday_month?:number|null,birthday_year?:number|null,age_range?:string|null,vehicle?:string|null,serves?:string|null,service_department?:string|null,followed_by?:string|null,followed_by_name?:string|null,conseil?:string|null,to_complete?:string|null};
export type Attendance={person:string,day:string,time:string,mode:string};
/** Dimanches où une Com'Frat a vraiment eu lieu (au moins une présence). Un dimanche annulé ne compte pas comme une absence. */
const meetingDays=new WeakMap<Attendance[],string[]>();
function daysWithMeeting(a:Attendance[]){let days=meetingDays.get(a);if(!days){days=[...new Set(a.map(x=>x.day))].filter(isComfratDay).sort();meetingDays.set(a,days);}return days;}
const MINOR_RANGES:readonly string[]=[...YOUNG_AGE_RANGES,...CHILD_AGE_RANGES,'Moins de 3 ans','3 à 5 ans','6 à 10 ans','11 à 15 ans'];
/** Moins de 18 ans : selon la date de naissance complète, sinon la fiche « Enfant » ou la tranche d'âge déclarée. Les absences ne sont suivies que pour les majeurs. */
export function isMinor(p:Pick<Person,'status'|'age_range'|'birthday_day'|'birthday_month'|'birthday_year'>,asOf=parisDay()){const age=computeAge(p.birthday_day,p.birthday_month,p.birthday_year,asOf);return age!==null?age<18:p.status==='Enfant'||MINOR_RANGES.includes(p.age_range||'');}
/** « Absents à 2 Com'Frat ou plus » (de suite) : majeurs seulement, même règle que la pastille rouge des listes. */
export const isLongAbsent=(p:Person,a:Attendance[],completedSunday=lastCompletedSunday())=>indicator(p,a,completedSunday).color==='red';
/** Com'Frat manquées de suite, depuis la dernière présence (ou l'inscription). */
export function missedComfrat(p:Pick<Person,'id'|'created'>,a:Attendance[],completedSunday=lastCompletedSunday()){const last=a.filter(x=>x.person===p.id).map(x=>x.day).sort().at(-1);const since=last||p.created.slice(0,10);return {last:last||null,missing:daysWithMeeting(a).filter(d=>d>since&&d<=completedSunday).length};}
export function indicator(p:Person,a:Attendance[],completedSunday=lastCompletedSunday()){const visits=a.filter(x=>x.person===p.id);const {missing}=missedComfrat(p,a,completedSunday);if(missing>=2&&isMinor(p))return {label:'Moins de 18 ans',short:'Moins de 18 ans',color:'neutral'};if(missing>=2)return {label:'Absent à 2 Com’Frat ou +',short:'2 Com’Frat ou +',color:'red'};if(p.status==='Invité'&&visits.length<=1)return {label:'Nouvel invité',short:'Nouvel invité',color:'purple'};if(missing>=1||['Nouveau','NA','NC','NA-NC'].includes(p.status))return {label:'À suivre',short:'À suivre',color:'yellow'};return {label:'Régulier',short:'Régulier',color:'green'};}
const names=[['Sarah','Martin','Membre'],['David','Kouassi','Membre'],['Esther','Diallo','Invité'],['Samuel','Mbaye','Membre'],['Grâce','Benoît','NA'],['Emmanuel','Petit','Membre'],['Rebecca','Mensah','Invité'],['Joshua','Laurent','Pilier'],['Déborah','Moreau','Pasteur'],['Nathan','Dupont','Nouveau'],['Marie','Lefèvre','Membre'],['Paul','Bernard','Membre']];
export const demoPeople:Person[]=names.map(([first,last,status],i)=>({id:String(i),first,last,status,email:first.toLowerCase()+'@exemple.fr',phone:'',city:'Paris',department:'75',inviter:status==='Invité'?'Sarah Martin':'',token:'',created:sunday(-8)+'T09:00:00Z'}));
export const demoAttendance:Attendance[]=demoPeople.flatMap((p,i)=>Array.from({length:8},(_,w)=>({person:p.id,day:sunday(-w),time:sunday(-w)+`T09:${String(i*4).padStart(2,'0')}:00Z`,mode:i%2?'QR personnel':'Équipe'})).filter((a,w)=>p.status==='Invité'?w===0:i===3?w>=3:i===5?w>=2:i===8?w>=1:(i+w)%5!==0));
