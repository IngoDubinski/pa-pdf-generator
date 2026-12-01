'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const PDF=require('../js/pdf-lib.min.js'),root=path.resolve(__dirname,'..');
global.window={PDFLib:PDF};
vm.runInThisContext(fs.readFileSync(path.join(root,'ep-core.js'),'utf8')+'\n;global.__epInputCore=EPCore;');
const C=global.__epInputCore;
const file=(name)=>{const b=fs.readFileSync(path.join(root,'Vorlagen/Testdaten',name));return {name,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=','base64'));
const template=fs.readFileSync(path.join(root,'Vorlagen/EP/Entwicklungsplan_ausfuellbar.pdf'));
function hexText(raw,value){return raw.toLowerCase().includes(Buffer.from(value,'latin1').toString('hex').toLowerCase());}
function imageCount(page){const xo=page.node.Resources()?.lookup(PDF.PDFName.of('XObject'));return xo?xo.keys().length:0;}
test('KP-Testdatei: 22 IDs werden erkannt und Stärken in den EP übernommen',async()=>{
 const scan=await C.indexPdfs([file('KP_Test_PA_2026.pdf')],'KP','7a');
 assert.equal(scan.index.size,22);assert.equal(scan.warnings.length,0);
 for(const [key,item] of scan.index)assert.ok(item.assessment?.hasValues,key+' hat keine auswertbaren Werte');
 assert.equal(scan.index.has('7a:4'),false);assert.equal(scan.index.has('7a:5'),false);
 const item=scan.index.get('7a:1');assert.ok(item?.assessment?.hasValues);
 assert.ok(item.assessment.strengths.includes('Kommunikationsfähigkeit'));
 assert.ok(item.assessment.strengths.includes('Teamfähigkeit'));
 const ep=await C.buildEP({cls:'7a',id:1,name:'Anna Beispiel',birth:'01.02.2013'}, {school:'Testschule',staff:'Praxisberater Test',goals:C.GOALS,events:{},extraEvents:[]},item.assessment,template,null);
 const doc=await PDF.PDFDocument.load(ep);
 const text=doc.getForm().getTextField('persönliche Stärken Start').getText();
 assert.match(text,/Kommunikationsfähigkeit/);assert.match(text,/Teamfähigkeit/);
});
test('KP ohne hohe Bewertungen: EP zeigt einen erklärenden Text statt leerem Feld',async()=>{
 const scan=await C.indexPdfs([file('KP_Test_PA_2026.pdf')],'KP','7a'),item=scan.index.get('7a:17');
 assert.ok(item?.assessment?.hasValues);assert.equal(item.assessment.strengths.length,0);
 const ep=await C.buildEP({cls:'7a',id:17,name:'Test Schülerin',birth:'01.02.2013'}, {school:'Testschule',staff:'',goals:C.GOALS,events:{},extraEvents:[]},item.assessment,template,null);
 const doc=await PDF.PDFDocument.load(ep);
 assert.equal(doc.getForm().getTextField('persönliche Stärken Start').getText(),'Keine Merkmale mit hoher Ausprägung erkannt');
});
test('KP: Name, Mitarbeiter und Unterschrift werden tatsächlich in die Seite geschrieben',async()=>{
 const scan=await C.indexPdfs([file('KP_Test_PA_2026.pdf')],'KP','7a'),item=scan.index.get('7a:1');
 const out=await C.annotate(item,'KP',{name:'Anna Beispiel'},{staff:'Praxisberater Test'},png);
 const doc=await PDF.PDFDocument.load(out),page=doc.getPages()[0],raw=C.pageSegments(page).raw;
 assert.ok(hexText(raw,'Anna Beispiel'),'Schülername im Seiteninhalt vorhanden');
 assert.ok(hexText(raw,'Praxisberater Test'),'Mitarbeitername im Seiteninhalt vorhanden');
 assert.ok(imageCount(page)>0,'Unterschriftsbild als XObject eingebettet');
});
test('PV: oberes Namensfeld, untere Beschriftung und Unterschrift werden geschrieben',async()=>{
 const scan=await C.indexPdfs([file('PV_Test_PA_2026.pdf')],'PV','7a'),item=scan.index.get('7a:1');
 assert.ok(item);
 const out=await C.annotate(item,'PV',{name:'Anna Beispiel'},{staff:'Praxisberater Test'},png);
 const doc=await PDF.PDFDocument.load(out),page=doc.getPages()[0],raw=C.pageSegments(page).raw;
 assert.ok(hexText(raw,'Anna Beispiel'),'Schülername im Seiteninhalt vorhanden');
 assert.ok(hexText(raw,'Praxisberater Test'),'Mitarbeitername im Seiteninhalt vorhanden');
 assert.ok(imageCount(page)>0,'Unterschriftsbild als XObject eingebettet');
});

test('Ziele: Punkt 5 ist entfernt, die Infoquellen bleiben erhalten',()=>{
 assert.doesNotMatch(C.GOALS,/(^|\\n)5\\./);
 assert.match(C.GOALS,/Hilfreiche Internetangebote zur Berufsorientierung und Bewerbung/);
 assert.match(C.GOALS,/BERUFENET, Check-U/);
});
test('Beschriftung bricht mit klarer Meldung ab statt stillschweigend zu fehlen',async()=>{
 const item={file:file('KP_Test_PA_2026.pdf'),page:0,info:{blocks:[]}};
 await assert.rejects(()=>C.annotate(item,'KP',{name:'Anna Beispiel'},{staff:'Praxisberater Test'},null),/Beschriftungsfeld/);
});

test('EP: Mitarbeitername und Unterschrift werden ebenfalls eingebettet',async()=>{
 const ep=await C.buildEP({cls:'7a',id:1,name:'Anna Beispiel',birth:'01.02.2013'}, {school:'Testschule',staff:'Praxisberater Test',goals:C.GOALS,events:{},extraEvents:[]}, {hasValues:true,strengths:['Teamfähigkeit']},template,png);
 const doc=await PDF.PDFDocument.load(ep),page=doc.getPages()[0],raw=C.pageSegments(page).raw;
 assert.ok(hexText(raw,'Praxisberater Test'));
 assert.ok(imageCount(page)>0);
});
test('App wartet auf Unterschrift und beschriftet PV unabhängig vom KP',()=>{
 const app=fs.readFileSync(path.join(root,'ep-app.js'),'utf8');
 assert.match(app,/await signatureReady/);
 assert.match(app,/if\(docs\.includes\('KP'\)&&kp\)/);
 assert.match(app,/if\(docs\.includes\('PV'\)&&pv\)/);
});

test('Klassenfallback gilt nur für ausdrücklich markierte Demodateien',()=>{
 const core=fs.readFileSync(path.join(root,'ep-core.js'),'utf8');
 assert.match(core,/testFile=\/AC\\s\*\[-–\]\?\\s\*Einheit/);
 assert.match(core,/klass=parsedClass\|\|\(testFile\?cls\(onlyClass\):''\)/);
 assert.doesNotMatch(core,/fileClass=cls\(file\.name/);
});

test('Online-PDF: Textposition aus erstem Td statt aus leerem Identity-Tm',()=>{
 const pos=C.textOrigin('1 0 0 -1 0 0 Tm 179 -894 Td <0001> Tj');
 assert.deepEqual(pos,{x:179,y:894});
 const absolute=C.textOrigin('1 0 0 -1 179 894 Tm 4 0 Td <0001> Tj');
 assert.deepEqual(absolute,{x:179,y:894});
});
test('Online-KP: grüne Kompetenzbalken mit scn-Farboperator werden erkannt',()=>{
 const raw=[0,1,2,3].map(i=>'0.407843137 0.752941176 0.176470588 scn q 12.2760829 0 0 12.2760829 0 0 cm '+(204+i*22)+' 196 22 14 re f Q').join('\\n');
 const result=C.green({raw,blocks:[{text:'Kommunikationsfähigkeit',x:6,y:215}]});
 assert.equal(result.hasValues,true);
 assert.deepEqual(result.values,[{name:'Kommunikationsfähigkeit',score:4}]);
 assert.deepEqual(result.strengths,['Kommunikationsfähigkeit']);
});
