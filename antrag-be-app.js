'use strict';
(()=>{
const $=id=>document.getElementById(id), Z=window.JSZip, P=window.PDFLib;
let roster=[],selected=new Set(),evReceived=new Set(),pendingSaved=null,printUrl='',busy=false,logoDataUrl='',logoFileName='';
const SCHOOL_TEMPLATE_KEY='pa-be-school-template-v1';
const FIELDS=['noticeType','company','date','address','from','to','meeting','meettime','returnMode','returnTime','deadline','evdeadline','field','jobs','capacity','transport','leader','companions','signup','hints','program','remarks','eventType','pedagogical','leaderFullName','leaderRole','leaderAddress','hintsCustom','privacyNoticeText'];
const returnMode=d=>['on_site','independent','klotzsche','school'].includes(d?.returnMode)?d.returnMode:d?.aloneHome?'independent':d?.returnPlace==='klotzsche'?'klotzsche':d?.returnPlace==='school'?'school':'on_site';
const returnDescription=d=>({on_site:'Veranstaltung endet vor Ort; optionale Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche (Einverständnis der Eltern erforderlich)',independent:'Veranstaltung endet vor Ort; selbstständige Rückfahrt der Schülerinnen und Schüler',klotzsche:'Gemeinsame Rückfahrt ins Stadtgebiet Klotzsche',school:'Gemeinsame Rückfahrt zur Schule'})[returnMode(d)];
const returnStatement=d=>{const mode=returnMode(d),time=d.returnTime?' (voraussichtlich '+d.returnTime+' Uhr)':'';return mode==='on_site'?'Die Veranstaltung endet vor Ort. Eine Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche ist nach Absprache möglich.':mode==='independent'?'Die Veranstaltung endet vor Ort. Die Schülerinnen und Schüler treten die Rückfahrt selbstständig an.':mode==='klotzsche'?'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt ins Stadtgebiet Klotzsche'+time+'.':'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt zur Schule'+time+'.';};
const val=id=>$(id).value.trim(), data=()=>{const out=Object.fromEntries(FIELDS.map(x=>[x,val(x)]));if(out.meeting==='__custom__')out.meeting=val('meetingCustom');out.privacyNoticeEnabled=$('privacyNoticeEnabled')?.checked||false;return out;};
function syncMeetingCustom(){const custom=$('meeting').value==='__custom__';$('meetingCustom').hidden=!custom;}
$('meeting').addEventListener('change',syncMeetingCustom);
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const clean=x=>String(x||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,95)||'Unbekannt';
const fmt=x=>{if(!/^\d{4}-\d\d-\d\d$/.test(x||''))return '';const [y,m,d]=x.split('-');const dt=new Date(`${x}T12:00:00Z`);return `${d}.${m}.${y} (${['So','Mo','Di','Mi','Do','Fr','Sa'][dt.getUTCDay()]})`;};
const compact=x=>{const bits=String(x||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);return bits;};
function normClass(x){return String(x||'').trim().replace(/^([0-9]+)([a-z])$/i,(_,n,l)=>n+l.toLowerCase());}
function getNameParts(value){if(value&&typeof value==='object'){const first=String(value.firstName||'').trim(),last=String(value.lastName||'').trim();if(first||last)return [first,last];value=value.name;}const a=String(value||'').trim().split(/\s+/).filter(Boolean);return a.length<2?['',a[0]||'']:[a.slice(0,-1).join(' '),a.at(-1)];}
function compareStudents(a,b){const cs=normClass(a.cls).localeCompare(normClass(b.cls),'de',{numeric:true,sensitivity:'base'});if(cs)return cs;const an=getNameParts(a),bn=getNameParts(b);return an[1].localeCompare(bn[1],'de',{sensitivity:'base'})||an[0].localeCompare(bn[0],'de',{sensitivity:'base'});}
function got(){return roster.filter((x,i)=>selected.has(i)).sort(compareStudents).map(x=>({...x,cls:normClass(x.cls)}));}
const studentKey=st=>normClass(st.cls)+'|'+String(st.name||[st.firstName,st.lastName].filter(Boolean).join(' ')).trim().replace(/\s+/g,' ').toLocaleLowerCase('de');
function selectedStatus(){const n=selected.size,c=+val('capacity');$('selection').textContent=`${n} Schüler ausgewählt${c?' · '+Math.max(0,c-n)+' von '+c+' Plätzen frei':''}${c&&n>c?' · ACHTUNG: Kapazität überschritten':''}`;
 const received=[...selected].filter(i=>evReceived.has(i)).length;
 $('evSummary').textContent=`Einverständniserklärungen erhalten: ${received} von ${n} · Offen: ${n-received}`;
}
function applySaved(){if(!pendingSaved||!roster.length)return;
 selected.clear();evReceived.clear();const selectedKeys=new Set(pendingSaved.selected||[]),receivedKeys=new Set(pendingSaved.evReceived||[]);
 const emailMap=new Map((pendingSaved.emails||[]).map(x=>[x.key,x.emails||[]]));
 roster.forEach((st,i)=>{const k=studentKey(st);if(selectedKeys.has(k))selected.add(i);if(receivedKeys.has(k))evReceived.add(i);if(emailMap.has(k))st.emails=emailMap.get(k);});
 $('status').textContent=`Veranstaltung geladen: ${selected.size} zugeordnete Teilnehmer, ${evReceived.size} EV-Häkchen. Bitte Schülerliste prüfen.`;
 pendingSaved=null;
}
function refreshClassFilter(){const classes=[...new Set(roster.map(x=>normClass(x.cls)))].sort((a,b)=>a.localeCompare(b,'de',{numeric:true}));$('classFilter').replaceChildren(new Option('Alle Klassen',''),...classes.map(x=>new Option(x,x)));return classes;}
function cleanStudent(st){if(!st||typeof st!=='object')return null;const cls=normClass(st.cls);let first=String(st.firstName||'').trim().replace(/\s+/g,' '),last=String(st.lastName||'').trim().replace(/\s+/g,' '),name=String(st.name||[first,last].filter(Boolean).join(' ')).trim().replace(/\s+/g,' ');if(!first||!last){const p=getNameParts(name);if(!first)first=p[0];if(!last)last=p[1];}name=[first,last].filter(Boolean).join(' ')||name;if(!cls||!name)return null;const emails=[...new Set((Array.isArray(st.emails)?st.emails:[]).map(x=>String(x||'').trim().toLowerCase()).filter(x=>/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(x)))];return {cls,name,firstName:first,lastName:last,emails,origin:String(st.origin||'')};}

async function parseFormsExcel(file){
 const zip=await Z.loadAsync(file);
 const read=async path=>{const part=zip.file(path);if(!part)throw Error('Excel-Dateiteil fehlt: '+path);return new DOMParser().parseFromString(await part.async('string'),'application/xml');};
 const wb=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 const paths={};
 for(const rel of [...rels.getElementsByTagNameNS('*','Relationship')]){
  let target=rel.getAttribute('Target')||'';
  target=target.replace(/^\/+/, '');
  if(!target.startsWith('xl/'))target='xl/'+target;
  target=target.replace(/\/[^/]+\/\.\.\//g,'/');
  paths[rel.getAttribute('Id')]=target;
 }
 const sheets=[...wb.getElementsByTagNameNS('*','sheet')];
 if(!sheets.length)throw Error('Die Excel-Datei enthält kein Tabellenblatt.');
 const sheet=sheets[0],rid=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet.getAttribute('r:id');
 const sheetPath=paths[rid];
 if(!sheetPath)throw Error('Das erste Tabellenblatt konnte nicht gefunden werden.');
 let shared=[];
 if(zip.file('xl/sharedStrings.xml')){
  const doc=await read('xl/sharedStrings.xml');
  shared=[...doc.getElementsByTagNameNS('*','si')].map(si=>[...si.getElementsByTagNameNS('*','t')].map(t=>t.textContent||'').join(''));
 }
 const doc=await read(sheetPath);
 if(doc.querySelector('parsererror'))throw Error('Das Tabellenblatt ist nicht lesbar.');
 const rows=[...doc.getElementsByTagNameNS('*','sheetData')].flatMap(x=>[...x.getElementsByTagNameNS('*','row')]);
 if(rows.length<2)throw Error('Die Forms-Liste enthält keine Anmeldedaten.');
 const colNo=ref=>{let n=0;for(const ch of (String(ref).match(/^[A-Z]+/i)||[''])[0].toUpperCase())n=n*26+ch.charCodeAt(0)-64;return n-1;};
 const parsed=rows.map(row=>{
  const cells={};
  for(const cell of [...row.getElementsByTagNameNS('*','c')]){
   const i=colNo(cell.getAttribute('r'));if(i<0)continue;
   const type=cell.getAttribute('t');let value=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';
   if(type==='s')value=shared[Number(value)]??'';
   else if(type==='inlineStr')value=[...cell.getElementsByTagNameNS('*','t')].map(t=>t.textContent||'').join('');
   cells[i]=String(value).trim();
  }
  return {line:Number(row.getAttribute('r'))||0,cells};
 });
 const headerKey=value=>String(value||'').toLocaleLowerCase('de').replace(/[^a-zäöüß]/g,'');
 const headers={};
 for(const [i,value] of Object.entries(parsed[0].cells))headers[headerKey(value)]=Number(i);
 const find=(...names)=>{for(const name of names){const i=headers[headerKey(name)];if(i!==undefined)return i;}return -1;};
 const firstCol=find('Vorname'),lastCol=find('Nachname'),classCol=find('Klasse'),fullCol=find('Name');
 const emailColumns=Object.entries(parsed[0].cells)
  .filter(([index,value])=>/(email|mailadresse|mailkontakt|kontaktmail|elternmail|parentemail)/.test(headerKey(value)))
  .map(([index,header])=>({index:Number(index),header:String(header||'')}));
 if(classCol<0)throw Error('Die Spalte „Klasse“ fehlt.');
 if((firstCol<0||lastCol<0)&&fullCol<0)throw Error('Es fehlen „Vorname“ und „Nachname“ (alternativ „Name“).');
 const get=(row,index)=>index<0?'':String(row.cells[index]??'').trim();
 const students=[],byKey=new Map();let duplicates=0,incomplete=0,empty=0;
 for(const row of parsed.slice(1)){
  let first=get(row,firstCol),last=get(row,lastCol),full=get(row,fullCol),klass=normClass(get(row,classCol));
  if(!first&&!last&&!full&&!klass){empty++;continue;}
  if((!first||!last)&&full){
   const parts=getNameParts(full);if(!first)first=parts[0];if(!last)last=parts[1];
  }
  if(!first||!last||!klass){incomplete++;continue;}
  first=first.replace(/\s+/g,' ').trim();last=last.replace(/\s+/g,' ').trim();const name=first+' '+last,key=studentKey({cls:klass,name});
  const rowEmails=[...new Set(emailColumns.flatMap(col=>(get(row,col.index).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]).map(x=>x.toLowerCase())))];
  if(byKey.has(key)){duplicates++;const existing=byKey.get(key);existing.emails=[...new Set([...(existing.emails||[]),...rowEmails])];continue;}
  const student={cls:klass,name,firstName:first,lastName:last,emails:[...new Set(rowEmails)],origin:'Microsoft Forms'};
  students.push(student);byKey.set(key,student);
 }
 if(!students.length)throw Error('Keine vollständigen Anmeldungen gefunden. Bitte die Spalten Vorname, Nachname und Klasse prüfen.');
 const emailCount=new Set(students.flatMap(x=>x.emails||[])).size;
 return {students,duplicates,incomplete,empty,emailColumnFound:emailColumns.length>0,emailCount,emailHeaders:emailColumns.map(x=>x.header)};
}

function render(){const filter=val('classFilter'),q=val('search').toLowerCase(),target=$('students');target.replaceChildren();let visible=0;
 const head=document.createElement('div');head.style.cssText='display:grid;grid-template-columns:minmax(150px,1fr) 95px;gap:12px;padding:7px 6px;font-weight:700';head.innerHTML='<span>Teilnahme</span><span>EV erhalten</span>';target.append(head);
 roster.forEach((st,i)=>{if(filter&&st.cls!==filter||q&&!st.name.toLowerCase().includes(q))return;visible++;
 const label=document.createElement('label');label.style.cssText='display:grid;grid-template-columns:minmax(150px,1fr) 95px;gap:12px;align-items:center';
 const first=document.createElement('span'),cb=document.createElement('input');cb.type='checkbox';cb.checked=selected.has(i);cb.onchange=()=>{cb.checked?selected.add(i):selected.delete(i);selectedStatus();};first.append(cb,document.createTextNode(' '+normClass(st.cls)+' · '+st.name));
 const ev=document.createElement('input');ev.type='checkbox';ev.title='Unterschriebene Einverständniserklärung liegt vor';ev.setAttribute('aria-label','Einverständniserklärung erhalten: '+st.name);ev.checked=evReceived.has(i);ev.onchange=()=>{ev.checked?evReceived.add(i):evReceived.delete(i);selectedStatus();};
 label.append(first,ev);target.append(label);});if(!visible)target.textContent='Keine passenden Schüler.';selectedStatus();}
$('excel').addEventListener('change',async()=>{const file=$('excel').files[0];if(!file)return;try{const r=await EPCore.excel(file);roster=r.students.map(x=>({...x,cls:normClass(x.cls)})).sort(compareStudents);selected.clear();evReceived.clear();applySaved();const classes=[...new Set(roster.map(x=>x.cls))].sort();$('classFilter').replaceChildren(new Option('Alle Klassen',''),...classes.map(x=>new Option(x,x)));$('excelStatus').textContent=`${roster.length} Schüler aus ${classes.length} Klassen. `+(r.warnings.length?r.warnings.slice(0,3).join(' · '):'');render();}catch(e){roster=[];selected.clear();evReceived.clear();render();$('excelStatus').textContent='Importfehler: '+e.message;}});
$('formsExcel').addEventListener('change',async()=>{
 const file=$('formsExcel').files[0];if(!file)return;
 if(roster.length&&!confirm('Die Forms-Anmeldungen werden mit der vorhandenen Teilnehmerliste abgeglichen. Bereits vorhandene Schüler werden aktualisiert, neue ergänzt. Auswahl und EV-Häkchen bleiben erhalten. Fortfahren?')){$('formsExcel').value='';return;}
 $('formsStatus').textContent='Excel-Forms-Liste wird lokal eingelesen und abgeglichen …';
 try{
  const result=await parseFormsExcel(file);
  const selectedKeys=new Set([...selected].map(i=>roster[i]).filter(Boolean).map(studentKey));
  const receivedKeys=new Set([...evReceived].map(i=>roster[i]).filter(Boolean).map(studentKey));
  if(pendingSaved){
   for(const k of pendingSaved.selected||[])selectedKeys.add(k);
   for(const k of pendingSaved.evReceived||[])receivedKeys.add(k);
   const oldEmails=new Map((pendingSaved.emails||[]).map(x=>[x.key,x.emails||[]]));
   result.students.forEach(st=>{const saved=oldEmails.get(studentKey(st));if(!(st.emails||[]).length&&saved?.length)st.emails=saved;});
   pendingSaved=null;
  }
  const merged=new Map(roster.map(st=>[studentKey(st),{...st,cls:normClass(st.cls)}]));
  let added=0,updated=0;
  for(const incoming of result.students){
   const key=studentKey(incoming),old=merged.get(key);
   if(old){merged.set(key,{...old,...incoming,emails:incoming.emails?.length?incoming.emails:(old.emails||[]),origin:'Microsoft Forms'});updated++;}
   else{merged.set(key,{...incoming});selectedKeys.add(key);added++;}
  }
  roster=[...merged.values()].sort(compareStudents);
  selected.clear();evReceived.clear();
  roster.forEach((st,index)=>{const key=studentKey(st);if(selectedKeys.has(key))selected.add(index);if(receivedKeys.has(key))evReceived.add(index);});
  const classes=refreshClassFilter();$('search').value='';render();
  const summary=classes.map(cls=>cls+': '+roster.filter(x=>x.cls===cls).length).join(' · ');
  $('formsStatus').textContent=result.students.length+' eindeutige Forms-Anmeldungen abgeglichen: '+added+' neu ergänzt, '+updated+' bereits vorhandene aktualisiert. Insgesamt '+roster.length+' Teilnehmer ('+summary+'). '+selected.size+' ausgewählt; vorhandene EV-Häkchen blieben erhalten.'+
   (result.duplicates?' '+result.duplicates+' doppelte Anmeldung(en) innerhalb des Exports wurden übersprungen.':'')+
   (result.incomplete?' '+result.incomplete+' unvollständige Zeile(n) wurden übersprungen.':'')+
   (result.emailColumnFound?(result.emailCount?' '+result.emailCount+' eindeutige E-Mail-Adresse(n) aus '+result.emailHeaders.join(', ')+' erfasst.':' E-Mail-Spalte(n) erkannt ('+result.emailHeaders.join(', ')+'), aber keine gültigen Adressen gefunden.'):' Keine passende E-Mail-Spalte erkannt.');
  $('excelStatus').textContent='Forms-Abgleich: '+added+' neu, '+updated+' aktualisiert. Insgesamt '+roster.length+' Teilnehmende aus '+classes.length+' Klassen.';
  $('status').textContent='Forms-Abgleich abgeschlossen. Teilnehmerliste und Auswahl bitte prüfen.';
 }catch(e){$('formsStatus').textContent='Importfehler: '+e.message;}
});
$('classFilter').onchange=render;$('search').oninput=render;
for(const [id,on] of [['all',true],['none',false]])$(id).onclick=()=>{const f=val('classFilter'),q=val('search').toLowerCase();roster.forEach((s,i)=>{if((!f||s.cls===f)&&(!q||s.name.toLowerCase().includes(q)))on?selected.add(i):selected.delete(i);});render();};

async function prepareLogo(file){
 const bitmap=await createImageBitmap(file),scale=Math.min(1,1000/bitmap.width,600/bitmap.height);
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('Das Logo konnte nicht verarbeitet werden.');
 return 'data:image/png;base64,'+bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}
$('logoUpload').addEventListener('change',async()=>{
 const file=$('logoUpload').files?.[0];if(!file)return;
 try{logoDataUrl=await prepareLogo(file);logoFileName=file.name;$('logoStatus').textContent='Firmenlogo übernommen: '+file.name+'. Es wird automatisch in den Schulaushang und das ZIP aufgenommen.';}
 catch(e){logoDataUrl='';logoFileName='';$('logoStatus').textContent='Logo nicht übernommen: '+e.message;}
});

function download(content,name,type='application/octet-stream'){const u=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
$('saveProject').onclick=()=>{const payload={version:6,event:data(),logo:logoDataUrl?{name:logoFileName,data:logoDataUrl}:null,roster:roster.map(st=>({cls:normClass(st.cls),name:st.name,firstName:st.firstName||'',lastName:st.lastName||'',emails:[...(st.emails||[])],origin:st.origin||''})),selected:[...selected].map(i=>studentKey(roster[i])).filter(Boolean),evReceived:[...evReceived].map(i=>studentKey(roster[i])).filter(Boolean)};download(JSON.stringify(payload,null,2),clean(val('company')||'BE')+' Veranstaltung.json','application/json');$('status').textContent='Veranstaltung mit vollständiger Teilnehmerliste, Klassen, E-Mail-Adressen, Auswahl und EV-Rücklauf gespeichert.';};
$('loadProject').onchange=async()=>{const f=$('loadProject').files[0];if(!f)return;try{const j=JSON.parse(await f.text());if(![1,2,3,4,5].includes(j.version)||!j.event||typeof j.event!=='object')throw Error('Unbekanntes Veranstaltungsformat');for(const id of FIELDS)if(typeof j.event[id]==='string'){const el=$(id),saved=j.event[id];if((id==='hints'||id==='meeting'||id==='returnMode')&&el.tagName==='SELECT'&&saved&&![...el.options].some(o=>o.value===saved))el.add(new Option((id==='meeting'?'Bisheriger eigener Treffpunkt: ':'Bisherige Freitextangabe: ')+saved,saved));el.value=saved;if(id==='meeting')syncMeetingCustom();}
 if(!j.event.returnMode)$('returnMode').value=j.event.aloneHome?'independent':j.event.returnPlace==='klotzsche'?'klotzsche':j.event.returnPlace==='school'?'school':'on_site';$('privacyNoticeEnabled').checked=!!j.event.privacyNoticeEnabled;if(j.version>=4&&j.logo&&typeof j.logo.data==='string'&&j.logo.data.startsWith('data:image/png;base64,')){logoDataUrl=j.logo.data;logoFileName=String(j.logo.name||'Firmenlogo');}else{logoDataUrl='';logoFileName='';}
 $('logoStatus').textContent=logoDataUrl?'Firmenlogo aus Veranstaltungs-JSON geladen: '+logoFileName:'Kein Firmenlogo hinterlegt.';
 if(j.version===3||j.version===4||j.version===5){if(!Array.isArray(j.roster))throw Error('Die gespeicherte Teilnehmerliste fehlt.');const unique=new Map();j.roster.map(cleanStudent).filter(Boolean).forEach(st=>{const key=studentKey(st),old=unique.get(key);unique.set(key,old?{...old,emails:[...new Set([...(old.emails||[]),...(st.emails||[])])]}:st);});roster=[...unique.values()].sort(compareStudents);const selectedKeys=new Set(Array.isArray(j.selected)?j.selected:roster.map(studentKey)),receivedKeys=new Set(Array.isArray(j.evReceived)?j.evReceived:[]);selected.clear();evReceived.clear();roster.forEach((st,index)=>{const key=studentKey(st);if(selectedKeys.has(key))selected.add(index);if(receivedKeys.has(key))evReceived.add(index);});pendingSaved=null;const classes=refreshClassFilter();$('search').value='';render();$('excelStatus').textContent='JSON-Teilnehmerliste: '+roster.length+' Schüler aus '+classes.length+' Klassen geladen.';$('status').textContent='Veranstaltung einschließlich vollständiger Teilnehmerliste und E-Mail-Adressen geladen. Ein erneuter Excel-Import ist nicht nötig.';
 }else{pendingSaved=j.version===2?{selected:Array.isArray(j.selected)?j.selected:[],evReceived:Array.isArray(j.evReceived)?j.evReceived:[],emails:Array.isArray(j.emails)?j.emails:[]}:null;if(roster.length)applySaved();else $('status').textContent='Veranstaltungsdaten geladen. Für dieses ältere JSON-Format bitte die passende Excel-Schülerliste einlesen, damit Teilnehmer und EV-Häkchen zugeordnet werden.';}
 selectedStatus();}catch(e){$('status').textContent='Datei konnte nicht geladen werden: '+e.message;}};
// DOCX: in sich geschlossenes, mit Word/LibreOffice bearbeitbares OOXML. Kein Cloud-Dienst.
const wP=(str,bold=false)=>`<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r>${bold?'<w:rPr><w:b/></w:rPr>':''}<w:t xml:space="preserve">${esc(str)}</w:t></w:r></w:p>`;
const wTable=rows=>`<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>${rows.map(row=>`<w:tr>${row.map(c=>`<w:tc><w:tcPr><w:tcW w:w="3300" w:type="dxa"/></w:tcPr>${wP(c)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
async function docx(title,paragraphs,tables=[]){const zip=new Z();zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');zip.file('word/document.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${wP(title,true)}${paragraphs.map(x=>wP(x)).join('')}${tables.map(x=>wTable(x)).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:bottom="1000" w:left="1100" w:right="1100"/></w:sectPr></w:body></w:document>`);return zip.generateAsync({type:'uint8array'});}
function setCell(tc,text){if(!tc)return;const ts=[...tc.getElementsByTagNameNS('*','t')];if(ts.length){ts[0].textContent=String(text||'');for(const t of ts.slice(1))t.textContent='';}else{const p=tc.getElementsByTagNameNS('*','p')[0];if(p){const r=tc.ownerDocument.createElementNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','w:r'),t=tc.ownerDocument.createElementNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','w:t');t.textContent=String(text||'');r.append(t);p.append(r);}}}
function tableCells(row){return [...row.childNodes].filter(e=>e.localName==='tc');}
function setAt(table,ri,ci,text){const rows=[...table.childNodes].filter(x=>x.localName==='tr'),cells=tableCells(rows[ri]);if(!cells[ci])throw Error('Die Exkursionsantrag-Vorlage hat eine unerwartete Tabellenstruktur.');setCell(cells[ci],text);}
function desc(d){return `Betriebserkundung ${d.company}`;}
function lernSaxText(d,students){const names=students.map(st=>normClass(st.cls)+' '+st.name).join('\n');return [`Betriebserkundung ${d.company||'TITEL'}`,`Treff: ${d.meettime||'TREFFZEIT'} Uhr · ${d.meeting||'Haupteingang der Schule'}`,'Begleitung durch Praxisberater',`Veranstaltung von ${d.from||'UHRZEIT'} bis ${d.to||'UHRZEIT'}`,`Adresse: ${d.address||'ADRESSE'}`,`Rückkehr: ${returnDescription(d)}`,'','Folgende SuS sind angemeldet:','',names,'','Zustimmung der Eltern liegt vor. Falls keine Freistellung vom Unterricht möglich ist, bitte um kurze Info. Viele Grüße, Ralf'].join('\n');}

async function aushangDocx(d,students){
 const ordered=[...students].sort(compareStudents),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const dateText=fmt(d.date)||'DATUM';
 const meetTime=d.meettime?d.meettime+' Uhr':'TREFFZEIT';
 const meetPlace=d.meeting||'vor der Schultür';
 const from=d.from?d.from+' Uhr':'UHRZEIT',to=d.to?d.to+' Uhr':'UHRZEIT';
 const addr=d.address||'ADRESSE';
 const para=(text,size,bold,before,after,align)=>'<w:p><w:pPr><w:spacing w:before="'+(before||0)+'" w:after="'+(after===undefined?120:after)+'"/> '+(align?'<w:jc w:val="'+align+'"/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="'+size+'"/>'+(bold?'<w:b/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(text)+'</w:t></w:r></w:p>';
 const widths=[1000,1500,3500,3638];
 const cell=(value,width,header,fill)=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:vAlign w:val="center"/>'+(fill?'<w:shd w:val="clear" w:color="auto" w:fill="'+fill+'"/>':'')+'</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/>'+(header?'<w:b/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(value)+'</w:t></w:r></w:p></w:tc>';
 const makeRow=(values,header,index)=>'<w:tr><w:trPr><w:trHeight w:val="'+(header?500:440)+'" w:hRule="atLeast"/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+values.map((v,i)=>cell(v,widths[i],header,header?'F2F2F2':(index%2===0?'DDEBF7':'FFFFFF'))).join('')+'</w:tr>';
 const bodyRows=ordered.length+3;
 const table='<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="8" w:color="404040"/><w:left w:val="single" w:sz="8" w:color="404040"/><w:bottom w:val="single" w:sz="8" w:color="404040"/><w:right w:val="single" w:sz="8" w:color="404040"/><w:insideH w:val="single" w:sz="4" w:color="8EAADB"/><w:insideV w:val="single" w:sz="4" w:color="808080"/></w:tblBorders><w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+makeRow(['lfd. Nr.','Klasse','Vorname','Nachname'],true,0)+Array.from({length:bodyRows},(_,i)=>{const st=ordered[i],parts=st?getNameParts(st):['',''];return makeRow([st?String(i+1):'',st?normClass(st.cls):'',parts[0],parts[1]],false,i);}).join('')+'</w:tbl>';
 let logoDrawing='',rels='',media='';
 if(logoDataUrl){
  const b64=logoDataUrl.split(',')[1]||'',binary=atob(b64),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  if(!bytes.length)throw Error('Das hochgeladene Logo ist leer oder ungültig.');
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  let cx=1828800,cy=Math.round(cx*bitmap.height/bitmap.width),maxCy=731520;
  if(cy>maxCy){cy=maxCy;cx=Math.round(cy*bitmap.width/bitmap.height);}
  bitmap.close();
  logoDrawing='<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Veranstaltungslogo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';
  rels='<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>';
  media=bytes;
 }
 const logoCell='<w:tc><w:tcPr><w:tcW w:w="3138" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'+(logoDrawing?logoDrawing:'')+'</w:p></w:tc>';
 const header='<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="6500"/><w:gridCol w:w="3138"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="6500" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+para('Berufsfelderkundung '+d.company,30,true,0,0)+'</w:tc>'+logoCell+'</w:tr></w:tbl>';
 const detailParts=[];if(d.field)detailParts.push('Berufsfeld: '+d.field);if(d.jobs)detailParts.push('Ausbildungsberufe: '+d.jobs);const detailLine=detailParts.length?para(detailParts.join(' · '),24,false,120,360):'';
 const content=header+detailLine+para(dateText,28,true,760,620)+para('Treff: '+meetTime+' '+meetPlace,24,false,0,220)+para('Vor Ort: '+from+' – '+to+' (Ende vor Ort)',24,false,0,220)+para(addr,24,false,0,0)+para('Angemeldete SuS:',24,false,900,180)+table+para('Zustimmung der Eltern liegt vor. Falls keine Freistellung vom Unterricht möglich ist, bitte um kurze Info. Viele Grüße, Ralf',22,false,700,0);
 const docXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+W+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:bottom="800" w:left="900" w:right="900"/></w:sectPr></w:body></w:document>';
 const zip=new Z();
 zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+'<Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file('word/document.xml',docXml);
 zip.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels+'</Relationships>');
 if(media)zip.file('word/media/logo.png',media);
 return zip.generateAsync({type:'uint8array'});
}



async function posterBrandingPng(){
 const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="175" viewBox="0 0 1300 175"><rect width="1300" height="175" fill="white"/><g font-family="Arial,sans-serif" fill="#111"><text x="23" y="31" font-size="21">SACHSEN</text><text x="123" y="70" font-size="23">Die Maßnahme »Praxisberaterinnen und Praxisberater an Oberschulen« wird finanziert</text><text x="123" y="102" font-size="23">durch Steuermittel auf der Grundlage des vom Sächsischen Landtag beschlossenen</text><text x="123" y="134" font-size="23">Haushaltes sowie durch Mittel der Bundesagentur für Arbeit Regionaldirektion Sachsen.</text><text x="1023" y="84" font-size="24" font-weight="bold">Bundesagentur für Arbeit</text><text x="1023" y="113" font-size="21">Regionaldirektion Sachsen</text></g><g fill="#16883b"><path d="M23 45h86v12H23zM23 63h86v12H23zM23 81h86v12H23zM23 99h86v12H23zM23 117h86v12H23zM23 135h86v12H23z"/><path d="M23 45h18v102H23z"/></g><circle cx="989" cy="82" r="22" fill="#d71920"/><path d="M977 94l12-27 13 27h-7l-6-13-6 13z" fill="white"/></svg>';
 const bmp=await createImageBitmap(new Blob([svg],{type:'image/svg+xml'}));
 const canvas=document.createElement('canvas');canvas.width=1300;canvas.height=175;
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1300,175);ctx.drawImage(bmp,0,0);bmp.close();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 return new Uint8Array(await blob.arrayBuffer());
}
async function studentPosterDocx(d){
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const date=d.date&&d.date.length===10?fmt(d.date):'DATUM · WOCHENTAG';
 const time=[d.from,d.to].filter(Boolean).join('–')+(d.from||d.to?' Uhr':'ZEIT');
 const jobs=[d.field,d.jobs].filter(Boolean).join(' · ')||'Berufsfeld / Ausbildungsberufe';
 const meet=[d.meettime?d.meettime+' Uhr':'',d.meeting||'Treffpunkt','(Begleitung durch Praxisberater)'].filter(Boolean).join(' · ');
 const label=(s)=>'<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:b/><w:color w:val="0066A1"/></w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>';
 const value=(s,after=160)=>'<w:p><w:pPr><w:spacing w:before="0" w:after="'+after+'" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="30"/></w:rPr><w:t xml:space="preserve">'+esc(s||'—')+'</w:t></w:r></w:p>';
 const row=(heading,content,fill='EAF2F7')=>'<w:tr><w:trPr><w:trHeight w:val="1150" w:hRule="atLeast"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9638" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="'+fill+'"/><w:tcMar><w:top w:w="170" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:bottom w:w="170" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tcMar></w:tcPr>'+label(heading)+value(content,0)+'</w:tc></w:tr>';
 let imageDrawing='',rels='',media='';
 if(logoDataUrl){
  const b64=logoDataUrl.split(',')[1]||'',binary=atob(b64),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  if(!bytes.length)throw Error('Das hochgeladene Logo ist leer oder ungültig.');
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  let cx=1500000,cy=Math.round(cx*bitmap.height/bitmap.width),maxCy=650000;
  if(cy>maxCy){cy=maxCy;cx=Math.round(cy*bitmap.width/bitmap.height);}
  bitmap.close();
  imageDrawing='<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Veranstaltungslogo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';
  rels='<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>';
  media=bytes;
 }
 const logoCell='<w:tc><w:tcPr><w:tcW w:w="2800" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'+imageDrawing+'</w:p></w:tc>';
 const brandText=logoDataUrl?'':value(d.company||'Betrieb',0);
 const header='<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="6838"/><w:gridCol w:w="2800"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="6838" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+value(d.company||'Betrieb',0).replace('w:sz w:val="30"','w:sz w:val="44"')+'</w:tc>'+logoCell+'</w:tr></w:tbl>';
 const dateBanner='<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:shd w:fill="0066A1"/><w:tcMar><w:top w:w="210" w:type="dxa"/><w:bottom w:w="210" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="42"/><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">'+esc(date)+'</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
 const fields=[
  row('ADRESSE',d.address||'Straße, Hausnummer · PLZ Ort'),
  row('BERUFSFELD / AUSBILDUNGSBERUFE:',jobs,'F3F6F8'),
  row('PROGRAMM',d.program||'Was erwartet euch?'),
  row('TREFFZEIT / -ORT',meet,'F3F6F8'),
  row('ZEIT',time),
  row('KAPAZITÄT',d.capacity?d.capacity+' Plätze':'Anzahl der verfügbaren Plätze','F3F6F8'),
  row('ANMELDUNG','Beim Praxisberater oder online'+(d.signup?' · '+d.signup:''), 'EAF2F7')
 ].join('');
 const footer='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="220" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="38"/><w:b/><w:color w:val="004169"/></w:rPr><w:t>DU MÖCHTEST DABEI SEIN?</w:t></w:r></w:p><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="30"/><w:b/><w:color w:val="0066A1"/></w:rPr><w:t>DANN MELDE DICH RECHTZEITIG AN!</w:t></w:r></w:p>';
 const brandBytes=await posterBrandingPng();
 const content='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="100" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="58"/><w:b/><w:color w:val="004169"/></w:rPr><w:t>BETRIEBSERKUNDUNG</w:t></w:r></w:p>'+header+'<w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>'+dateBanner+'<w:p><w:pPr><w:spacing w:after="90"/></w:pPr></w:p><w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="9638"/></w:tblGrid>'+fields+'</w:tbl>'+footer;
 const docXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+W+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+content+'<w:sectPr><w:footerReference w:type="default" r:id="rIdBrandFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="650" w:bottom="1050" w:left="850" w:right="850"/></w:sectPr></w:body></w:document>';
 const zip=new Z();
 zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(logoDataUrl?'<Default Extension="png" ContentType="image/png"/>':'')+'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file('word/document.xml',docXml);
 zip.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels+'<Relationship Id="rIdBrandFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
 zip.file('word/footer1.xml','<?xml version="1.0" encoding="UTF-8"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="10400000" cy="1400000"/><wp:docPr id="2" name="Förderleiste Sachsen und Bundesagentur"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="2" name="foerderleiste.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdBrand"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="10400000" cy="1400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></w:drawing></w:r></w:p></w:ftr>');
 zip.file('word/_rels/footer1.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdBrand" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/foerderleiste.png"/></Relationships>');
 zip.file('word/media/foerderleiste.png',brandBytes);
 if(media)zip.file('word/media/logo.png',media);
 return zip.generateAsync({type:'uint8array'});
}


async function studentPosterPdf(d){
 const pdf=await P.PDFDocument.create(),page=pdf.addPage([595.28,841.89]);
 const regular=await pdf.embedFont(P.StandardFonts.Helvetica),bold=await pdf.embedFont(P.StandardFonts.HelveticaBold);
 const navy=P.rgb(0,.255,.412),blue=P.rgb(0,.4,.631),pale=P.rgb(.918,.949,.969),light=P.rgb(.953,.965,.973),white=P.rgb(1,1,1),ink=P.rgb(.12,.15,.18);
 const left=42,right=553,width=right-left;
 const cleanText=v=>String(v??'').replace(/\s+/g,' ').trim();
 const draw=(text,x,y,size,font=regular,color=ink)=>{const t=cleanText(text);if(t)page.drawText(t,{x,y,size,font,color});};
 const wrap=(text,font,size,max)=>{const words=cleanText(text).split(' ').filter(Boolean),lines=[];let line='';for(const word of words){const test=line?line+' '+word:word;if(font.widthOfTextAtSize(test,size)>max&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);return lines;};
 const drawWrapped=(text,x,y,size,font,color,maxWidth,lineHeight)=>{const lines=wrap(text,font,size,maxWidth);lines.forEach((line,i)=>draw(line,x,y-i*lineHeight,size,font,color));return lines.length*lineHeight;};
 let y=798;
 const title='BETRIEBSERKUNDUNG';draw(title,left+(width-bold.widthOfTextAtSize(title,27))/2,y,27,bold,navy);y-=44;
 const company=cleanText(d.company)||'Betrieb';
 draw(company,left,y,22,bold,navy);
 if(logoDataUrl){
  const raw=Uint8Array.from(atob(logoDataUrl.split(',')[1]),c=>c.charCodeAt(0));
  const img=await pdf.embedPng(raw),maxW=105,maxH=42,scale=Math.min(maxW/img.width,maxH/img.height);
  page.drawImage(img,{x:right-img.width*scale,y:y-9,width:img.width*scale,height:img.height*scale});
 }
 y-=32;
 page.drawRectangle({x:left,y:y-12,width,height:43,color:blue});
 const date=d.date&&d.date.length===10?fmt(d.date):'DATUM · WOCHENTAG',dateSize=21;
 draw(date,left+(width-bold.widthOfTextAtSize(date,dateSize))/2,y+2,dateSize,bold,white);y-=32;
 const jobs=[d.field,d.jobs].filter(Boolean).join(' · ')||'Berufsfeld / Ausbildungsberufe';
 const meet=[d.meettime?d.meettime+' Uhr':'',d.meeting||'Treffpunkt'].filter(Boolean).join(' · ');
 const time=[d.from,d.to].filter(Boolean).join('–')+(d.from||d.to?' Uhr':'ZEIT');
 const rows=[
  ['ADRESSE',d.address||'Straße, Hausnummer · PLZ Ort'],
  ['BERUFSFELD / AUSBILDUNGSBERUFE:',jobs],
  ['PROGRAMM',d.program||'Was erwartet euch?'],
  ['TREFFZEIT / -ORT',meet],
  ['ZEIT',time],
  ['KAPAZITÄT',d.capacity?d.capacity+' Plätze':'Anzahl der verfügbaren Plätze'],
  ['ANMELDUNG','Beim Praxisberater oder online'+(d.signup?' · '+d.signup:'')]
 ];
 for(let i=0;i<rows.length;i++){
  const [label,value]=rows[i],bg=i%2===0?pale:light;
  const labelSize=9.5,valueSize=14.5,pad=10,labelH=13;
  const lines=wrap(value,regular,valueSize,width-2*pad);
  const boxH=pad+labelH+5+Math.max(1,lines.length)*17+pad;
  y-=boxH;
  page.drawRectangle({x:left,y,width,height:boxH,color:bg});
  draw(label+(label==='BERUFSFELD / AUSBILDUNGSBERUFE'?' :':''),left+pad,y+boxH-pad-labelSize,labelSize,bold,blue);
  lines.forEach((line,j)=>draw(line,left+pad,y+boxH-pad-labelH-5-valueSize-j*17,valueSize,regular,ink));
  y-=7;
 }
 y-=10;
 const call='DU MÖCHTEST DABEI SEIN?',callSize=19;
 draw(call,left+(width-bold.widthOfTextAtSize(call,callSize))/2,y,callSize,bold,navy);y-=28;
 const sub='DANN MELDE DICH RECHTZEITIG AN!',subSize=15;
 draw(sub,left+(width-bold.widthOfTextAtSize(sub,subSize))/2,y,subSize,bold,blue);
 const brandBytes=await posterBrandingPng(),brand=await pdf.embedPng(brandBytes); page.drawImage(brand,{x:left,y:15,width:511,height:68.8});
 return pdf.save();
}

async function schoolDoc(d,students){
 let templateBytes=null;
 const hosted=await fetch('Vorlagen/BE/Antrag%20Schulleitung%20Betriebserkundung.docx',{cache:'no-cache'});
 if(hosted.ok)templateBytes=new Uint8Array(await hosted.arrayBuffer());
 else {
  const stored=localStorage.getItem(SCHOOL_TEMPLATE_KEY);
  if(!stored)throw Error('Die Originalvorlage ist noch nicht im GitHub-Projekt hinterlegt. Bis dahin kann sie einmalig über die Ersatz-Auswahl geladen werden.');
  const binary=atob(stored);templateBytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)templateBytes[i]=binary.charCodeAt(i);
 }
 const zip=await Z.loadAsync(templateBytes),file=zip.file('word/document.xml');
 if(!file)throw Error('Word-Vorlage ohne Dokumentinhalt.');
 const doc=new DOMParser().parseFromString(await file.async('string'),'application/xml');
 if(doc.querySelector('parsererror'))throw Error('Word-Vorlage ist nicht lesbar.');
 const ps=[...doc.getElementsByTagNameNS('*','p')],W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 if(ps.length<240||!ps[9].textContent.includes('Antrag auf Genehmigung'))throw Error('Unerwartete Formularfassung – keine Daten geändert.');
 function pText(i,t){const p=ps[i];if(!p)throw Error('Formularfeld '+i+' fehlt.');let ts=[...p.getElementsByTagNameNS(W,'t')];if(!ts.length){let run=[...p.childNodes].find(n=>n.localName==='r');if(!run){run=doc.createElementNS(W,'w:r');p.append(run);}const node=doc.createElementNS(W,'w:t');run.append(node);ts=[node];}ts[0].textContent=String(t??'');ts[0].setAttribute('xml:space','preserve');for(const x of ts.slice(1))x.textContent='';}
 function shortDate(v){return /^\d{4}-\d\d-\d\d$/.test(v||'')?v.slice(8)+'.'+v.slice(5,7)+'.'+v.slice(0,4):'';}
 const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`,submission=shortDate(today),date=shortDate(d.date);
 const classes=[...new Set(students.map(s=>normClass(s.cls)))].sort((a,b)=>a.localeCompare(b,'de',{numeric:true}));
 // Auflage vom Januar 2025: nur bekannte Eingabefelder beschriften, kein fiktives Geschlecht/Volljährigkeit.
 const pmap={
  1:'Dresden, '+submission,
  16:date, 20:[d.company,d.address].filter(Boolean).join(' – '),
  24:'Interessierte Schüler aus '+(classes.length===1?'Klasse ':'Klassen ')+classes.join(', ')+' (siehe Teilnehmeranlage)',
  27:String(students.length),
  39:'',
  44:'',47:'',48:'',49:'',52:'',
  73:shortDate(d.date).slice(0,6),75:d.meettime||d.from,78:d.meeting||'Schuleingang',
  80:shortDate(d.date).slice(0,6),82:d.returnTime||d.to,85:returnDescription(d),
  92:d.pedagogical||'Kennenlernen von Berufsfeldern und Ausbildungsberufen durch eine Betriebserkundung',
  103:'',
  117:d.leaderFullName||d.leader||'',122:d.leaderRole||'Praxisberater',128:d.leaderAddress||'',
  118:compact(d.companions)[0]||'',119:compact(d.companions)[1]||'',120:'',
  193:submission,
  // Unterschrifts-/Genehmigungsdatum der Schulleitung wird bewusst freigelassen.
  226:'Dresden, '
 };
 for(const [i,value] of Object.entries(pmap))pText(+i,value);
 // Kontrollkästchen der amtlichen Word-Vorlage als echte Formularfelder erhalten.
 function check(i,on){const cb=ps[i].getElementsByTagNameNS(W,'checkBox')[0];if(!cb)return;let state=cb.getElementsByTagNameNS(W,'checked')[0];if(!state){state=doc.createElementNS(W,'w:checked');cb.append(state);}state.setAttributeNS(W,'w:val',on?'1':'0');}
 const et=d.eventType||'Bildungsveranstaltung';check(11,et==='Schulwanderung');check(12,et==='Bildungsveranstaltung');check(13,et==='Schullandheimaufenthalt');
 const tr=(d.transport||'').trim().toLowerCase();check(62,tr==='bus'||tr==='bus+bahn');check(63,tr==='bus+bahn');check(64,false);
 check(95,true);check(96,false);
 // Elterneinverständnis erst nach vollständigem Rücklauf als pauschal vorhanden markieren.
 check(98,students.length>0&&students.every(s=>{const i=roster.findIndex(r=>studentKey(r)===studentKey(s));return i>=0&&evReceived.has(i);}));
 // Die ausgefüllten Demonstrationswerte der alten Vorlage dürfen nicht übernommen werden.
 for(const i of [31,33,35,37])pText(i,'');
 // Formular-Checkboxen werden bewusst nicht automatisch gesetzt: je nach Veranstaltung prüfen.
 // Kosten-, Übernachtungs- und Freiplatzfelder bleiben in der Originalvorlage unverändert.
 if(d.remarks)pText(191,d.remarks);
 // Vorhandene Namen/Adressen der Demonstrations-Begleitpersonen entfernen.
 for(const i of [123,124,125,129,130,131])pText(i,'');
 // Optionales persönliches Unterschriftsbild direkt im bearbeitbaren Word-Original.
 const profile=window.PAProfile?.get?.(),useSign=$('beUseSign')?.checked!==false;
 if(useSign&&profile?.signature){
  const data=window.PAProfile.getSignatureBytes(),mime=profile.signature.startsWith('data:image/png;')?'png':'jpeg';
  if(data&&data.byteLength){
   const relpath='word/_rels/document.xml.rels',relDoc=new DOMParser().parseFromString(await zip.file(relpath).async('string'),'application/xml');
   const relNs='http://schemas.openxmlformats.org/package/2006/relationships';
   const ids=[...relDoc.getElementsByTagNameNS('*','Relationship')].map(el=>Number((el.getAttribute('Id')||'').replace('rId',''))||0);
   const rid='rId'+(Math.max(20,...ids)+1),rel=relDoc.createElementNS(relNs,'Relationship');
   rel.setAttribute('Id',rid);rel.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/image');rel.setAttribute('Target','media/pa-profile-signature.'+mime);relDoc.documentElement.append(rel);
   zip.file(relpath,new XMLSerializer().serializeToString(relDoc));zip.file('word/media/pa-profile-signature.'+mime,data);
   const cpath='[Content_Types].xml',ct=new DOMParser().parseFromString(await zip.file(cpath).async('string'),'application/xml');
   if(![...ct.getElementsByTagNameNS('*','Default')].some(e=>e.getAttribute('Extension')===mime)){
    const t=ct.createElementNS('http://schemas.openxmlformats.org/package/2006/content-types','Default');t.setAttribute('Extension',mime);t.setAttribute('ContentType',mime==='png'?'image/png':'image/jpeg');ct.documentElement.append(t);
   }zip.file(cpath,new XMLSerializer().serializeToString(ct));
   // Eine kleine Inline-Grafik rechts neben dem Antragsdatum; die Formularseiten bleiben bestehen.
   const rxml=`<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:t xml:space="preserve">                      </w:t><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1320000" cy="520000"/><wp:docPr id="9101" name="Unterschrift Praxisberatung"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="9101" name="Unterschrift"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1320000" cy="520000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
   const imgRun=new DOMParser().parseFromString(rxml,'application/xml').documentElement;
   ps[193].appendChild(doc.importNode(imgRun,true));
  }
 }
 zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));
 return zip.generateAsync({type:'uint8array'});
}
async function appendixDoc(d,students){
 const now=new Date(),pad=n=>String(n).padStart(2,'0');
 const stamp=pad(now.getDate())+'.'+pad(now.getMonth()+1)+'.'+now.getFullYear()+' '+pad(now.getHours())+':'+pad(now.getMinutes());
 const date=d.date&&d.date.length===10?d.date.slice(8,10)+'.'+d.date.slice(5,7)+'.'+d.date.slice(0,4):'';
 const p=(text,size=22,bold=false,after=120)=>`<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="${size}"/>${bold?'<w:b/>':''}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
 const widths=[1000,1500,3500,3638];
 const cell=(text,width,header=false)=>`<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:vAlign w:val="center"/>${header?'<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>':''}</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="20"/>${header?'<w:b/>':''}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p></w:tc>`;
 const makeRow=(values,header=false)=>`<w:tr>${header?'<w:trPr><w:tblHeader/></w:trPr>':''}${values.map((v,i)=>cell(v,widths[i],header)).join('')}</w:tr>`;
 const ordered=[...students].sort(compareStudents);
 const table=`<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="6" w:color="808080"/><w:left w:val="single" w:sz="6" w:color="808080"/><w:bottom w:val="single" w:sz="6" w:color="808080"/><w:right w:val="single" w:sz="6" w:color="808080"/><w:insideH w:val="single" w:sz="4" w:color="B7B7B7"/><w:insideV w:val="single" w:sz="4" w:color="B7B7B7"/></w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${makeRow(['lfd. Nr.','Klasse','Nachname','Vorname'],true)}${ordered.map((st,index)=>{const [first,last]=getNameParts(st);return makeRow([String(index+1),normClass(st.cls),last,first]);}).join('')}</w:tbl>`;
 const docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${p('Exkursion',36,true,80)}${p('Betriebserkundung '+d.company,26,true,60)}${p('Datum: '+date,22,false,180)}${p('Teilnehmer insgesamt: '+ordered.length,22,true,180)}${table}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
 const footerXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="A6A6A6"/></w:pBdr><w:spacing w:before="80" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="18"/></w:rPr><w:t>Bearbeitungsstand: ${stamp}</w:t></w:r></w:p></w:ftr>`;
 const zip=new Z();
 zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
 zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
 zip.file('word/document.xml',docXml);zip.file('word/footer1.xml',footerXml);
 return zip.generateAsync({type:'uint8array'});
}

