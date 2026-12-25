'use strict';
(()=>{
const $=id=>document.getElementById(id);
const val=id=>($(id)?.value||'').trim();
const fields=['child','birth','childGender','since','className','oldSchool','oldContact','guardian','phone','address','newSchool','advisor','role','schoolAddress','salutation','contactSurname','email'];
function data(){return Object.fromEntries(fields.map(k=>[k,val(k)]));}
function dateDE(s){if(!s)return '';const [y,m,d]=s.split('-');return d?d+'.'+m+'.'+y:m+'.'+y;}
function monthDE(s){const match=/^(\\d{4})-(\\d{2})$/.exec(String(s||'').trim());if(!match)throw Error('Bitte den Eintrittsmonat vollständig auswählen.');return match[2]+'/'+match[1];}
function requireFields(ids){const missing=ids.filter(k=>!val(k));if(missing.length){$(missing[0]).focus();throw Error('Bitte Pflichtfeld ausfüllen: '+missing.map(k=>({child:'Name des Kindes',since:'Eintrittsmonat',oldSchool:'Ehemalige Schule',guardian:'Name der Sorgeberechtigten',newSchool:'Aktuelle Schule'}[k]||k)).join(', '));}}
function safeName(s){return (s||'Kind').replace(/[^\p{L}\p{N}-]+/gu,'_').replace(/^_|_$/g,'');}
function applyProfile(p){if(!p||typeof p!=='object')throw Error('Das JSON-Profil ist ungültig.');const map={advisor:p.advisor||p.name,role:p.role,newSchool:p.newSchool||p.school,schoolAddress:p.schoolAddress};for(const [id,value] of Object.entries(map))if(value)$(id).value=String(value);$('profileStatus').textContent='Profilangaben übernommen. Bitte die Angaben prüfen und bei Bedarf ergänzen.';}
function profileJSON(){return {type:'pa-bo-underlagen-profile',version:1,advisor:val('advisor'),role:val('role'),newSchool:val('newSchool'),schoolAddress:val('schoolAddress')};}
$('applyProfile').addEventListener('click',()=>{try{const p=window.PAProfile?.get?.();if(!p)throw Error('Kein PA-Tools-Profil im Browser gespeichert. Bitte JSON-Datei importieren oder Angaben manuell eintragen.');applyProfile(p);}catch(e){$('profileStatus').textContent=e.message;}});
$('profileFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{const p=JSON.parse(await f.text());if(p.type==='pa-bo-underlagen-profile'&&p.version===1)applyProfile(p);else if(p.version===1)applyProfile(p);else throw Error('Unbekanntes JSON-Profilformat.');}catch(err){$('profileStatus').textContent='Import fehlgeschlagen: '+err.message;}e.target.value='';});
$('exportProfile').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(profileJSON(),null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='BO-Unterlagen_Profil.json';a.click();URL.revokeObjectURL(u);$('profileStatus').textContent='JSON-Profil gespeichert.';});
async function createPdf(){
 requireFields(['child','since','oldSchool','guardian','newSchool']);
 const d=data(),pdf=await PDFLib.PDFDocument.create(),page=pdf.addPage([595.28,841.89]),font=await pdf.embedFont(PDFLib.StandardFonts.Helvetica),bold=await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
 const ink=PDFLib.rgb(.12,.15,.18),blue=PDFLib.rgb(0,.28,.48),gray=PDFLib.rgb(.35,.39,.43);
 const left=54,right=541,width=right-left;let y=790;
 const draw=(t,x,yy,size=11,f=font,c=ink)=>page.drawText(String(t??''),{x,y:yy,size,font:f,color:c});
 const wrap=(t,f,size,max)=>{const words=String(t??'').split(/\s+/),lines=[];let line='';for(const w of words){const test=line?line+' '+w:w;if(f.widthOfTextAtSize(test,size)>max&&line){lines.push(line);line=w;}else line=test;}if(line)lines.push(line);return lines;};
 const paragraph=(t,size=11,f=font,lh=16,after=10)=>{for(const line of wrap(t,f,size,width)){draw(line,left,y,size,f);y-=lh;}y-=after;};
 draw('EINWILLIGUNG ZUR ANFORDERUNG VON BO-UNTERLAGEN',left,y,15,bold,blue);y-=25;
 draw('im Rahmen der Praxisberatung Sachsen',left,y,10,font,gray);y-=38;
 paragraph('Ich / Wir, Sorgeberechtigte/r von '+d.child+(d.birth?' (geboren am '+dateDE(d.birth)+')':'')+', erkläre/n mich / uns damit einverstanden, dass die nachfolgend genannte aktuelle Schule bei der bisherigen Schule meines / unseres Kindes die vorhandenen Unterlagen zur Berufsorientierung anfordert und einsieht.',11,font,16,12);
 const field=(label,value)=>{draw(label,left,y,9,bold,blue);y-=14;const lines=wrap(value||' ',font,11,width);for(const line of lines){draw(line,left,y,11);y-=16;}y-=8;};
 field('Name der Sorgeberechtigten',d.guardian);
 field('Anschrift',d.address);
 field('Telefonnummer',d.phone);
 field('Aktuelle Schule',d.newSchool);
 field('Praxisberater/in',d.advisor+(d.role?' · '+d.role:''));
 field('Schulanschrift',d.schoolAddress);
 field('Name des Kindes',d.child);
 field('Geburtsdatum',dateDE(d.birth));
 field('Bisherige / ehemalige Schule',d.oldSchool);
 y-=2;draw('Einwilligung umfasst folgende Unterlagen:',left,y,11,bold);y-=21;
 for(const t of ['AC-Profil / Auswertung der Potenzialanalyse bzw. des Assessment-Centers, sofern vorhanden.','Entwicklungsplan – Seiten 1 und 2, sofern vorhanden.']){page.drawCircle({x:left+5,y:y+4,size:2,color:blue});const lines=wrap(t,font,10.5,width-20);for(const line of lines){draw(line,left+17,y,10.5);y-=15;}y-=4;}
 y-=8;paragraph('Die Unterlagen dürfen in Kopie oder als digitale Scans an die aktuelle Schule übermittelt und dort zur Fortführung der Berufsorientierung im Rahmen der Praxisberatung verwendet werden.',10.5,font,15,12);
 paragraph('Diese Einwilligung ist freiwillig und kann mit Wirkung für die Zukunft widerrufen werden.',10,font,14,20);
 draw('Ort, Datum: __________________________________________',left,y,10.5);y-=56;
 draw('_______________________________________________________',left,y,10.5);y-=16;draw('Unterschrift der / des Sorgeberechtigten',left,y,9,font,gray);
 y-=38;draw('Bitte unterschrieben an den Praxisberater zurückgeben.',left,y,9,font,gray);
 const bytes=await pdf.save(),blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Einwilligung_BO-Unterlagen_'+safeName(d.child)+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000);
 $('pdfStatus').textContent='PDF erstellt. Bitte ausdrucken und unterschreiben lassen.';
}
function makeMail(){
 requireFields(['child','since','oldSchool','newSchool']);
 const d=data(),name=d.child,month=monthDE(d.since),person=d.contactSurname,studentWord=d.childGender==='m'?'Schüler':'Schülerin',formerStudent=d.childGender==='m'?'Ihr ehemaliger Schüler':'Ihre ehemalige Schülerin';
 let greeting='Sehr geehrte Kollegin / sehr geehrter Kollege';if(d.salutation==='frau')greeting='Sehr geehrte Frau'+(person?' '+person:'');if(d.salutation==='herr')greeting='Sehr geehrter Herr'+(person?' '+person:'');
 const subject='Betreff: Anfrage zu Unterlagen für '+name;
 const body=[subject,'',greeting+',','', 'ich möchte Sie informieren, dass Ihre ehemalige '+studentWord+' '+name+' seit '+month+' '+studentLower+' der '+(d.newSchool||'aktuellen Schule')+' ist und am Projekt Praxisberatung teilnimmt. Für die Fortführung der Berufsorientierung benötige ich alle relevanten Unterlagen (AC-Profil und die Seiten 1 und 2 des Entwicklungsplans), sofern diese vorhanden sind.','', 'Es reichen digitale Kopien oder Scans per E-Mail. Die Zustimmung der Sorgeberechtigten habe ich dieser E-Mail als PDF-Scan beigefügt.','', 'Ich danke Ihnen im Voraus für Ihre Unterstützung.','', 'Kollegiale Grüße',d.advisor,d.role].filter(x=>x!==undefined).join('\n');
 $('mailOutput').value=body;$('mailStatus').textContent='E-Mail-Text erstellt. Bitte Anrede, Namen, Schule und Zeitraum prüfen.';
}
$('makePdf').addEventListener('click',()=>{try{createPdf().catch(e=>$('pdfStatus').textContent='PDF konnte nicht erstellt werden: '+e.message);}catch(e){$('pdfStatus').textContent=e.message;}});
$('makeMail').addEventListener('click',()=>{try{makeMail();}catch(e){$('mailStatus').textContent=e.message;}});
$('copyMail').addEventListener('click',async()=>{if(!$('mailOutput').value)makeMail();try{await navigator.clipboard.writeText($('mailOutput').value);$('mailStatus').textContent='E-Mail-Text in die Zwischenablage kopiert.';}catch{$('mailStatus').textContent='Kopieren nicht möglich. Bitte den Text markieren und kopieren.';}});
$('downloadMail').addEventListener('click',()=>{if(!$('mailOutput').value)makeMail();const blob=new Blob([$('mailOutput').value],{type:'text/plain;charset=utf-8'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='E-Mail_BO-Unterlagen_'+safeName(val('child'))+'.txt';a.click();URL.revokeObjectURL(u);});
})();
