import {cityKey, cityNames, departmentCode, departmentLabel} from '../app/places';
const eq=(a:unknown,b:unknown,m:string)=>{if(JSON.stringify(a)!==JSON.stringify(b)){console.error('FAIL',m,a,b);process.exit(1);}};
eq(['60530','92700','75011','01000','20000','20200','97400','95','77','2a','75 011','Oise','val d\'oise','','abc','1000','99999','00100'].map(departmentCode),['60','92','75','01','2A','2B','974','95','77','2A','75','60','95','','','','',''],'codes');
eq(['60','19','21','54','75','90','95','2B','971'].map(departmentLabel),['60 Oise','19 Corrèze','21 Côte-d’Or','54 Meurthe-et-Moselle','75 Paris','90 Territoire de Belfort','95 Val-d’Oise','2B Haute-Corse','971 Guadeloupe'],'noms');
eq(['PARIS 12e','Paris','paris 1er','St-Denis','Saint Denis','ST. DENIS','Neuilly-en-Thelle','neuilly en thelle','Cergy Cedex 2','  '].map(cityKey),['paris','paris','paris','saint denis','saint denis','saint denis','neuilly en thelle','neuilly en thelle','cergy',''],'villes');
eq([...cityNames(['PARIS 12e','st-denis','Saint-Denis','neuilly en thelle','NEUILLY-EN-THELLE','CRETEIL','Créteil','l\'isle-adam',''].map(city=>({city}))).values()],['Paris','Saint-Denis','Neuilly-en-Thelle','Créteil','L\'Isle-Adam'],'affichage');
console.log('PASS lieux');