const full=d=>`${fmt(d.date)}, ${d.from}–${d.to} Uhr`;
function pdfLines(text,size,font,width){const parts=String(text||'').split(/\n/),lines=[];for(const para of parts){let line='';for(const word of (para.split(/\s+/).filter(Boolean))){const test=line?line+' '+word:word;if(font.widthOfTextAtSize(test,size)>width&&line){lines.push(line);line=word;}else line=test;}lines.push(line);}return lines;}
async function printPDF(documents){const pdf=await P.PDFDocument.create(),regular=await pdf.embedFont(P.StandardFonts.Helvetica),bold=await pdf.embedFont(P.StandardFonts.HelveticaBold),W=595,H=842;
 for(const d of documents){let page=pdf.addPage([W,H]),y=790;const push=(text,opts={})=>{const size=opts.size||10,font=opts.bold?bold:regular,margin=45;for(const line of pdfLines(text,size,font,W-margin*2)){if(y<60){page=pdf.addPage([W,H]);y=790;}page.drawText(line.slice(0,260),{x:margin,y,size,font,color:P.rgb(.13,.18,.27)});y-=size+5;}y-=opts.gap??8;};push(d.title,{size:17,bold:true,gap:20});for(const line of d.lines)push(line);if(d.rows?.length){y-=8;for(const r of d.rows){push(r.join('  |  '),{size:9,gap:3});}}}
 return pdf.save();}
