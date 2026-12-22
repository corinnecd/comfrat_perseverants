import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpile(s,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022})).toString('base64');
const dates=asModule(readFileSync('app/dates.ts','utf8'));
const {journey,questionsFor,cleanAnswers,waNumber,cleanPersonFields}=await import(asModule(readFileSync('app/suivi.ts','utf8').replace("'./dates'",JSON.stringify(dates))));
const states=j=>j.steps.map(s=>s.state).join();
const row=(step,answers)=>({step,answers,done_at:'2027-01-07T10:00:00Z',done_by:'Test',reported:null});
// Groupe du 8 novembre : J7 et J30 non renseignés, sans retard ; J60 le 7 janvier, J90 le 6 février.
let j=journey('2026-11-08','2026-11-08',[],'2027-01-05');
assert.deepEqual(j.steps.map(s=>s.due),['2026-11-15','2026-12-08','2027-01-07','2027-02-06']);
assert.equal(states(j),'non_renseigne,non_renseigne,ouvert,a_venir');
assert.deepEqual(questionsFor(j,'J60').map(q=>q.id),['statut','besoin','famille','pcnc','comfrat']);
assert.equal(journey('2026-11-08','2026-11-08',[],'2027-01-10').steps[2].late,3);
// Arrivée normale : aucune question ajoutée.
j=journey('2027-01-03','2027-01-03',[],'2027-01-10');
assert.equal(states(j),'aujourdhui,a_venir,a_venir,a_venir');
assert.deepEqual(questionsFor(j,'J30').map(q=>q.id),['statut','famille','pcnc']);
assert.deepEqual(questionsFor(j,'J90').map(q=>q.id),['statut','pcnc','evenements','bapteme']);
// Inscription tardive : les échéances déjà passées ne comptent pas comme un retard.
assert.equal(states(journey('2027-01-03','2027-01-20',[],'2027-01-20')).split(',')[0],'non_renseigne');
// Arrêt du parcours et bilan final.
assert.equal(states(journey('2027-01-03','2027-01-03',[row('J7',{statut:'De passage'})],'2027-03-01')),'fait,arrete,arrete,arrete');
assert.equal(journey('2026-11-08','2026-11-08',[row('J60',{statut:'Accompagnement en cours'}),row('J90',{statut:'Accompagnement en cours'})],'2027-02-06').closed,'Parcours terminé');
// J60 oublié : le parcours reste ouvert et l'étape reste réclamée, même si J90 est rempli.
j=journey('2026-11-08','2026-11-08',[row('J90',{statut:'Accompagnement en cours'})],'2027-02-06');
assert.equal(j.closed,null);assert.equal(j.next.key,'J60');
// Transfert à J60 : un J30 oublié n'est plus réclamé.
assert.equal(states(journey('2027-01-03','2027-01-03',[row('J7',{statut:'Accompagnement débuté'}),row('J60',{statut:'Transféré·e à une autre famille'})],'2027-03-04')),'fait,arrete,fait,arrete');
j=journey('2027-01-03','2027-01-03',[],'2027-01-10');
// Réponses : obligatoires, sauf sans contact ; baptême obligatoire à J90.
const q90=questionsFor(j,'J90'),base={statut:'Accompagnement en cours',pcnc:['001','101'],evenements:'Oui'};
assert.throws(()=>cleanAnswers(q90,base),/baptême/);
assert.deepEqual(cleanAnswers(q90,{...base,bapteme:'Oui',bapteme_date:'2020-05-31',intrus:'x'}),{...base,bapteme:'Oui',bapteme_date:'2020-05-31'});
assert.deepEqual(cleanAnswers(q90,{...base,bapteme:'Non',bapteme_date:'2020-05-31'}),{...base,bapteme:'Non'});
assert.throws(()=>cleanAnswers(q90,{...base,bapteme:'Oui',bapteme_date:'2999-01-01'}));
assert.throws(()=>cleanAnswers(q90,{...base,pcnc:['Non','001'],bapteme:'Non'}));
assert.throws(()=>cleanAnswers(q90,{...base,statut:'inventé'}));
assert.throws(()=>cleanAnswers(q90,{}));
assert.deepEqual(cleanAnswers(q90,{statut:'Ne répond pas ou plus'}),{statut:'Ne répond pas ou plus'});
assert.throws(()=>cleanAnswers(q90,{statut:'Transféré·e à une autre famille'}),/famille/);
assert.equal(cleanPersonFields({bapteme:'Non',bapteme_date:'2020-01-01'}).bapteme_date,'');
assert.deepEqual(['06 12 34 56 78','+33 6 12 34 56 78','0033612345678','12'].map(waNumber),['33612345678','33612345678','33612345678','']);
console.log('PASS: suivi NA / NC (échéances, questions, réponses, arrêt du parcours).');
