/* Abgestimmte Ankündigungen für Betriebserkundungen; keine Teilnehmerdaten. */
'use strict';
(()=>{
 const KEY='pa-be-announcement-texts-v2';
 const defaults={
  schoolNotice:'{TITEL}\n{DATUM} · {ZEIT}\n\n**Wo?**\n{ORT}\n\n**Treffpunkt und Begleitung**\n{TREFFPUNKT}\n{BEGLEITUNG}\n\n**Was erwartet dich?**\n{PROGRAMM}\n\n**Teilnahme und Organisation**\nDie Teilnahme ist nur mit Zustimmung der Eltern bzw. Sorgeberechtigten möglich.\n{FAHRT}\n{RUECKFAHRT}\n\n**Anmeldung**\n{ANMELDUNG}\n{FRIST}\n\n{KONTAKT}',
  lernSaxPromo:'{TITEL}\n\nWann? {DATUM}, {ZEIT}\nWo? {ORT}\nTreffpunkt: {TREFFPUNKT}\nBegleitung: {BEGLEITUNG}\n\nDas erwartet dich: {PROGRAMM}\n\n{FAHRT}\n{RUECKFAHRT}\n{PLAETZE}\nAnmeldung: {ANMELDUNG} {FRIST}\n\nDie Teilnahme ist nur mit Zustimmung der Eltern bzw. Sorgeberechtigten möglich.\n{DATENSCHUTZ}\n\nDu möchtest dabei sein? Dann melde dich rechtzeitig an!'
 };
 const $=id=>document.getElementById(id),profile=()=>window.PAProfile?.get?.();
 function validTemplate(text){return ['{TITEL}','{DATUM}','{PROGRAMM}'].every(token=>String(text||'').includes(token))&&!/\{\s*\}/.test(String(text||''));}
 function read(){
  let value;
  try{value={...defaults,...JSON.parse(localStorage.getItem(KEY)||'{}'),...(profile()?.announcements||{})};}
  catch{value={...defaults,...(profile()?.announcements||{})};}
  if(!validTemplate(value.schoolNotice))value.schoolNotice=defaults.schoolNotice;
  if(!validTemplate(value.lernSaxPromo))value.lernSaxPromo=defaults.lernSaxPromo;
  return value;
 }
 function save(){const value={schoolNotice:$('schoolNoticeText').value,lernSaxPromo:$('lernSaxPromoText').value};try{localStorage.setItem(KEY,JSON.stringify(value));}catch{}const p=profile();if(p){p.announcements=value;try{window.PAProfile.save(p);}catch{}}$('noticeTextStatus').textContent='Werbetexte lokal gespeichert.';}
 const date=s=>{if(!s)return '';const [y,m,d]=s.split('-');return d+'.'+m+'.'+y;};
 function replace(text,d){
  // Alte/gespeicherte Textvorlagen können \u00fcbernommene Escape-Sequenzen statt echter Zeilenumbr\u00fcche enthalten.
  text=String(text||'').replace(/\\r\\n|\\n|\\r/g,'\n').replace(/\\t/g,' ').replace(/[\\t\\v\\f\\0-\\x08\\x0B\\x0C\\x0E-\\x1F]/g,'');
  const transport={ticket:'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen.',provided:'Das benötigte ÖPNV-Ticket wird bereitgestellt.',refund:'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Die Kosten können erstattet werden.','ticket-id':'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen.','refund-id':'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen. Die Kosten können erstattet werden.',custom:d.hintsCustom||''};
  const mode=d.returnMode|| (d.aloneHome?'independent':d.returnPlace==='school'?'school':d.returnPlace==='klotzsche'?'klotzsche':'on_site');
  const ride=mode==='on_site'?'Die Veranstaltung endet vor Ort. Eine Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche ist nach Absprache möglich.':mode==='independent'?'Die Veranstaltung endet vor Ort. Die Schülerinnen und Schüler treten die Rückfahrt selbstständig an.':mode==='school'?'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt zur Schule'+(d.returnTime?' (voraussichtlich '+d.returnTime+' Uhr)':'')+'.':'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt ins Stadtgebiet Klotzsche'+(d.returnTime?' (voraussichtlich '+d.returnTime+' Uhr)':'')+'.';
  const registration=[d.signup?'online unter '+d.signup:'',(!d.signup||d.signup)?'persönlich beim Praxisberater':''].filter(Boolean).join(' oder ');
  const map={TITEL:(d.noticeType||'Betriebserkundung')+': '+(d.company||'Betrieb'),DATUM:date(d.date),ZEIT:d.from&&d.to?d.from+'–'+d.to+' Uhr':d.from?d.from+' Uhr':'',ORT:[d.company,d.address].filter(Boolean).join(', '),TREFFPUNKT:[d.meettime?d.meettime+' Uhr':'',d.meeting||''].filter(Boolean).join(' – '),BEGLEITUNG:[d.leader,d.companions].filter(Boolean).join(', ')||'Praxisberatung',PROGRAMM:d.program||'',FAHRT:transport[d.hints]||'',RUECKFAHRT:ride,ANMELDUNG:registration,FRIST:d.deadline?'Anmeldung bis '+date(d.deadline)+'.':'',PLAETZE:d.capacity?'Plätze: '+d.capacity:'',DATENSCHUTZ:d.privacyNoticeEnabled?String(d.privacyNoticeText||'').replaceAll('{FIRMA}',d.company||'dem Betrieb'):'',KONTAKT:[d.leaderFullName,d.leaderRole,d.leaderAddress].filter(Boolean).join(' · ')};
  let out=String(text||'').replace(/\{([A-Z_]+)\}/g,(_,k)=>map[k]??'');
  out=out.replace(/\*\*/g,'').split(/\r?\n/).map(x=>x.trim()).filter((x,i,arr)=>x|| (i>0&&arr[i-1])).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  return out;
 }
 const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 function decodeLogo(data){const raw=atob(data.split(',')[1]);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
 async function docx(text,logo){
  const z=new JSZip(),has=!!logo,ps=text.split(/\r?\n/).map((line,i)=>'<w:p><w:pPr><w:spacing w:after="90"/></w:pPr><w:r><w:rPr>'+ (i===0?'<w:b/><w:sz w:val="30"/>':'<w:sz w:val="21"/>')+'</w:rPr><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>').join('');
  const pic=has?'<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1900000" cy="900000"/><wp:docPr id="1" name="Firmenlogo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="Firmenlogo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1900000" cy="900000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':'';
  z.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(has?'<Default Extension="png" ContentType="image/png"/>':'')+'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  if(has){z.file('word/media/logo.png',decodeLogo(logo));z.file('word/_rels/document.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>');}
  z.file('word/document.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+pic+ps+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="650" w:bottom="650" w:left="850" w:right="850"/></w:sectPr></w:body></w:document>');
  return z.generateAsync({type:'uint8array'});
 }
 async function pdf(text,logo){
  const {PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),page=doc.addPage([595.28,841.89]),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);let y=800,margin=42;
  if(logo){try{const img=await doc.embedPng(decodeLogo(logo));const scale=Math.min(150/img.width,60/img.height);page.drawImage(img,{x:595.28-margin- img.width*scale,y:y- img.height*scale,width:img.width*scale,height:img.height*scale});}catch{}}
  const lines=text.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){const line=lines[i].trim();if(!line){y-=8;continue;}const title=i===0,size=title?18:10.5,f=title?bold:font,max=595.28-2*margin;let current='';for(const word of line.split(/\s+/)){const test=current?current+' '+word:word;if(f.widthOfTextAtSize(test,size)>max&&current){page.drawText(current,{x:margin,y,size,font:f,color:rgb(.08,.12,.18)});y-=size+4;current=word;}else current=test;}if(current){page.drawText(current,{x:margin,y,size,font:f,color:rgb(.08,.12,.18)});y-=size+5;}if(y<42)throw Error('Der Schulaushang passt nicht auf eine A4-Seite. Bitte Programmbeschreibung oder Text kürzen.');}
  return doc.save();
 }
 function init(){const v=read();$('schoolNoticeText').value=v.schoolNotice;$('lernSaxPromoText').value=v.lernSaxPromo;$('schoolNoticeText').addEventListener('input',save);$('lernSaxPromoText').addEventListener('input',save);$('resetNoticeTexts').addEventListener('click',()=>{$('schoolNoticeText').value=defaults.schoolNotice;$('lernSaxPromoText').value=defaults.lernSaxPromo;save();});}
 async function addSchoolNotice(zip,folder,d,opts={}){const t=replace($('schoolNoticeText').value,d),logo=opts.logoDataUrl||'';zip.file(folder+'11 Schulaushang.docx',await docx(t,logo));zip.file(folder+'12 Schulaushang.pdf',await pdf(t,logo));}
 function addLernsax(zip,folder,d){zip.file(folder+'13 Lernsax-Ankündigung.txt',replace($('lernSaxPromoText').value,d)+'\n');}
 window.PABEAnnouncements={addSchoolNotice,addLernsax,defaults,replace};
 document.addEventListener('DOMContentLoaded',()=>{if($('schoolNoticeText'))init();});
})();