// XLSX: Originalvorlage bearbeiten, alle Formatierungen, Druck- und Tabellen-Einstellungen erhalten.
function nameParts(value){if(value&&typeof value==='object'){const first=String(value.firstName||'').trim(),last=String(value.lastName||'').trim();if(first||last)return [first,last];value=value.name;}const words=String(value||'').trim().split(/\s+/).filter(Boolean);return words.length<2?[words[0]||'','']:[words.slice(0,-1).join(' '),words.at(-1)];}

async function feedbackXlsx(d,students){
 const r=await fetch('Vorlagen/BE/TN_Liste_Feedback_Original.xlsx');if(!r.ok)throw Error('Neue Originalvorlage Feedback fehlt.');
 const z=await Z.loadAsync(await r.arrayBuffer()),ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const path='xl/worksheets/sheet1.xml',doc=new DOMParser().parseFromString(await z.file(path).async('string'),'application/xml');
 if(doc.querySelector('parsererror'))throw Error('Ungültige Excel-Vorlage.');
 const ss=doc.getElementsByTagNameNS(ns,'sheetData')[0],rows=[...ss.childNodes].filter(x=>x.localName==='row');
 const src=rows.find(x=>x.getAttribute('r')==='7');if(!src)throw Error('Vorlage: erste Teilnehmerzeile fehlt.');
 const colCell=(row,col)=>[...row.childNodes].find(c=>c.localName==='c'&&c.getAttribute('r')?.replace(/\d+/g,'')===col);
 function clearCell(cell){cell.removeAttribute('t');for(const n of [...cell.childNodes])if(['v','is','f'].includes(n.localName))cell.removeChild(n);}
 function put(row,col,v){
  if(!row)return;let cell=colCell(row,col);
  if(!cell){cell=doc.createElementNS(ns,'c');cell.setAttribute('r',col+row.getAttribute('r'));row.append(cell);}
  clearCell(cell);if(v===''||v===null||v===undefined)return;
  if(typeof v==='number'){const node=doc.createElementNS(ns,'v');node.textContent=String(v);cell.append(node);}
  else{cell.setAttribute('t','inlineStr');const isl=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');t.textContent=String(v);isl.append(t);cell.append(isl);}
 }
 function putItalic(row,col,value){
  if(!row)return;let cell=colCell(row,col);
  if(!cell){cell=doc.createElementNS(ns,'c');cell.setAttribute('r',col+row.getAttribute('r'));row.append(cell);}
  clearCell(cell);const name=String(value||'').trim();if(!name)return;
  cell.setAttribute('t','inlineStr');
  const is=doc.createElementNS(ns,'is'),run=doc.createElementNS(ns,'r'),rp=doc.createElementNS(ns,'rPr');
  for(const [tag,attrs] of [['i',{}],['sz',{val:'11'}],['color',{theme:'1'}],['rFont',{val:'Calibri'}],['family',{val:'2'}],['scheme',{val:'minor'}]]){
   const el=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);rp.append(el);
  }
  const t=doc.createElementNS(ns,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=name;
  run.append(rp,t);is.append(run);cell.append(is);
 }
 const top=Object.fromEntries(rows.map(row=>[+row.getAttribute('r'),row]));
 put(top[3],'C',[d.field,d.jobs].filter(Boolean).join(' · '));
 if(/^\d{4}-\d\d-\d\d$/.test(d.date||'')){
  const date=new Date(d.date+'T12:00:00Z'),serial=Math.floor((date.getTime()-Date.UTC(1899,11,30))/86400000);put(top[4],'C',serial);
 }else put(top[4],'C','');
 put(top[5],'C',d.company||'');
 const count=Math.max(8,students.length),delta=count-8;
 const tail=rows.filter(row=>+row.getAttribute('r')>=15);
 for(const row of tail){
  const n=+row.getAttribute('r')+delta;row.setAttribute('r',String(n));
  for(const c of [...row.childNodes])if(c.localName==='c')c.setAttribute('r',c.getAttribute('r').replace(/\d+$/,String(n)));
 }
 for(const row of rows.filter(row=>{const n=+row.getAttribute('r');return n>=7&&n<=14;}))ss.removeChild(row);
 const anchor=tail[0]||null;
 for(let i=0;i<count;i++){
  const no=7+i,row=src.cloneNode(true);row.setAttribute('r',String(no));
  for(const c of [...row.childNodes])if(c.localName==='c')c.setAttribute('r',c.getAttribute('r').replace(/\d+$/,String(no)));
  const st=students[i],parts=st?nameParts(st):['',''];
  for(const [col,value] of [['A',st?i+1:''],['B',st?normClass(st.cls):''],['C',parts[0]],['D',parts[1]],['E',''],['F',''],['G','J'],['H','K'],['I','L'],['J','']])put(row,col,value);
  ss.insertBefore(row,anchor);
 }
 const profile=window.PAProfile?.get?.(),adviser=String(profile?.name||'').trim();
 const adviserRow=rows.find(row=>+row.getAttribute('r')===18+delta);
 putItalic(adviserRow,'C',adviser);
 const dim=doc.getElementsByTagNameNS(ns,'dimension')[0];if(dim)dim.setAttribute('ref','A1:J'+(18+delta));
 const sort=doc.getElementsByTagNameNS(ns,'sortState')[0];
 if(sort){sort.setAttribute('ref','B7:D'+(6+count));for(const condition of [...sort.childNodes])if(condition.localName==='sortCondition'){const ref=condition.getAttribute('ref');if(ref)condition.setAttribute('ref',ref.replace(/\d+$/,String(6+count)));}}
 z.file(path,new XMLSerializer().serializeToString(doc));
 const tp='xl/tables/table1.xml';
 if(z.file(tp)){
  const td=new DOMParser().parseFromString(await z.file(tp).async('string'),'application/xml'),table=td.documentElement;
  table.setAttribute('ref','A6:J'+(6+count));
  const af=[...table.childNodes].find(el=>el.localName==='autoFilter');if(af)af.setAttribute('ref','A6:J'+(6+count));
  z.file(tp,new XMLSerializer().serializeToString(td));
 }
 return z.generateAsync({type:'uint8array'});
}

async function feedbackPdf(d,students){
 // Gleiche A4-Querformat-TN-Tabelle wie in Excel, auf eine Seite skaliert.
 const pdf=await P.PDFDocument.create(),normal=await pdf.embedFont(P.StandardFonts.Helvetica),bold=await pdf.embedFont(P.StandardFonts.HelveticaBold),italic=await pdf.embedFont(P.StandardFonts.HelveticaOblique);
 const W=841.89,H=595.28,baseZoom=.74,baseLeft=50.35,baseTop=53.23,rowH=19.0548,slots=Math.max(8,students.length),extra=slots-8;
 const contentBottom=333.5+extra*rowH,targetBottom=H-42;
 const zoom=Math.min(.92,Math.floor(100*(targetBottom-baseTop)/(contentBottom-baseTop))/100);
 const X=x=>W/2+(x-W/2)*zoom,Y=y=>baseTop+(y-baseTop)*zoom;
 const ink=P.rgb(.10,.10,.10),pale=P.rgb(.949,.949,.949);
 const clean=value=>String(value??'').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\u0020-\u00ff]/g,'');
 const dateText=(()=>{if(!/^\d{4}-\d\d-\d\d$/.test(d.date||''))return '';const [y,m,day]=d.date.split('-');return day+'.'+m+'.'+y;})();
 const profile=window.PAProfile?.get?.(),adviser=String(profile?.name||'').trim();
 const sigOn=$('beUseSign')?.checked!==false&&profile?.useSignature!==false&&!!profile?.signature;
 let signature=null;
 if(sigOn){
  const buf=window.PAProfile?.getSignatureBytes?.();
  if(buf?.byteLength){try{signature=profile.signature.startsWith('data:image/png;')?await pdf.embedPng(buf):await pdf.embedJpg(buf);}
   catch(error){console.warn('Unterschriftsbild konnte nicht in die TN-PDF eingebettet werden:',error);}}
 }
 const page=pdf.addPage([W,H]);
 function drawTextTop(value,x,top,size,font,align,maxWidth,scaleX=1){
  const txt=clean(value);if(!txt)return;
  const fs=size*baseZoom*zoom,limit=maxWidth?maxWidth*zoom:null,naturalWidth=font.widthOfTextAtSize(txt,fs);
  const sx=Math.min(scaleX,limit?limit/naturalWidth:1),width=naturalWidth*sx;
  let px=X(x);if(align==='center')px-=width/2;else if(align==='right')px-=width;
  const py=H-Y(top)-fs*.72;
  if(sx<.999){
   page.pushOperators(P.pushGraphicsState(),P.concatTransformationMatrix(sx,0,0,1,(1-sx)*px,0));
   page.drawText(txt,{x:px,y:py,size:fs,font,color:ink});
   page.pushOperators(P.popGraphicsState());
  }else page.drawText(txt,{x:px,y:py,size:fs,font,color:ink});
 }
 function line(x1,y1,x2,y2,width){page.drawLine({start:{x:X(x1),y:H-Y(y1)},end:{x:X(x2),y:H-Y(y2)},thickness:(width||.58)*zoom,color:ink});}
 function face(cx,topCenter,r,color,kind){
  const x=X(cx),y=H-Y(topCenter),rad=r*baseZoom*zoom,sw=.65*zoom;
  page.drawCircle({x,y,size:rad,borderColor:color,borderWidth:sw});
  page.drawCircle({x:x-rad*.34,y:y+rad*.23,size:rad*.09,color});
  page.drawCircle({x:x+rad*.34,y:y+rad*.23,size:rad*.09,color});
  const left={x:x-rad*.43,y:y-rad*.20},mid={x,y:y-rad*(kind==='happy'?.43:kind==='sad'?.02:.20)},right={x:x+rad*.43,y:y-rad*.20};
  if(kind==='neutral')page.drawLine({start:left,end:right,thickness:sw,color});
  else{page.drawLine({start:left,end:mid,thickness:sw,color});page.drawLine({start:mid,end:right,thickness:sw,color});}
 }
 const xs=[50.354,93.55,134.387,195.633,256.377,330.894,480.909,518.866,556.823,594.780,786.571];
 const headerTop=116.49,headerBottom=135.633,tableBottom=headerBottom+slots*rowH,left=50.354,right=786.571;
 const fill=(x1,x2)=>page.drawRectangle({x:X(x1),y:H-Y(headerBottom),width:(x2-x1)*zoom,height:(headerBottom-headerTop)*zoom,color:pale});
 fill(xs[0],xs[6]);fill(xs[9],xs[10]);
 // Dezente Zebra-Streifen: jede zweite Teilnehmerzeile erhält einen hellblauen Hintergrund.
 for(let i=0;i<slots;i++){
  if(i%2===1){
   const rowTop=headerBottom+i*rowH,rowBottom=rowTop+rowH;
   page.drawRectangle({x:X(left),y:H-Y(rowBottom),width:X(right)-X(left),height:Y(rowBottom)-Y(rowTop),color:P.rgb(.953,.969,.988)});
  }
 }
 for(const x of xs.slice(1,10))line(x,116.578,x,tableBottom,.58);
 for(let i=0;i<=slots;i++)line(left,headerBottom+i*rowH,right,headerBottom+i*rowH,.58);
 // Geschlossene Außenumrandung um Kopfzeile und gesamten Tabellenbereich.
 page.drawRectangle({
  x:X(left),y:H-Y(tableBottom),
  width:X(right)-X(left),height:Y(tableBottom)-Y(headerTop),
  borderColor:ink,borderWidth:1.05*zoom
 });
 drawTextTop('Berufsfelderkundung - Teilnehmerliste',51.14,58.03,18,bold,'left',null,.97);
 const labelX=51.14,valueX=135.173,detailTop=[72.59,83.55,94.50,105.46];
 drawTextTop('Schule:',labelX,detailTop[0],11,normal,'left',null,.98);
 drawTextTop('82. Oberschule "Am Flughafen" Dresden',valueX,detailTop[0],11,normal,'left',null,.92);
 drawTextTop('Berufsfeld/Beruf:',labelX,detailTop[1],11,normal,'left',null,.96);
 drawTextTop([d.field,d.jobs].filter(Boolean).join(' · '),valueX,detailTop[1],11,bold,'left',650,.90);
 drawTextTop('Datum:',labelX,detailTop[2],11,normal,'left',null,.98);
 drawTextTop(dateText,valueX,detailTop[2],11,bold,'left',null,.90);
 drawTextTop('Firma/Institution:',labelX,detailTop[3],11,normal,'left',null,.96);
 drawTextTop(d.company||'',valueX,detailTop[3],11,bold,'left',650,.90);
 const centers=xs.slice(0,10).map((x,i)=>(x+xs[i+1])/2),headY=124.20;
 drawTextTop('lfd. Nr.',centers[0],headY,13.5,bold,'center',xs[1]-xs[0]-5,.907);
 drawTextTop('Klasse',centers[1],headY,13.5,bold,'center',xs[2]-xs[1]-5,.833);
 drawTextTop('Vorname',centers[2],headY,13.5,bold,'center',xs[3]-xs[2]-5,.918);
 drawTextTop('Nachname',centers[3],headY,13.5,bold,'center',xs[4]-xs[3]-5,.914);
 drawTextTop('Anwesenheit',centers[4],headY,13.5,bold,'center',xs[5]-xs[4]-5,.916);
 drawTextTop('Unterschrift',centers[5],headY,13.5,bold,'center',xs[6]-xs[5]-5,.907);
 drawTextTop('Dieser Beruf hat mir besonders gefallen',centers[9],headY,13.5,bold,'center',xs[10]-xs[9]-2,.90);
 const strong=[P.rgb(0,.502,0),P.rgb(0,0,1),P.rgb(1,0,0)],soft=[P.rgb(.773,.878,.706),P.rgb(.741,.843,.933),P.rgb(1,.486,.502)],iconCenters=[centers[6],centers[7],centers[8]];
 for(let i=0;i<3;i++)face(iconCenters[i],126.2,4.5,strong[i],['happy','neutral','sad'][i]);
 for(let i=0;i<slots;i++){
  const st=students[i],rowTop=142.23+i*rowH,centerTop=146.66+i*rowH;
  if(st){const parts=nameParts(st);drawTextTop(String(i+1),centers[0],rowTop,14,normal,'center',xs[1]-xs[0]-4,.92);drawTextTop(normClass(st.cls),xs[1]+.65,rowTop,14,normal,'left',xs[2]-xs[1]-2,.92);drawTextTop(parts[0],xs[2]+.65,rowTop,14,normal,'left',xs[3]-xs[2]-2,.92);drawTextTop(parts[1],xs[3]+.65,rowTop,14,normal,'left',xs[4]-xs[3]-2,.92);}
  for(let j=0;j<3;j++)face(iconCenters[j],centerTop,4.35,soft[j],['happy','neutral','sad'][j]);
 }
 const footerTop=314.024+(extra*rowH),nameTop=footerTop+22;
 drawTextTop('sachlich richtig:',51.14,footerTop,11,normal,'left',null,.916);
 if(signature){
  drawTextTop('Unterschrift:',135.173,footerTop,11,normal,'left',null,.916);
  const sigScale=Math.min(112*zoom/signature.width,18*zoom/signature.height,1);
  page.drawImage(signature,{x:X(184.173),y:H-Y(footerTop+8.1),width:signature.width*sigScale,height:signature.height*sigScale});
 }else drawTextTop('Unterschrift: ____________________',135.173,footerTop,11,normal,'left',null,.916);
 if(adviser)drawTextTop(adviser,184.173,nameTop,11,italic,'left',450,.92);
 return pdf.save();
}

