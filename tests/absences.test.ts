import {isLongAbsent, isMinor, type Person} from '../app/data';
const eq=(a:unknown,b:unknown,m:string)=>{if(JSON.stringify(a)!==JSON.stringify(b)){console.error('FAIL',m,a,b);process.exit(1);}};
const p=(o:Partial<Person>)=>({id:'x',status:'Membre',created:'2026-11-08T00:00:00Z',...o}) as Person;
const born=(y:number,m=12,d=26)=>p({birthday_day:d,birthday_month:m,birthday_year:y});
eq([born(2008),born(2008,12,27),born(1990),born(2015),p({}),p({status:'Enfant'}),p({age_range:'Moins de 18 ans'}),p({age_range:'15 à 18 ans'}),p({age_range:'18 à 24 ans'}),p({age_range:'7 à 10 ans'}),{...born(2000),status:'Enfant'}].map(x=>isMinor(x,'2026-12-26')),[false,true,false,true,false,true,true,true,false,true,false],'majorité');
const a=['2026-12-06','2026-12-13','2026-12-20'].map(day=>({person:'autre',day,time:'',method:''})) as never;
eq([p({}),p({status:'Enfant'}),p({age_range:'Moins de 18 ans'}),p({age_range:'41 à 50 ans'})].map(x=>isLongAbsent(x,a,'2026-12-20')),[true,false,false,true],'absents');
console.log('PASS absences');
