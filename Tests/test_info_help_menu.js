'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

test('Info/Hilfe enthaelt alle gewuenschten Ziele, nicht als einzelne Hauptnavigation',()=>{
 const js=read('tool-nav.js');
 for (const file of ['vorlagen.html','excel-anleitung.html','quellcode.html','architektur.html','projektideen.html','tipp.html'])
   assert.ok(js.includes("['"+file+"'"),file);
 assert.match(js,/summary\.textContent = 'Info\/Hilfe'/);
 assert.match(js,/menu\.open = false/);
 assert.match(js,/if \(nav && authorized\)/);
 assert.match(js,/nav\.replaceChildren\(\)/);
});
test('Fehlende Berechtigung: Navigation und Werkzeugportal verborgen',()=>{
 const js=read('tool-nav.js');
 const html=read('index.html');
 assert.match(html,/<nav id="mainNavigation" hidden><\/nav>/);
 assert.match(html,/<section class="panel" id="toolPortal" hidden>/);
 assert.match(js,/nav\.hidden = true/);
 assert.match(js,/portal\.hidden = !authorized/);
});
test('EP weist auf Einmalcodes auch bei Nichtteilnahme und sichere ID-Zuordnung hin',()=>{
 for(const name of ['ep-generator.html','excel-anleitung.html','tipp.html']){
   const html=read(name);
   assert.match(html,/Einmalcodes\/Passwörter/);
   assert.match(html,/Schüler-ID/);
   assert.match(html,/potenzialanalyse\.sachsen\.de/);
 }
});
test('Alle Seiten verwenden aktuelle Styles und Navigation',()=>{
 for(const name of ['index.html','ep-generator.html','tool.html','vorlagen.html','excel-anleitung.html','quellcode.html','architektur.html','projektideen.html','tipp.html','ep-seite2.html','antrag-be.html']){
  const html=read(name);
  assert.match(html,/style\.css\?v=165/,name);
  assert.match(html,/tool-nav\.js\?v=\d+/,name);
  assert.match(html,/<nav id="mainNavigation" hidden><\/nav>/,name);
 }
});
test('Vorherige EP-Erweiterungen bleiben vorhanden',()=>{
 const html=read('ep-generator.html'),js=read('ep-app.js');
 assert.match(html,/id="epAddExtra"/);
 assert.match(html,/<option value="nr" selected>/);
 assert.match(js,/S\.sortStudents/);
});

test('Bewerbungsgenerator ist der letzte Eintrag in Info/Hilfe und wird extern geoeffnet',()=>{
 const js=read('tool-nav.js');
 assert.match(js, /\['https:\/\/ingodubinski\.github\.io\/Lebenslauf-Generator\/', 'Bewerbungsgenerator'\]/);
 assert.match(js, /a\.target = '_blank'/);
 assert.match(js, /a\.rel = 'noopener noreferrer'/);
});

test('Antrag BE wird ohne Beta-Hinweis angezeigt',()=>{
 const js=read('tool-nav.js'), index=read('index.html'), app=read('antrag-be.html');
 assert.match(js, /\['antrag-be\.html', 'Antrag BE'\]/);
 assert.doesNotMatch(js, /Antrag BE[^\n]*Beta|Beta[^\n]*Antrag BE/);
 assert.doesNotMatch(index, /Antrag BE[^<]*<small>Beta|Beta – bitte Ergebnisse/);
 assert.match(index, /Antrag BE öffnen/);
 assert.doesNotMatch(app, /Antrag BE \(Beta\)/);
});

test('Captcha-OCR-Hinweis ist in Navigation und Seitentitel eindeutig benannt',()=>{
 const js=read('tool-nav.js'), html=read('tipp.html');
 assert.ok(js.includes("['tipp.html', 'Captcha-OCR-Tipp']"));
 assert.ok(html.includes('<title>Captcha-OCR-Tipp – PA-Drucktool</title>'));
 assert.ok(html.includes('<h1>Captcha-OCR-Tipp '));
});