const pdfDoc=(title,lines,rows)=>({title,lines,rows});

function consentDate(value){
 if(!/^\d{4}-\d\d-\d\d$/.test(value||''))return '__________';
 const [y,m,d]=value.split('-');return d+'.'+m+'.'+y;
}

 function consentLogistics(d){
  const lines=[];
  const transport={ticket:'Bitte ein gültiges ÖPNV-Ticket mitbringen.',provided:'Das benötigte ÖPNV-Ticket wird gestellt.',refund:'Bitte ein gültiges ÖPNV-Ticket mitbringen; die Erstattung ist möglich.', 'ticket-id':'Bitte ein gültiges ÖPNV-Ticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen.', 'refund-id':'Bitte ein gültiges ÖPNV-Ticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen. Die Erstattung ist möglich.'};
  if(d.hints&&d.hints!=='custom'&&transport[d.hints])lines.push(transport[d.hints]);
  if(d.hints==='custom'&&d.hintsCustom)lines.push(d.hintsCustom.trim());
  const mode=returnMode(d);
  lines.push(returnStatement(d));
  return lines.filter(Boolean);
 }
function consentValues(d,student){
 const date=consentDate(d.date);
 const weekday=/^\d{4}-\d\d-\d\d$/.test(d.date||'')
  ?new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'UTC'}).format(new Date(d.date+'T12:00:00Z')):'__________';
 const [first,last]=student?getNameParts(student):['',''];
 return {EVENT_TITLE:d.company||'Betriebserkundung',DATE:date,WEEKDAY:weekday,
  JOBS:compact(d.jobs).join(', ')||d.field||'verschiedenen Ausbildungsberufen',
  COMPANY_ADDRESS:[d.company,d.address].filter(Boolean).join(', '),FROM:d.from||'____',TO:d.to||'____',
  MEETING_PLACE:d.meeting||'Haupteingang der Schule',MEETING_TIME:d.meettime||'____',
  EV_DEADLINE:consentDate(d.evdeadline||d.deadline),
  STUDENT_FULL:student?[first,last].filter(Boolean).join(' '):'Schüler/in',
  CLASS:student?normClass(student.cls):'________',
  FIRST_NAME:student?([first,last].filter(Boolean).join(' ')||'________________'):'________________',
  LAST_NAME:''};
}
async function loadConsentTemplate(){
 const response=await fetch('Vorlagen/BE/Einverstaendnis_Briefvorlage.docx',{cache:'no-cache'});
 if(!response.ok)throw Error('Die Einverständnisvorlage konnte nicht geladen werden ('+response.status+').');
 return new Uint8Array(await response.arrayBuffer());
}

