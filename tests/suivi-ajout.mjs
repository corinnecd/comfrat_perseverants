import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpile(s,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022})).toString('base64');
const refs=asModule(readFileSync('app/referents.ts','utf8'));
const norm=asModule(readFileSync('app/people-import.ts','utf8').match(/export const normText[^\n]+/)[0]);
const {parseList,matchPilier}=await import(asModule(readFileSync('app/suivi-ajout.ts','utf8').replace("'./people-import'",JSON.stringify(norm)).replace("'./referents'",JSON.stringify(refs))));
// Noms fictifs. Tabulations (Notes, Excel), « ; » et numéros de ligne ; lignes de titre ignorées.
const rows=parseList("LISTE DES NA/NC\nN°\tNom et prénom\tSuivi par\n1\tZoé Essai N'TEST\tSylvie M.\n2. Bruno ; Danjoel ; na\nFanny | Inconnue\n\n Hugo Exemple ; Corinne ; N.C ; 06 99 88 77 66");
assert.deepEqual(rows.map(r=>[r.first,r.last,r.status,r.pilier,r.phone,r.hint]),[
  ['Zoé',"Essai N'TEST",'','Sylvie M','',undefined],['Bruno','','NA','Danjoël','',undefined],['Fanny','','','','','Inconnue'],['Hugo','Exemple','NC','Corinne Diarra','06 99 88 77 66',undefined]]);
assert.equal(matchPilier('Dan Joël'),'Danjoël');
assert.equal(matchPilier('Félix'),'Felice');
assert.equal(matchPilier('Sylvie'),''); // Sylvie M ou Sylvie R : à choisir
assert.equal(matchPilier('Jocelyne'),'');
console.log('PASS: ajout de NA / NC (liste collée, piliers reconnus).');