function consentShortDate(value){
 if(!/^\d{4}-\d\d-\d\d$/.test(value||''))return 'TT.MM.JJ';
 const [y,m,d]=value.split('-');return d+'.'+m+'.'+y.slice(-2);
}
function consentWeekday(value){
 if(!/^\d{4}-\d\d-\d\d$/.test(value||''))return 'WOCHENTAG';
 return new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}
function consentEmailText(d,students){
 const emails=[...new Set((students||[]).flatMap(st=>st.emails||[]).map(x=>String(x).trim()).filter(Boolean))];
 const date=consentShortDate(d.date),weekday=consentWeekday(d.date),nl=String.fromCharCode(13,10);
 const body='Sehr geehrte Eltern,'+nl+nl+'Ihr Kind wurde erfolgreich für die Veranstaltung '+(d.company||'TITEL')+' am '+date+' ('+weekday+') angemeldet. Treffpunkt: '+(d.meeting||'Haupteingang der Schule')+' um '+(d.meettime||'TREFFZEIT')+' Uhr.'+nl+
 consentLogistics(d).join(nl)+nl+nl+'Ich bitte Sie um Zustimmung für die Exkursion (siehe PDF-Anhang). Falls Sie keinen Drucker haben, bekommt Ihr Kind beim Praxisberater auch Vordrucke dafür. Ohne Unterschrift darf Ihr Kind nicht an der Betriebserkundung teilnehmen.'+nl+nl+
 'Vielen Dank, Herr Hallbauer';
 const subject='Betriebserkundung '+(d.company||'Betrieb')+' am '+date+' ('+weekday+') – Bitte um Einverständniserklärung';
 return String.fromCharCode(0xFEFF)+emails.join(', ')+nl+nl+'Betreff: '+subject+nl+nl+body+nl;
}
async function consentPdf(d,templateBytes){
 const template=await Z.loadAsync(templateBytes),bannerPart=template.file('word/media/image3.jpg');
 if(!bannerPart)throw Error('Das Logo-Banner der Einverständnisvorlage fehlt.');
 const pdf=await P.PDFDocument.create(),regular=await pdf.embedFont(P.StandardFonts.Helvetica),bold=await pdf.embedFont(P.StandardFonts.HelveticaBold);
 const page=pdf.addPage([595.28,841.89]),banner=await pdf.embedJpg(await bannerPart.async('uint8array'));
 const left=45.35,right=549.93,maxWidth=right-left;
 page.drawImage(banner,{x:left,y:792,width:468,height:30.24});
 let y=770;
 const drawAt=(text,x,opts={})=>{
  const size=opts.size||11,font=opts.bold?bold:regular;
  page.drawText(String(text),{x,y,size,font});
  const width=font.widthOfTextAtSize(String(text),size);
  if(opts.underline)page.drawLine({start:{x,y:y-2},end:{x:x+width,y:y-2},thickness:.65,color:P.rgb(0,0,0)});
  return width;
 };
 const drawRich=(parts,opts={})=>{
  y-=opts.before||0;
  const size=opts.size||11,lineHeight=opts.lineHeight||14,tokens=[];
  for(const part of parts){
   const font=part.bold?bold:regular;
   for(const word of String(part.text||'').trim().split(/\s+/).filter(Boolean))tokens.push({word,font});
  }
  const lines=[[]];let width=0;
  for(const token of tokens){
   let line=lines[lines.length-1],prefix=line.length?' ':'';
   let wordWidth=token.font.widthOfTextAtSize(prefix+token.word,size);
   if(line.length&&width+wordWidth>maxWidth){lines.push([]);width=0;line=lines[lines.length-1];prefix='';wordWidth=token.font.widthOfTextAtSize(token.word,size);}
   const text=prefix+token.word,last=line[line.length-1];
   if(last&&last.font===token.font)last.text+=text;else line.push({text,font:token.font});
   width+=wordWidth;
  }
  for(const line of lines){
   let x=left;
   for(const part of line){page.drawText(part.text,{x,y,size,font:part.font});x+=part.font.widthOfTextAtSize(part.text,size);}
   y-=lineHeight;
  }
  y-=opts.after??4;
 };
 const date=consentDate(d.date),weekday=consentWeekday(d.date),jobs=compact(d.jobs).join(', ')||d.field||'verschiedenen Ausbildungsberufen';
 const company=d.company||'Betriebserkundung',address=[company,d.address].filter(Boolean).join(', ');
 drawAt('Berufs-/Betriebserkundung: '+company,left,{size:14,bold:true,underline:true});y-=24;
 drawRich([{text:'Liebe/r Schüler/in (________),'}],{after:11});
 drawRich([{text:'am '},{text:date,bold:true},{text:' ('+weekday+') findet die berufliche Erkundung '},{text:company,bold:true},{text:' zu den Ausbildungsberufen '+jobs+' statt.'}],{after:3});
 drawRich([{text:'Du hast dich für diese Erkundung angemeldet.'}],{after:11});
 drawRich([{text:'Wo findet die Erkundung statt?'}],{after:2});
 drawRich([{text:address,bold:true}],{after:11});
 drawRich([{text:'Wann findet die Erkundung statt?'}],{after:2});
 drawRich([{text:(d.from||'____')+' – '+(d.to||'____')+' Uhr',bold:true}],{after:11});
 drawRich([{text:'Wir treffen uns '},{text:'am '+(d.meeting||'Haupteingang der Schule')+' um '+(d.meettime||'____')+' Uhr.',bold:true},{text:' Bitte melde dich rechtzeitig telefonisch bei mir, wenn du Dich verspätest oder aus einem anderen wichtigen Grund nicht kommen kannst (Tel.: 0151/ 14 809 714)'}],{after:2});
 drawRich([{text:'Bitte einen Fahrausweis mitbringen.',bold:true}],{after:7});
 const cut='hier abtrennen',cutSize=8;
 page.drawText(cut,{x:(595.28-regular.widthOfTextAtSize(cut,cutSize))/2,y,size:cutSize,font:regular});
 y-=7;
 page.drawLine({start:{x:left,y},end:{x:right,y},thickness:.6,dashArray:[1,2],color:P.rgb(0,0,0)});
 y-=21;
 const stubTitle='Berufs-/Betriebserkundung '+company;
 drawAt(stubTitle,left,{size:11,bold:true,underline:true});y-=44;
 drawAt('Vorname:',left,{size:11,bold:true});
 drawAt('____________________',left+54,{size:11,bold:true});
 drawAt('Nachname:',left+260,{size:11,bold:true});
 drawAt('_________________',left+324,{size:11,bold:true});y-=30;
 drawAt('Klasse:',left,{size:11,bold:true});drawAt('__________',left+42,{size:11,bold:true});y-=32;
 drawRich([{text:'Werte Eltern,'}],{after:5});
 drawRich([{text:'bitte bestätigen Sie mit Ihrer Unterschrift die '},{text:'Teilnahme Ihrer Tochter/Ihres Sohnes an der Berufs-/Betriebserkundung '+company+' am '+date+'. Ohne die Bestätigung darf Ihr Kind nicht an der Erkundung teilnehmen.',bold:true}],{after:10});
 const mode=returnMode(d);
 if(mode==='on_site'){
  drawRich([{text:'Mein Kind darf nach der Veranstaltung alleine den Rückweg antreten. Wenn nicht, erfolgt die Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche.',bold:true}],{after:2});
  const yesX=220,noX=365,box=9;
  drawAt('Ja',yesX,y,{bold:true});page.drawRectangle({x:yesX+17,y:y-1,width:box,height:box,borderColor:P.rgb(0,0,0),borderWidth:.8});
  drawAt('Nein',noX,y,{bold:true});page.drawRectangle({x:noX+31,y:y-1,width:box,height:box,borderColor:P.rgb(0,0,0),borderWidth:.8});y-=22;
 }else{
  const statements={
   independent:returnStatement(d),
   klotzsche:returnStatement(d),
   school:returnStatement(d)
  };
  drawRich([{text:statements[mode],bold:true}],{after:12});
 }
 drawRich([{text:'Diese Bestätigung bitte bis '+consentDate(d.evdeadline||d.deadline)+' beim Praxisberater abgeben!',bold:true}],{after:23});
 drawRich([{text:'Unterschrift Sorgeberechtigte(r): ........................................................'}],{size:10.5,after:18});
 drawRich([{text:'Mit freundlichem Gruß'}],{size:11,after:1});
 drawRich([{text:'Herr Hallbauer'}],{size:11,after:0});
 drawRich([{text:'Praxisberater'}],{size:11,after:0});
 drawRich([{text:'82. Oberschule "Am Flughafen" Dresden'}],{size:11,after:0});
 drawRich([{text:'Korolenkostraße 6, 01109 Dresden'}],{size:11,after:0});
 drawRich([{text:'Tel. 0151/ 14 809 714   r.hallbauer@sufw.de'}],{size:11,after:0});
 return pdf.save();
}


function prepareConsentLayout(doc,body){
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const paragraphs=[...body.childNodes].filter(n=>n.nodeType===1&&n.localName==='p');
 const blankAfter=[[21,1],[19,2],[18,1],[16,1],[14,1],[11,1],[7,1],[5,1],[3,1]];
 if(paragraphs.length===28){
  for(const [index,count] of blankAfter){
   const anchor=paragraphs[index];if(!anchor)continue;
   const reference=anchor.nextSibling;
   for(let i=0;i<count;i++){
    const p=doc.createElementNS(W,'w:p'),pPr=doc.createElementNS(W,'w:pPr'),spacing=doc.createElementNS(W,'w:spacing');
    spacing.setAttributeNS(W,'w:after','50');spacing.setAttributeNS(W,'w:line','240');spacing.setAttributeNS(W,'w:lineRule','auto');pPr.append(spacing);p.append(pPr);
    const r=doc.createElementNS(W,'w:r'),rPr=doc.createElementNS(W,'w:rPr'),fonts=doc.createElementNS(W,'w:rFonts');
    for(const key of ['ascii','hAnsi','eastAsia','cs'])fonts.setAttributeNS(W,'w:'+key,'Arial');
    rPr.append(fonts);const size=doc.createElementNS(W,'w:sz');size.setAttributeNS(W,'w:val','22');rPr.append(size);
    const t=doc.createElementNS(W,'w:t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=' ';
    r.append(rPr,t);p.append(r);body.insertBefore(p,reference);
   }
  }
 }
 const allParagraphs=[...body.childNodes].filter(n=>n.nodeType===1&&n.localName==='p');
 for(const p of allParagraphs){
  let pPr=[...p.childNodes].find(n=>n.nodeType===1&&n.localName==='pPr');
  if(!pPr){pPr=doc.createElementNS(W,'w:pPr');p.insertBefore(pPr,p.firstChild);}
  let spacing=[...pPr.childNodes].find(n=>n.nodeType===1&&n.localName==='spacing');
  if(!spacing){spacing=doc.createElementNS(W,'w:spacing');pPr.append(spacing);}
  spacing.setAttributeNS(W,'w:after','50');spacing.setAttributeNS(W,'w:line','240');spacing.setAttributeNS(W,'w:lineRule','auto');
  const label=p.textContent.trim();
  if(['Unterschrift Sorgeberechtigte(r):','Mit freundlichem Gruß','Herr Hallbauer','Praxisberater','82. Oberschule','Korolenkostraße','Tel. 0151/'].some(prefix=>label.startsWith(prefix))){
   for(const r of [...p.getElementsByTagNameNS(W,'r')]){
    let rPr=[...r.childNodes].find(n=>n.nodeType===1&&n.localName==='rPr');
    if(!rPr){rPr=doc.createElementNS(W,'w:rPr');r.insertBefore(rPr,r.firstChild);}
    let fonts=[...rPr.childNodes].find(n=>n.nodeType===1&&n.localName==='rFonts');
    if(!fonts){fonts=doc.createElementNS(W,'w:rFonts');rPr.insertBefore(fonts,rPr.firstChild);}
    for(const key of ['ascii','hAnsi','eastAsia','cs'])fonts.setAttributeNS(W,'w:'+key,'Arial');
    let size=[...rPr.childNodes].find(n=>n.nodeType===1&&n.localName==='sz');
    if(!size){size=doc.createElementNS(W,'w:sz');rPr.append(size);}
    size.setAttributeNS(W,'w:val','22');
    let sizeCs=[...rPr.childNodes].find(n=>n.nodeType===1&&n.localName==='szCs');
    if(!sizeCs){sizeCs=doc.createElementNS(W,'w:szCs');rPr.append(sizeCs);}
    sizeCs.setAttributeNS(W,'w:val','22');
   }
  }
  if(label.includes('…………………………………………')){
   const texts=[...p.getElementsByTagNameNS(W,'t')];
   if(texts.length>1)texts[1].textContent='…'.repeat(60);
   if(texts.length>2)for(let i=2;i<texts.length;i++)texts[i].textContent='';
  }
 }
}
async function consentDocx(d,people,templateBytes){
 const zip=await Z.loadAsync(templateBytes),part=zip.file('word/document.xml');
 if(!part)throw Error('Einverständnisvorlage ohne Word-Dokument.');
 const doc=new DOMParser().parseFromString(await part.async('string'),'application/xml');
 if(doc.querySelector('parsererror'))throw Error('Einverständnisvorlage ist nicht lesbar.');
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',body=doc.getElementsByTagNameNS(W,'body')[0];
 if(!body)throw Error('Word-Vorlage enthält keinen Dokumentkörper.');
 prepareConsentLayout(doc,body);
 const elements=[...body.childNodes].filter(n=>n.nodeType===1),sectPr=elements.find(n=>n.localName==='sectPr'),source=elements.filter(n=>n!==sectPr);
 if(!source.some(n=>n.localName==='p'&&n.textContent.includes('{{EVENT_TITLE}}')))throw Error('Die Einverständnisvorlage hat nicht die erwarteten Platzhalter.');
 const addConsentParagraph=text=>{const p=doc.createElementNS(W,'w:p'),r=doc.createElementNS(W,'w:r'),rp=doc.createElementNS(W,'w:rPr'),b=doc.createElementNS(W,'w:b'),fonts=doc.createElementNS(W,'w:rFonts'),size=doc.createElementNS(W,'w:sz'),t=doc.createElementNS(W,'w:t');for(const key of ['ascii','hAnsi','eastAsia','cs'])fonts.setAttributeNS(W,'w:'+key,'Arial');size.setAttributeNS(W,'w:val','22');rp.append(b,fonts,size);t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=text;r.append(rp,t);p.append(r);return p;};
 const list=people?.length?people:[null],newBody=doc.createElementNS(W,'w:body');
 list.forEach((student,index)=>{
  const values=consentValues(d,student),block=source.map(node=>node.cloneNode(true));
  for(const node of block)for(const t of [...node.getElementsByTagNameNS(W,'t')]){
   let value=t.textContent||'';
   for(const [key,replacement] of Object.entries(values))value=value.split('{{'+key+'}}').join(String(replacement??''));
   t.textContent=value;
  }
  // Vor- und Nachname in einer kompakten Zeile zusammenführen.
  const makeFieldParagraph=(label,after=260)=>{
   const p=doc.createElementNS(W,'w:p'),pPr=doc.createElementNS(W,'w:pPr'),spacing=doc.createElementNS(W,'w:spacing');
   spacing.setAttributeNS(W,'w:before','80');spacing.setAttributeNS(W,'w:after',String(after));spacing.setAttributeNS(W,'w:line','300');spacing.setAttributeNS(W,'w:lineRule','auto');pPr.append(spacing);
   const jc=doc.createElementNS(W,'w:jc');jc.setAttributeNS(W,'w:val','left');pPr.append(jc);p.append(pPr);
   const r=doc.createElementNS(W,'w:r'),rp=doc.createElementNS(W,'w:rPr'),bold=doc.createElementNS(W,'w:b'),fonts=doc.createElementNS(W,'w:rFonts'),size=doc.createElementNS(W,'w:sz'),t=doc.createElementNS(W,'w:t');
   for(const key of ['ascii','hAnsi','eastAsia','cs'])fonts.setAttributeNS(W,'w:'+key,'Arial');size.setAttributeNS(W,'w:val','22');rp.append(bold,fonts,size);
   t.textContent=label;t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');r.append(rp,t);p.append(r);return p;
  };
  const firstNameIndex=block.findIndex(node=>node.localName==='p'&&node.textContent.includes('Vorname:'));
  const lastNameIndex=block.findIndex(node=>node.localName==='p'&&node.textContent.includes('Nachname:'));
  if(lastNameIndex>=0&&lastNameIndex!==firstNameIndex)block.splice(lastNameIndex,1);
  if(firstNameIndex>=0){
   const oldName=block[firstNameIndex];
   const titleText=oldName.textContent.split('Vorname:')[0].trim();
   if(titleText){
    let remaining=titleText;
    for(const textNode of [...oldName.getElementsByTagNameNS(W,'t')]){
     const current=textNode.textContent||'';
     if(remaining){const keep=current.slice(0,remaining.length);textNode.textContent=keep;remaining=remaining.slice(keep.length);}
     else textNode.textContent='';
    }
    const nameLine=student
     ?'Vorname:   '+(student.firstName||getNameParts(student)[0])+'     Nachname:   '+(student.lastName||getNameParts(student)[1])
     :'Vorname:   ____________________     Nachname:   ____________________';
    block.splice(firstNameIndex+1,0,makeFieldParagraph(' ',0),makeFieldParagraph(nameLine,360));
   }else{
    const nameLine=student
     ?'Vorname:   '+(student.firstName||getNameParts(student)[0])+'     Nachname:   '+(student.lastName||getNameParts(student)[1])
     :'Vorname:   ____________________     Nachname:   ____________________';
    block.splice(firstNameIndex,1,makeFieldParagraph(nameLine,360));
   }
  }
  const classIndex=block.findIndex(node=>node.localName==='p'&&node.textContent.includes('Klasse:'));
  if(classIndex>=0)block.splice(classIndex,1,makeFieldParagraph(student?'Klasse:   '+normClass(student.cls):'Klasse:   __________',360));
  {
   const mode=returnMode(d);
   const returnIndex=block.findIndex(node=>node.localName==='p'&&node.textContent.includes('Mein Kind darf nach der Veranstaltung'));
   const statements={
    on_site:'Mein Kind darf nach der Veranstaltung alleine den Rückweg antreten. Wenn nicht, erfolgt die Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche.',
    independent:returnStatement(d),
    klotzsche:returnStatement(d),
    school:returnStatement(d)
   };
   if(returnIndex>=0)block[returnIndex]=addConsentParagraph(statements[mode]);
   const yesNoIndex=block.findIndex((node,i)=>i>returnIndex&&node.localName==='p'&&/Ja/.test(node.textContent)&&/Nein/.test(node.textContent));
   if(mode==='on_site'){
    if(yesNoIndex<0&&returnIndex>=0)block.splice(returnIndex+1,0,addConsentParagraph('Ja  ☐     Nein  ☐'));
   }else if(yesNoIndex>=0)block.splice(yesNoIndex,1);
  }
  const meetingIndex=block.findIndex(node=>node.localName==='p'&&node.textContent.includes(values.MEETING_PLACE));
  const ticketIndex=block.findIndex(node=>node.localName==='p'&&/Fahrausweis|Fahrschein/.test(node.textContent));
  if(ticketIndex>=0)block.splice(ticketIndex,1);
  if(meetingIndex>=0){const dynamic=consentLogistics(d).filter(line=>!line.startsWith('Die Veranstaltung endet vor Ort.')&&!line.startsWith('Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt')).map(addConsentParagraph);block.splice(meetingIndex+1,0,...dynamic);}

  if(index){
   const firstParagraph=block.find(node=>node.localName==='p');
   if(firstParagraph){
    let pPr=[...firstParagraph.childNodes].find(node=>node.nodeType===1&&node.localName==='pPr');
    if(!pPr){pPr=doc.createElementNS(W,'w:pPr');firstParagraph.insertBefore(pPr,firstParagraph.firstChild);}
    if(![...pPr.childNodes].some(node=>node.nodeType===1&&node.localName==='pageBreakBefore'))pPr.append(doc.createElementNS(W,'w:pageBreakBefore'));
   }
  }
  for(const node of block)if(node.localName==='p')for(const run of [...node.getElementsByTagNameNS(W,'r')]){let rPr=[...run.childNodes].find(child=>child.nodeType===1&&child.localName==='rPr');if(!rPr){rPr=doc.createElementNS(W,'w:rPr');run.insertBefore(rPr,run.firstChild);}let fonts=[...rPr.childNodes].find(child=>child.nodeType===1&&child.localName==='rFonts');if(!fonts){fonts=doc.createElementNS(W,'w:rFonts');rPr.insertBefore(fonts,rPr.firstChild);}for(const key of ['ascii','hAnsi','eastAsia','cs'])fonts.setAttributeNS(W,'w:'+key,'Arial');}
  block.forEach(node=>newBody.append(node));
 });
 if(sectPr)newBody.append(sectPr.cloneNode(true));
 body.parentNode.replaceChild(newBody,body);
 zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));
 return zip.generateAsync({type:'uint8array'});
}
async function generate(){if(busy)return;
 const d=data(),students=got(),chosen=new Set([...document.querySelectorAll('[data-doc]:checked')].map(x=>x.dataset.doc));
 if(!d.company||!d.date){$('status').textContent='Bitte Firma und Datum eingeben.';return;}
 if(!chosen.size){$('status').textContent='Bitte mindestens ein Dokument auswählen.';return;}
 const needsStudents=chosen.has('antrag')||chosen.has('feedback')||chosen.has('consentSeries')||chosen.has('lernSaxTxt')||chosen.has('aushang');
 if(needsStudents&&!students.length){$('status').textContent='Bitte zuerst Schüler aus Excel auswählen.';return;}
 if(needsStudents&&+d.capacity&&students.length>+d.capacity&&!confirm(`Es sind ${students.length} Schüler gewählt, aber nur ${d.capacity} Plätze vorhanden. Trotzdem fortfahren?`))return;
 busy=true;$('generate').disabled=true;$('status').textContent='Originalvorlagen werden lokal mit den gewählten Angaben ausgefüllt …';
 try{
 const zip=new Z(),folder='BE '+clean(d.company)+' '+d.date.slice(0,4)+'/';
 if(chosen.has('antrag')){zip.file(folder+'01 Antrag Schulleitung.docx',await schoolDoc(d,students));zip.file(folder+'02 Teilnehmerliste.docx',await appendixDoc(d,students));}
 if(chosen.has('feedback')){zip.file(folder+'03 TN-Liste mit Feedback.xlsx',await feedbackXlsx(d,students));zip.file(folder+'04 TN-Liste mit Feedback.pdf',await feedbackPdf(d,students));}
 if(chosen.has('consent')||chosen.has('consentWord')||chosen.has('consentSeries')){
  const templateBytes=await loadConsentTemplate();
  if(chosen.has('consent'))zip.file(folder+'05 Blanko Einverständniserklärung '+clean(d.company)+' '+consentShortDate(d.date)+'.pdf',await consentPdf(d,templateBytes));
  if(chosen.has('consentWord'))zip.file(folder+'06 Blanko Einverständniserklärung '+clean(d.company)+' '+consentShortDate(d.date)+'.docx',await consentDocx(d,[null],templateBytes));
  if(chosen.has('consentSeries'))zip.file(folder+'07 Einverständniszettel Serienbrief.docx',await consentDocx(d,students,templateBytes));
 }
 if(chosen.has('emailTxt'))zip.file(folder+'08 E-Mail-Versandtext '+clean(d.company)+' '+consentShortDate(d.date)+'.txt',consentEmailText(d,students));
 if(chosen.has('lernSaxTxt'))zip.file(folder+'09 Eintrag Lernsax.txt',lernSaxText(d,students));
 if(chosen.has('aushang'))zip.file(folder+'10 Aushang Lehrerzimmer.docx',await aushangDocx(d,students));
 if(chosen.has('studentPoster')){zip.file(folder+'11 Schüler-Aushang Betriebserkundung.docx',await studentPosterDocx(d));zip.file(folder+'12 Schüler-Aushang Betriebserkundung.pdf',await studentPosterPdf(d));}
 if(chosen.has('lernSaxPromo')&&!window.PABEAnnouncements)throw Error('Ankündigungsmodul nicht geladen. Bitte Seite neu laden.');
 if(logoDataUrl){const ext='png';const raw=atob(logoDataUrl.split(',')[1]);const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));zip.file(folder+'Firmenlogo/'+clean(logoFileName.replace(/\.[^.]+$/,''))+'.'+ext,bytes);}
 if(chosen.has('lernSaxPromo'))window.PABEAnnouncements.addLernsax(zip,folder,d);
 zip.file(folder+'Veranstaltung.json',JSON.stringify({version:5,event:d,logo:logoDataUrl?{name:logoFileName,data:logoDataUrl}:null,roster:roster.map(st=>({cls:normClass(st.cls),name:st.name,firstName:st.firstName||'',lastName:st.lastName||'',emails:[...(st.emails||[])],origin:st.origin||''})),selected:[...selected].map(i=>studentKey(roster[i])).filter(Boolean),evReceived:[...evReceived].map(i=>studentKey(roster[i])).filter(Boolean)},null,2));
 const readme=['Bearbeitbare Unterlagen: Word-Dokumente sowie Feedbackliste (Excel und PDF).','Die amtliche Schulleitungsvorlage bleibt in ihrem Originalaufbau erhalten.','Die Blanko-Einverständniserklärung wird als PDF und DOCX ausgegeben; der personalisierte Serienbrief enthält eine A4-Seite je ausgewähltem Schüler.','Die E-Mail-TXT enthält erkannte Adressen aus dem Microsoft-Forms-Import und einen vorbereiteten Nachrichtentext.','Die Datei „Eintrag Lernsax.txt“ enthält den vorbereiteten LernSax-Eintrag mit den ausgewählten Schülern.','Der Aushang Lehrerzimmer wird als Word-Datei mit den ausgewählten Schülern und optionalem Firmenlogo erstellt.','Die Veranstaltung.json enthält die vollständige Teilnehmerliste inklusive Klassen und E-Mail-Adressen. Ein hochgeladenes Firmenlogo wird zusätzlich als Datei im Ordner Firmenlogo ausgegeben, wenn die Logo-Option aktiviert ist.','Die Teilnehmerliste enthält den Bearbeitungsstand mit Datum und Uhrzeit in der Fußzeile.','Druck: Word/LibreOffice beziehungsweise Excel öffnen, vor dem Ausdruck prüfen und dort ausdrucken.'];
 zip.file(folder+'BITTE LESEN.txt',readme.join('\n')+'\n');
 const blob=await zip.generateAsync({type:'blob'});download(blob,clean('BE '+d.company+' '+d.date.slice(0,4))+'.zip','application/zip');
 const made=[];if(chosen.has('antrag'))made.push('Schulleitungsantrag und Teilnehmerliste');if(chosen.has('feedback'))made.push('Feedbackliste');if(chosen.has('consent'))made.push('Blanko-EV als PDF');if(chosen.has('consentWord'))made.push('Blanko-EV als DOCX');if(chosen.has('consentSeries'))made.push('Serienbrief mit '+students.length+' Einzelseiten');if(chosen.has('emailTxt'))made.push('E-Mail-TXT mit '+new Set(students.flatMap(st=>st.emails||[])).size+' Adressen');if(chosen.has('lernSaxTxt'))made.push('Eintrag Lernsax-TXT');if(chosen.has('aushang'))made.push('Aushang Lehrerzimmer');if(chosen.has('studentPoster'))made.push('Schüler-Aushang Betriebserkundung (DOCX + PDF)');if(chosen.has('schoolNotice'))made.push('Schulaushang (DOCX + PDF)');if(logoDataUrl)made.push('Firmenlogo');if(chosen.has('lernSaxPromo'))made.push('Lernsax-Ankündigung (TXT)');
 $('status').textContent='Fertig: '+made.join(', ')+'. Alle Dateien liegen im ZIP.';
 }catch(e){console.error(e);$('status').textContent='Erstellung fehlgeschlagen: '+e.message;}finally{busy=false;$('generate').disabled=false;}
}
const selectAllDocuments=$('selectAllDocuments'),documentOptions=[...document.querySelectorAll('.be-document-group [data-doc]')];
selectAllDocuments.addEventListener('change',()=>{documentOptions.forEach(option=>option.checked=selectAllDocuments.checked);});
documentOptions.forEach(option=>option.addEventListener('change',()=>{selectAllDocuments.checked=documentOptions.every(item=>item.checked);selectAllDocuments.indeterminate=documentOptions.some(item=>item.checked)&&!selectAllDocuments.checked;}));
$('generate').onclick=generate;

function bytesToBase64(bytes){let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);}
async function saveSchoolTemplate(file){
 const bytes=new Uint8Array(await file.arrayBuffer()),zip=await Z.loadAsync(bytes),part=zip.file('word/document.xml');
 if(!part)throw Error('Die Datei enthält kein Word-Dokument.');
 const xml=await part.async('string'),doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror'))throw Error('Die Word-Vorlage ist beschädigt oder nicht lesbar.');
 const ps=[...doc.getElementsByTagNameNS('*','p')];
 if(ps.length<240||!ps[9]?.textContent.includes('Antrag auf Genehmigung')||!doc.documentElement.textContent.includes('Information der Schulaufsicht'))throw Error('Bitte die vierseitige Originalvorlage „Vorbereitung und Genehmigung von Schulfahrten“ auswählen.');
 localStorage.setItem(SCHOOL_TEMPLATE_KEY,bytesToBase64(bytes));
 $('schoolTemplateStatus').textContent='Originalvorlage lokal gespeichert. Sie bleibt unverändert und wird nur auf diesem Gerät verwendet.';
}
const schoolTemplateInput=$('schoolTemplate');
schoolTemplateInput.addEventListener('change',async()=>{
 const file=schoolTemplateInput.files?.[0];if(!file)return;
 try{await saveSchoolTemplate(file);}catch(e){schoolTemplateInput.value='';$('schoolTemplateStatus').textContent='Vorlage nicht übernommen: '+e.message;$('status').textContent='Vorlage nicht übernommen: '+e.message;}
});
$('schoolTemplateStatus').textContent=localStorage.getItem(SCHOOL_TEMPLATE_KEY)?'Ersatzvorlage lokal gespeichert.':'Die Originalvorlage wird automatisch aus dem GitHub-Projekt geladen.';

render();})();
